"""Re-runnable synthetic data seeder for Neon PostgreSQL (never touches MySQL).

Usage (from backend/):
  python -m scripts.seed --target test --reset
  python -m scripts.seed --target dev --reset

Safety:
- Refuses to run when APP_ENV == 'production'.
- Requires --reset to delete existing rows; prints current row counts first.
- Reads SEED_ADMIN_PASSWORD and SEED_CUSTOMER_PASSWORD from .env (never prints them).
- Writes fraud labels to ../evals/datasets/seeded_fraud_labels.json (NOT to DB).
"""

import argparse
import asyncio
import json
import sys
from decimal import Decimal
from pathlib import Path
from urllib.parse import urlparse

from dotenv import dotenv_values
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.database import build_async_engine
from app.models.core import (
    Account,
    FraudSummary,
    Loan,
    MonthlyStatement,
    ScheduledTransfer,
    SpatialFraudLog,
    Transaction,
    User,
)
from scripts.seed_data import build_seed_bundle

TABLES_TO_COUNT = [
    "users",
    "accounts",
    "transactions",
    "loans",
    "scheduled_transfers",
    "spatial_fraud_logs",
    "audit_logs",
    "fraud_summary",
    "monthly_statements",
]

LABELS_PATH = Path(__file__).resolve().parents[2] / "evals" / "datasets" / "seeded_fraud_labels.json"


async def _fetch_counts(session: AsyncSession) -> dict[str, int]:
    counts: dict[str, int] = {}
    for table in TABLES_TO_COUNT:
        val = await session.scalar(text(f"SELECT COUNT(*) FROM {table}"))
        counts[table] = int(val or 0)
    return counts


async def _reconcile_balances(session: AsyncSession) -> tuple[int, int]:
    sql = text(
        """
        SELECT a.id, a.balance,
               COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.receiver_id = a.id), 0)
               - COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.sender_id = a.id), 0) AS ledger_balance
        FROM accounts a
        """
    )
    rows = (await session.execute(sql)).all()
    mismatches = 0
    for _aid, stored, computed in rows:
        if Decimal(str(stored)).quantize(Decimal("0.01")) != Decimal(str(computed)).quantize(Decimal("0.01")):
            mismatches += 1
    return len(rows), mismatches


async def run_seed(target: str, reset: bool) -> None:
    env = dotenv_values(".env")
    app_env = (env.get("APP_ENV") or "development").strip().lower()
    if app_env == "production":
        print("REFUSED: seed.py cannot run when APP_ENV=production.", file=sys.stderr)
        sys.exit(1)

    if not reset:
        print("REFUSED: --reset flag is required to clear existing rows and re-seed.", file=sys.stderr)
        sys.exit(1)

    admin_pw = env.get("SEED_ADMIN_PASSWORD") or ""
    cust_pw = env.get("SEED_CUSTOMER_PASSWORD") or ""
    if not admin_pw or not cust_pw:
        print("REFUSED: SEED_ADMIN_PASSWORD and SEED_CUSTOMER_PASSWORD must be set in backend/.env.", file=sys.stderr)
        sys.exit(1)

    main_url = (env.get("DATABASE_URL") or "").strip()
    test_url = (env.get("TEST_DATABASE_URL") or "").strip()
    if target == "test":
        if not test_url:
            print("REFUSED: TEST_DATABASE_URL is not set in backend/.env.", file=sys.stderr)
            sys.exit(1)
        if urlparse(test_url).hostname == urlparse(main_url).hostname:
            print("REFUSED: TEST_DATABASE_URL points to the same host as DATABASE_URL.", file=sys.stderr)
            sys.exit(1)
        db_url = test_url
    else:
        if not main_url:
            print("REFUSED: DATABASE_URL is not set in backend/.env.", file=sys.stderr)
            sys.exit(1)
        db_url = main_url

    bundle = build_seed_bundle(admin_pw, cust_pw)
    engine = build_async_engine(db_url)
    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)

    try:
        async with session_factory() as session:
            before = await _fetch_counts(session)
            print(f"[{target}] Counts BEFORE reset:", before)

            # Clear rows only (tables and Alembic migrations remain intact).
            for table in (
                "monthly_statements",
                "fraud_summary",
                "scheduled_transfers",
                "spatial_fraud_logs",
                "loans",
                "transactions",
                "audit_logs",
                "accounts",
                "users",
            ):
                await session.execute(text(f"DELETE FROM {table}"))

            session.add_all([User(**u) for u in bundle["users"]])
            await session.flush()
            session.add_all([Account(**a) for a in bundle["accounts"]])
            await session.flush()
            session.add_all([Transaction(**t) for t in bundle["transactions"]])
            session.add_all([Loan(**ln) for ln in bundle["loans"]])
            session.add_all([ScheduledTransfer(**st) for st in bundle["scheduled_transfers"]])
            session.add_all([SpatialFraudLog(**sf) for sf in bundle["spatial_fraud_logs"]])
            session.add_all([FraudSummary(**fs) for fs in bundle["fraud_summary"]])
            session.add_all([MonthlyStatement(**ms) for ms in bundle["monthly_statements"]])
            await session.commit()

            after = await _fetch_counts(session)
            checked, mismatches = await _reconcile_balances(session)
            print(f"[{target}] Counts AFTER seed:", after)
            print(f"[{target}] Balance reconciliation: {checked} accounts checked, {mismatches} mismatches")
            if mismatches != 0:
                raise RuntimeError(f"Balance reconciliation failed with {mismatches} mismatches!")

        LABELS_PATH.parent.mkdir(parents=True, exist_ok=True)
        LABELS_PATH.write_text(
            json.dumps(
                {
                    "version": "v1",
                    "description": "Synthetic fraud ground-truth labels for seeded dev/test data (eval-only, NOT in DB).",
                    "case_count": len(bundle["fraud_labels"]),
                    "cases": bundle["fraud_labels"],
                },
                indent=2,
            ),
            encoding="utf-8",
        )
        print(f"[{target}] Saved {len(bundle['fraud_labels'])} fraud labels to {LABELS_PATH.name}")
    finally:
        await engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed synthetic LedgerSentinel data into Neon PostgreSQL.")
    parser.add_argument("--target", choices=["test", "dev"], required=True)
    parser.add_argument("--reset", action="store_true", help="Required flag to clear existing rows before seeding.")
    args = parser.parse_args()
    asyncio.run(run_seed(args.target, args.reset))


if __name__ == "__main__":
    main()
