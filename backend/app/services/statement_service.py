import calendar
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import and_, delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.core import Account, Loan, MonthlyStatement, ScheduledTransfer, Transaction
from app.services.transfer_service import execute_atomic_transfer


async def generate_monthly_statement(
    db: AsyncSession,
    account_id: uuid.UUID,
    year: int,
    month: int,
) -> list[dict[str, Any]]:
    """Set-based monthly statement builder (fixes MySQL hardcoded +$1,000 bug)."""
    period = f"{year}-{month:02d}"
    month_start = datetime(year, month, 1, tzinfo=timezone.utc)
    last_day = calendar.monthrange(year, month)[1]
    month_end = datetime(year, month, last_day, 23, 59, 59, 999999, tzinfo=timezone.utc)

    prior_txs = (
        await db.execute(
            select(Transaction).where(
                or_(Transaction.sender_id == account_id, Transaction.receiver_id == account_id),
                Transaction.created_at < month_start,
            )
        )
    ).scalars().all()

    running = Decimal("0.00")
    for tx in prior_txs:
        if tx.receiver_id == account_id:
            running += tx.amount
        elif tx.sender_id == account_id:
            running -= tx.amount

    month_txs = (
        await db.execute(
            select(Transaction)
            .where(
                or_(Transaction.sender_id == account_id, Transaction.receiver_id == account_id),
                Transaction.created_at >= month_start,
                Transaction.created_at <= month_end,
            )
            .order_by(Transaction.created_at.asc(), Transaction.id.asc())
        )
    ).scalars().all()

    await db.execute(
        delete(MonthlyStatement).where(
            MonthlyStatement.account_id == account_id,
            MonthlyStatement.statement_period == period,
        )
    )

    rows: list[MonthlyStatement] = [
        MonthlyStatement(
            account_id=account_id,
            tx_id="OPENING",
            tx_date=month_start,
            description="Opening Balance",
            debit=Decimal("0.00"),
            credit=Decimal("0.00"),
            running_balance=running,
            statement_period=period,
        )
    ]

    for tx in month_txs:
        if tx.sender_id == account_id:
            running -= tx.amount
            rows.append(
                MonthlyStatement(
                    account_id=account_id,
                    tx_id=str(tx.id),
                    tx_date=tx.created_at,
                    description=f"{tx.type} - Sent",
                    debit=tx.amount,
                    credit=Decimal("0.00"),
                    running_balance=running,
                    statement_period=period,
                )
            )
        else:
            running += tx.amount
            rows.append(
                MonthlyStatement(
                    account_id=account_id,
                    tx_id=str(tx.id),
                    tx_date=tx.created_at,
                    description=f"{tx.type} - Received",
                    debit=Decimal("0.00"),
                    credit=tx.amount,
                    running_balance=running,
                    statement_period=period,
                )
            )

    rows.append(
        MonthlyStatement(
            account_id=account_id,
            tx_id="CLOSING",
            tx_date=datetime(year, month, last_day, tzinfo=timezone.utc),
            description="Closing Balance",
            debit=Decimal("0.00"),
            credit=Decimal("0.00"),
            running_balance=running,
            statement_period=period,
        )
    )

    db.add_all(rows)
    await db.commit()
    for r in rows:
        await db.refresh(r)

    return [
        {
            "id": r.id,
            "account_id": str(r.account_id),
            "tx_id": r.tx_id,
            "tx_date": r.tx_date.isoformat() if r.tx_date else None,
            "description": r.description,
            "debit": f"{r.debit:.2f}",
            "credit": f"{r.credit:.2f}",
            "running_balance": f"{r.running_balance:.2f}" if r.running_balance is not None else "0.00",
            "statement_period": r.statement_period,
            "generated_at": r.generated_at.isoformat() if r.generated_at else None,
        }
        for r in rows
    ]


async def evaluate_and_create_loan(
    db: AsyncSession,
    user_id: uuid.UUID,
    account: Account,
    amount: Decimal,
) -> dict[str, Any]:
    """Restores real underwriting logic from schema.sql sp_request_loan."""
    since = datetime.now(timezone.utc) - timedelta(days=90)
    tx_count = int(
        await db.scalar(
            select(func.count(Transaction.id)).where(
                or_(Transaction.sender_id == account.id, Transaction.receiver_id == account.id),
                Transaction.created_at >= since,
            )
        )
        or 0
    )

    score = 500
    if account.balance > Decimal("5000.00"):
        score += 100
    if tx_count > 5:
        score += 50

    # Every valid loan request stays PENDING for admin review; never auto-deny.
    status = "PENDING"
    if score < 550 or amount > (account.balance * Decimal("8.0")):
        reason = (
            f"Score: {score}. Recommendation: REVIEW / HIGH RISK "
            "(high risk ratio vs liquidity). Awaiting admin manual decision."
        )
        message = (
            "Loan submitted for admin review with a high-risk recommendation "
            "based on current score and liquidity."
        )
    else:
        reason = (
            f"Score: {score}. Recommendation: APPROVE. "
            "Awaiting admin manual sign-off."
        )
        message = (
            "Algorithm recommends approval. Forwarded to Admin War Room for final signature."
        )

    loan = Loan(
        id=uuid.uuid4(),
        user_id=user_id,
        amount=amount,
        status=status,
        reason=reason,
    )
    db.add(loan)
    await db.commit()
    return {"status": status, "score": score, "message": message}


async def process_due_scheduled_transfers(db: AsyncSession) -> dict[str, int]:
    """Replaces MySQL evt_process_scheduled_transfers (fixes MINUTE -> DAY).

    Uses SELECT ... FOR UPDATE SKIP LOCKED so concurrent workers cannot
    execute the same due scheduled transfer twice.
    """
    now = datetime.now(timezone.utc)
    processed = 0
    paused = 0

    while True:
        sched = (
            await db.execute(
                select(ScheduledTransfer)
                .where(
                    and_(
                        ScheduledTransfer.status == "ACTIVE",
                        ScheduledTransfer.next_execution <= now,
                    )
                )
                .order_by(ScheduledTransfer.next_execution.asc(), ScheduledTransfer.id.asc())
                .limit(1)
                .with_for_update(skip_locked=True)
            )
        ).scalar_one_or_none()
        if sched is None:
            break

        sched_id = sched.id
        sender_id = sched.sender_id
        receiver_account = sched.receiver_account
        amount = sched.amount
        interval_days = sched.interval_days

        # Advance next_execution immediately while holding the row lock so no
        # sibling worker can re-claim this row even after transfer commits.
        sender_acc = (
            await db.execute(select(Account).where(Account.id == sender_id))
        ).scalar_one_or_none()
        if sender_acc is None:
            sched.status = "PAUSED"
            await db.commit()
            paused += 1
            continue

        sched.next_execution = now + timedelta(days=interval_days)
        try:
            await execute_atomic_transfer(
                db=db,
                user_id=sender_acc.user_id,
                receiver_account_no=receiver_account,
                amount=amount,
            )
            processed += 1
        except Exception:
            await db.rollback()
            row = (
                await db.execute(
                    select(ScheduledTransfer).where(ScheduledTransfer.id == sched_id)
                )
            ).scalar_one_or_none()
            if row is not None:
                row.status = "PAUSED"
            await db.commit()
            paused += 1

    return {"processed": processed, "paused": paused}
