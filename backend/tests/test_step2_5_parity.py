"""Step 2.5 admin API contract tests on PostgreSQL (TEST_DATABASE_URL only; Node retired)."""

import asyncio
import uuid

import httpx
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.database import build_async_engine, get_db
from app.core.rate_limit import limiter
from app.core.security import hash_password
from app.main import create_app
from app.models.core import Account, User
from tests.test_step2_3_live import require_separate_test_db_url


async def _run_admin_contract() -> None:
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
    admin_email = f"contract-adm-{suffix}@example.com"
    pw = "StrongPassword1!"
    admin_id = uuid.uuid4()

    try:
        async with session_factory() as session:
            session.add(
                User(id=admin_id, email=admin_email, password_hash=hash_password(pw), role="ADMIN")
            )
            await session.commit()

        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://fastapi-test"
        ) as pc:
            # Unauthenticated admin access -> 401 exact body
            unauth = await pc.get("/api/admin/dashboard")
            assert unauth.status_code == 401
            assert unauth.json() == {"error": "Access Denied. No token provided."}

            assert (await pc.post("/api/auth/login", json={"email": admin_email, "password": pw})).status_code == 200

            dash = await pc.get("/api/admin/dashboard")
            assert dash.status_code == 200
            assert set(dash.json().keys()) == {"total_liquidity", "active_accounts"}

            chart = await pc.get("/api/admin/chart")
            assert chart.status_code == 200
            assert set(chart.json().keys()) == {"flow", "distribution"}

            win = await pc.get("/api/admin/window-analytics")
            assert win.status_code == 200
            assert set(win.json().keys()) == {
                "leaderboard", "balance_trends", "quartile_summary", "running_totals", "window_functions_used"
            }

            bk = await pc.get("/api/admin/backup/info")
            assert bk.status_code == 200
            assert set(bk.json().keys()) == {
                "database", "tables", "summary", "views", "triggers", "procedures", "events", "functions"
            }

            st = await pc.get("/api/admin/system-status")
            assert st.status_code == 200
            assert "lockdown" in st.json()

            dc = await pc.get("/api/admin/dbms-concepts")
            assert dc.status_code == 200
            assert set(dc.json()["live_stats"].keys()) == {"transactions", "audit_entries", "users", "indexes"}
    finally:
        async with session_factory() as session:
            uids = (await session.execute(select(User.id).where(User.id == admin_id))).scalars().all()
            if uids:
                await session.execute(delete(Account).where(Account.user_id.in_(uids)))
                await session.execute(delete(User).where(User.id.in_(uids)))
                await session.commit()
        await engine.dispose()


def test_step2_5_live_admin_contract_postgres():
    asyncio.run(_run_admin_contract())
