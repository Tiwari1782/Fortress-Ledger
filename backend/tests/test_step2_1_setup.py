import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings, get_settings
from app.main import create_app


@pytest.fixture(autouse=True)
def reset_settings_cache(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql+asyncpg://user:pass@localhost/testdb")
    monkeypatch.setenv("JWT_SECRET", "a" * 32)
    monkeypatch.setenv("APP_ENV", "test")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_health_matches_node_contract():
    client = TestClient(create_app())
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert set(body.keys()) == {"status", "service", "timestamp", "uptime"}
    assert body["status"] == "UP"
    assert body["service"] == "FortressLedger API"
    assert body["uptime"].endswith("s")


def test_security_headers_present():
    client = TestClient(create_app())
    res = client.get("/health")
    assert res.headers["x-content-type-options"] == "nosniff"
    assert res.headers["x-frame-options"] == "DENY"
    assert res.headers["referrer-policy"] == "strict-origin-when-cross-origin"


def test_not_found_returns_unified_error_shape():
    client = TestClient(create_app())
    res = client.get("/api/does-not-exist")
    assert res.status_code == 404
    body = res.json()
    assert "error" in body
    assert isinstance(body["error"], str)


def test_missing_required_env_vars_fail_fast(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("JWT_SECRET", raising=False)
    with pytest.raises(ValidationError):
        Settings(_env_file=None)


def test_model_names_default_to_empty_config():
    settings = get_settings()
    assert settings.llm_model == ""
    assert settings.embedding_model == ""
