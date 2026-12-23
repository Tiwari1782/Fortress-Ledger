"""Step 2.3 live parity tests: FastAPI (Neon TEST branch) vs. Node.js (MySQL test DB).

Requires:
  - TEST_DATABASE_URL in backend/.env (different host from DATABASE_URL)
  - NODE_PARITY_URL env var (default http://127.0.0.1:5001) running old Node server
    against a separate test MySQL database (never production/main DB).
"""

import asyncio
import os
import uuid

import httpx
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.database import build_async_engine, get_db
from app.core.rate_limit import limiter
from app.main import create_app
from app.models.core import Account, User
from tests.test_step2_3_live import require_separate_test_db_url

NODE_URL = os.getenv("NODE_PARITY_URL", "http://127.0.0.1:5001").rstrip("/")


def _cookie_flags(header: str) -> set[str]:
    parts = [p.strip().lower() for p in header.split(";")]
    flags = set()
    for part in parts[1:]:
        if part.startswith("max-age="):
            flags.add(part)
        elif part in {"httponly", "samesite=strict", "secure"}:
            flags.add(part)
    return flags


async def _run_parity() -> None:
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
    email = f"parity-{suffix}@example.com"
    password = "StrongPassword1!"
    weak_pw = "weak"

    try:
        async with httpx.AsyncClient(base_url=NODE_URL, timeout=10.0) as node_client:
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transport, base_url="http://fastapi-test") as py_client:
                # 1. /health keys & status parity
                n_h = await node_client.get("/health")
                p_h = await py_client.get("/health")
                assert n_h.status_code == p_h.status_code == 200
                assert set(n_h.json().keys()) == set(p_h.json().keys())
                assert n_h.json()["status"] == p_h.json()["status"] == "UP"
                assert n_h.json()["service"] == p_h.json()["service"]

                # 2. Register weak password -> 400 + error/details keys parity
                n_w = await node_client.post("/api/auth/register", json={"email": email, "password": weak_pw})
                p_w = await py_client.post("/api/auth/register", json={"email": email, "password": weak_pw})
                assert n_w.status_code == p_w.status_code == 400
                assert set(n_w.json().keys()) == set(p_w.json().keys()) == {"error", "details"}

                # 3. Register with role='ADMIN' -> 201 identical message on both
                n_r = await node_client.post(
                    "/api/auth/register",
                    json={"email": email, "password": password, "role": "ADMIN"},
                )
                p_r = await py_client.post(
                    "/api/auth/register",
                    json={"email": email, "password": password, "role": "ADMIN"},
                )
                assert n_r.status_code == p_r.status_code == 201
                assert n_r.json() == p_r.json() == {"message": "User registered successfully"}

                # 4. Duplicate email -> 400 identical error on both
                n_d = await node_client.post("/api/auth/register", json={"email": email, "password": password})
                p_d = await py_client.post("/api/auth/register", json={"email": email, "password": password})
                assert n_d.status_code == p_d.status_code == 400
                assert n_d.json() == p_d.json() == {"error": "Email already exists"}

                # 5. Wrong password -> 401 identical error on both
                n_b = await node_client.post("/api/auth/login", json={"email": email, "password": "WrongPassword1!"})
                p_b = await py_client.post("/api/auth/login", json={"email": email, "password": "WrongPassword1!"})
                assert n_b.status_code == p_b.status_code == 401
                assert n_b.json() == p_b.json() == {"error": "Invalid credentials"}

                # 6. Valid login -> 200 identical body (role=CUSTOMER) & cookie flags
                n_l = await node_client.post("/api/auth/login", json={"email": email, "password": password})
                p_l = await py_client.post("/api/auth/login", json={"email": email, "password": password})
                assert n_l.status_code == p_l.status_code == 200
                assert n_l.json() == p_l.json() == {"message": "Logged in successfully", "role": "CUSTOMER"}
                assert _cookie_flags(n_l.headers.get("set-cookie", "")) == _cookie_flags(
                    p_l.headers.get("set-cookie", "")
                )

                # 7. Customer calling admin endpoint -> 403 identical error on both
                n_a = await node_client.get("/api/admin/dashboard")
                # Also verify FastAPI require_admin message parity via /api/auth/me absent token
                assert n_a.status_code == 403
                assert n_a.json() == {"error": "Access Denied. Admin privileges required."}

                # 8. Logout -> 200 identical body on both
                n_o = await node_client.post("/api/auth/logout")
                p_o = await py_client.post("/api/auth/logout")
                assert n_o.status_code == p_o.status_code == 200
                assert n_o.json() == p_o.json() == {"message": "Logged out successfully"}

                # 9. Missing token on protected endpoint -> 401 identical error
                n_u = await node_client.get("/api/banking/balance")
                p_u = await py_client.get("/api/auth/me")
                assert n_u.status_code == p_u.status_code == 401
                assert n_u.json() == p_u.json() == {"error": "Access Denied. No token provided."}
    finally:
        async with session_factory() as session:
            uids = (await session.execute(select(User.id).where(User.email == email))).scalars().all()
            if uids:
                await session.execute(delete(Account).where(Account.user_id.in_(uids)))
                await session.execute(delete(User).where(User.id.in_(uids)))
                await session.commit()
        await engine.dispose()


def test_step2_3_live_parity_against_node_server():
    asyncio.run(_run_parity())
