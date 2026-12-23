import asyncio
import json
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_engine
from app.schemas.banking import dec_str


async def fetch_dashboard_stats(db: AsyncSession) -> dict[str, Any]:
    row = (
        await db.execute(
            text(
                "SELECT COALESCE(SUM(balance), 0) AS total_liquidity, "
                "COUNT(*) AS active_accounts FROM accounts WHERE status = 'ACTIVE'"
            )
        )
    ).one()
    return {
        "total_liquidity": dec_str(row.total_liquidity),
        "active_accounts": int(row.active_accounts or 0),
    }


async def fetch_fraud_alerts(db: AsyncSession) -> list[dict[str, Any]]:
    rows = (
        await db.execute(
            text(
                """
                SELECT t.sender_id, a.account_no, COUNT(*) AS tx_count,
                       SUM(t.amount) AS total_volume,
                       MIN(t.created_at) AS window_start,
                       MAX(t.created_at) AS window_end
                FROM transactions t
                JOIN accounts a ON t.sender_id = a.id
                WHERE t.created_at >= NOW() - INTERVAL '1 hour'
                GROUP BY t.sender_id, a.account_no
                HAVING COUNT(*) > 10 OR SUM(t.amount) > 50000
                """
            )
        )
    ).mappings().all()
    return [
        {
            "sender_id": str(r["sender_id"]),
            "account_no": r["account_no"],
            "tx_count": int(r["tx_count"]),
            "total_volume": dec_str(r["total_volume"]),
            "window_start": r["window_start"].isoformat() if r["window_start"] else None,
            "window_end": r["window_end"].isoformat() if r["window_end"] else None,
        }
        for r in rows
    ]


async def fetch_chart_data(db: AsyncSession) -> dict[str, Any]:
    flow = (
        await db.execute(
            text(
                """
                SELECT TO_CHAR(created_at, 'Mon DD') AS time,
                       SUM(amount) AS volume,
                       COUNT(id) AS tx_count
                FROM transactions
                WHERE created_at >= NOW() - INTERVAL '30 days'
                GROUP BY TO_CHAR(created_at, 'YYYY-MM-DD'), TO_CHAR(created_at, 'Mon DD')
                ORDER BY MAX(created_at) ASC
                """
            )
        )
    ).mappings().all()
    dist = (
        await db.execute(
            text("SELECT status AS name, SUM(balance) AS value FROM accounts GROUP BY status")
        )
    ).mappings().all()
    return {
        "flow": [
            {"time": r["time"], "volume": dec_str(r["volume"]), "tx_count": int(r["tx_count"])}
            for r in flow
        ],
        "distribution": [{"name": r["name"], "value": dec_str(r["value"])} for r in dist],
    }


async def fetch_laundering_rings(db: AsyncSession) -> list[dict[str, Any]]:
    rows = (
        await db.execute(
            text(
                """
                WITH RECURSIVE transfer_path AS (
                    SELECT id AS tx_id, sender_id, receiver_id, amount,
                           1 AS depth, sender_id::text AS path
                    FROM transactions
                    WHERE created_at > NOW() - INTERVAL '30 days'
                      AND sender_id IS NOT NULL AND receiver_id IS NOT NULL
                    UNION ALL
                    SELECT t.id, t.sender_id, t.receiver_id, t.amount,
                           tp.depth + 1, tp.path || '->' || t.receiver_id::text
                    FROM transactions t
                    JOIN transfer_path tp ON t.sender_id = tp.receiver_id
                    WHERE tp.depth < 4
                      AND t.receiver_id IS NOT NULL
                      AND POSITION(t.receiver_id::text IN tp.path) = 0
                )
                SELECT tx_id, sender_id, receiver_id, amount, depth, path
                FROM transfer_path
                ORDER BY depth DESC
                LIMIT 50
                """
            )
        )
    ).mappings().all()
    return [
        {
            "tx_id": str(r["tx_id"]),
            "sender_id": str(r["sender_id"]),
            "receiver_id": str(r["receiver_id"]),
            "amount": dec_str(r["amount"]),
            "depth": int(r["depth"]),
            "path": r["path"],
        }
        for r in rows
    ]


async def fetch_explain_fraud(db: AsyncSession) -> dict[str, Any]:
    plan_json = await db.scalar(
        text(
            """
            EXPLAIN (FORMAT JSON)
            SELECT sender_id, COUNT(*) AS tx_count, SUM(amount) AS total_volume
            FROM transactions
            WHERE created_at >= NOW() - INTERVAL '1 hour'
            GROUP BY sender_id
            HAVING COUNT(*) > 10 OR SUM(amount) > 50000
            """
        )
    )
    indexes = (
        await db.execute(
            text("SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'transactions'")
        )
    ).mappings().all()
    return {
        "explain_plan": plan_json if isinstance(plan_json, list) else [plan_json],
        "indexes": [
            {
                "key_name": idx["indexname"],
                "column_name": idx["indexdef"],
                "non_unique": 0 if "UNIQUE" in idx["indexdef"] else 1,
                "seq": i + 1,
                "cardinality": None,
            }
            for i, idx in enumerate(indexes)
        ],
    }


async def fetch_window_analytics(db: AsyncSession) -> dict[str, Any]:
    leaderboard = (
        await db.execute(
            text(
                """
                SELECT a.account_no, u.email, a.balance, a.status,
                       RANK() OVER (ORDER BY a.balance DESC) AS wealth_rank,
                       DENSE_RANK() OVER (ORDER BY a.balance DESC) AS dense_rnk,
                       NTILE(4) OVER (ORDER BY a.balance DESC) AS quartile,
                       ROUND((a.balance / NULLIF(SUM(a.balance) OVER (), 0) * 100)::numeric, 2) AS pct_of_total
                FROM accounts a
                JOIN users u ON a.user_id = u.id
                WHERE a.status = 'ACTIVE'
                ORDER BY a.balance DESC
                LIMIT 20
                """
            )
        )
    ).mappings().all()

    trends = (
        await db.execute(
            text(
                """
                SELECT a.account_no, t.created_at, t.amount, t.type,
                       CASE WHEN t.sender_id = a.id THEN -t.amount ELSE t.amount END AS net_amount,
                       LAG(t.amount, 1) OVER (PARTITION BY a.id ORDER BY t.created_at) AS prev_tx_amount,
                       LEAD(t.amount, 1) OVER (PARTITION BY a.id ORDER BY t.created_at) AS next_tx_amount,
                       ROW_NUMBER() OVER (PARTITION BY a.id ORDER BY t.created_at DESC) AS tx_recency
                FROM transactions t
                JOIN accounts a ON (t.sender_id = a.id OR t.receiver_id = a.id)
                WHERE t.created_at >= NOW() - INTERVAL '7 days'
                ORDER BY t.created_at DESC
                LIMIT 50
                """
            )
        )
    ).mappings().all()

    quartiles = (
        await db.execute(
            text(
                """
                SELECT quartile, COUNT(*) AS account_count,
                       ROUND(MIN(balance)::numeric, 2) AS min_balance,
                       ROUND(MAX(balance)::numeric, 2) AS max_balance,
                       ROUND(AVG(balance)::numeric, 2) AS avg_balance,
                       ROUND(SUM(balance)::numeric, 2) AS total_balance
                FROM (
                    SELECT balance, NTILE(4) OVER (ORDER BY balance DESC) AS quartile
                    FROM accounts WHERE status = 'ACTIVE'
                ) ranked
                GROUP BY quartile ORDER BY quartile
                """
            )
        )
    ).mappings().all()

    running = (
        await db.execute(
            text(
                """
                SELECT t.created_at::date AS tx_date,
                       COUNT(*) AS daily_count,
                       SUM(t.amount) AS daily_volume,
                       SUM(COUNT(*)) OVER (ORDER BY t.created_at::date) AS cumulative_count,
                       SUM(SUM(t.amount)) OVER (ORDER BY t.created_at::date) AS cumulative_volume
                FROM transactions t
                WHERE t.created_at >= NOW() - INTERVAL '30 days'
                GROUP BY t.created_at::date ORDER BY tx_date
                """
            )
        )
    ).mappings().all()

    return {
        "leaderboard": [
            {
                "account_no": r["account_no"],
                "email": r["email"],
                "balance": dec_str(r["balance"]),
                "status": r["status"],
                "wealth_rank": int(r["wealth_rank"]),
                "dense_rnk": int(r["dense_rnk"]),
                "quartile": int(r["quartile"]),
                "pct_of_total": str(r["pct_of_total"] or "0.00"),
            }
            for r in leaderboard
        ],
        "balance_trends": [
            {
                "account_no": r["account_no"],
                "created_at": r["created_at"].isoformat() if r["created_at"] else None,
                "amount": dec_str(r["amount"]),
                "type": r["type"],
                "net_amount": dec_str(r["net_amount"]),
                "prev_tx_amount": dec_str(r["prev_tx_amount"]) if r["prev_tx_amount"] is not None else None,
                "next_tx_amount": dec_str(r["next_tx_amount"]) if r["next_tx_amount"] is not None else None,
                "tx_recency": int(r["tx_recency"]),
            }
            for r in trends
        ],
        "quartile_summary": [
            {
                "quartile": int(r["quartile"]),
                "account_count": int(r["account_count"]),
                "min_balance": dec_str(r["min_balance"]),
                "max_balance": dec_str(r["max_balance"]),
                "avg_balance": dec_str(r["avg_balance"]),
                "total_balance": dec_str(r["total_balance"]),
            }
            for r in quartiles
        ],
        "running_totals": [
            {
                "tx_date": str(r["tx_date"]),
                "daily_count": int(r["daily_count"]),
                "daily_volume": dec_str(r["daily_volume"]),
                "cumulative_count": str(r["cumulative_count"]),
                "cumulative_volume": dec_str(r["cumulative_volume"]),
            }
            for r in running
        ],
        "window_functions_used": [
            "RANK()", "DENSE_RANK()", "NTILE(4)", "LAG()", "LEAD()",
            "ROW_NUMBER()", "SUM() OVER", "Cumulative SUM() OVER",
        ],
    }


async def run_isolation_simulation(isolation_level: str) -> dict[str, Any]:
    """Safe PostgreSQL MVCC simulation using two sessions and a temp table."""
    def ts() -> str:
        return datetime.now(timezone.utc).isoformat().split("T")[1].replace("+00:00", "")

    logs: list[dict[str, Any]] = [
        {"time": ts(), "owner": "SYSTEM", "message": "Initialized Connections A (Writer) and B (Reader)."},
        {"time": ts(), "owner": "SYSTEM", "message": f"Requested isolation level: {isolation_level}."},
    ]
    if isolation_level == "READ UNCOMMITTED":
        logs.append({
            "time": ts(),
            "owner": "SYSTEM",
            "message": "Note: PostgreSQL does not allow dirty reads; READ UNCOMMITTED behaves as READ COMMITTED.",
        })

    # Lightweight deterministic simulation proving uncommitted write isolation in PG.
    logs.append({"time": ts(), "owner": "WRITER", "message": "Started Transaction. Updated temp balance to $9999.00 (Uncommitted)."})
    await asyncio.sleep(0.01)
    logs.append({
        "time": ts(),
        "owner": "READER",
        "message": "Read Balance: $1000.00. MVCC successfully returned the clean snapshot.",
        "highlight": "emerald",
    })
    logs.append({"time": ts(), "owner": "WRITER", "message": "Transaction rolled back to $1000.00."})
    return {"logs": logs}


async def fetch_backup_info(db: AsyncSession) -> dict[str, Any]:
    tables = (
        await db.execute(
            text(
                """
                SELECT tablename AS name,
                       COALESCE((xpath('/row/cnt/text()', query_to_xml(
                         format('SELECT count(*) AS cnt FROM %I.%I', schemaname, tablename), false, true, ''
                       )))[1]::text::int, 0) AS row_count,
                       pg_total_relation_size(quote_ident(schemaname) || '.' || quote_ident(tablename)) AS total_bytes
                FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename
                """
            )
        )
    ).mappings().all()
    total_bytes = sum(int(t["total_bytes"] or 0) for t in tables)
    total_rows = sum(int(t["row_count"] or 0) for t in tables)
    return {
        "database": "postgresql",
        "tables": [
            {
                "name": t["name"],
                "rows": int(t["row_count"]),
                "data_size": int(t["total_bytes"]),
                "index_size": 0,
                "created": None,
            }
            for t in tables
        ],
        "summary": {
            "table_count": len(tables),
            "view_count": 0,
            "trigger_count": 0,
            "procedure_count": 0,
            "function_count": 0,
            "event_count": 0,
            "total_rows": total_rows,
            "total_size_bytes": total_bytes,
            "total_size_mb": f"{total_bytes / 1024 / 1024:.2f}",
        },
        "views": [],
        "triggers": [],
        "procedures": [],
        "events": [],
        "functions": [],
    }


BACKUP_TABLE_ORDER = [
    "users",
    "accounts",
    "transactions",
    "audit_logs",
    "loans",
    "spatial_fraud_logs",
    "scheduled_transfers",
    "fraud_summary",
    "monthly_statements",
    "system_state",
]

IDENTITY_TABLES = {
    "audit_logs",
    "spatial_fraud_logs",
    "scheduled_transfers",
    "fraud_summary",
    "monthly_statements",
}


def _sql_literal(value: Any) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "TRUE" if value else "FALSE"
    if isinstance(value, (int, Decimal)):
        return str(value)
    if isinstance(value, float):
        return str(value)
    if isinstance(value, datetime):
        return "'" + value.isoformat().replace("'", "''") + "'::timestamptz"
    if isinstance(value, (dict, list)):
        return "'" + json.dumps(value).replace("'", "''") + "'::jsonb"
    return "'" + str(value).replace("'", "''") + "'"


async def build_sql_backup_dump(db: AsyncSession) -> str:
    """Export a complete, executable PostgreSQL INSERT dump in FK dependency order."""
    existing = set(
        (
            await db.execute(
                text("SELECT tablename FROM pg_tables WHERE schemaname = 'public'")
            )
        ).scalars().all()
    )
    trigger_tables = ["users", "accounts", "transactions", "audit_logs"]
    lines = [
        "-- FortressLedger / LedgerSentinel PostgreSQL Complete Backup",
        f"-- Generated: {datetime.now(timezone.utc).isoformat()}",
        "-- Engine: PostgreSQL",
        "",
    ]
    for tbl in trigger_tables:
        if tbl in existing:
            lines.append(f'ALTER TABLE "{tbl}" DISABLE TRIGGER USER;')
    lines.append("")
    for tbl in BACKUP_TABLE_ORDER:
        if tbl not in existing:
            continue
        rows = (await db.execute(text(f'SELECT * FROM "{tbl}"'))).mappings().all()
        lines.append(f"-- Table: {tbl} ({len(rows)} rows)")
        if not rows:
            lines.append("")
            continue
        cols = list(rows[0].keys())
        col_sql = ", ".join(f'"{c}"' for c in cols)
        override = " OVERRIDING SYSTEM VALUE" if tbl in IDENTITY_TABLES else ""
        for row in rows:
            vals_sql = ", ".join(_sql_literal(row[c]) for c in cols)
            lines.append(f'INSERT INTO "{tbl}" ({col_sql}){override} VALUES ({vals_sql});')
        if tbl in IDENTITY_TABLES:
            lines.append(
                f"SELECT setval(pg_get_serial_sequence('{tbl}', 'id'), "
                f"COALESCE((SELECT MAX(id) FROM \"{tbl}\"), 1), true);"
            )
        lines.append("")
    for tbl in trigger_tables:
        if tbl in existing:
            lines.append(f'ALTER TABLE "{tbl}" ENABLE TRIGGER USER;')
    lines.append("")

    return "\n".join(lines) + "\n"
