import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from fastapi import HTTPException
from sqlalchemy import delete, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password
from app.models.core import (
    Account,
    AuditLog,
    Loan,
    MonthlyStatement,
    ScheduledTransfer,
    SystemState,
    Transaction,
    User,
)
from app.services.transfer_service import is_global_lockdown


async def freeze_or_unfreeze_account(
    db: AsyncSession, account_id_str: str, admin_id: str
) -> dict[str, str]:
    try:
        account_id = uuid.UUID(account_id_str)
    except ValueError:
        raise HTTPException(status_code=404, detail="Account not found")

    account = (
        await db.execute(
            select(Account)
            .where(Account.id == account_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).scalar_one_or_none()
    if account is None:
        raise HTTPException(status_code=404, detail="Account not found")

    old_status = account.status
    new_status = "FROZEN" if old_status == "ACTIVE" else "ACTIVE"
    account.status = new_status
    db.add(
        AuditLog(
            entity_type="ACCOUNT",
            entity_id=str(account.id),
            action="UPDATE",
            old_value={"status": old_status},
            new_value={"status": new_status},
            changed_by=admin_id,
        )
    )
    await db.commit()
    return {"message": f"Account status updated to {new_status}"}


async def supply_capital_atomic(
    db: AsyncSession, account_no: str, amount: Decimal, admin_id: str
) -> dict[str, str]:
    if await is_global_lockdown(db):
        raise HTTPException(
            status_code=503,
            detail="DEFCON 1 ACTIVE: Central Bank operations suspended.",
        )

    account = (
        await db.execute(
            select(Account)
            .where(Account.account_no == account_no)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).scalar_one_or_none()
    if account is None:
        raise HTTPException(status_code=500, detail="Target account not found")
    if account.status != "ACTIVE":
        raise HTTPException(status_code=500, detail="Target account is frozen")

    old_bal = account.balance
    account.balance = account.balance + amount
    db.add(
        Transaction(
            id=uuid.uuid4(),
            sender_id=None,
            receiver_id=account.id,
            amount=amount,
            type="DEPOSIT",
        )
    )
    db.add(
        AuditLog(
            entity_type="ACCOUNT",
            entity_id=str(account.id),
            action="UPDATE",
            old_value={"balance": f"{old_bal:.2f}"},
            new_value={"balance": f"{account.balance:.2f}"},
            changed_by=admin_id,
        )
    )
    await db.commit()
    return {"message": f"Successfully injected ${amount} into {account_no}"}


async def toggle_system_lockdown(db: AsyncSession, admin_id: str) -> dict[str, Any]:
    state = (
        await db.execute(
            select(SystemState)
            .where(SystemState.key == "IS_GLOBAL_LOCKDOWN")
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).scalar_one_or_none()
    if state is None:
        new_val = True
        state = SystemState(
            key="IS_GLOBAL_LOCKDOWN",
            value_bool=new_val,
            updated_by=admin_id,
            updated_at=datetime.now(timezone.utc),
        )
        db.add(state)
    else:
        new_val = not state.value_bool
        state.value_bool = new_val
        state.updated_by = admin_id
        state.updated_at = datetime.now(timezone.utc)

    db.add(
        AuditLog(
            action="DEFCON",
            entity_type="SYSTEM",
            entity_id="GLOBAL_NET",
            old_value={"state": "ONLINE" if new_val else "LOCKED"},
            new_value={"state": "LOCKED" if new_val else "ONLINE"},
            changed_by=admin_id,
        )
    )
    await db.commit()
    return {"message": "Global network status updated", "lockdown": new_val}


async def action_loan_atomic(
    db: AsyncSession, loan_id_str: str, action: str, admin_id: str
) -> dict[str, str]:
    try:
        loan_id = uuid.UUID(loan_id_str)
    except ValueError:
        raise HTTPException(status_code=400, detail="Loan is not in a valid pending state.")

    if action not in {"approve", "reject"}:
        raise HTTPException(status_code=400, detail="Invalid action.")

    loan = (
        await db.execute(
            select(Loan)
            .where(Loan.id == loan_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).scalar_one_or_none()
    if loan is None or loan.status != "PENDING":
        raise HTTPException(status_code=400, detail="Loan is not in a valid pending state.")

    if action == "reject":
        loan.status = "DENIED"
        loan.reason = f"{loan.reason or ''} [ADMIN VETO]"
        db.add(
            AuditLog(
                entity_type="LOAN",
                entity_id=str(loan.id),
                action="LOAN_REJECT",
                old_value={"status": "PENDING"},
                new_value={"status": "DENIED"},
                changed_by=admin_id,
            )
        )
        await db.commit()
        return {"message": "Loan request vetoed successfully."}

    # Approve: lock target account row atomically before crediting.
    account = (
        await db.execute(
            select(Account)
            .where(Account.user_id == loan.user_id)
            .order_by(Account.created_at.asc())
            .limit(1)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).scalar_one_or_none()
    if account is None:
        raise HTTPException(status_code=404, detail="Target account not found")

    loan.status = "APPROVED"
    old_bal = account.balance
    account.balance = account.balance + loan.amount
    db.add(
        Transaction(
            id=uuid.uuid4(),
            sender_id=None,
            receiver_id=account.id,
            amount=loan.amount,
            type="DEPOSIT",
            description="Loan disbursement",
        )
    )
    db.add(
        AuditLog(
            entity_type="LOAN",
            entity_id=str(loan.id),
            action="LOAN_APPROVE",
            old_value={"status": "PENDING", "balance": f"{old_bal:.2f}"},
            new_value={"status": "APPROVED", "balance": f"{account.balance:.2f}"},
            changed_by=admin_id,
        )
    )
    await db.commit()
    return {"message": "Loan heavily approved and funds disbursed."}


async def delete_user_atomic(
    db: AsyncSession, target_user_id_str: str, admin_id: str
) -> dict[str, str]:
    if target_user_id_str == admin_id:
        raise HTTPException(status_code=400, detail="Cannot delete your own admin account")
    try:
        target_id = uuid.UUID(target_user_id_str)
    except ValueError:
        raise HTTPException(status_code=404, detail="User not found")

    user = (
        await db.execute(
            select(User)
            .where(User.id == target_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")

    accounts = (
        await db.execute(
            select(Account)
            .where(Account.user_id == target_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).scalars().all()
    account_ids = [a.id for a in accounts]

    if account_ids:
        await db.execute(delete(MonthlyStatement).where(MonthlyStatement.account_id.in_(account_ids)))
        await db.execute(delete(ScheduledTransfer).where(ScheduledTransfer.sender_id.in_(account_ids)))
        await db.execute(
            delete(Transaction).where(
                or_(Transaction.sender_id.in_(account_ids), Transaction.receiver_id.in_(account_ids))
            )
        )
        await db.execute(delete(Account).where(Account.id.in_(account_ids)))

    await db.execute(delete(Loan).where(Loan.user_id == target_id))
    await db.execute(delete(User).where(User.id == target_id))
    await db.commit()
    return {"message": f"User {target_user_id_str} and all related data deleted successfully"}


async def reset_user_password_atomic(
    db: AsyncSession, target_user_id_str: str, new_password: str, admin_id: str
) -> dict[str, str]:
    try:
        target_id = uuid.UUID(target_user_id_str)
    except ValueError:
        raise HTTPException(status_code=404, detail="User not found")

    user = (
        await db.execute(
            select(User)
            .where(User.id == target_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")

    user.password_hash = hash_password(new_password)
    db.add(
        AuditLog(
            action="PASSWORD_RESET",
            entity_type="USER",
            entity_id=str(user.id),
            old_value={"status": "REDACTED"},
            new_value={"note": f"Reset by admin for {user.email}"},
            changed_by=admin_id,
        )
    )
    await db.commit()
    return {"message": f"Password for {user.email} has been reset successfully"}
