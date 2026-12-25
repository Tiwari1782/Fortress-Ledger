"""Step 2.4 banking API contract tests on PostgreSQL (TEST_DATABASE_URL only; Node retired)."""

import asyncio
import uuid
from decimal import Decimal

import httpx
from sqlalchemy import delete, or_, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.database import build_async_engine, get_db
from app.core.rate_limit import limiter
from app.main import create_app
from app.models.core import Account, MonthlyStatement, ScheduledTransfer, Transaction, User
from tests.test_step2_3_live import require_separate_test_db_url


async def _run_banking_contract() -> None:
    test_db_url = require_separate_test_db_url()
    engine = build_async_engine(test_db_url)
    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)

    async def override_get_db():
        async with session_factory() as session:
            yield session

    limiter.reset()
    app = create_app()
    app.dependency_overrides[get_db] = override_get_db

    suffix = uuid.uuid4().hex[:8]
    e1 = f"contract24-1-{suffix}@example.com"
    e2 = f"contract24-2-{suffix}@example.com"
    pw = "StrongPassword1!"

    try:
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://fastapi-test"
        ) as pc:
            for email in (e1, e2):
                assert (await pc.post("/api/auth/register", json={"email": email, "password": pw})).status_code == 201

            assert (await pc.post("/api/auth/login", json={"email": e2, "password": pw})).status_code == 200
            p_a2 = (await pc.get("/api/banking/balance")).json()["account_no"]
            assert (await pc.post("/api/auth/login", json={"email": e1, "password": pw})).status_code == 200

            # 1. /balance keys & initial balance
            bal = await pc.get("/api/banking/balance")
            assert bal.status_code == 200
            assert {"account_no", "balance", "status"}.issubset(set(bal.json().keys()))
            assert Decimal(bal.json()["balance"]) == Decimal("1000.00")

            # 2. /transfer keys & status
            tr = await pc.post("/api/banking/transfer", json={"receiver_account_no": p_a2, "amount": 100})
            assert tr.status_code == 200
            assert set(tr.json().keys()) == {"message", "transaction_id"}

            # 3. /history keys & pagination shape
            hi = await pc.get("/api/banking/history?page=1&limit=10&type=all")
            assert hi.status_code == 200
            assert set(hi.json().keys()) == {"transactions", "pagination"}
            assert {"page", "limit", "total", "totalPages", "hasNext", "hasPrev"}.issubset(
                set(hi.json()["pagination"].keys())
            )

            # 4. /transaction/{id} keys & status
            tx = await pc.get(f"/api/banking/transaction/{tr.json()['transaction_id']}")
            assert tx.status_code == 200
            assert {"id", "amount", "type"}.issubset(set(tx.json().keys()))

            # 5. /profile keys & stats shape
            pr = await pc.get("/api/banking/profile")
            assert pr.status_code == 200
            assert {"email", "role", "account_no", "stats"}.issubset(set(pr.json().keys()))
            assert {"total_sent", "total_received"}.issubset(set(pr.json()["stats"].keys()))

            # 6. /analytics keys & shape
            an = await pc.get("/api/banking/analytics")
            assert an.status_code == 200
            assert isinstance(an.json(), list) and len(an.json()) >= 1
            assert {"amount", "type", "largest_tx_rank", "total_by_type", "avg_by_type"}.issubset(
                set(an.json()[0].keys())
            )

            # 7. /batch-transfer keys & message
            bt = await pc.post("/api/banking/batch-transfer", json={"batch": [{"receiver_account_no": p_a2, "amount": 25}]})
            assert bt.status_code == 200
            assert {"message", "results"}.issubset(set(bt.json().keys()))

            # 8. /scheduled POST & GET keys
            assert (await pc.post("/api/banking/scheduled", json={"receiver_account_no": p_a2, "amount": 10, "interval_days": 30})).status_code == 200
            sc = await pc.get("/api/banking/scheduled")
            assert sc.status_code == 200
            assert isinstance(sc.json(), list) and len(sc.json()) >= 1
            assert {"id", "receiver_account", "amount", "interval_days", "status"}.issubset(set(sc.json()[0].keys()))
    finally:
        async with session_factory() as session:
            uids = (await session.execute(select(User.id).where(User.email.in_([e1, e2])))).scalars().all()
            if uids:
                aids = (await session.execute(select(Account.id).where(Account.user_id.in_(uids)))).scalars().all()
                if aids:
                    await session.execute(delete(MonthlyStatement).where(MonthlyStatement.account_id.in_(aids)))
                    await session.execute(delete(ScheduledTransfer).where(ScheduledTransfer.sender_id.in_(aids)))
                    await session.execute(delete(Transaction).where(or_(Transaction.sender_id.in_(aids), Transaction.receiver_id.in_(aids))))
                    await session.execute(delete(Account).where(Account.id.in_(aids)))
                await session.execute(delete(User).where(User.id.in_(uids)))
                await session.commit()
        await engine.dispose()


def test_step2_4_live_banking_contract_postgres():
    asyncio.run(_run_banking_contract())
