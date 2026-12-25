"""Step 2.3 API contract tests on PostgreSQL (TEST_DATABASE_URL only; Node retired).

Preserves every status code, response body, cookie flag, and RBAC permission check
originally verified against the legacy Node.js server.
"""

import asyncio
import uuid

import httpx
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.database import build_async_engine, get_db
from app.core.rate_limit import limiter
from app.main import create_app
from app.models.core import Account, User
from tests.test_step2_3_live import require_separate_test_db_url


def _cookie_flags(header: str) -> set[str]:
    parts = [p.strip().lower() for p in header.split(";")]
    flags = set()
    for part in parts[1:]:
        if part.startswith("max-age="):
            flags.add(part)
        elif part in {"httponly", "samesite=strict", "secure"}:
            flags.add(part)
    return flags


async def _run_auth_contract() -> None:
    test_db_url = require_separate_test_db_url()
    engine = build_async_engine(test_db_url)
    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)

    async def override_get_db():
        async with session_factory() as session:
            yield session

    limiter.reset()
    app = create_app()
    app.dependency_overrides[get_db] = override_get_db

    suffix = uuid.uuid4().hex[:10]
    email = f"contract23-{suffix}@example.com"
    password = "StrongPassword1!"
    weak_pw = "weak"

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://fastapi-test") as client:
            # 1. /health keys & status contract
            h = await client.get("/health")
            assert h.status_code == 200
            assert set(h.json().keys()) == {"status", "service", "timestamp", "uptime"}
            assert h.json()["status"] == "UP"

            # 2. Register weak password -> 400 + error/details keys
            w = await client.post("/api/auth/register", json={"email": email, "password": weak_pw})
            assert w.status_code == 400
            assert set(w.json().keys()) == {"error", "details"}

            # 3. Register with role='ADMIN' -> 201 CUSTOMER only
            r = await client.post(
                "/api/auth/register",
                json={"email": email, "password": password, "role": "ADMIN"},
            )
            assert r.status_code == 201
            assert r.json() == {"message": "User registered successfully"}

            # 4. Duplicate email -> 400
            d = await client.post("/api/auth/register", json={"email": email, "password": password})
            assert d.status_code == 400
            assert d.json() == {"error": "Email already exists"}

            # 5. Wrong password -> 401
            b = await client.post("/api/auth/login", json={"email": email, "password": "WrongPassword1!"})
            assert b.status_code == 401
            assert b.json() == {"error": "Invalid credentials"}

            # 6. Valid login -> 200 body (role=CUSTOMER) & HttpOnly/SameSite=strict/max-age=3600 cookie flags
            login_res = await client.post("/api/auth/login", json={"email": email, "password": password})
            assert login_res.status_code == 200
            assert login_res.json() == {"message": "Logged in successfully", "role": "CUSTOMER"}
            flags = _cookie_flags(login_res.headers.get("set-cookie", ""))
            assert {"httponly", "samesite=strict", "max-age=3600"}.issubset(flags)

            # 7. Customer calling admin endpoint -> 403 exact error
            adm = await client.get("/api/admin/dashboard")
            assert adm.status_code == 403
            assert adm.json() == {"error": "Access Denied. Admin privileges required."}

            # 8. Logout -> 200 exact body
            out = await client.post("/api/auth/logout")
            assert out.status_code == 200
            assert out.json() == {"message": "Logged out successfully"}

            # 9. Missing token on protected endpoint -> 401 exact error
            unauth = await client.get("/api/auth/me")
            assert unauth.status_code == 401
            assert unauth.json() == {"error": "Access Denied. No token provided."}
    finally:
        async with session_factory() as session:
            uids = (await session.execute(select(User.id).where(User.email == email))).scalars().all()
            if uids:
                await session.execute(delete(Account).where(Account.user_id.in_(uids)))
                await session.execute(delete(User).where(User.id.in_(uids)))
                await session.commit()
        await engine.dispose()


def test_step2_3_live_auth_contract_postgres():
    asyncio.run(_run_auth_contract())
