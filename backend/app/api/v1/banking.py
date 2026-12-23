import math
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import String, case, cast, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.core.database import get_db
from app.core.rate_limit import TRANSFER_RATE_LIMIT, limiter
from app.core.security import get_current_user
from app.models.core import Account, ScheduledTransfer, Transaction, User
from app.schemas.banking import (
    BatchTransferRequest,
    LoanRequest,
    ScheduledTransferRequest,
    TransferRequest,
    dec_str,
)
from app.services.statement_service import (
    evaluate_and_create_loan,
    generate_monthly_statement,
)
from app.services.transfer_service import (
    execute_atomic_transfer,
    execute_batch_transfer,
    get_primary_account,
)
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/banking", tags=["banking"])


@router.get("/balance")
async def get_balance(
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    acc = await get_primary_account(db, uuid.UUID(str(current_user["id"])))
    if acc is None:
        raise HTTPException(status_code=404, detail="Account not found")
    return {
        "account_no": acc.account_no,
        "balance": dec_str(acc.balance),
        "status": acc.status,
    }


@router.get("/history")
async def get_history_paginated(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=50),
    search: str = Query(default=""),
    type: str = Query(default="all"),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    acc = await get_primary_account(db, uuid.UUID(str(current_user["id"])))
    if acc is None:
        raise HTTPException(status_code=404, detail="Account not found")

    sender_acc = aliased(Account)
    recv_acc = aliased(Account)

    conditions = []
    if type == "sent":
        conditions.append(Transaction.sender_id == acc.id)
    elif type == "received":
        conditions.append(Transaction.receiver_id == acc.id)
    else:
        conditions.append(or_(Transaction.sender_id == acc.id, Transaction.receiver_id == acc.id))

    if search:
        pattern = f"%{search}%"
        conditions.append(
            or_(
                sender_acc.account_no.ilike(pattern),
                recv_acc.account_no.ilike(pattern),
                cast(Transaction.id, String).ilike(pattern),
            )
        )

    total = int(
        await db.scalar(
            select(func.count(Transaction.id))
            .select_from(Transaction)
            .outerjoin(sender_acc, Transaction.sender_id == sender_acc.id)
            .outerjoin(recv_acc, Transaction.receiver_id == recv_acc.id)
            .where(*conditions)
        )
        or 0
    )

    offset = (page - 1) * limit
    rows = (
        await db.execute(
            select(
                Transaction.id,
                Transaction.amount,
                Transaction.type,
                Transaction.created_at,
                sender_acc.account_no.label("sender_account"),
                recv_acc.account_no.label("receiver_account"),
            )
            .select_from(Transaction)
            .outerjoin(sender_acc, Transaction.sender_id == sender_acc.id)
            .outerjoin(recv_acc, Transaction.receiver_id == recv_acc.id)
            .where(*conditions)
            .order_by(Transaction.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
    ).all()

    total_pages = math.ceil(total / limit) if limit else 0
    return {
        "transactions": [
            {
                "id": str(r.id),
                "amount": dec_str(r.amount),
                "type": r.type,
                "created_at": r.created_at.isoformat() if r.created_at else None,
                "sender_account": r.sender_account,
                "receiver_account": r.receiver_account,
            }
            for r in rows
        ],
        "pagination": {
            "page": page,
            "limit": limit,
            "total": total,
            "totalPages": total_pages,
            "hasNext": page * limit < total,
            "hasPrev": page > 1,
        },
    }


@router.post("/transfer")
@limiter.limit(TRANSFER_RATE_LIMIT)
async def transfer(
    request: Request,
    payload: TransferRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    result = await execute_atomic_transfer(
        db=db,
        user_id=uuid.UUID(str(current_user["id"])),
        receiver_account_no=payload.receiver_account_no,
        amount=payload.amount,
        lat=payload.lat,
        lng=payload.lng,
    )
    sender_acc = await get_primary_account(db, uuid.UUID(str(current_user["id"])))
    if sender_acc is not None:
        await ws_manager.emit_to_admins(
            "matrix_lock_request",
            {"txId": result["transaction_id"], "senderId": str(sender_acc.id), "receiver": payload.receiver_account_no},
        )
        await ws_manager.emit_to_account(
            payload.receiver_account_no,
            "transfer_received",
            {"amount": str(payload.amount), "sender": sender_acc.account_no, "txId": result["transaction_id"]},
        )
    return result


@router.post("/batch-transfer")
async def batch_transfer(
    payload: BatchTransferRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await execute_batch_transfer(
        db=db,
        user_id=uuid.UUID(str(current_user["id"])),
        items=[item.model_dump() for item in payload.batch],
    )


@router.get("/statement/{year}/{month}")
async def get_statement(
    year: int,
    month: int,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    if month < 1 or month > 12:
        raise HTTPException(status_code=400, detail="Invalid year or month")
    acc = await get_primary_account(db, uuid.UUID(str(current_user["id"])))
    if acc is None:
        raise HTTPException(status_code=404, detail="Account not found")
    return await generate_monthly_statement(db, acc.id, year, month)


@router.get("/profile")
async def get_profile(
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    uid = uuid.UUID(str(current_user["id"]))
    user = (await db.execute(select(User).where(User.id == uid))).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")

    acc = await get_primary_account(db, uid)
    if acc is None:
        return {
            "email": user.email,
            "role": user.role,
            "member_since": user.created_at.isoformat() if user.created_at else None,
            "account_no": None,
            "balance": 0,
            "status": "N/A",
            "account_created": None,
            "stats": {
                "total_transactions": 0,
                "total_sent": 0,
                "total_received": 0,
                "sent_count": 0,
                "received_count": 0,
            },
            "last_active": None,
        }

    stats_row = (
        await db.execute(
            select(
                func.count(Transaction.id).label("total_transactions"),
                func.coalesce(
                    func.sum(case((Transaction.sender_id == acc.id, Transaction.amount), else_=0)),
                    0,
                ).label("total_sent"),
                func.coalesce(
                    func.sum(case((Transaction.receiver_id == acc.id, Transaction.amount), else_=0)),
                    0,
                ).label("total_received"),
                func.coalesce(
                    func.sum(case((Transaction.sender_id == acc.id, 1), else_=0)),
                    0,
                ).label("sent_count"),
                func.coalesce(
                    func.sum(case((Transaction.receiver_id == acc.id, 1), else_=0)),
                    0,
                ).label("received_count"),
            ).where(or_(Transaction.sender_id == acc.id, Transaction.receiver_id == acc.id))
        )
    ).one()

    last_active = await db.scalar(
        select(Transaction.created_at)
        .where(or_(Transaction.sender_id == acc.id, Transaction.receiver_id == acc.id))
        .order_by(Transaction.created_at.desc())
        .limit(1)
    )

    return {
        "email": user.email,
        "role": user.role,
        "member_since": user.created_at.isoformat() if user.created_at else None,
        "account_no": acc.account_no,
        "balance": dec_str(acc.balance),
        "status": acc.status,
        "account_created": acc.created_at.isoformat() if acc.created_at else None,
        "stats": {
            "total_transactions": int(stats_row.total_transactions or 0),
            "total_sent": dec_str(stats_row.total_sent),
            "total_received": dec_str(stats_row.total_received),
            "sent_count": int(stats_row.sent_count or 0),
            "received_count": int(stats_row.received_count or 0),
        },
        "last_active": last_active.isoformat() if last_active else None,
    }


@router.get("/transaction/{tx_id}")
async def get_transaction_details(
    tx_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    acc = await get_primary_account(db, uuid.UUID(str(current_user["id"])))
    if acc is None:
        raise HTTPException(status_code=404, detail="Account not found")
    try:
        parsed_tx_id = uuid.UUID(tx_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Transaction not found")

    sender_acc = aliased(Account)
    recv_acc = aliased(Account)
    row = (
        await db.execute(
            select(
                Transaction.id,
                Transaction.amount,
                Transaction.type,
                Transaction.created_at,
                sender_acc.account_no.label("sender_account"),
                sender_acc.id.label("sender_id"),
                recv_acc.account_no.label("receiver_account"),
                recv_acc.id.label("receiver_id"),
            )
            .select_from(Transaction)
            .outerjoin(sender_acc, Transaction.sender_id == sender_acc.id)
            .outerjoin(recv_acc, Transaction.receiver_id == recv_acc.id)
            .where(
                Transaction.id == parsed_tx_id,
                or_(Transaction.sender_id == acc.id, Transaction.receiver_id == acc.id),
            )
        )
    ).one_or_none()
    if row is None:
        raise HTTPException(status_code=404, detail="Transaction not found")
    return {
        "id": str(row.id),
        "amount": dec_str(row.amount),
        "type": row.type,
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "sender_account": row.sender_account,
        "sender_id": str(row.sender_id) if row.sender_id else None,
        "receiver_account": row.receiver_account,
        "receiver_id": str(row.receiver_id) if row.receiver_id else None,
    }


@router.get("/analytics")
async def get_expense_analytics(
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    acc = await get_primary_account(db, uuid.UUID(str(current_user["id"])))
    if acc is None:
        raise HTTPException(status_code=404, detail="Account not found")

    rows = (
        await db.execute(
            select(
                Transaction.amount,
                Transaction.type,
                Transaction.created_at,
                func.rank().over(order_by=Transaction.amount.desc()).label("largest_tx_rank"),
                func.sum(Transaction.amount)
                .over(partition_by=Transaction.type)
                .label("total_by_type"),
                func.round(
                    func.avg(Transaction.amount).over(partition_by=Transaction.type),
                    2,
                ).label("avg_by_type"),
            )
            .where(Transaction.sender_id == acc.id)
            .order_by(Transaction.created_at.desc())
            .limit(20)
        )
    ).all()

    return [
        {
            "amount": dec_str(r.amount),
            "type": r.type,
            "created_at": r.created_at.isoformat() if r.created_at else None,
            "largest_tx_rank": int(r.largest_tx_rank),
            "total_by_type": dec_str(r.total_by_type),
            "avg_by_type": dec_str(r.avg_by_type),
        }
        for r in rows
    ]


@router.post("/scheduled")
async def create_scheduled_transfer(
    payload: ScheduledTransferRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    acc = await get_primary_account(db, uuid.UUID(str(current_user["id"])))
    if acc is None:
        raise HTTPException(status_code=404, detail="Account not found")

    next_exec = datetime.now(timezone.utc) + timedelta(days=payload.interval_days)
    db.add(
        ScheduledTransfer(
            sender_id=acc.id,
            receiver_account=payload.receiver_account_no,
            amount=payload.amount,
            interval_days=payload.interval_days,
            next_execution=next_exec,
            status="ACTIVE",
        )
    )
    await db.commit()
    return {"message": "Scheduled transfer registered successfully"}


@router.get("/scheduled")
async def get_scheduled_transfers(
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    acc = await get_primary_account(db, uuid.UUID(str(current_user["id"])))
    if acc is None:
        raise HTTPException(status_code=404, detail="Account not found")

    rows = (
        await db.execute(
            select(ScheduledTransfer)
            .where(ScheduledTransfer.sender_id == acc.id)
            .order_by(ScheduledTransfer.next_execution.asc())
        )
    ).scalars().all()
    return [
        {
            "id": r.id,
            "sender_id": str(r.sender_id),
            "receiver_account": r.receiver_account,
            "amount": dec_str(r.amount),
            "interval_days": r.interval_days,
            "next_execution": r.next_execution.isoformat() if r.next_execution else None,
            "status": r.status,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@router.post("/loan")
async def request_loan(
    payload: LoanRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    uid = uuid.UUID(str(current_user["id"]))
    acc = await get_primary_account(db, uid)
    if acc is None:
        raise HTTPException(status_code=404, detail="Account not found")
    return await evaluate_and_create_loan(db, uid, acc, payload.amount)
