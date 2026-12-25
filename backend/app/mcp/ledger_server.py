"""FastMCP server 1: Read-only ledger queries (static parameterized SQL, PII-masked)."""

import uuid
from decimal import Decimal
from typing import Any

from fastmcp import FastMCP
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import get_settings
from app.core.database import build_async_engine
from app.mcp.guards import require_admin_role
from app.services.ai_stub_service import mask_account_no, mask_email

ledger_mcp = FastMCP("ledgersentinel-ledger")


def _db_url() -> str:
    s = get_settings()
    return s.readonly_database_url or s.database_url


_ENGINE_CACHE: dict[str, Any] = {}


def _get_sessionmaker() -> async_sessionmaker[AsyncSession]:
    url = _db_url()
    sm = _ENGINE_CACHE.get(url)
    if sm is None:
        engine = build_async_engine(url)
        sm = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
        _ENGINE_CACHE[url] = sm
    return sm


async def _run_readonly(query_fn):
    sm = _get_sessionmaker()
    async with sm() as db:
        # Force PostgreSQL read-only transaction even when using fallback URL.
        await db.execute(text("SET TRANSACTION READ ONLY"))
        return await query_fn(db)


@ledger_mcp.tool()
async def get_account_summary(account_id: str) -> dict[str, Any]:
    """Return masked summary counts for one account (read-only, static SQL)."""
    require_admin_role()
    aid = uuid.UUID(account_id)

    async def _query(db: AsyncSession) -> dict[str, Any]:
        acct = (
            await db.execute(
                text(
                    """
                    SELECT a.id, a.user_id, a.account_no, a.balance, a.status, u.email
                    FROM accounts a
                    JOIN users u ON u.id = a.user_id
                    WHERE a.id = :aid
                    """
                ),
                {"aid": aid},
            )
        ).mappings().first()
        if acct is None:
            return {"found": False}

        tx_stats = (
            await db.execute(
                text(
                    """
                    SELECT COUNT(*) AS tx_count,
                           COALESCE(SUM(CASE WHEN sender_id = :aid THEN amount ELSE 0 END), 0) AS total_out,
                           COALESCE(SUM(CASE WHEN receiver_id = :aid THEN amount ELSE 0 END), 0) AS total_in,
                           COUNT(*) FILTER (WHERE sender_id = :aid AND amount >= 9000 AND amount < 10000) AS near_10k_out,
                           COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '1 hour' AND sender_id = :aid) AS last_hour_out
                    FROM transactions
                    WHERE sender_id = :aid OR receiver_id = :aid
                    """
                ),
                {"aid": aid},
            )
        ).mappings().one()

        fs_hits = int(
            await db.scalar(
                text("SELECT COUNT(*) FROM fraud_summary WHERE sender_id = :aid"),
                {"aid": aid},
            )
            or 0
        )
        sp_hits = int(
            await db.scalar(
                text("SELECT COUNT(*) FROM spatial_fraud_logs WHERE user_id = :uid"),
                {"uid": acct["user_id"]},
            )
            or 0
        )

        return {
            "found": True,
            "account_masked": mask_account_no(acct["account_no"]),
            "email_masked": mask_email(acct["email"]),
            "status": acct["status"],
            "balance": str(Decimal(str(acct["balance"])).quantize(Decimal("0.01"))),
            "tx_count": int(tx_stats["tx_count"] or 0),
            "total_out": str(Decimal(str(tx_stats["total_out"])).quantize(Decimal("0.01"))),
            "total_in": str(Decimal(str(tx_stats["total_in"])).quantize(Decimal("0.01"))),
            "near_10k_out": int(tx_stats["near_10k_out"] or 0),
            "last_hour_out": int(tx_stats["last_hour_out"] or 0),
            "fraud_summary_hits": fs_hits,
            "spatial_log_hits": sp_hits,
        }

    return await _run_readonly(_query)


@ledger_mcp.tool()
async def get_recent_transactions(account_id: str, limit: int = 12) -> list[dict[str, Any]]:
    """Return masked recent transactions for an account (read-only, static SQL)."""
    require_admin_role()
    aid = uuid.UUID(account_id)
    safe_limit = max(1, min(int(limit), 25))

    async def _query(db: AsyncSession) -> list[dict[str, Any]]:
        rows = (
            await db.execute(
                text(
                    """
                    SELECT t.id, t.amount, t.type, t.category, t.created_at,
                           sa.account_no AS sender_no, ra.account_no AS receiver_no,
                           (t.sender_id = :aid) AS is_outbound
                    FROM transactions t
                    LEFT JOIN accounts sa ON sa.id = t.sender_id
                    LEFT JOIN accounts ra ON ra.id = t.receiver_id
                    WHERE t.sender_id = :aid OR t.receiver_id = :aid
                    ORDER BY t.created_at DESC
                    LIMIT :lim
                    """
                ),
                {"aid": aid, "lim": safe_limit},
            )
        ).mappings().all()
        return [
            {
                "tx_ref": str(r["id"])[:8],
                "direction": "OUT" if r["is_outbound"] else "IN",
                "counterparty_masked": mask_account_no(
                    (r["receiver_no"] if r["is_outbound"] else r["sender_no"]) or "SYSTEM"
                ),
                "amount": str(Decimal(str(r["amount"])).quantize(Decimal("0.01"))),
                "type": r["type"],
                "category": r["category"] or "General",
                "created_at": r["created_at"].isoformat() if r["created_at"] else None,
            }
            for r in rows
        ]

    return await _run_readonly(_query)


@ledger_mcp.tool()
async def check_laundering_loops(
    account_id: str,
    window_hours: int = 72,
    tolerance_pct: float = 0.25,
) -> dict[str, Any]:
    """Detect closed, forward-in-time, similar-amount transfer loops for this account.

    - Only counts loops that START at and RETURN to `account_id` (depth >= 2).
    - Every hop must occur forward in time within `window_hours` of hop 1.
    - Every hop amount must stay within `tolerance_pct` of hop 1 and be >= $500.
    - Open chains that do not return to this account are reported separately as
      `open_chains_count` and are NOT laundering loops.
    """
    require_admin_role()
    aid = uuid.UUID(account_id)
    safe_hours = max(1, min(int(window_hours), 168))
    safe_tol = max(0.05, min(float(tolerance_pct), 0.50))

    async def _query(db: AsyncSession) -> dict[str, Any]:
        acct_no_map: dict[Any, str] = {}
        loop_rows = (
            await db.execute(
                text(
                    """
                    WITH RECURSIVE trail AS (
                        SELECT t.sender_id,
                               t.receiver_id,
                               1 AS depth,
                               ARRAY[t.sender_id, t.receiver_id] AS visited,
                               t.created_at AS first_ts,
                               t.created_at AS last_ts,
                               t.amount AS first_amount,
                               t.amount AS min_amount,
                               t.amount AS max_amount
                        FROM transactions t
                        WHERE t.sender_id = :aid
                          AND t.receiver_id IS NOT NULL
                          AND t.receiver_id <> :aid
                          AND t.amount >= 500
                          AND t.created_at >= NOW() - INTERVAL '30 days'
                        UNION ALL
                        SELECT t.sender_id,
                               t.receiver_id,
                               tr.depth + 1,
                               tr.visited || t.receiver_id,
                               tr.first_ts,
                               t.created_at AS last_ts,
                               tr.first_amount,
                               LEAST(tr.min_amount, t.amount) AS min_amount,
                               GREATEST(tr.max_amount, t.amount) AS max_amount
                        FROM transactions t
                        JOIN trail tr ON t.sender_id = tr.receiver_id
                        WHERE tr.depth < 4
                          AND t.receiver_id IS NOT NULL
                          AND t.amount >= 500
                          AND t.created_at >= tr.last_ts
                          AND t.created_at <= tr.first_ts + make_interval(hours => :win_h)
                          AND ABS(t.amount - tr.first_amount) <= (tr.first_amount * :tol)
                          AND (t.receiver_id = :aid OR NOT (t.receiver_id = ANY(tr.visited)))
                    )
                    SELECT depth,
                           visited,
                           min_amount,
                           max_amount,
                           EXTRACT(EPOCH FROM (last_ts - first_ts)) / 60.0 AS elapsed_minutes
                    FROM trail
                    WHERE receiver_id = :aid
                      AND depth >= 2
                    ORDER BY elapsed_minutes ASC, depth ASC
                    LIMIT 10
                    """
                ),
                {"aid": aid, "win_h": safe_hours, "tol": safe_tol},
            )
        ).mappings().all()

        open_chains = int(
            await db.scalar(
                text(
                    """
                    SELECT COUNT(*)
                    FROM transactions
                    WHERE sender_id = :aid
                      AND receiver_id IS NOT NULL
                      AND receiver_id <> :aid
                      AND created_at >= NOW() - INTERVAL '30 days'
                    """
                ),
                {"aid": aid},
            )
            or 0
        )

        # Mask account numbers for any detected suspicious loops (for UI diagram).
        all_ids = {uid for r in loop_rows[:3] for uid in (r["visited"] or [])}
        if all_ids:
            acc_rows = (
                await db.execute(
                    text("SELECT id, account_no FROM accounts WHERE id = ANY(:ids)"),
                    {"ids": list(all_ids)},
                )
            ).all()
            acct_no_map = {r.id: mask_account_no(r.account_no) for r in acc_rows}

        sample_loops = [
            {
                "depth": int(r["depth"]),
                "min_amount": str(Decimal(str(r["min_amount"])).quantize(Decimal("0.01"))),
                "max_amount": str(Decimal(str(r["max_amount"])).quantize(Decimal("0.01"))),
                "elapsed_minutes": round(float(r["elapsed_minutes"] or 0.0), 1),
                "path_masked": [acct_no_map.get(uid, "FL******????") for uid in (r["visited"] or [])],
            }
            for r in loop_rows[:3]
        ]

        return {
            "suspicious_loops_found": len(loop_rows),
            "closed_loop_detected": len(loop_rows) > 0,
            "open_chains_count": open_chains,
            "window_hours": safe_hours,
            "amount_tolerance_pct": int(round(safe_tol * 100)),
            "max_depth": max((int(r["depth"]) for r in loop_rows), default=0),
            "sample_loops": sample_loops,
        }

    return await _run_readonly(_query)


if __name__ == "__main__":
    ledger_mcp.run()
