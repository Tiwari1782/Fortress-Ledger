"""Live Step 2.5 Admin & Concurrency tests strictly against TEST_DATABASE_URL."""

import asyncio
import uuid
from decimal import Decimal

import httpx
from sqlalchemy import delete, or_, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.database import build_async_engine, get_db
from app.core.rate_limit import limiter
from app.core.security import AUTH_COOKIE_NAME, create_access_token, hash_password
from app.main import create_app
from app.models.core import Account, AuditLog, Loan, SystemState, Transaction, User
from tests.test_step2_3_live import require_separate_test_db_url


async def _run_live_admin() -> None:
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
    admin_id, cust_id = uuid.uuid4(), uuid.uuid4()
    acc_id = uuid.uuid4()
    loan_id = uuid.uuid4()
    acc_no = f"FL95{uuid.uuid4().int % 100_000_000:08d}"
    pw_hash = hash_password("StrongPassword1!")
    created_users = [admin_id, cust_id]
    created_audit_entities = [str(acc_id), str(loan_id), str(cust_id), "GLOBAL_NET"]

    try:
        async with session_factory() as session:
            session.add_all(
                [
                    User(id=admin_id, email=f"adm25-{suffix}@example.com", password_hash=pw_hash, role="ADMIN"),
                    User(id=cust_id, email=f"cust25-{suffix}@example.com", password_hash=pw_hash, role="CUSTOMER"),
                ]
            )
            await session.flush()
            session.add(
                Account(id=acc_id, user_id=cust_id, account_no=acc_no, balance=Decimal("1000.00"), status="ACTIVE")
            )
            session.add(
                Loan(
                    id=loan_id,
                    user_id=cust_id,
                    amount=Decimal("500.00"),
                    status="PENDING",
                    reason="Score: 500. Recommendation: REVIEW / HIGH RISK.",
                )
            )
            await session.commit()

        admin_tok = create_access_token(str(admin_id), "ADMIN")
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            client.cookies.set(AUTH_COOKIE_NAME, admin_tok)

            # 1. Read endpoints
            assert (await client.get("/api/admin/dashboard")).status_code == 200
            assert (await client.get("/api/admin/fraud-alerts")).status_code == 200
            assert (await client.get("/api/admin/audit-trail")).status_code == 200
            assert (await client.get("/api/admin/chart")).status_code == 200
            assert (await client.get("/api/admin/ticker")).status_code == 200
            assert (await client.get(f"/api/admin/account/{acc_no}")).status_code == 200
            assert (await client.get("/api/admin/system-status")).status_code == 200
            assert (await client.get("/api/admin/fraud-summary")).status_code == 200
            assert (await client.get("/api/admin/audit-chain-verify")).status_code == 200
            assert (await client.get("/api/admin/explain-fraud")).status_code == 200
            assert (await client.get("/api/admin/dbms-concepts")).status_code == 200
            assert (await client.get("/api/admin/laundering-rings")).status_code == 200
            assert (await client.get("/api/admin/system-monitor")).status_code == 200
            assert (await client.get("/api/admin/phase3-stats")).status_code == 200
            assert (await client.get("/api/admin/spatial-logs")).status_code == 200
            assert (await client.get("/api/admin/pending-loans")).status_code == 200
            assert (await client.get("/api/admin/users")).status_code == 200
            assert (await client.get(f"/api/admin/user/{cust_id}")).status_code == 200
            assert (await client.get("/api/admin/window-analytics")).status_code == 200
            assert (await client.get("/api/admin/backup/info")).status_code == 200
            assert (await client.get("/api/admin/backup")).status_code == 200
            assert (await client.post("/api/admin/isolation-test", json={"isolationLevel": "READ COMMITTED"})).status_code == 200

            # 2. Concurrent double loan approve -> ONLY ONE succeeds, balance credited ONCE (+500)
            async def approve_once():
                async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
                    c.cookies.set(AUTH_COOKIE_NAME, admin_tok)
                    return await c.post(f"/api/admin/loan/{loan_id}/approve")

            loan_resps = await asyncio.gather(approve_once(), approve_once())
            assert sum(1 for r in loan_resps if r.status_code == 200) == 1
            assert sum(1 for r in loan_resps if r.status_code == 400) == 1
            async with session_factory() as session:
                bal = await session.scalar(select(Account.balance).where(Account.id == acc_id))
                assert bal == Decimal("1500.00")

            # 3. Concurrent capital supply -> all 4 apply without lost updates (+400)
            async def supply_once():
                async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
                    c.cookies.set(AUTH_COOKIE_NAME, admin_tok)
                    return await c.post("/api/admin/supply", json={"account_no": acc_no, "amount": 100})

            sup_resps = await asyncio.gather(*(supply_once() for _ in range(4)))
            assert all(r.status_code == 200 for r in sup_resps)
            async with session_factory() as session:
                bal = await session.scalar(select(Account.balance).where(Account.id == acc_id))
                assert bal == Decimal("1900.00")

            # 4. Concurrent freeze toggles execute cleanly under row lock
            async def toggle_freeze():
                async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
                    c.cookies.set(AUTH_COOKIE_NAME, admin_tok)
                    return await c.patch(f"/api/admin/freeze/{acc_id}")

            fr_resps = await asyncio.gather(toggle_freeze(), toggle_freeze())
            assert all(r.status_code == 200 for r in fr_resps)

            # 5. Reset password rejects weak & accepts strong
            assert (await client.patch(f"/api/admin/user/{cust_id}/reset-password", json={"new_password": "weak"})).status_code == 400
            assert (await client.patch(f"/api/admin/user/{cust_id}/reset-password", json={"new_password": "NewStrong1!"})).status_code == 200

            # 6. Admin cannot delete own account; can delete test customer cleanly
            assert (await client.delete(f"/api/admin/user/{admin_id}")).status_code == 400
            del_res = await client.delete(f"/api/admin/user/{cust_id}")
            assert del_res.status_code == 200
            assert (await client.delete(f"/api/admin/user/{cust_id}")).status_code == 404

            # 7. Persistent lockdown toggle (leave unlocked)
            assert (await client.post("/api/admin/system-lockdown")).json()["lockdown"] is True
            assert (await client.post("/api/admin/system-lockdown")).json()["lockdown"] is False
    finally:
        async with session_factory() as session:
            await session.execute(delete(AuditLog).where(AuditLog.entity_id.in_(created_audit_entities)))
            await session.execute(delete(SystemState).where(SystemState.key == "IS_GLOBAL_LOCKDOWN"))
            await session.execute(delete(Loan).where(Loan.user_id.in_(created_users)))
            await session.execute(
                delete(Transaction).where(or_(Transaction.sender_id == acc_id, Transaction.receiver_id == acc_id))
            )
            await session.execute(delete(Account).where(Account.id == acc_id))
            await session.execute(delete(User).where(User.id.in_(created_users)))
            await session.commit()
        await engine.dispose()


def test_step2_5_live_admin_and_concurrency():
    asyncio.run(_run_live_admin())
