from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request

from app.core.config import get_settings

JWT_ALGORITHM = "HS256"
JWT_EXPIRE_HOURS = 1
AUTH_COOKIE_NAME = "token"


def hash_password(plain_password: str) -> str:
    """Hash a password using bcrypt (cost 10, compatible with Node bcryptjs)."""
    hashed = bcrypt.hashpw(plain_password.encode("utf-8"), bcrypt.gensalt(rounds=10))
    return hashed.decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify plaintext password against stored bcrypt hash ($2a$/$2b$/$2y$)."""
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            password_hash.encode("utf-8"),
        )
    except (ValueError, TypeError):
        return False


def create_access_token(user_id: str, role: str) -> str:
    """Create a 1-hour HS256 JWT matching Node payload shape: {id, role}."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "id": user_id,
        "role": role,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=JWT_EXPIRE_HOURS)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and verify an HS256 JWT token."""
    settings = get_settings()
    return jwt.decode(token, settings.jwt_secret, algorithms=[JWT_ALGORITHM])


async def get_current_user(request: Request) -> dict[str, Any]:
    """Read and validate JWT from the HttpOnly cookie (mirrors authMiddleware.verifyToken)."""
    token = request.cookies.get(AUTH_COOKIE_NAME)
    if not token:
        raise HTTPException(status_code=401, detail="Access Denied. No token provided.")
    try:
        payload = decode_access_token(token)
        if "id" not in payload or "role" not in payload:
            raise HTTPException(status_code=403, detail="Invalid or expired token.")
        return payload
    except jwt.PyJWTError:
        raise HTTPException(status_code=403, detail="Invalid or expired token.")


async def require_admin(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    """Enforce ADMIN role in code (mirrors authMiddleware.requireAdmin)."""
    if current_user.get("role") != "ADMIN":
        raise HTTPException(status_code=403, detail="Access Denied. Admin privileges required.")
    return current_user
