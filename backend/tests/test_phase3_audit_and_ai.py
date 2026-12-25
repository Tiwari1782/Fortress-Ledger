"""Phase 3 tests: append-only audit logs, external hash anchor, stub eval runner, and AI RBAC."""

import asyncio
from pathlib import Path
from tempfile import TemporaryDirectory

import pytest
from dotenv import dotenv_values
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.database import build_async_engine
from app.core.security import AUTH_COOKIE_NAME, create_access_token
from app.main import app
from app.services.ai_stub_service import mask_account_no, mask_email
from app.services.audit_anchor import save_audit_tip_anchor, verify_audit_tip_anchor, write_anchor_payload
from app.services.eval_runner import evaluate_stub_cases, run_and_persist_stub_eval
from tests.test_step2_3_live import require_separate_test_db_url


def test_masking_helpers():
    assert mask_account_no("FL1000000017") == "FL******0017"
    assert mask_email("cust017@example.com") == "c***7@example.com"


def test_stub_eval_runner_cli_shape():
    out = evaluate_stub_cases(version="v0-test-stub", limit=15)
    assert out["case_count"] == 15
    assert out["passed_count"] + out["failed_count"] == 15
    assert out["total_cost_usd"] == 0
    assert out["demo"] is True
    assert out["failed_count"] >= 1


def test_all_ai_routes_reject_unauthenticated_and_customer():
    client = TestClient(app)
    routes = [
        ("GET", "/api/admin/ai/accounts"),
        ("GET", "/api/admin/ai/runs"),
        ("POST", "/api/admin/ai/runs"),
        ("GET", "/api/admin/ai/evals"),
        ("POST", "/api/admin/ai/evals/run-stub"),
        ("GET", "/api/admin/ai/audit"),
        ("POST", "/api/admin/ai/audit/anchor"),
        ("GET", "/api/admin/ai/approvals"),
        ("POST", "/api/admin/ai/approvals/00000000-0000-0000-0000-000000000000/decision"),
    ]
    for method, path in routes:
        res = client.request(method, path, json={} if method == "POST" else None)
        assert res.status_code == 401, f"{method} {path} returned {res.status_code}"

    cust_token = create_access_token("00000000-0000-0000-0000-000000000099", "CUSTOMER")
    client.cookies.set(AUTH_COOKIE_NAME, cust_token)
    for method, path in routes:
        res = client.request(method, path, json={} if method == "POST" else None)
        assert res.status_code == 403, f"customer {method} {path} returned {res.status_code}"


def test_ws_ai_rejects_customer():
    client = TestClient(app)
    cust_token = create_access_token("00000000-0000-0000-0000-000000000099", "CUSTOMER")
    client.cookies.set(AUTH_COOKIE_NAME, cust_token)
    with pytest.raises(Exception):
        with client.websocket_connect("/ws/ai", headers={"origin": "http://localhost:5173"}):
            pass


def test_phase3_live_append_only_anchor_and_stub_eval():
    async def _run():
        test_url = require_separate_test_db_url()
        engine = build_async_engine(test_url)
        session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
        try:
            async with session_factory() as db:
                # 1. audit_logs UPDATE & DELETE must be blocked by append-only trigger.
                row_id = await db.scalar(text("SELECT id FROM audit_logs ORDER BY id DESC LIMIT 1"))
                assert row_id is not None

                with pytest.raises(DBAPIError):
                    await db.execute(
                        text("UPDATE audit_logs SET action = 'TAMPER' WHERE id = :id"),
                        {"id": row_id},
                    )
                await db.rollback()

                with pytest.raises(DBAPIError):
                    await db.execute(
                        text("DELETE FROM audit_logs WHERE id = :id"),
                        {"id": row_id},
                    )
                await db.rollback()

                # 2. External hash anchor MATCH & DRIFT detection.
                with TemporaryDirectory() as tmp:
                    anchor_path = Path(tmp) / "audit_tip.json"
                    missing = await verify_audit_tip_anchor(db, anchor_path=anchor_path)
                    assert missing["status"] == "MISSING"

                    saved = await save_audit_tip_anchor(db, anchor_path=anchor_path)
                    assert saved["status"] == "SAVED"

                    matched = await verify_audit_tip_anchor(db, anchor_path=anchor_path)
                    assert matched["status"] == "MATCH"

                    write_anchor_payload(saved["last_id"], "0" * 64, anchor_path=anchor_path)
                    drifted = await verify_audit_tip_anchor(db, anchor_path=anchor_path)
                    assert drifted["status"] == "DRIFT"

                    blocked = await save_audit_tip_anchor(db, anchor_path=anchor_path)
                    assert blocked["status"] == "BLOCKED_TAMPERED"

                # 3. Persist stub eval run by version.
                eval_out = await run_and_persist_stub_eval(db, version="v0-pytest-stub", limit=15)
                assert eval_out["case_count"] == 15
                assert eval_out["demo"] is True

                # 4. Verify ai_audit_logs append-only & hash-chained.
                await db.execute(
                    text(
                        """
                        INSERT INTO ai_audit_logs (run_id, seq, node, status, action)
                        VALUES ('pytest-run', 1, 'orchestrator', 'done', 'PYTEST_CHECK')
                        """
                    )
                )
                await db.commit()
                ai_row = (
                    await db.execute(
                        text(
                            "SELECT id, prev_hash, chain_hash FROM ai_audit_logs "
                            "WHERE run_id = 'pytest-run' ORDER BY id DESC LIMIT 1"
                        )
                    )
                ).first()
                assert ai_row is not None and ai_row.chain_hash is not None

                with pytest.raises(DBAPIError):
                    await db.execute(
                        text("DELETE FROM ai_audit_logs WHERE id = :id"),
                        {"id": ai_row.id},
                    )
                await db.rollback()
        finally:
            await engine.dispose()

    asyncio.run(_run())
