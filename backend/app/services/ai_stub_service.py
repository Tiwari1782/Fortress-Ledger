"""Phase 3 stubbed investigation runner & PII masking helpers (admin-only)."""

import asyncio
import time
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.ai import AgentRun, AIAuditLog, ProposedAction
from app.models.core import Account, FraudSummary, SpatialFraudLog, Transaction, User
from app.services.ws_manager import ws_manager


def mask_account_no(account_no: str) -> str:
    if len(account_no) <= 4:
        return "****"
    return f"{account_no[:2]}{'*' * max(2, len(account_no) - 6)}{account_no[-4:]}"


def mask_email(email: str) -> str:
    if "@" not in email:
        return "***"
    local, domain = email.split("@", 1)
    head = local[0] if local else "*"
    tail = local[-1] if len(local) > 2 else ""
    return f"{head}***{tail}@{domain}"


async def list_masked_accounts(db: AsyncSession, limit: int = 50) -> list[dict[str, Any]]:
    rows = (
        await db.execute(
            select(Account.id, Account.account_no, Account.status, User.email)
            .join(User, User.id == Account.user_id)
            .order_by(Account.account_no.asc())
            .limit(limit)
        )
    ).all()
    return [
        {
            "account_id": str(r.id),
            "account_no": r.account_no,
            "account_masked": mask_account_no(r.account_no),
            "email_masked": mask_email(r.email),
            "status": r.status,
        }
        for r in rows
    ]


async def run_stub_investigation(
    db: AsyncSession,
    account_id_str: str | None,
    requested_by: str,
    simulate_fail: bool = False,
) -> dict[str, Any]:
    """Run a Phase 3 stub investigation using real read-only masked DB counts.

    Streams real events matching the /ws/ai contract and writes every step to
    the append-only ai_audit_logs table. Never modifies balances or freezes accounts.
    """
    acct: Account | None = None
    if account_id_str:
        try:
            aid = uuid.UUID(account_id_str)
            acct = await db.scalar(select(Account).where(Account.id == aid))
        except ValueError:
            acct = None
    if acct is None:
        acct = await db.scalar(select(Account).order_by(Account.account_no.asc()).limit(1))

    masked = mask_account_no(acct.account_no) if acct else "FL******0000"
    run_uuid = uuid.uuid4()
    run_id = str(run_uuid)

    agent_run = AgentRun(
        id=run_uuid,
        target_account_masked=masked,
        target_account_id=acct.id if acct else None,
        requested_by=requested_by,
        status="RUNNING",
        demo=True,
    )
    db.add(agent_run)
    await db.flush()

    seq = 0

    async def emit_step(
        node: str,
        edge: str | None,
        status: str,
        action: str,
        tool: str,
        duration_ms: int,
        reason: str,
        data_ref: str,
        decision: str | None = None,
    ) -> None:
        nonlocal seq
        seq += 1
        ts = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
        event = {
            "run_id": run_id,
            "seq": seq,
            "timestamp": ts,
            "node": node,
            "edge": edge,
            "status": status,
            "action": action,
            "tool": tool,
            "duration_ms": duration_ms,
            "reason": reason,
            "data_ref": data_ref,
            "demo": True,
        }
        db.add(
            AIAuditLog(
                run_id=run_id,
                seq=seq,
                actor=requested_by,
                node=node,
                edge=edge,
                status=status,
                action=action,
                tool=tool,
                data_ref=data_ref,
                decision=decision,
                reason=reason,
                model_version="stub-v0",
                prompt_version="p0",
                duration_ms=duration_ms,
                demo=True,
            )
        )
        await db.flush()
        await ws_manager.emit_to_admins("ai_event", event)

    # Step 1: Plan
    t0 = time.perf_counter()
    await emit_step(
        node="orchestrator",
        edge=None,
        status="thinking",
        action="Planning read-only AML check",
        tool="stub_planner",
        duration_ms=max(1, int((time.perf_counter() - t0) * 1000)),
        reason=f"Target {masked} selected by admin (Demo data).",
        data_ref=f"run:{run_id[:8]}",
        decision="PLAN",
    )
    await asyncio.sleep(0.05)

    # Step 2: Transaction count (real DB read, masked)
    t1 = time.perf_counter()
    tx_count = 0
    if acct is not None:
        tx_count = int(
            await db.scalar(
                select(func.count(Transaction.id)).where(
                    or_(Transaction.sender_id == acct.id, Transaction.receiver_id == acct.id)
                )
            )
            or 0
        )
    await emit_step(
        node="transaction",
        edge="orchestrator->transaction",
        status="working",
        action="Checking ledger transactions",
        tool="ledger_query_stub",
        duration_ms=max(1, int((time.perf_counter() - t1) * 1000)),
        reason="Count account activity using static parameterized SQL.",
        data_ref=f"masked_tx_count={tx_count}",
    )
    await emit_step(
        node="transaction",
        edge="transaction->mcp_ledger",
        status="done",
        action="Transaction summary collected",
        tool="mcp_ledger",
        duration_ms=max(1, int((time.perf_counter() - t1) * 1000)),
        reason="Read-only ledger check complete (no PII exposed).",
        data_ref=f"count={tx_count}",
    )

    # Step 3: Network & fraud signals (or simulated failure)
    t2 = time.perf_counter()
    if simulate_fail:
        await emit_step(
            node="network",
            edge="orchestrator->network",
            status="failed",
            action="Network trace aborted (simulated)",
            tool="mcp_files",
            duration_ms=max(1, int((time.perf_counter() - t2) * 1000)),
            reason="Simulated failure requested; no side effects executed.",
            data_ref="error=SIMULATED_FAILURE",
            decision="ABORT",
        )
        await emit_step(
            node="orchestrator",
            edge=None,
            status="failed",
            action="Run ended in failed state",
            tool="stub_planner",
            duration_ms=1,
            reason="Graceful halt after tool failure.",
            data_ref=f"run:{run_id[:8]}",
            decision="FAILED",
        )
        agent_run.status = "FAILED"
        agent_run.summary = f"Demo run failed cleanly on network check for {masked}."
        agent_run.finished_at = datetime.now(timezone.utc)
        await db.commit()
        return {
            "id": run_id,
            "target_account_masked": masked,
            "status": "FAILED",
            "summary": agent_run.summary,
            "evidence": [],
            "demo": True,
        }

    fs_hits = 0
    sp_hits = 0
    if acct is not None:
        fs_hits = int(
            await db.scalar(
                select(func.count(FraudSummary.id)).where(FraudSummary.sender_id == acct.id)
            )
            or 0
        )
        sp_hits = int(
            await db.scalar(
                select(func.count(SpatialFraudLog.id)).where(SpatialFraudLog.user_id == acct.user_id)
            )
            or 0
        )
    await emit_step(
        node="network",
        edge="orchestrator->network",
        status="done",
        action="Checked fraud summary & spatial logs",
        tool="mcp_files",
        duration_ms=max(1, int((time.perf_counter() - t2) * 1000)),
        reason="Read existing DB risk signals for target account.",
        data_ref=f"fraud_summary={fs_hits}, spatial_logs={sp_hits}",
    )

    # Step 4: Policy placeholder (Phase 5)
    t3 = time.perf_counter()
    await emit_step(
        node="policy",
        edge="orchestrator->policy",
        status="done",
        action="Policy check (placeholder for Phase 5 RAG)",
        tool="mcp_web",
        duration_ms=max(1, int((time.perf_counter() - t3) * 1000)),
        reason="pgvector AML policy retrieval arrives in Phase 5.",
        data_ref="stub:AML-POLICY-PLACEHOLDER",
    )

    # Step 5: Report & proposed action (never auto-executes)
    evidence = [
        f"account:{masked}",
        f"tx_count:{tx_count}",
        f"fraud_summary_hits:{fs_hits}",
        f"spatial_log_hits:{sp_hits}",
        "AML-POLICY-PLACEHOLDER (Phase 5)",
    ]
    flagged = fs_hits > 0 or sp_hits > 0 or tx_count >= 15
    summary = (
        f"Demo report for {masked}: {tx_count} transactions, {fs_hits} fraud summary hit(s), "
        f"{sp_hits} impossible-travel log(s). "
        + (
            "Proposed action queued for human approval (no auto-freeze)."
            if flagged
            else "No elevated DB signals found in stub check."
        )
    )

    t4 = time.perf_counter()
    await emit_step(
        node="report",
        edge="orchestrator->report",
        status="done",
        action="Assembled masked case file",
        tool="mcp_api",
        duration_ms=max(1, int((time.perf_counter() - t4) * 1000)),
        reason="Report cites real DB counts; agents never move money or freeze accounts.",
        data_ref=f"flagged={flagged}",
        decision="PROPOSE_REVIEW" if flagged else "NO_ACTION",
    )
    await emit_step(
        node="orchestrator",
        edge=None,
        status="done",
        action="Investigation run complete",
        tool="stub_planner",
        duration_ms=1,
        reason="All Phase 3 stub steps persisted to append-only ai_audit_logs.",
        data_ref=f"run:{run_id[:8]}",
        decision="DONE",
    )

    agent_run.status = "DONE"
    agent_run.summary = summary
    agent_run.evidence_json = evidence
    agent_run.finished_at = datetime.now(timezone.utc)

    proposed_id = None
    if flagged:
        proposal = ProposedAction(
            run_id=run_uuid,
            target_masked=masked,
            action_type="FLAG_FOR_ANALYST_REVIEW",
            stated_reason=summary,
            evidence_json=evidence,
            status="PENDING",
            demo=True,
        )
        db.add(proposal)
        await db.flush()
        proposed_id = str(proposal.id)

    await db.commit()
    return {
        "id": run_id,
        "target_account_masked": masked,
        "status": "DONE",
        "summary": summary,
        "evidence": evidence,
        "proposed_action_id": proposed_id,
        "demo": True,
    }
