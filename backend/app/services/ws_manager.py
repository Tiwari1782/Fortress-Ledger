"""Authenticated WebSocket connection manager (replaces Socket.IO rooms)."""

import json
from dataclasses import dataclass, field
from typing import Any

from fastapi import WebSocket


@dataclass
class WSClient:
    websocket: WebSocket
    user_id: str
    role: str
    exp: int
    accounts: set[str] = field(default_factory=set)


class ConnectionManager:
    def __init__(self) -> None:
        self._clients: dict[int, WSClient] = {}

    async def connect(self, websocket: WebSocket, user_id: str, role: str, exp: int) -> WSClient:
        await websocket.accept()
        client = WSClient(websocket=websocket, user_id=user_id, role=role, exp=exp)
        self._clients[id(websocket)] = client
        return client

    def disconnect(self, websocket: WebSocket) -> None:
        self._clients.pop(id(websocket), None)

    def join_account(self, websocket: WebSocket, account_no: str) -> None:
        client = self._clients.get(id(websocket))
        if client is not None:
            client.accounts.add(account_no)

    async def _send_safe(self, client: WSClient, payload: str) -> bool:
        try:
            await client.websocket.send_text(payload)
            return True
        except Exception:
            self.disconnect(client.websocket)
            return False

    async def emit_to_admins(self, event: str, data: dict[str, Any]) -> int:
        payload = json.dumps({"event": event, "data": data})
        sent = 0
        for client in list(self._clients.values()):
            if client.role == "ADMIN":
                if await self._send_safe(client, payload):
                    sent += 1
        return sent

    async def emit_to_account(self, account_no: str, event: str, data: dict[str, Any]) -> int:
        payload = json.dumps({"event": event, "data": data})
        sent = 0
        for client in list(self._clients.values()):
            if account_no in client.accounts:
                if await self._send_safe(client, payload):
                    sent += 1
        return sent

    async def broadcast_authenticated(self, event: str, data: dict[str, Any]) -> int:
        payload = json.dumps({"event": event, "data": data})
        sent = 0
        for client in list(self._clients.values()):
            if await self._send_safe(client, payload):
                sent += 1
        return sent


ws_manager = ConnectionManager()
