import json
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy import case, func, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.core.database import get_db
from app.core.security import require_admin
from app.models.core import (
    Account,
    AuditLog,
    FraudSummary,
    Loan,
    SpatialFraudLog,
    Transaction,
    User,
)
from app.schemas.admin import (
    IsolationTestRequest,
    PointInTimeRequest,
    ResetPasswordRequest,
    SupplyRequest,
)
from app.schemas.banking import dec_str
from app.services.admin_analytics_service import (
    build_sql_backup_dump,
    fetch_backup_info,
    fetch_chart_data,
    fetch_dashboard_stats,
    fetch_explain_fraud,
    fetch_fraud_alerts,
    fetch_laundering_rings,
    fetch_window_analytics,
    run_isolation_simulation,
)
from app.services.audit_anchor import verify_audit_tip_anchor
from app.services.chain_detail_service import fetch_laundering_chain_detail
from app.services.admin_ops_service import (
    action_loan_atomic,
    delete_user_atomic,
    freeze_or_unfreeze_account,
    reset_user_password_atomic,
    supply_capital_atomic,
    toggle_system_lockdown,
)
from app.services.transfer_service import is_global_lockdown
from app.services.ws_manager import ws_manager

router = APIRouter(
    prefix="/api/admin",
    tags=["admin"],
    dependencies=[Depends(require_admin)],
)


@router.get("/dashboard")
async def get_dashboard(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    return await fetch_dashboard_stats(db)


@router.get("/fraud-alerts")
async def get_fraud_alerts(db: AsyncSession = Depends(get_db)) -> list[dict[str, Any]]:
    return await fetch_fraud_alerts(db)


@router.patch("/freeze/{account_id}")
async def freeze_account(
    account_id: str,
    admin: dict = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    return await freeze_or_unfreeze_account(db, account_id, str(admin["id"]))


def _json_text(val: Any) -> str | None:
    if val is None:
        return None
    if isinstance(val, str):
        return val
    return json.dumps(val, default=str)


@router.get("/audit-trail")
async def get_audit_trail(db: AsyncSession = Depends(get_db)) -> list[dict[str, Any]]:
    rows = (
        await db.execute(select(AuditLog).order_by(AuditLog.timestamp.desc()).limit(100))
    ).scalars().all()
    return [
        {
            "id": r.id,
            "entity_type": r.entity_type,
            "entity_id": r.entity_id,
            "action": r.action,
            "old_value": _json_text(r.old_value),
            "new_value": _json_text(r.new_value),
            "chain_hash": r.chain_hash,
            "changed_by": r.changed_by,
            "timestamp": r.timestamp.isoformat() if r.timestamp else None,
        }
        for r in rows
    ]


@router.get("/chart")
async def get_chart(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    return await fetch_chart_data(db)


@router.get("/ticker")
async def get_ticker(db: AsyncSession = Depends(get_db)) -> list[dict[str, Any]]:
    s_acc = aliased(Account)
    r_acc = aliased(Account)
    rows = (
        await db.execute(
            select(
                Transaction.amount,
                func.coalesce(s_acc.account_no, "CENTRAL MINT").label("sender"),
                r_acc.account_no.label("receiver"),
                Transaction.created_at,
            )
            .select_from(Transaction)
            .outerjoin(s_acc, Transaction.sender_id == s_acc.id)
            .outerjoin(r_acc, Transaction.receiver_id == r_acc.id)
            .order_by(Transaction.created_at.desc())
            .limit(20)
        )
    ).all()
    return [
        {
            "amount": dec_str(r.amount),
            "sender": r.sender,
            "receiver": r.receiver,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@router.post("/supply")
async def supply_capital(
    payload: SupplyRequest,
    admin: dict = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    return await supply_capital_atomic(db, payload.account_no, payload.amount, str(admin["id"]))


@router.get("/account/{account_no}")
async def get_account_details(
    account_no: str, db: AsyncSession = Depends(get_db)
) -> dict[str, Any]:
    acc = (
        await db.execute(select(Account).where(Account.account_no == account_no))
    ).scalar_one_or_none()
    if acc is None:
        raise HTTPException(status_code=404, detail="Entity not found in ledger")
    return {
        "id": str(acc.id),
        "account_no": acc.account_no,
        "balance": dec_str(acc.balance),
        "status": acc.status,
        "created_at": acc.created_at.isoformat() if acc.created_at else None,
    }


@router.get("/system-status")
async def get_system_status(db: AsyncSession = Depends(get_db)) -> dict[str, bool]:
    return {"lockdown": await is_global_lockdown(db)}


@router.post("/system-lockdown")
async def system_lockdown(
    admin: dict = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    res = await toggle_system_lockdown(db, str(admin["id"]))
    await ws_manager.broadcast_authenticated("DEFCON_ACTIVATED", {"locked": res["lockdown"]})
    return res


@router.get("/fraud-summary")
async def get_fraud_summary(db: AsyncSession = Depends(get_db)) -> list[dict[str, Any]]:
    rows = (
        await db.execute(select(FraudSummary).order_by(FraudSummary.total_volume.desc()))
    ).scalars().all()
    return [
        {
            "sender_id": str(r.sender_id),
            "account_no": r.account_no,
            "tx_count": r.tx_count,
            "total_volume": dec_str(r.total_volume),
            "window_start": r.window_start.isoformat() if r.window_start else None,
            "refreshed_at": r.refreshed_at.isoformat() if r.refreshed_at else None,
        }
        for r in rows
    ]


@router.get("/audit-chain-verify")
async def verify_audit_chain(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    rows = (
        await db.execute(
            text(
                """
                SELECT
                    a.id,
                    a.entity_type,
                    a.action,
                    a.chain_hash AS stored_hash,
                    encode(
                        digest(
                            convert_to(
                                COALESCE(a.entity_id, '') ||
                                COALESCE(a.entity_type, '') ||
                                COALESCE(a.action, '') ||
                                COALESCE(a.old_value::text, '') ||
                                COALESCE(a.new_value::text, '') ||
                                to_char(a.timestamp AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') ||
                                COALESCE(prev.chain_hash, 'GENESIS_BLOCK_FORTRESS_LEDGER'),
                                'UTF8'
                            ),
                            'sha256'
                        ),
                        'hex'
                    ) AS computed_hash
                FROM audit_logs a
                LEFT JOIN LATERAL (
                    SELECT chain_hash FROM audit_logs p
                    WHERE p.id < a.id
                    ORDER BY p.id DESC
                    LIMIT 1
                ) prev ON TRUE
                ORDER BY a.id DESC
                LIMIT 50
                """
            )
        )
    ).mappings().all()

    entries = []
    valid = 0
    tampered = 0
    no_hash = 0
    for r in rows:
        stored = r["stored_hash"]
        computed = r["computed_hash"]
        if stored is None:
            integrity = "NO_HASH"
            no_hash += 1
        elif stored == computed:
            integrity = "VALID"
            valid += 1
        else:
            integrity = "TAMPERED"
            tampered += 1
        entries.append(
            {
                "id": int(r["id"]),
                "entity_type": r["entity_type"],
                "action": r["action"],
                "stored_hash": (stored[:16] + "...") if stored else None,
                "computed_hash": (computed[:16] + "...") if computed else None,
                "integrity": integrity,
            }
        )

    anchor = await verify_audit_tip_anchor(db)
    status = "COMPROMISED" if tampered > 0 or anchor.get("status") == "DRIFT" else ("INTACT" if valid > 0 else "UNINITIALIZED")
    return {
        "anchor": anchor,
        "summary": {
            "total_checked": len(entries),
            "valid": valid,
            "tampered": tampered,
            "no_hash": no_hash,
            "chain_status": status,
        },
        "entries": entries,
    }


@router.get("/explain-fraud")
async def explain_fraud(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    return await fetch_explain_fraud(db)


@router.get("/dbms-concepts")
async def get_dbms_concepts(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    tx_count = int(await db.scalar(select(func.count(Transaction.id))) or 0)
    audit_count = int(await db.scalar(select(func.count(AuditLog.id))) or 0)
    user_count = int(await db.scalar(select(func.count(User.id))) or 0)
    idx_count = int(
        await db.scalar(text("SELECT COUNT(*) FROM pg_indexes WHERE tablename = 'transactions'")) or 0
    )
    return {
        "live_stats": {
            "transactions": tx_count,
            "audit_entries": audit_count,
            "users": user_count,
            "indexes": idx_count,
        }
    }


@router.get("/laundering-rings")
async def get_laundering_rings(db: AsyncSession = Depends(get_db)) -> list[dict[str, Any]]:
    return await fetch_laundering_rings(db)


@router.get("/laundering-rings/{tx_id}")
async def get_laundering_chain_detail(
    tx_id: str,
    path: str | None = None,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await fetch_laundering_chain_detail(db, tx_id, path)


@router.post("/point-in-time")
async def point_in_time_snapshot(
    payload: PointInTimeRequest, db: AsyncSession = Depends(get_db)
) -> dict[str, Any]:
    acc = (
        await db.execute(select(Account).where(Account.account_no == payload.account_no))
    ).scalar_one_or_none()
    if acc is None:
        raise HTTPException(status_code=404, detail="Account not found")

    try:
        target_dt = datetime.fromisoformat(payload.target_time.replace("Z", "+00:00"))
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid target_time")

    current_bal = acc.balance
    logs = (
        await db.execute(
            select(AuditLog)
            .where(
                AuditLog.entity_type == "ACCOUNT",
                AuditLog.entity_id == str(acc.id),
                AuditLog.timestamp > target_dt,
            )
            .order_by(AuditLog.timestamp.desc())
        )
    ).scalars().all()
    for log in logs:
        if log.action == "UPDATE" and isinstance(log.old_value, dict) and isinstance(log.new_value, dict):
            if "balance" in log.old_value and "balance" in log.new_value:
                diff = Decimal(str(log.new_value["balance"])) - Decimal(str(log.old_value["balance"]))
                current_bal -= diff
    return {
        "account_no": payload.account_no,
        "reconstructed_balance": float(current_bal),
        "at_time": payload.target_time,
    }


@router.get("/system-monitor")
async def system_monitor(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    rows = (
        await db.execute(
            text(
                """
                SELECT pid AS "ID", usename AS "USER", state AS "STATE",
                       EXTRACT(EPOCH FROM (NOW() - query_start))::int AS "TIME",
                       'Query' AS "COMMAND", LEFT(query, 100) AS "INFO"
                FROM pg_stat_activity
                WHERE datname = current_database()
                LIMIT 30
                """
            )
        )
    ).mappings().all()
    return {"threads": [dict(r) for r in rows], "active_transactions": []}


@router.post("/isolation-test")
async def isolation_test(payload: IsolationTestRequest) -> dict[str, Any]:
    return await run_isolation_simulation(payload.isolationLevel)


@router.get("/phase3-stats")
async def phase3_stats(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    interceptions = int(await db.scalar(select(func.count(SpatialFraudLog.id))) or 0)
    forex = await db.scalar(select(Account.balance).where(Account.account_no == "CENTRAL_MINT_FX"))
    return {
        "spatial_interceptions": interceptions,
        "forex_profit": dec_str(forex) if forex is not None else 0,
    }


@router.get("/spatial-logs")
async def get_spatial_logs(db: AsyncSession = Depends(get_db)) -> list[dict[str, Any]]:
    rows = (
        await db.execute(
            select(SpatialFraudLog, User.email)
            .join(User, SpatialFraudLog.user_id == User.id)
            .order_by(SpatialFraudLog.created_at.desc())
            .limit(50)
        )
    ).all()
    return [
        {
            "id": sf.id,
            "email": email,
            "calculated_speed_kmh": dec_str(sf.calculated_speed_kmh),
            "prev_loc": f"POINT({sf.previous_lat} {sf.previous_lng})" if sf.previous_lat is not None else None,
            "current_loc": f"POINT({sf.attempted_lat} {sf.attempted_lng})" if sf.attempted_lat is not None else None,
            "created_at": sf.created_at.isoformat() if sf.created_at else None,
        }
        for sf, email in rows
    ]


@router.get("/pending-loans")
async def get_pending_loans(db: AsyncSession = Depends(get_db)) -> list[dict[str, Any]]:
    rows = (
        await db.execute(
            select(Loan, User.email)
            .join(User, Loan.user_id == User.id)
            .where(Loan.status == "PENDING")
            .order_by(Loan.created_at.asc())
        )
    ).all()
    return [
        {
            "id": str(ln.id),
            "amount": dec_str(ln.amount),
            "reason": ln.reason,
            "created_at": ln.created_at.isoformat() if ln.created_at else None,
            "email": email,
        }
        for ln, email in rows
    ]


@router.post("/loan/{loan_id}/{action}")
async def action_loan(
    loan_id: str,
    action: str,
    admin: dict = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    return await action_loan_atomic(db, loan_id, action, str(admin["id"]))


@router.get("/users")
async def get_all_users(db: AsyncSession = Depends(get_db)) -> list[dict[str, Any]]:
    rows = (
        await db.execute(
            select(User, Account)
            .outerjoin(Account, Account.user_id == User.id)
            .order_by(User.created_at.desc())
        )
    ).all()
    return [
        {
            "id": str(u.id),
            "email": u.email,
            "role": u.role,
            "user_created": u.created_at.isoformat() if u.created_at else None,
            "account_id": str(a.id) if a else None,
            "account_no": a.account_no if a else None,
            "balance": dec_str(a.balance) if a else None,
            "status": a.status if a else None,
            "account_created": a.created_at.isoformat() if a and a.created_at else None,
        }
        for u, a in rows
    ]


@router.get("/user/{user_id}")
async def get_user_detail(user_id: str, db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    try:
        uid = uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="User not found")
    user = (await db.execute(select(User).where(User.id == uid))).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    acc = (await db.execute(select(Account).where(Account.user_id == uid).limit(1))).scalar_one_or_none()

    tx_stats: dict[str, Any] = {
        "total_transactions": 0, "total_sent": "0.00", "total_received": "0.00",
        "sent_count": 0, "received_count": 0,
    }
    recent_txs: list[dict[str, Any]] = []
    last_active = None
    audit_entries: list[dict[str, Any]] = []

    if acc is not None:
        sr = (
            await db.execute(
                select(
                    func.count(Transaction.id).label("total"),
                    func.coalesce(func.sum(case((Transaction.sender_id == acc.id, Transaction.amount), else_=0)), 0).label("sent"),
                    func.coalesce(func.sum(case((Transaction.receiver_id == acc.id, Transaction.amount), else_=0)), 0).label("recv"),
                    func.coalesce(func.sum(case((Transaction.sender_id == acc.id, 1), else_=0)), 0).label("sent_c"),
                    func.coalesce(func.sum(case((Transaction.receiver_id == acc.id, 1), else_=0)), 0).label("recv_c"),
                ).where(or_(Transaction.sender_id == acc.id, Transaction.receiver_id == acc.id))
            )
        ).one()
        tx_stats = {
            "total_transactions": int(sr.total or 0),
            "total_sent": dec_str(sr.sent),
            "total_received": dec_str(sr.recv),
            "sent_count": int(sr.sent_c or 0),
            "received_count": int(sr.recv_c or 0),
        }
        s_acc, r_acc = aliased(Account), aliased(Account)
        recent = (
            await db.execute(
                select(
                    Transaction.id, Transaction.amount, Transaction.type, Transaction.created_at,
                    s_acc.account_no.label("sender_account"), r_acc.account_no.label("receiver_account"),
                )
                .select_from(Transaction)
                .outerjoin(s_acc, Transaction.sender_id == s_acc.id)
                .outerjoin(r_acc, Transaction.receiver_id == r_acc.id)
                .where(or_(Transaction.sender_id == acc.id, Transaction.receiver_id == acc.id))
                .order_by(Transaction.created_at.desc())
                .limit(20)
            )
        ).all()
        recent_txs = [
            {
                "id": str(r.id), "amount": dec_str(r.amount), "type": r.type,
                "created_at": r.created_at.isoformat() if r.created_at else None,
                "sender_account": r.sender_account, "receiver_account": r.receiver_account,
            }
            for r in recent
        ]
        last_dt = await db.scalar(
            select(Transaction.created_at)
            .where(or_(Transaction.sender_id == acc.id, Transaction.receiver_id == acc.id))
            .order_by(Transaction.created_at.desc())
            .limit(1)
        )
        last_active = last_dt.isoformat() if last_dt else None
        audits = (
            await db.execute(
                select(AuditLog)
                .where(AuditLog.entity_id == str(acc.id))
                .order_by(AuditLog.timestamp.desc())
                .limit(15)
            )
        ).scalars().all()
        audit_entries = [
            {
                "id": a.id, "action": a.action, "old_value": _json_text(a.old_value),
                "new_value": _json_text(a.new_value), "timestamp": a.timestamp.isoformat() if a.timestamp else None,
            }
            for a in audits
        ]

    return {
        "user": {"id": str(user.id), "email": user.email, "role": user.role, "created_at": user.created_at.isoformat() if user.created_at else None},
        "account": (
            {"id": str(acc.id), "account_no": acc.account_no, "balance": dec_str(acc.balance), "status": acc.status, "created_at": acc.created_at.isoformat() if acc.created_at else None}
            if acc else None
        ),
        "stats": tx_stats,
        "recent_transactions": recent_txs,
        "last_active": last_active,
        "audit_entries": audit_entries,
    }


@router.delete("/user/{user_id}")
async def delete_user(
    user_id: str,
    admin: dict = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    return await delete_user_atomic(db, user_id, str(admin["id"]))


@router.patch("/user/{user_id}/reset-password")
async def reset_user_password(
    user_id: str,
    payload: ResetPasswordRequest,
    admin: dict = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    return await reset_user_password_atomic(db, user_id, payload.new_password, str(admin["id"]))


@router.get("/window-analytics")
async def get_window_analytics(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    return await fetch_window_analytics(db)


@router.get("/backup")
async def get_backup(db: AsyncSession = Depends(get_db)) -> Response:
    dump = await build_sql_backup_dump(db)
    filename = f"fortress_ledger_backup_{datetime.now(timezone.utc).date().isoformat()}.sql"
    return Response(
        content=dump,
        media_type="application/sql",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/backup/info")
async def get_backup_info(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    return await fetch_backup_info(db)
