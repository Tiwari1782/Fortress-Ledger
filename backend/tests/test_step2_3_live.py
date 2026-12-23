"""Live Step 2.3 Auth & RBAC integration tests against the Neon TEST branch.

Strictly requires TEST_DATABASE_URL pointing to a DIFFERENT host/branch than
DATABASE_URL. Fails immediately if missing or pointing to the same branch.
"""

import asyncio
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from urllib.parse import urlparse

import bcrypt
import httpx
import jwt
from dotenv import dotenv_values
from fastapi import Depends
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import get_settings
from app.core.database import build_async_engine, get_db
from app.core.rate_limit import limiter
from app.core.security import (
    AUTH_COOKIE_NAME,
    JWT_ALGORITHM,
    create_access_token,
    require_admin,
)
from app.main import create_app
from app.models.core import Account, User


def require_separate_test_db_url() -> str:
    """Return TEST_DATABASE_URL only if set and on a different host than DATABASE_URL."""
    env = dotenv_values(".env")
    main_url = (env.get("DATABASE_URL") or "").strip()
    test_url = (env.get("TEST_DATABASE_URL") or "").strip()

    assert test_url, "TEST_DATABASE_URL is missing in backend/.env. Refusing to run live tests."
    assert main_url, "DATABASE_URL is missing in backend/.env; cannot verify branch separation."
    assert test_url != main_url, "TEST_DATABASE_URL must differ from DATABASE_URL."
    assert urlparse(test_url).hostname != urlparse(main_url).hostname, (
        "TEST_DATABASE_URL points to the SAME host/branch as DATABASE_URL. Aborting!"
    )
    return test_url


async def _run_live_roundtrip() -> None:
    db_url = require_separate_test_db_url()
    env = dotenv_values(".env")
    assert env.get("JWT_SECRET"), "JWT_SECRET must be set in backend/.env"

    engine = build_async_engine(db_url)
    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)

    async def override_get_db():
        async with session_factory() as session:
            yield session

    limiter.reset()
    app = create_app()
    app.dependency_overrides[get_db] = override_get_db

    @app.get("/api/test-admin-only")
    async def test_admin_only(_admin: dict = Depends(require_admin)):
        return {"ok": True}

    suffix = uuid.uuid4().hex[:10]
    email_cust = f"step23-cust-{suffix}@example.com"
    email_node = f"step23-node-{suffix}@example.com"
    password = "StrongPassword1!"
    created_emails = [email_cust, email_node]

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            # 1. Public signup ignores role='ADMIN' and creates CUSTOMER + $1,000.00 account in one tx.
            res_reg = await client.post(
                "/api/auth/register",
                json={"email": email_cust, "password": password, "role": "ADMIN"},
            )
            assert res_reg.status_code == 201
            assert res_reg.json() == {"message": "User registered successfully"}

            # 2. Verify DB rows directly on TEST branch.
            async with session_factory() as session:
                user = (await session.execute(select(User).where(User.email == email_cust))).scalar_one()
                acc = (await session.execute(select(Account).where(Account.user_id == user.id))).scalar_one()
            assert user.role == "CUSTOMER"
            assert acc.balance == Decimal("1000.00")
            assert acc.status == "ACTIVE"
            assert acc.account_no.startswith("FL") and len(acc.account_no) == 12

            # 3. Duplicate email returns 400.
            res_dup = await client.post("/api/auth/register", json={"email": email_cust, "password": password})
            assert res_dup.status_code == 400
            assert res_dup.json() == {"error": "Email already exists"}

            # 4. Wrong password returns 401.
            res_bad = await client.post("/api/auth/login", json={"email": email_cust, "password": "WrongPassword1!"})
            assert res_bad.status_code == 401
            assert res_bad.json() == {"error": "Invalid credentials"}

            # 5. Valid login returns 200 and sets HttpOnly SameSite=strict 1h cookie.
            res_login = await client.post("/api/auth/login", json={"email": email_cust, "password": password})
            assert res_login.status_code == 200
            assert res_login.json() == {"message": "Logged in successfully", "role": "CUSTOMER"}
            set_cookie = res_login.headers.get("set-cookie", "").lower()
            assert f"{AUTH_COOKIE_NAME}=" in set_cookie
            assert "httponly" in set_cookie
            assert "samesite=strict" in set_cookie
            assert "max-age=3600" in set_cookie

            # 6. /me works with valid cookie.
            res_me = await client.get("/api/auth/me")
            assert res_me.status_code == 200
            assert res_me.json() == {"id": str(user.id), "email": email_cust, "role": "CUSTOMER"}

            # 7. Customer calling admin-only endpoint -> 403.
            res_admin_denied = await client.get("/api/test-admin-only")
            assert res_admin_denied.status_code == 403
            assert res_admin_denied.json() == {"error": "Access Denied. Admin privileges required."}

            # 8. Expired token -> 403.
            expired_token = jwt.encode(
                {
                    "id": str(user.id),
                    "role": "CUSTOMER",
                    "exp": int((datetime.now(timezone.utc) - timedelta(seconds=10)).timestamp()),
                },
                get_settings().jwt_secret,
                algorithm=JWT_ALGORITHM,
            )
            client.cookies.set(AUTH_COOKIE_NAME, expired_token)
            res_exp = await client.get("/api/auth/me")
            assert res_exp.status_code == 403
            assert res_exp.json() == {"error": "Invalid or expired token."}

            # 9. Altered token -> 403.
            valid_token = create_access_token(str(user.id), "CUSTOMER")
            altered = valid_token[:-2] + ("AA" if not valid_token.endswith("AA") else "BB")
            client.cookies.set(AUTH_COOKIE_NAME, altered)
            res_alt = await client.get("/api/auth/me")
            assert res_alt.status_code == 403
            assert res_alt.json() == {"error": "Invalid or expired token."}

            # 10. Node bcryptjs $2a$ hash stored in Postgres verifies & logs in.
            raw_2b = bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=10)).decode("utf-8")
            node_2a_hash = "$2a$" + raw_2b[4:]
            async with session_factory() as session:
                session.add(
                    User(
                        id=uuid.uuid4(),
                        email=email_node,
                        password_hash=node_2a_hash,
                        role="CUSTOMER",
                    )
                )
                await session.commit()

            res_node_login = await client.post("/api/auth/login", json={"email": email_node, "password": password})
            assert res_node_login.status_code == 200
            assert res_node_login.json()["role"] == "CUSTOMER"

            # 11. Logout matches Node response.
            res_logout = await client.post("/api/auth/logout")
            assert res_logout.status_code == 200
            assert res_logout.json() == {"message": "Logged out successfully"}

            # 12. /health stays exempt.
            assert (await client.get("/health")).status_code == 200
    finally:
        async with session_factory() as session:
            user_ids = (
                await session.execute(select(User.id).where(User.email.in_(created_emails)))
            ).scalars().all()
            if user_ids:
                await session.execute(delete(Account).where(Account.user_id.in_(user_ids)))
                await session.execute(delete(User).where(User.id.in_(user_ids)))
                await session.commit()
            remaining = (
                await session.execute(select(User.id).where(User.email.in_(created_emails)))
            ).scalars().all()
        await engine.dispose()
        assert len(remaining) == 0, f"Cleanup failed: {len(remaining)} test user rows left behind!"


def test_step2_3_live_auth_rbac_roundtrip():
    asyncio.run(_run_live_roundtrip())
