"""Phase 3 AI Command Center API routes + authenticated admin-only /ws/ai stream."""

import uuid
from datetime import datetime, timezone
from typing import Any

import jwt
from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.ws import _origin_allowed
from app.core.database import get_db
from app.core.security import AUTH_COOKIE_NAME, decode_access_token, require_admin
from app.models.ai import AgentRun, AIAuditLog, EvalResult, EvalRun, ProposedAction
from app.mcp.registry import discover_all_tools
from app.services.ai_stub_service import list_masked_accounts, run_stub_investigation
from app.services.audit_anchor import save_audit_tip_anchor, verify_audit_tip_anchor
from app.services.eval_runner import run_and_persist_stub_eval
from app.services.investigator_agent import CURRENT_PROMPT_VERSION, run_real_investigation
from app.services.ws_manager import ws_manager

router = APIRouter(tags=["ai"])
admin_ai = APIRouter(prefix="/api/admin/ai", tags=["ai"], dependencies=[Depends(require_admin)])


class StartRunRequest(BaseModel):
    account_id: str | None = None
    simulate_fail: bool = False
    mode: str = Field(default="stub", pattern="^(stub|real)$")


class RunStubEvalRequest(BaseModel):
    version: str = Field(default="v0-stub", min_length=1, max_length=64)
    limit: int = Field(default=15, ge=1, le=65)


class ApprovalDecisionRequest(BaseModel):
    decision: str = Field(..., pattern="^(APPROVED|REJECTED)$")
    note: str | None = Field(default=None, max_length=500)


@admin_ai.get("/tools")
async def get_discovered_tools() -> list[dict[str, Any]]:
    return await discover_all_tools()


@admin_ai.get("/accounts")
async def get_masked_accounts(db: AsyncSession = Depends(get_db)) -> list[dict[str, Any]]:
    return await list_masked_accounts(db)


@admin_ai.get("/runs")
async def get_runs(db: AsyncSession = Depends(get_db)) -> list[dict[str, Any]]:
    rows = (
        await db.execute(select(AgentRun).order_by(desc(AgentRun.started_at)).limit(25))
    ).scalars().all()
    return [
        {
            "id": str(r.id),
            "target_account_masked": r.target_account_masked,
            "status": r.status,
            "summary": r.summary,
            "evidence": r.evidence_json or [],
            "demo": r.demo,
            "started_at": r.started_at.isoformat() if r.started_at else None,
            "finished_at": r.finished_at.isoformat() if r.finished_at else None,
        }
        for r in rows
    ]


@admin_ai.get("/runs/{run_id}/events")
async def get_run_events(run_id: str, db: AsyncSession = Depends(get_db)) -> list[dict[str, Any]]:
    rows = (
        await db.execute(
            select(AIAuditLog)
            .where(AIAuditLog.run_id == run_id)
            .order_by(AIAuditLog.seq.asc(), AIAuditLog.id.asc())
        )
    ).scalars().all()
    return [
        {
            "run_id": r.run_id,
            "seq": r.seq,
            "timestamp": r.created_at.isoformat() if r.created_at else None,
            "node": r.node,
            "edge": r.edge,
            "status": r.status,
            "action": r.action,
            "tool": r.tool,
            "duration_ms": r.duration_ms,
            "reason": r.reason,
            "data_ref": r.data_ref,
            "decision": r.decision,
            "model_version": r.model_version,
            "prompt_version": r.prompt_version,
            "prev_hash": r.prev_hash,
            "chain_hash": r.chain_hash,
            "demo": r.demo,
        }
        for r in rows
    ]


@admin_ai.post("/runs")
async def start_run(
    payload: StartRunRequest,
    admin: dict = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    if payload.mode == "real" and not payload.simulate_fail:
        return await run_real_investigation(
            db=db,
            account_id_str=payload.account_id,
            requested_by=str(admin["id"]),
            caller_role=str(admin["role"]),
        )
    return await run_stub_investigation(
        db=db,
        account_id_str=payload.account_id,
        requested_by=str(admin["id"]),
        simulate_fail=payload.simulate_fail,
    )


@admin_ai.get("/evals")
async def get_evals(run_id: str | None = None, db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    from app.services.eval_metrics import compute_binary_metrics

    runs = (
        await db.execute(select(EvalRun).order_by(desc(EvalRun.created_at)).limit(30))
    ).scalars().all()
    all_results: list[dict[str, Any]] = []
    failed_cases: list[dict[str, Any]] = []
    selected_run = None
    if runs:
        if run_id:
            selected_run = next((r for r in runs if str(r.id) == run_id), runs[0])
        else:
            selected_run = runs[0]
        res_rows = (
            await db.execute(
                select(EvalResult)
                .where(EvalResult.eval_run_id == selected_run.id)
                .order_by(EvalResult.id.asc())
                .limit(200)
            )
        ).scalars().all()
        all_results = [
            {
                "case_id": r.case_id,
                "typology": r.typology,
                "expected_risk": r.expected_risk,
                "actual_risk": r.actual_risk,
                "passed": bool(r.passed),
                "score": float(r.score),
                "latency_ms": int(r.latency_ms),
                "reason": r.reason,
                "version": selected_run.version,
            }
            for r in res_rows
        ]
        failed_cases = [r for r in all_results if not r["passed"]]
    metrics = compute_binary_metrics(all_results)
    # Consistency is only truthful when measured over 3 repeats (not yet run).
    metrics["consistency"] = None
    # Compute real per-run pass rate, fraud caught, and normal cleared from stored EvalResult rows.
    run_series_map: dict[str, dict[str, Any]] = {}
    if runs:
        run_ids = [r.id for r in runs]
        per_run_rows: dict[str, list[dict[str, Any]]] = {}
        bulk_res = (
            await db.execute(
                select(EvalResult).where(EvalResult.eval_run_id.in_(run_ids))
            )
        ).scalars().all()
        for row in bulk_res:
            per_run_rows.setdefault(str(row.eval_run_id), []).append(
                {
                    "expected_risk": row.expected_risk,
                    "actual_risk": row.actual_risk,
                    "passed": bool(row.passed),
                    "latency_ms": int(row.latency_ms),
                    "reason": row.reason,
                }
            )
        for r in runs:
            rid = str(r.id)
            rm = compute_binary_metrics(per_run_rows.get(rid, []))
            f_tot = rm.get("fraud_total", 0)
            n_tot = rm.get("normal_total", 0)
            run_series_map[rid] = {
                "fraud_caught_rate": round(rm["tp"] / f_tot, 4) if f_tot > 0 else None,
                "fraud_caught_count": rm["tp"],
                "fraud_total": f_tot,
                "normal_cleared_rate": round(rm["tn"] / n_tot, 4) if n_tot > 0 else None,
                "normal_cleared_count": rm["tn"],
                "normal_total": n_tot,
            }

    return {
        "selected_run_id": str(selected_run.id) if selected_run else None,
        "metrics": metrics,
        "runs": [
            {
                "id": str(r.id),
                "version": r.version,
                "runner_type": r.runner_type,
                "model_version": r.model_version,
                "prompt_version": r.prompt_version,
                "case_count": r.case_count,
                "passed_count": r.passed_count,
                "failed_count": r.failed_count,
                "accuracy": float(r.accuracy),
                "relevance": float(r.relevance),
                "consistency": float(r.consistency),
                "total_cost_usd": float(r.total_cost_usd),
                "avg_latency_ms": r.avg_latency_ms,
                "demo": r.demo,
                "created_at": r.created_at.isoformat() if r.created_at else None,
                **run_series_map.get(str(r.id), {}),
            }
            for r in runs
        ],
        "results": all_results,
        "failed_cases": failed_cases,
    }


@admin_ai.post("/evals/run-stub")
async def trigger_stub_eval(
    payload: RunStubEvalRequest,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    result = await run_and_persist_stub_eval(db, version=payload.version, limit=payload.limit)
    await save_audit_tip_anchor(db)
    return result


@admin_ai.get("/audit")
async def get_ai_audit(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    anchor = await verify_audit_tip_anchor(db)
    rows = (
        await db.execute(select(AIAuditLog).order_by(desc(AIAuditLog.id)).limit(40))
    ).scalars().all()
    return {
        "anchor": anchor,
        "entries": [
            {
                "id": r.id,
                "run_id": r.run_id,
                "seq": r.seq,
                "actor": r.actor,
                "node": r.node,
                "edge": r.edge,
                "status": r.status,
                "action": r.action,
                "tool": r.tool,
                "data_ref": r.data_ref,
                "decision": r.decision,
                "reason": r.reason,
                "model_version": r.model_version,
                "prompt_version": r.prompt_version,
                "duration_ms": r.duration_ms,
                "demo": r.demo,
                "prev_hash": r.prev_hash,
                "chain_hash": r.chain_hash,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
    }


@admin_ai.post("/audit/anchor")
async def refresh_audit_anchor(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    res = await save_audit_tip_anchor(db)
    if res.get("status") == "BLOCKED_TAMPERED":
        raise HTTPException(status_code=409, detail=res.get("error") or "Anchor update blocked: tampering detected.")
    return res


@admin_ai.get("/approvals")
async def get_approvals(db: AsyncSession = Depends(get_db)) -> list[dict[str, Any]]:
    rows = (
        await db.execute(select(ProposedAction).order_by(desc(ProposedAction.created_at)).limit(100))
    ).scalars().all()
    run_ids = [str(r.run_id) for r in rows if r.run_id]
    prompt_by_run: dict[str, str] = {}
    if run_ids:
        audit_rows = (
            await db.execute(
                select(AIAuditLog.run_id, AIAuditLog.prompt_version)
                .where(AIAuditLog.run_id.in_(run_ids))
                .order_by(AIAuditLog.id.desc())
            )
        ).all()
        for rid, pv in audit_rows:
            if rid not in prompt_by_run and pv:
                prompt_by_run[rid] = pv

    # One open proposal per account: newer PENDING supersedes older PENDING non-destructively.
    seen_open_account: set[str] = set()
    out: list[dict[str, Any]] = []
    for r in rows:
        pv = prompt_by_run.get(str(r.run_id)) if r.run_id else None
        is_outdated = (not r.demo) and (pv != CURRENT_PROMPT_VERSION)
        superseded = False
        if r.status == "PENDING" and not is_outdated:
            if r.target_masked in seen_open_account:
                superseded = True
            else:
                seen_open_account.add(r.target_masked)
        out.append(
            {
                "id": str(r.id),
                "run_id": str(r.run_id) if r.run_id else None,
                "target_masked": r.target_masked,
                "action_type": r.action_type,
                "stated_reason": r.stated_reason,
                "evidence": r.evidence_json or [],
                "status": r.status,
                "prompt_version": pv,
                "outdated": is_outdated,
                "superseded": superseded,
                "outdated_reason": (
                    f"Generated under {pv or 'older prompt'} before loop-filter & false-alarm fix (audit history preserved)."
                    if is_outdated
                    else ("Superseded by a newer proposal for this account." if superseded else None)
                ),
                "decided_by": r.decided_by,
                "decided_at": r.decided_at.isoformat() if r.decided_at else None,
                "decision_note": r.decision_note,
                "demo": r.demo,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
        )
    return out


@admin_ai.post("/approvals/{action_id}/decision")
async def decide_approval(
    action_id: str,
    payload: ApprovalDecisionRequest,
    admin: dict = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    try:
        uid = uuid.UUID(action_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid approval ID") from exc

    row = await db.scalar(
        select(ProposedAction)
        .where(ProposedAction.id == uid)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Proposed action not found")
    if row.status != "PENDING":
        raise HTTPException(status_code=409, detail=f"Action already {row.status}")

    row.status = payload.decision
    row.decided_by = str(admin["id"])
    row.decided_at = datetime.now(timezone.utc)
    row.decision_note = payload.note

    db.add(
        AIAuditLog(
            run_id=str(row.run_id or row.id),
            seq=99,
            actor=str(admin["id"]),
            node="human_approval",
            edge=None,
            status="done",
            action=f"HUMAN_{payload.decision}",
            tool="rbac_approval",
            data_ref=row.target_masked,
            decision=payload.decision,
            reason=payload.note or f"Admin marked proposed action {payload.decision}.",
            model_version="human",
            prompt_version="n/a",
            duration_ms=0,
            demo=row.demo,
        )
    )
    await db.commit()
    return {
        "id": str(row.id),
        "status": row.status,
        "decided_by": row.decided_by,
        "decided_at": row.decided_at.isoformat() if row.decided_at else None,
        "decision_note": row.decision_note,
    }


@router.websocket("/ws/ai")
async def ai_websocket(websocket: WebSocket) -> None:
    origin = websocket.headers.get("origin")
    if not _origin_allowed(origin):
        await websocket.close(code=1008, reason="Origin not allowed")
        return

    token = websocket.cookies.get(AUTH_COOKIE_NAME)
    if not token:
        await websocket.close(code=1008, reason="Unauthorized")
        return

    try:
        payload = decode_access_token(token)
        user_id = str(payload["id"])
        role = str(payload["role"])
        exp = int(payload.get("exp", 0))
    except (jwt.PyJWTError, KeyError, ValueError, TypeError):
        await websocket.close(code=1008, reason="Invalid or expired token")
        return

    if role != "ADMIN":
        await websocket.close(code=1008, reason="Forbidden: admin only")
        return

    await ws_manager.connect(websocket, user_id=user_id, role=role, exp=exp)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        ws_manager.disconnect(websocket)


router.include_router(admin_ai)
