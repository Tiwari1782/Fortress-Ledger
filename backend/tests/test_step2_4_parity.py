"""Step 2.4 live HTTP parity: FastAPI (Neon TEST branch) vs. Node.js (MySQL test DB)."""

import asyncio
import os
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

NODE_URL = os.getenv("NODE_PARITY_URL", "http://127.0.0.1:5001").rstrip("/")


async def _run_banking_parity() -> None:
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
    e1 = f"par24-1-{suffix}@example.com"
    e2 = f"par24-2-{suffix}@example.com"
    pw = "StrongPassword1!"

    try:
        async with httpx.AsyncClient(base_url=NODE_URL, timeout=10.0) as nc:
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app), base_url="http://fastapi-test"
            ) as pc:
                # Register + login both users on both stacks
                for email in (e1, e2):
                    assert (await nc.post("/api/auth/register", json={"email": email, "password": pw})).status_code == 201
                    assert (await pc.post("/api/auth/register", json={"email": email, "password": pw})).status_code == 201

                assert (await nc.post("/api/auth/login", json={"email": e2, "password": pw})).status_code == 200
                n_a2 = (await nc.get("/api/banking/balance")).json()["account_no"]
                assert (await nc.post("/api/auth/login", json={"email": e1, "password": pw})).status_code == 200

                assert (await pc.post("/api/auth/login", json={"email": e2, "password": pw})).status_code == 200
                p_a2 = (await pc.get("/api/banking/balance")).json()["account_no"]
                assert (await pc.post("/api/auth/login", json={"email": e1, "password": pw})).status_code == 200

                # 1. /balance keys & initial balance
                n_bal = await nc.get("/api/banking/balance")
                p_bal = await pc.get("/api/banking/balance")
                assert n_bal.status_code == p_bal.status_code == 200
                assert set(n_bal.json().keys()) == set(p_bal.json().keys())
                assert Decimal(n_bal.json()["balance"]) == Decimal(p_bal.json()["balance"]) == Decimal("1000.00")

                # 2. /transfer keys & status
                n_tr = await nc.post("/api/banking/transfer", json={"receiver_account_no": n_a2, "amount": 100})
                p_tr = await pc.post("/api/banking/transfer", json={"receiver_account_no": p_a2, "amount": 100})
                assert n_tr.status_code == p_tr.status_code == 200
                assert set(n_tr.json().keys()) == set(p_tr.json().keys()) == {"message", "transaction_id"}

                # 3. /history keys & pagination shape
                n_hi = await nc.get("/api/banking/history?page=1&limit=10&type=all")
                p_hi = await pc.get("/api/banking/history?page=1&limit=10&type=all")
                assert n_hi.status_code == p_hi.status_code == 200
                assert set(n_hi.json().keys()) == set(p_hi.json().keys()) == {"transactions", "pagination"}
                assert set(n_hi.json()["pagination"].keys()) == set(p_hi.json()["pagination"].keys())

                # 4. /transaction/{id} keys & status
                n_tx = await nc.get(f"/api/banking/transaction/{n_tr.json()['transaction_id']}")
                p_tx = await pc.get(f"/api/banking/transaction/{p_tr.json()['transaction_id']}")
                assert n_tx.status_code == p_tx.status_code == 200
                assert set(n_tx.json().keys()) == set(p_tx.json().keys())

                # 5. /profile keys & stats shape
                n_pr = await nc.get("/api/banking/profile")
                p_pr = await pc.get("/api/banking/profile")
                assert n_pr.status_code == p_pr.status_code == 200
                assert set(n_pr.json().keys()) == set(p_pr.json().keys())
                assert set(n_pr.json()["stats"].keys()) == set(p_pr.json()["stats"].keys())

                # 6. /analytics keys & shape
                n_an = await nc.get("/api/banking/analytics")
                p_an = await pc.get("/api/banking/analytics")
                assert n_an.status_code == p_an.status_code == 200
                assert set(n_an.json()[0].keys()) == set(p_an.json()[0].keys())

                # 7. /batch-transfer keys & message
                n_bt = await nc.post("/api/banking/batch-transfer", json={"batch": [{"receiver_account_no": n_a2, "amount": 25}]})
                p_bt = await pc.post("/api/banking/batch-transfer", json={"batch": [{"receiver_account_no": p_a2, "amount": 25}]})
                assert n_bt.status_code == p_bt.status_code == 200
                assert set(n_bt.json().keys()) == set(p_bt.json().keys())
                assert n_bt.json()["message"] == p_bt.json()["message"]

                # 8. /scheduled POST & GET keys
                assert (await nc.post("/api/banking/scheduled", json={"receiver_account_no": n_a2, "amount": 10, "interval_days": 30})).status_code == 200
                assert (await pc.post("/api/banking/scheduled", json={"receiver_account_no": p_a2, "amount": 10, "interval_days": 30})).status_code == 200
                n_sc = await nc.get("/api/banking/scheduled")
                p_sc = await pc.get("/api/banking/scheduled")
                assert n_sc.status_code == p_sc.status_code == 200
                assert set(n_sc.json()[0].keys()) == set(p_sc.json()[0].keys())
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


def test_step2_4_live_banking_parity_against_node():
    asyncio.run(_run_banking_parity())
