import asyncio
import json
import uuid
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import AUTH_COOKIE_NAME, JWT_ALGORITHM, create_access_token
from app.main import create_app
from app.services.ws_manager import ws_manager

ALLOWED_ORIGIN = "http://localhost:5173"


class _FakeScalarDB:
    def __init__(self, owned: dict[str, str]):
        self.owned = owned  # account_no -> user_id

    async def scalar(self, stmt):
        params = list(stmt.compile().params.values())
        if len(params) == 2:
            acc_no, uid = str(params[0]), str(params[1])
            if self.owned.get(acc_no) == uid:
                return uuid.uuid4()
        return None


def _make_ws_app(owned: dict[str, str] | None = None):
    app = create_app()
    fake = _FakeScalarDB(owned or {})

    async def override_db():
        yield fake

    app.dependency_overrides[get_db] = override_db
    return app


@pytest.fixture(autouse=True)
def reset_env(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql+asyncpg://u:p@localhost/testdb")
    monkeypatch.setenv("JWT_SECRET", "s" * 40)
    monkeypatch.setenv("CLIENT_ORIGIN", ALLOWED_ORIGIN)
    monkeypatch.setenv("APP_ENV", "test")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_ws_rejects_bad_origin_and_missing_or_expired_token():
    client = TestClient(_make_ws_app())

    # 1. Missing token
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws", headers={"origin": ALLOWED_ORIGIN}):
            pass

    # 2. Bad origin even with valid token
    tok = create_access_token(str(uuid.uuid4()), "CUSTOMER")
    client.cookies.set(AUTH_COOKIE_NAME, tok)
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws", headers={"origin": "https://evil.example"}):
            pass

    # 3. Expired token
    exp_tok = jwt.encode(
        {"id": str(uuid.uuid4()), "role": "CUSTOMER", "exp": int((datetime.now(timezone.utc) - timedelta(seconds=5)).timestamp())},
        get_settings().jwt_secret,
        algorithm=JWT_ALGORITHM,
    )
    client.cookies.set(AUTH_COOKIE_NAME, exp_tok)
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws", headers={"origin": ALLOWED_ORIGIN}):
            pass

    # 4. Altered token
    client.cookies.set(AUTH_COOKIE_NAME, tok[:-2] + "XX")
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws", headers={"origin": ALLOWED_ORIGIN}):
            pass


def test_ws_room_isolation_admin_events_and_defcon_broadcast():
    u1, u2, adm = str(uuid.uuid4()), str(uuid.uuid4()), str(uuid.uuid4())
    app = _make_ws_app(owned={"FL1000000001": u1, "FL1000000002": u2})

    c1 = TestClient(app)
    c2 = TestClient(app)
    ca = TestClient(app)
    c1.cookies.set(AUTH_COOKIE_NAME, create_access_token(u1, "CUSTOMER"))
    c2.cookies.set(AUTH_COOKIE_NAME, create_access_token(u2, "CUSTOMER"))
    ca.cookies.set(AUTH_COOKIE_NAME, create_access_token(adm, "ADMIN"))

    with c1.websocket_connect("/ws", headers={"origin": ALLOWED_ORIGIN}) as ws1, \
         c2.websocket_connect("/ws", headers={"origin": ALLOWED_ORIGIN}) as ws2, \
         ca.websocket_connect("/ws", headers={"origin": ALLOWED_ORIGIN}) as wsa:
        # u1 joins own account -> allowed; tries u2 account -> forbidden
        ws1.send_text(json.dumps({"action": "join_account", "account_no": "FL1000000001"}))
        assert json.loads(ws1.receive_text())["event"] == "joined_account"
        ws1.send_text(json.dumps({"action": "join_account", "account_no": "FL1000000002"}))
        assert json.loads(ws1.receive_text())["event"] == "error"

        ws2.send_text(json.dumps({"action": "join_account", "account_no": "FL1000000002"}))
        assert json.loads(ws2.receive_text())["event"] == "joined_account"

        # Lock matrix events go ONLY to admins (sent == 1)
        sent_admin = asyncio.run(ws_manager.emit_to_admins("matrix_lock_request", {"txId": "TX-1"}))
        assert sent_admin == 1
        assert json.loads(wsa.receive_text())["event"] == "matrix_lock_request"

        # Transfer event goes ONLY to target account room (sent == 1)
        sent_tx = asyncio.run(ws_manager.emit_to_account("FL1000000002", "transfer_received", {"amount": 50}))
        assert sent_tx == 1
        assert json.loads(ws2.receive_text())["event"] == "transfer_received"

        # DEFCON broadcast reaches ALL 3 logged-in users
        sent_defcon = asyncio.run(ws_manager.broadcast_authenticated("DEFCON_ACTIVATED", {"locked": True}))
        assert sent_defcon == 3
        for ws in (ws1, ws2, wsa):
            assert json.loads(ws.receive_text())["event"] == "DEFCON_ACTIVATED"

        # Logout closes cleanly
        ws1.send_text(json.dumps({"action": "logout"}))
        with pytest.raises(WebSocketDisconnect):
            ws1.receive_text()

        # Ping/pong works on reconnect
        ws2.send_text(json.dumps({"action": "ping"}))
        assert json.loads(ws2.receive_text())["event"] == "pong"
