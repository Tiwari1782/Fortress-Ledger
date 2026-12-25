"""Non-destructive enrichment script to give charts realistic 4-month traffic & ~28% frozen liquidity.

- Refuses to run when APP_ENV == 'production'.
- Appends balanced synthetic transactions across the last 120 days (with dense last-30-day variation).
- Updates account balances atomically via Decimal so balance reconciliation stays 0 mismatches.
- Marks ~28% of customer accounts (prioritizing flagged accounts) as FROZEN so liquidity donut shows ~25-30% red.
"""

import asyncio
import random
import sys
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from dotenv import dotenv_values
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.database import build_async_engine
from app.models.core import Account, FraudSummary, Transaction

MERCHANTS = [
    ("CloudHost Pro", "Software"),
    ("Metro Grocer", "Groceries"),
    ("City Transit", "Transport"),
    ("Apex Electronics", "Retail"),
    ("Harbor Bistro", "Dining"),
    ("Summit Health", "Healthcare"),
    ("NorthStar Utilities", "Utilities"),
    ("BluePeak Travel", "Travel"),
    ("Vendor Settlement", "Business"),
]


async def enrich_dev() -> None:
    env = dotenv_values(".env")
    if (env.get("APP_ENV") or "development").strip().lower() == "production":
        print("REFUSED: cannot run when APP_ENV=production.", file=sys.stderr)
        sys.exit(1)

    db_url = (env.get("DATABASE_URL") or "").strip()
    if not db_url:
        print("REFUSED: DATABASE_URL is missing in backend/.env.", file=sys.stderr)
        sys.exit(1)

    rng = random.Random(20261224)
    now = datetime.now(timezone.utc).replace(microsecond=0)
    engine = build_async_engine(db_url)
    sm = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)

    try:
        async with sm() as db:
            accounts = (await db.execute(select(Account).order_by(Account.account_no.asc()))).scalars().all()
            if len(accounts) < 10:
                raise RuntimeError("Expected seeded accounts in dev DB first.")

            balances = {a.id: Decimal(str(a.balance)).quantize(Decimal("0.01")) for a in accounts}
            new_txs: list[Transaction] = []

            def add_tx(s_acc: Account, r_acc: Account, amt: Decimal, ts: datetime) -> bool:
                amt = amt.quantize(Decimal("0.01"))
                if balances[s_acc.id] - amt < Decimal("500.00"):
                    return False
                merch, cat = rng.choice(MERCHANTS)
                new_txs.append(
                    Transaction(
                        id=uuid.uuid4(),
                        sender_id=s_acc.id,
                        receiver_id=r_acc.id,
                        amount=amt,
                        type="TRANSFER",
                        description=f"Payment to {merch}",
                        merchant=merch,
                        category=cat,
                        category_source="RULE",
                        created_at=ts,
                    )
                )
                balances[s_acc.id] -= amt
                balances[r_acc.id] += amt
                return True

            # 1. Realistic daily waves across the last 30 days (~300+ tx so every day looks organic & active).
            for day in range(0, 30):
                base_ts = now - timedelta(days=day)
                # Natural wave: 12 to 42 transactions per day
                wave = int(20 + 14 * (0.5 + 0.5 * ((day % 7) / 6)) + rng.randint(-6, 10))
                if day == 0:
                    wave = 28
                for _ in range(max(8, wave)):
                    s_acc, r_acc = rng.sample(accounts, 2)
                    amt = Decimal(str(round(rng.uniform(80, 4800), 2)))
                    ts = base_ts - timedelta(hours=rng.randint(0, 22), minutes=rng.randint(0, 59))
                    add_tx(s_acc, r_acc, amt, ts)

            # 2. Additional spread across months 2–4 (days 31..120, ~320 tx).
            for _ in range(320):
                s_acc, r_acc = rng.sample(accounts, 2)
                amt = Decimal(str(round(rng.uniform(120, 6200), 2)))
                days_ago = rng.randint(31, 120)
                ts = now - timedelta(days=days_ago, hours=rng.randint(0, 23), minutes=rng.randint(0, 59))
                add_tx(s_acc, r_acc, amt, ts)

            # Bulk insert transactions + reconcile balances.
            db.add_all(new_txs)
            for a in accounts:
                a.balance = balances[a.id]

            # 3. Freeze ~28% of liquidity (prioritize flagged accounts from fraud_summary).
            total_liq = sum(balances.values(), Decimal("0.00"))
            target_frozen = total_liq * Decimal("0.28")
            flagged_ids = set(
                (await db.execute(select(FraudSummary.sender_id))).scalars().all()
            )
            ordered = sorted(
                accounts,
                key=lambda a: (0 if a.id in flagged_ids else 1, -balances[a.id]),
            )
            frozen_liq = Decimal("0.00")
            frozen_count = 0
            for a in ordered:
                if frozen_liq >= target_frozen:
                    break
                a.status = "FROZEN"
                frozen_liq += balances[a.id]
                frozen_count += 1

            await db.commit()

            # Reconcile all balances against transactions.
            rows = (
                await db.execute(
                    text(
                        """
                        SELECT a.balance,
                               COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.receiver_id = a.id), 0)
                               - COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.sender_id = a.id), 0)
                        FROM accounts a
                        """
                    )
                )
            ).all()
            mismatches = sum(
                1
                for stored, computed in rows
                if Decimal(str(stored)).quantize(Decimal("0.01"))
                != Decimal(str(computed)).quantize(Decimal("0.01"))
            )
            pct = float((frozen_liq / total_liq) * 100) if total_liq else 0.0
            print(f"INSERTED_TX={len(new_txs)} FROZEN_ACCOUNTS={frozen_count}/{len(accounts)} FROZEN_LIQ_PCT={pct:.1f}% MISMATCHES={mismatches}")
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(enrich_dev())
