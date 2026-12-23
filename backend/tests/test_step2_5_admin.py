import uuid

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.core.security import AUTH_COOKIE_NAME, create_access_token
from app.main import create_app

ALL_ADMIN_ROUTES = [
    ("get", "/api/admin/dashboard"),
    ("get", "/api/admin/fraud-alerts"),
    ("patch", "/api/admin/freeze/00000000-0000-0000-0000-000000000000"),
    ("get", "/api/admin/audit-trail"),
    ("get", "/api/admin/chart"),
    ("get", "/api/admin/ticker"),
    ("post", "/api/admin/supply"),
    ("get", "/api/admin/account/FL1234567890"),
    ("get", "/api/admin/system-status"),
    ("post", "/api/admin/system-lockdown"),
    ("get", "/api/admin/fraud-summary"),
    ("get", "/api/admin/audit-chain-verify"),
    ("get", "/api/admin/explain-fraud"),
    ("get", "/api/admin/dbms-concepts"),
    ("get", "/api/admin/laundering-rings"),
    ("post", "/api/admin/point-in-time"),
    ("get", "/api/admin/system-monitor"),
    ("post", "/api/admin/isolation-test"),
    ("get", "/api/admin/phase3-stats"),
    ("get", "/api/admin/spatial-logs"),
    ("get", "/api/admin/pending-loans"),
    ("post", "/api/admin/loan/00000000-0000-0000-0000-000000000000/approve"),
    ("get", "/api/admin/users"),
    ("get", "/api/admin/user/00000000-0000-0000-0000-000000000000"),
    ("delete", "/api/admin/user/00000000-0000-0000-0000-000000000000"),
    ("patch", "/api/admin/user/00000000-0000-0000-0000-000000000000/reset-password"),
    ("get", "/api/admin/window-analytics"),
    ("get", "/api/admin/backup"),
    ("get", "/api/admin/backup/info"),
]


@pytest.fixture(autouse=True)
def reset_env(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql+asyncpg://u:p@localhost/testdb")
    monkeypatch.setenv("JWT_SECRET", "s" * 40)
    monkeypatch.setenv("APP_ENV", "test")
    get_settings.cache_clear()
    limiter.reset()
    yield
    get_settings.cache_clear()
    limiter.reset()


def test_all_29_admin_routes_reject_unauthenticated_and_customer():
    client = TestClient(create_app())

    # 1. Unauthenticated -> 401 on every single admin route
    for method, path in ALL_ADMIN_ROUTES:
        fn = getattr(client, method)
        res = fn(path, json={}) if method in {"post", "patch"} else fn(path)
        assert res.status_code == 401, f"UNAUTH {method.upper()} {path} -> {res.status_code}"
        assert res.json() == {"error": "Access Denied. No token provided."}

    # 2. Customer role -> 403 on every single admin route
    cust_token = create_access_token(str(uuid.uuid4()), "CUSTOMER")
    client.cookies.set(AUTH_COOKIE_NAME, cust_token)
    for method, path in ALL_ADMIN_ROUTES:
        fn = getattr(client, method)
        res = fn(path, json={}) if method in {"post", "patch"} else fn(path)
        assert res.status_code == 403, f"CUSTOMER {method.upper()} {path} -> {res.status_code}"
        assert res.json() == {"error": "Access Denied. Admin privileges required."}
