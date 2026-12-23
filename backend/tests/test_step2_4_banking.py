from decimal import Decimal

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.main import create_app
from app.schemas.banking import TransferRequest
from app.services.transfer_service import haversine_km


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


def test_haversine_distance_nyc_to_london():
    dist = haversine_km(40.7128, -74.0060, 51.5074, -0.1278)
    assert 5500 < dist < 5650


def test_transfer_schema_validation():
    ok = TransferRequest(receiver_account_no="FL1234567890", amount=Decimal("10.50"))
    assert ok.amount == Decimal("10.50")

    with pytest.raises(Exception):
        TransferRequest(receiver_account_no="SHORT", amount=Decimal("10.00"))
    with pytest.raises(Exception):
        TransferRequest(receiver_account_no="FL1234567890", amount=Decimal("0"))
    with pytest.raises(Exception):
        TransferRequest(receiver_account_no="FL1234567890", amount=Decimal("2000000"))


def test_all_banking_routes_require_auth():
    client = TestClient(create_app())
    checks = [
        ("get", "/api/banking/balance"),
        ("get", "/api/banking/history"),
        ("post", "/api/banking/transfer"),
        ("post", "/api/banking/batch-transfer"),
        ("get", "/api/banking/statement/2026/12"),
        ("get", "/api/banking/profile"),
        ("get", "/api/banking/transaction/00000000-0000-0000-0000-000000000000"),
        ("get", "/api/banking/analytics"),
        ("get", "/api/banking/scheduled"),
        ("post", "/api/banking/scheduled"),
        ("post", "/api/banking/loan"),
    ]
    for method, path in checks:
        fn = getattr(client, method)
        res = fn(path, json={}) if method == "post" else fn(path)
        assert res.status_code == 401, f"{method.upper()} {path} expected 401, got {res.status_code}"
        assert res.json() == {"error": "Access Denied. No token provided."}
