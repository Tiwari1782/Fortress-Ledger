"""Live Step 2.4 Banking & Concurrency tests strictly against TEST_DATABASE_URL."""

import asyncio
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import httpx
from sqlalchemy import delete, or_, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.database import build_async_engine, get_db
from app.core.rate_limit import limiter
from app.core.security import AUTH_COOKIE_NAME, create_access_token, hash_password
from app.main import create_app
from app.models.core import (
    Account,
    Loan,
    MonthlyStatement,
    ScheduledTransfer,
    SpatialFraudLog,
    Transaction,
    User,
)
from app.services.statement_service import process_due_scheduled_transfers
from tests.test_step2_3_live import require_separate_test_db_url


async def _run_live_banking() -> None:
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
    u1_id, u2_id, u3_id = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
    a1_id, a2_id, a3_id = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
    a1_no = f"FL91{suffix[:8].upper()}"
    a2_no = f"FL92{suffix[:8].upper()}"
    a3_no = f"FL93{suffix[:8].upper()}"
    # Ensure exact 12-char account_no
    a1_no = f"FL91{uuid.uuid4().int % 100_000_000:08d}"
    a2_no = f"FL92{uuid.uuid4().int % 100_000_000:08d}"
    a3_no = f"FL93{uuid.uuid4().int % 100_000_000:08d}"
    user_ids = [u1_id, u2_id, u3_id]
    acct_ids = [a1_id, a2_id, a3_id]
    pw_hash = hash_password("StrongPassword1!")

    try:
        async with session_factory() as session:
            session.add_all(
                [
                    User(id=u1_id, email=f"step24-1-{suffix}@example.com", password_hash=pw_hash, role="CUSTOMER"),
                    User(id=u2_id, email=f"step24-2-{suffix}@example.com", password_hash=pw_hash, role="CUSTOMER"),
                    User(id=u3_id, email=f"step24-3-{suffix}@example.com", password_hash=pw_hash, role="CUSTOMER"),
                ]
            )
            await session.flush()
            session.add_all(
                [
                    Account(id=a1_id, user_id=u1_id, account_no=a1_no, balance=Decimal("1000.00"), status="ACTIVE"),
                    Account(id=a2_id, user_id=u2_id, account_no=a2_no, balance=Decimal("500.00"), status="ACTIVE"),
                    Account(id=a3_id, user_id=u3_id, account_no=a3_no, balance=Decimal("100.00"), status="ACTIVE"),
                ]
            )
            await session.flush()
            # Initial deposit for a1 so monthly statement opening balance is exact.
            session.add(
                Transaction(
                    id=uuid.uuid4(),
                    sender_id=None,
                    receiver_id=a1_id,
                    amount=Decimal("1000.00"),
                    type="DEPOSIT",
                    created_at=datetime.now(timezone.utc) - timedelta(days=40),
                )
            )
            await session.commit()

        tok1 = create_access_token(str(u1_id), "CUSTOMER")
        tok3 = create_access_token(str(u3_id), "CUSTOMER")
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            client.cookies.set(AUTH_COOKIE_NAME, tok1)

            # 1. Balance & Profile
            res_bal = await client.get("/api/banking/balance")
            assert res_bal.status_code == 200
            assert res_bal.json() == {"account_no": a1_no, "balance": "1000.00", "status": "ACTIVE"}

            res_prof = await client.get("/api/banking/profile")
            assert res_prof.status_code == 200
            assert res_prof.json()["account_no"] == a1_no
            assert res_prof.json()["balance"] == "1000.00"

            # 2. Atomic transfer with location (NYC)
            res_t1 = await client.post(
                "/api/banking/transfer",
                json={"receiver_account_no": a2_no, "amount": 100, "lat": 40.7128, "lng": -74.0060},
            )
            assert res_t1.status_code == 200
            tx1_id = res_t1.json()["transaction_id"]

            # 3. Impossible travel (Tokyo seconds later) -> 400 + logged to spatial_fraud_logs
            res_geo = await client.post(
                "/api/banking/transfer",
                json={"receiver_account_no": a2_no, "amount": 10, "lat": 35.6762, "lng": 139.6503},
            )
            assert res_geo.status_code == 400
            assert "Impossible Travel" in res_geo.json()["error"]
            async with session_factory() as session:
                geo_logs = (
                    await session.execute(select(SpatialFraudLog).where(SpatialFraudLog.user_id == u1_id))
                ).scalars().all()
            assert len(geo_logs) == 1

            # 4. Self-transfer rejected
            res_self = await client.post("/api/banking/transfer", json={"receiver_account_no": a1_no, "amount": 10})
            assert res_self.status_code == 400
            assert "yourself" in res_self.json()["error"]

            # 5. History, analytics, transaction detail, cross-user isolation
            res_hist = await client.get("/api/banking/history?page=1&limit=10&type=sent")
            assert res_hist.status_code == 200
            assert res_hist.json()["pagination"]["total"] == 1

            res_tx_ok = await client.get(f"/api/banking/transaction/{tx1_id}")
            assert res_tx_ok.status_code == 200
            assert res_tx_ok.json()["id"] == tx1_id

            client.cookies.set(AUTH_COOKIE_NAME, tok3)
            res_tx_forbidden = await client.get(f"/api/banking/transaction/{tx1_id}")
            assert res_tx_forbidden.status_code == 404
            client.cookies.set(AUTH_COOKIE_NAME, tok1)

            res_an = await client.get("/api/banking/analytics")
            assert res_an.status_code == 200
            assert len(res_an.json()) == 1

            # 6. Batch transfer (SAVEPOINT partial rollback: 1 valid, 1 invalid receiver)
            res_batch = await client.post(
                "/api/banking/batch-transfer",
                json={
                    "batch": [
                        {"receiver_account_no": a2_no, "amount": 50},
                        {"receiver_account_no": "FL0000000000", "amount": 50},
                    ]
                },
            )
            assert res_batch.status_code == 200
            assert "1/2 successful" in res_batch.json()["message"]

            # 7. Monthly statement matches exact opening/closing balance (no hardcoded +1000)
            now = datetime.now(timezone.utc)
            res_stmt = await client.get(f"/api/banking/statement/{now.year}/{now.month}")
            assert res_stmt.status_code == 200
            rows = res_stmt.json()
            assert rows[0]["tx_id"] == "OPENING"
            assert rows[-1]["tx_id"] == "CLOSING"
            assert Decimal(rows[-1]["running_balance"]) == Decimal("850.00")

            # 8. Loan underwriting: ALWAYS stays PENDING, saves real score + recommendation
            res_loan = await client.post("/api/banking/loan", json={"amount": 500000})
            assert res_loan.status_code == 200
            assert res_loan.json()["status"] == "PENDING"
            assert res_loan.json()["score"] == 500
            async with session_factory() as session:
                loan_row = (
                    await session.execute(select(Loan).where(Loan.user_id == u1_id))
                ).scalar_one()
                assert loan_row.status == "PENDING"
                assert "Score: 500" in (loan_row.reason or "")
                assert "REVIEW / HIGH RISK" in (loan_row.reason or "")

            # 9. Scheduled transfer + CONCURRENT double-worker test (executes ONLY ONCE, advances by DAY)
            res_sc = await client.post(
                "/api/banking/scheduled",
                json={"receiver_account_no": a2_no, "amount": 25, "interval_days": 7},
            )
            assert res_sc.status_code == 200
            async with session_factory() as session:
                sc = (
                    await session.execute(select(ScheduledTransfer).where(ScheduledTransfer.sender_id == a1_id))
                ).scalar_one()
                sc.next_execution = datetime.now(timezone.utc) - timedelta(minutes=1)
                await session.commit()

            async def run_worker_once():
                async with session_factory() as s:
                    return await process_due_scheduled_transfers(s)

            w1, w2 = await asyncio.gather(run_worker_once(), run_worker_once())
            assert w1["processed"] + w2["processed"] == 1, f"Expected exactly 1 execution, got {w1} and {w2}"

            async with session_factory() as session:
                sc = (
                    await session.execute(select(ScheduledTransfer).where(ScheduledTransfer.sender_id == a1_id))
                ).scalar_one()
                delta_days = (sc.next_execution - datetime.now(timezone.utc)).total_seconds() / 86400
                assert delta_days > 6.5

            # 10. Real concurrency test: 6 parallel $250 transfers against $825 balance (max 3 succeed)
            limiter.reset()
            async def fire_one():
                async with session_factory() as _s:
                    pass
                async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
                    c.cookies.set(AUTH_COOKIE_NAME, tok1)
                    return await c.post("/api/banking/transfer", json={"receiver_account_no": a2_no, "amount": 250})

            resps = await asyncio.gather(*(fire_one() for _ in range(6)))
            ok_count = sum(1 for r in resps if r.status_code == 200)
            assert ok_count == 3, f"Expected exactly 3 concurrent transfers to succeed, got {ok_count}"

            async with session_factory() as session:
                b1 = await session.scalar(select(Account.balance).where(Account.id == a1_id))
                b2 = await session.scalar(select(Account.balance).where(Account.id == a2_id))
            assert b1 == Decimal("75.00")
            assert b2 == Decimal("1425.00")
            assert b1 + b2 == Decimal("1500.00")
    finally:
        async with session_factory() as session:
            await session.execute(delete(MonthlyStatement).where(MonthlyStatement.account_id.in_(acct_ids)))
            await session.execute(delete(ScheduledTransfer).where(ScheduledTransfer.sender_id.in_(acct_ids)))
            await session.execute(delete(SpatialFraudLog).where(SpatialFraudLog.user_id.in_(user_ids)))
            await session.execute(delete(Loan).where(Loan.user_id.in_(user_ids)))
            await session.execute(
                delete(Transaction).where(
                    or_(Transaction.sender_id.in_(acct_ids), Transaction.receiver_id.in_(acct_ids))
                )
            )
            await session.execute(delete(Account).where(Account.id.in_(acct_ids)))
            await session.execute(delete(User).where(User.id.in_(user_ids)))
            await session.commit()
        await engine.dispose()


def test_step2_4_live_banking_and_concurrency():
    asyncio.run(_run_live_banking())
