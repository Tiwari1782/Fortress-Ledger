import os
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import bcrypt
import jwt
import pytest
from fastapi import Depends
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.core.security import (
    AUTH_COOKIE_NAME,
    JWT_ALGORITHM,
    create_access_token,
    hash_password,
    require_admin,
    verify_password,
)
from app.main import create_app
from app.models.core import Account, User


class FakeScalarResult:
    def __init__(self, obj):
        self._obj = obj

    def scalar_one_or_none(self):
        return self._obj


class FakeSession:
    def __init__(self, users=None, raise_integrity=False):
        self.users = list(users or [])
        self.added = []
        self.commits = 0
        self.rollbacks = 0
        self.raise_integrity = raise_integrity

    def add(self, obj):
        self.added.append(obj)

    async def execute(self, stmt):
        text = str(stmt)
        params = stmt.compile().params
        if "WHERE users.email" in text:
            email = next(iter(params.values()), None)
            found = next((u for u in self.users if u.email == email), None)
            return FakeScalarResult(found)
        if "WHERE users.id" in text:
            uid = next(iter(params.values()), None)
            found = next((u for u in self.users if str(u.id) == str(uid)), None)
            return FakeScalarResult(found)
        return FakeScalarResult(None)

    async def commit(self):
        if self.raise_integrity:
            raise IntegrityError("INSERT", {}, Exception("duplicate key"))
        self.commits += 1
        for obj in self.added:
            if isinstance(obj, User):
                self.users.append(obj)

    async def rollback(self):
        self.rollbacks += 1


def _make_app_with_session(fake_db: FakeSession):
    limiter.reset()
    app = create_app()

    async def override_get_db():
        yield fake_db

    app.dependency_overrides[get_db] = override_get_db

    @app.get("/api/test-admin-only")
    async def test_admin_only(_admin: dict = Depends(require_admin)):
        return {"ok": True}

    return app


@pytest.fixture(autouse=True)
def clean_env(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql+asyncpg://u:p@localhost/testdb")
    monkeypatch.setenv("JWT_SECRET", "s" * 40)
    monkeypatch.setenv("APP_ENV", "test")
    get_settings.cache_clear()
    limiter.reset()
    yield
    get_settings.cache_clear()
    limiter.reset()


def test_register_ignores_admin_role_and_creates_user_and_account_atomically():
    fake_db = FakeSession()
    client = TestClient(_make_app_with_session(fake_db))
    res = client.post(
        "/api/auth/register",
        json={"email": "Alice@Example.com", "password": "StrongPassword1!", "role": "ADMIN"},
    )
    assert res.status_code == 201
    assert res.json() == {"message": "User registered successfully"}
    assert fake_db.commits == 1
    users = [o for o in fake_db.added if isinstance(o, User)]
    accounts = [o for o in fake_db.added if isinstance(o, Account)]
    assert len(users) == 1 and len(accounts) == 1
    assert users[0].email == "alice@example.com"
    assert users[0].role == "CUSTOMER"
    assert accounts[0].user_id == users[0].id
    assert accounts[0].balance == Decimal("1000.00")
    assert accounts[0].account_no.startswith("FL") and len(accounts[0].account_no) == 12


def test_register_duplicate_email_returns_400_and_rolls_back():
    fake_db = FakeSession(raise_integrity=True)
    client = TestClient(_make_app_with_session(fake_db))
    res = client.post(
        "/api/auth/register",
        json={"email": "dup@example.com", "password": "StrongPassword1!"},
    )
    assert res.status_code == 400
    assert res.json() == {"error": "Email already exists"}
    assert fake_db.rollbacks == 1


def test_register_rejects_weak_password():
    fake_db = FakeSession()
    client = TestClient(_make_app_with_session(fake_db))
    res = client.post(
        "/api/auth/register",
        json={"email": "weak@example.com", "password": "weak"},
    )
    assert res.status_code == 400
    assert res.json()["error"] == "Validation failed"
    assert isinstance(res.json()["details"], list)


def test_existing_node_bcryptjs_2a_hash_verifies():
    # Node bcryptjs produces $2a$10$... hashes; Python bcrypt must verify them.
    raw_2b = bcrypt.hashpw(b"StrongPassword1!", bcrypt.gensalt(rounds=10)).decode("utf-8")
    simulated_2a = "$2a$" + raw_2b[4:]
    assert simulated_2a.startswith("$2a$")
    assert verify_password("StrongPassword1!", simulated_2a) is True
    assert verify_password("WrongPassword1!", simulated_2a) is False


def test_login_sets_httponly_strict_cookie_and_matches_node_response():
    user = User(
        id=uuid.uuid4(),
        email="user@example.com",
        password_hash=hash_password("StrongPassword1!"),
        role="CUSTOMER",
    )
    fake_db = FakeSession(users=[user])
    client = TestClient(_make_app_with_session(fake_db))
    res = client.post(
        "/api/auth/login",
        json={"email": "user@example.com", "password": "StrongPassword1!"},
    )
    assert res.status_code == 200
    assert res.json() == {"message": "Logged in successfully", "role": "CUSTOMER"}
    set_cookie = res.headers.get("set-cookie", "").lower()
    assert f"{AUTH_COOKIE_NAME}=" in set_cookie
    assert "httponly" in set_cookie
    assert "samesite=strict" in set_cookie
    assert "max-age=3600" in set_cookie


def test_login_wrong_password_returns_401():
    user = User(
        id=uuid.uuid4(),
        email="user@example.com",
        password_hash=hash_password("StrongPassword1!"),
        role="CUSTOMER",
    )
    fake_db = FakeSession(users=[user])
    client = TestClient(_make_app_with_session(fake_db))
    res = client.post(
        "/api/auth/login",
        json={"email": "user@example.com", "password": "WrongPassword1!"},
    )
    assert res.status_code == 401
    assert res.json() == {"error": "Invalid credentials"}


def test_me_endpoint_valid_missing_expired_and_altered_tokens():
    user = User(
        id=uuid.uuid4(),
        email="me@example.com",
        password_hash=hash_password("StrongPassword1!"),
        role="CUSTOMER",
    )
    fake_db = FakeSession(users=[user])
    client = TestClient(_make_app_with_session(fake_db))

    # Missing token -> 401
    res_missing = client.get("/api/auth/me")
    assert res_missing.status_code == 401
    assert res_missing.json() == {"error": "Access Denied. No token provided."}

    # Valid token -> 200
    valid_token = create_access_token(str(user.id), user.role)
    client.cookies.set(AUTH_COOKIE_NAME, valid_token)
    res_ok = client.get("/api/auth/me")
    assert res_ok.status_code == 200
    assert res_ok.json() == {"id": str(user.id), "email": user.email, "role": user.role}

    # Expired token -> 403
    expired_token = jwt.encode(
        {
            "id": str(user.id),
            "role": user.role,
            "exp": int((datetime.now(timezone.utc) - timedelta(seconds=10)).timestamp()),
        },
        get_settings().jwt_secret,
        algorithm=JWT_ALGORITHM,
    )
    client.cookies.set(AUTH_COOKIE_NAME, expired_token)
    res_exp = client.get("/api/auth/me")
    assert res_exp.status_code == 403
    assert res_exp.json() == {"error": "Invalid or expired token."}

    # Altered token -> 403
    altered_token = valid_token[:-2] + ("AA" if not valid_token.endswith("AA") else "BB")
    client.cookies.set(AUTH_COOKIE_NAME, altered_token)
    res_alt = client.get("/api/auth/me")
    assert res_alt.status_code == 403
    assert res_alt.json() == {"error": "Invalid or expired token."}


def test_customer_cannot_access_admin_only_route():
    fake_db = FakeSession()
    client = TestClient(_make_app_with_session(fake_db))
    customer_token = create_access_token(str(uuid.uuid4()), "CUSTOMER")
    client.cookies.set(AUTH_COOKIE_NAME, customer_token)
    res_cust = client.get("/api/test-admin-only")
    assert res_cust.status_code == 403
    assert res_cust.json() == {"error": "Access Denied. Admin privileges required."}

    admin_token = create_access_token(str(uuid.uuid4()), "ADMIN")
    client.cookies.set(AUTH_COOKIE_NAME, admin_token)
    res_admin = client.get("/api/test-admin-only")
    assert res_admin.status_code == 200


def test_logout_clears_cookie_and_matches_response():
    fake_db = FakeSession()
    client = TestClient(_make_app_with_session(fake_db))
    res = client.post("/api/auth/logout")
    assert res.status_code == 200
    assert res.json() == {"message": "Logged out successfully"}
    assert f"{AUTH_COOKIE_NAME}=" in res.headers.get("set-cookie", "").lower()


def test_auth_rate_limit_blocks_11th_attempt_and_health_is_exempt():
    fake_db = FakeSession()
    client = TestClient(_make_app_with_session(fake_db))
    statuses = [
        client.post(
            "/api/auth/login",
            json={"email": "nobody@example.com", "password": "WrongPassword1!"},
        ).status_code
        for _ in range(11)
    ]
    assert statuses[:10] == [401] * 10
    assert statuses[10] == 429

    # /health must remain exempt from rate limits even after auth is throttled.
    assert client.get("/health").status_code == 200


def test_require_separate_test_db_url_rejects_missing_or_same_branch(monkeypatch):
    from tests import test_step2_3_live

    monkeypatch.setattr(
        test_step2_3_live,
        "dotenv_values",
        lambda _p: {"DATABASE_URL": "postgresql+asyncpg://u:p@main.neon.tech/neondb"},
    )
    with pytest.raises(AssertionError, match="missing"):
        test_step2_3_live.require_separate_test_db_url()

    monkeypatch.setattr(
        test_step2_3_live,
        "dotenv_values",
        lambda _p: {
            "DATABASE_URL": "postgresql+asyncpg://u:p@main.neon.tech/neondb",
            "TEST_DATABASE_URL": "postgresql+asyncpg://u:p@main.neon.tech/neondb",
        },
    )
    with pytest.raises(AssertionError, match="differ|SAME"):
        test_step2_3_live.require_separate_test_db_url()

    monkeypatch.setattr(
        test_step2_3_live,
        "dotenv_values",
        lambda _p: {
            "DATABASE_URL": "postgresql+asyncpg://u:p@main.neon.tech/neondb",
            "TEST_DATABASE_URL": "postgresql+asyncpg://u:p@test.neon.tech/neondb",
        },
    )
    assert "test.neon.tech" in test_step2_3_live.require_separate_test_db_url()
