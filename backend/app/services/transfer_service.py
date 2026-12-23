import math
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.core import Account, SpatialFraudLog, SystemState, Transaction

MAX_TRAVEL_SPEED_KMH = 1200.0


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance in km (replaces MySQL ST_Distance_Sphere / 1000)."""
    radius_km = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)
    a = (
        math.sin(dphi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    )
    return radius_km * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


async def is_global_lockdown(db: AsyncSession) -> bool:
    result = await db.execute(
        select(SystemState.value_bool).where(SystemState.key == "IS_GLOBAL_LOCKDOWN")
    )
    return bool(result.scalar_one_or_none() or False)


async def get_primary_account(db: AsyncSession, user_id: uuid.UUID) -> Account | None:
    result = await db.execute(
        select(Account)
        .where(Account.user_id == user_id)
        .order_by(Account.created_at.asc())
        .limit(1)
    )
    return result.scalar_one_or_none()


async def execute_atomic_transfer(
    db: AsyncSession,
    user_id: uuid.UUID,
    receiver_account_no: str,
    amount: Decimal,
    lat: float | None = None,
    lng: float | None = None,
) -> dict[str, Any]:
    """ACID transfer with canonical sorted UUID locking and Haversine fraud check."""
    if await is_global_lockdown(db):
        raise HTTPException(
            status_code=503,
            detail="DEFCON 1 ACTIVE: All financial networks are locked down.",
        )
    if amount <= Decimal("0"):
        raise HTTPException(status_code=400, detail="Invalid amount")

    fraud_log_entry: SpatialFraudLog | None = None
    fraud_speed: float | None = None

    try:
        sender_id = await db.scalar(
            select(Account.id)
            .where(Account.user_id == user_id)
            .order_by(Account.created_at.asc())
            .limit(1)
        )
        if sender_id is None:
            raise HTTPException(status_code=400, detail="Sender account not found")
        receiver_id = await db.scalar(
            select(Account.id).where(Account.account_no == receiver_account_no)
        )
        if receiver_id is None:
            raise HTTPException(status_code=400, detail="Receiver account not found")
        if sender_id == receiver_id:
            raise HTTPException(status_code=400, detail="Cannot transfer to yourself")

        # Canonical lock ordering by UUID prevents AB/BA deadlocks.
        # populate_existing=True guarantees fresh post-lock balance/status values.
        first_id, second_id = sorted([sender_id, receiver_id])
        locked_first = (
            await db.execute(
                select(Account)
                .where(Account.id == first_id)
                .with_for_update()
                .execution_options(populate_existing=True)
            )
        ).scalar_one()
        locked_second = (
            await db.execute(
                select(Account)
                .where(Account.id == second_id)
                .with_for_update()
                .execution_options(populate_existing=True)
            )
        ).scalar_one()

        sender = locked_first if locked_first.id == sender_id else locked_second
        receiver = locked_second if locked_second.id == receiver_id else locked_first

        if sender.status != "ACTIVE":
            raise HTTPException(status_code=400, detail="Account is frozen")
        if receiver.status != "ACTIVE":
            raise HTTPException(status_code=400, detail="Receiver account is frozen")
        if sender.balance < amount:
            raise HTTPException(status_code=400, detail="Insufficient funds")

        # Impossible travel check (ports trg_impossible_travel).
        if lat is not None and lng is not None:
            prev_tx = (
                await db.execute(
                    select(Transaction)
                    .where(
                        Transaction.sender_id == sender.id,
                        Transaction.lat.is_not(None),
                        Transaction.lng.is_not(None),
                    )
                    .order_by(Transaction.created_at.desc())
                    .limit(1)
                )
            ).scalar_one_or_none()
            if prev_tx is not None and prev_tx.lat is not None and prev_tx.lng is not None:
                now = datetime.now(timezone.utc)
                prev_time = prev_tx.created_at
                if prev_time.tzinfo is None:
                    prev_time = prev_time.replace(tzinfo=timezone.utc)
                hours = (now - prev_time).total_seconds() / 3600.0
                if hours > 0:
                    dist_km = haversine_km(prev_tx.lat, prev_tx.lng, lat, lng)
                    speed = dist_km / hours
                    if speed > MAX_TRAVEL_SPEED_KMH:
                        fraud_speed = speed
                        fraud_log_entry = SpatialFraudLog(
                            user_id=user_id,
                            previous_lat=prev_tx.lat,
                            previous_lng=prev_tx.lng,
                            attempted_lat=lat,
                            attempted_lng=lng,
                            calculated_speed_kmh=Decimal(f"{speed:.2f}"),
                        )
                        raise HTTPException(
                            status_code=400,
                            detail=(
                                f"Fraud Alert: Impossible Travel Detected "
                                f"({speed:,.2f} KM/H). Transaction Aborted for Security."
                            ),
                        )

        await db.execute(text("SELECT set_config('app.current_user_id', :uid, true)"), {"uid": str(user_id)})
        sender.balance = sender.balance - amount
        receiver.balance = receiver.balance + amount
        tx = Transaction(
            id=uuid.uuid4(),
            sender_id=sender.id,
            receiver_id=receiver.id,
            amount=amount,
            type="TRANSFER",
            lat=lat,
            lng=lng,
        )
        db.add(tx)
        await db.commit()
        return {"message": "Transfer successful", "transaction_id": str(tx.id)}
    except Exception:
        await db.rollback()
        if fraud_log_entry is not None and fraud_speed is not None:
            db.add(fraud_log_entry)
            await db.commit()
        raise


async def execute_batch_transfer(
    db: AsyncSession,
    user_id: uuid.UUID,
    items: list[dict[str, Any]],
) -> dict[str, Any]:
    """Process multiple transfers in one transaction using SAVEPOINTs per item."""
    if await is_global_lockdown(db):
        raise HTTPException(
            status_code=503,
            detail="DEFCON 1 ACTIVE: All financial networks are locked down.",
        )
    if not items:
        raise HTTPException(status_code=400, detail="Invalid batch format")

    results: list[dict[str, Any]] = []
    successful = 0

    try:
        sender = (
            await db.execute(
                select(Account)
                .where(Account.user_id == user_id)
                .order_by(Account.created_at.asc())
                .limit(1)
                .with_for_update()
            )
        ).scalar_one_or_none()
        if sender is None:
            raise HTTPException(status_code=500, detail="Sender account not found")
        if sender.status != "ACTIVE":
            raise HTTPException(status_code=500, detail="Sender account is frozen")

        for item in items:
            recv_no = item["receiver_account_no"]
            amt = Decimal(str(item["amount"])).quantize(Decimal("0.01"))
            savepoint = await db.begin_nested()
            try:
                if amt <= Decimal("0"):
                    raise ValueError("Invalid amount")
                if sender.balance < amt:
                    raise ValueError("Insufficient funds")

                receiver = (
                    await db.execute(
                        select(Account)
                        .where(Account.account_no == recv_no)
                        .with_for_update()
                    )
                ).scalar_one_or_none()
                if receiver is None:
                    raise ValueError("Receiver not found")
                if receiver.id == sender.id:
                    raise ValueError("Cannot transfer to yourself")
                if receiver.status != "ACTIVE":
                    raise ValueError("Receiver account frozen")

                sender.balance = sender.balance - amt
                receiver.balance = receiver.balance + amt
                tx = Transaction(
                    id=uuid.uuid4(),
                    sender_id=sender.id,
                    receiver_id=receiver.id,
                    amount=amt,
                    type="TRANSFER",
                )
                db.add(tx)
                await savepoint.commit()
                successful += 1
                results.append(
                    {
                        "receiver": recv_no,
                        "amount": float(amt),
                        "status": "SUCCESS",
                        "transaction_id": str(tx.id),
                    }
                )
            except Exception as step_err:
                await savepoint.rollback()
                results.append(
                    {
                        "receiver": recv_no,
                        "amount": float(amt) if amt > 0 else 0,
                        "status": "FAILED",
                        "error": str(step_err),
                    }
                )

        await db.commit()
        return {
            "message": f"Batch processed. {successful}/{len(items)} successful.",
            "results": results,
        }
    except HTTPException:
        await db.rollback()
        raise
    except Exception as exc:
        await db.rollback()
        raise HTTPException(status_code=500, detail=str(exc) or "Critical batch failure")
