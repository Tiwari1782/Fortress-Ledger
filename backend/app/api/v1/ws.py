import json
import time
import uuid

import jwt
from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import AUTH_COOKIE_NAME, decode_access_token
from app.models.core import Account
from app.services.ws_manager import ws_manager

router = APIRouter(tags=["ws"])


def _origin_allowed(origin: str | None) -> bool:
    if not origin:
        return False
    allowed = {get_settings().client_origin.rstrip("/")}
    return origin.rstrip("/") in allowed


@router.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket,
    db: AsyncSession = Depends(get_db),
) -> None:
    origin = websocket.headers.get("origin")
    if not _origin_allowed(origin):
        await websocket.close(code=1008, reason="Origin not allowed")
        return

    token = websocket.cookies.get(AUTH_COOKIE_NAME)
    if not token:
        await websocket.close(code=1008, reason="Unauthorized: no token provided")
        return

    try:
        payload = decode_access_token(token)
        user_id = str(payload["id"])
        role = str(payload["role"])
        exp = int(payload.get("exp", 0))
    except (jwt.PyJWTError, KeyError, ValueError, TypeError):
        await websocket.close(code=1008, reason="Unauthorized: invalid or expired token")
        return

    await ws_manager.connect(websocket, user_id=user_id, role=role, exp=exp)
    try:
        while True:
            raw = await websocket.receive_text()
            # Drop expired sessions immediately before processing messages.
            if exp and time.time() >= exp:
                await websocket.close(code=1008, reason="Token expired")
                return

            try:
                msg = json.loads(raw)
            except ValueError:
                await websocket.send_text(json.dumps({"event": "error", "data": {"message": "Invalid JSON"}}))
                continue

            action = msg.get("action")
            if action == "ping":
                await websocket.send_text(json.dumps({"event": "pong", "data": {}}))
            elif action == "logout":
                await websocket.close(code=1000, reason="Logged out")
                return
            elif action == "join_account":
                account_no = msg.get("account_no")
                if not isinstance(account_no, str) or not account_no:
                    continue
                if role == "ADMIN":
                    ws_manager.join_account(websocket, account_no)
                    await websocket.send_text(
                        json.dumps({"event": "joined_account", "data": {"account_no": account_no}})
                    )
                    continue
                try:
                    uid = uuid.UUID(user_id)
                except ValueError:
                    await websocket.send_text(
                        json.dumps({"event": "error", "data": {"message": "Forbidden"}})
                    )
                    continue
                owned = await db.scalar(
                    select(Account.id).where(
                        Account.account_no == account_no,
                        Account.user_id == uid,
                    )
                )
                if owned is not None:
                    ws_manager.join_account(websocket, account_no)
                    await websocket.send_text(
                        json.dumps({"event": "joined_account", "data": {"account_no": account_no}})
                    )
                else:
                    await websocket.send_text(
                        json.dumps({"event": "error", "data": {"message": "Forbidden"}})
                    )
    except WebSocketDisconnect:
        pass
    finally:
        ws_manager.disconnect(websocket)
