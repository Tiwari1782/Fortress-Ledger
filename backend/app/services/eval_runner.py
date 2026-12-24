"""Stubbed evaluation runner for Phase 3 (stores versioned results in DB or JSON).

In Phase 4, the baseline single agent replaces the stub scorer and the CI
regression gate turns on.
"""

import json
import time
import uuid
from decimal import Decimal
from pathlib import Path
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.ai import EvalResult, EvalRun

DEFAULT_DATASET_PATH = (
    Path(__file__).resolve().parents[3] / "evals" / "datasets" / "seeded_fraud_labels.json"
)


def load_eval_cases(dataset_path: Path | None = None, limit: int = 15) -> list[dict[str, Any]]:
    path = dataset_path or DEFAULT_DATASET_PATH
    if not path.exists():
        return []
    raw = json.loads(path.read_text(encoding="utf-8"))
    cases = raw.get("cases", [])
    return cases[:limit] if limit > 0 else cases


def _stub_score_case(case: dict[str, Any]) -> dict[str, Any]:
    t0 = time.perf_counter()
    case_id = str(case.get("case_id", "UNKNOWN"))
    typology = str(case.get("typology", "UNKNOWN"))
    expected = str(case.get("expected_risk", "HIGH")).upper()

    # Deterministic stub: intentionally misses a small slice so failed-case UI has real entries.
    missed = typology in ("STRUCTURING", "MULE_ACCOUNT") and case_id.endswith(("02", "07", "11"))
    if missed:
        actual = "MEDIUM" if typology == "MULE_ACCOUNT" else "LOW"
        passed = False
        score = Decimal("0.4500")
        reason = "Stub scorer missed pattern; awaiting Phase 4 MCP tools & real agent."
    else:
        actual = expected
        passed = True
        score = Decimal("0.8800")
        reason = "Stub scorer matched expected risk label (demo data)."

    latency_ms = max(1, int((time.perf_counter() - t0) * 1000) + 12)
    return {
        "case_id": case_id,
        "typology": typology,
        "expected_risk": expected,
        "actual_risk": actual,
        "passed": passed,
        "score": score,
        "latency_ms": latency_ms,
        "reason": reason,
    }


def evaluate_stub_cases(
    version: str = "v0-stub",
    dataset_path: Path | None = None,
    limit: int = 15,
) -> dict[str, Any]:
    cases = load_eval_cases(dataset_path=dataset_path, limit=limit)
    results = [_stub_score_case(c) for c in cases]
    total = len(results)
    passed_count = sum(1 for r in results if r["passed"])
    failed_count = total - passed_count
    accuracy = (
        (Decimal(passed_count) / Decimal(total)).quantize(Decimal("0.0001"))
        if total
        else Decimal("0.0000")
    )
    avg_latency = int(sum(r["latency_ms"] for r in results) / total) if total else 0

    return {
        "version": version,
        "runner_type": "stub",
        "model_version": "stub-v0",
        "prompt_version": "p0",
        "case_count": total,
        "passed_count": passed_count,
        "failed_count": failed_count,
        "accuracy": accuracy,
        "relevance": Decimal("0.7800") if total else Decimal("0.0000"),
        "consistency": Decimal("0.8500") if total else Decimal("0.0000"),
        "total_cost_usd": Decimal("0.0000"),
        "avg_latency_ms": avg_latency,
        "demo": True,
        "results": results,
    }


async def run_and_persist_stub_eval(
    db: AsyncSession,
    version: str = "v0-stub",
    dataset_path: Path | None = None,
    limit: int = 15,
) -> dict[str, Any]:
    summary = evaluate_stub_cases(version=version, dataset_path=dataset_path, limit=limit)
    run_id = uuid.uuid4()
    eval_run = EvalRun(
        id=run_id,
        version=summary["version"],
        runner_type=summary["runner_type"],
        model_version=summary["model_version"],
        prompt_version=summary["prompt_version"],
        case_count=summary["case_count"],
        passed_count=summary["passed_count"],
        failed_count=summary["failed_count"],
        accuracy=summary["accuracy"],
        relevance=summary["relevance"],
        consistency=summary["consistency"],
        total_cost_usd=summary["total_cost_usd"],
        avg_latency_ms=summary["avg_latency_ms"],
        demo=True,
    )
    db.add(eval_run)
    await db.flush()

    for r in summary["results"]:
        db.add(
            EvalResult(
                eval_run_id=run_id,
                case_id=r["case_id"],
                typology=r["typology"],
                expected_risk=r["expected_risk"],
                actual_risk=r["actual_risk"],
                passed=r["passed"],
                score=r["score"],
                latency_ms=r["latency_ms"],
                reason=r["reason"],
            )
        )
    await db.commit()
    return {
        "id": str(run_id),
        "version": summary["version"],
        "runner_type": summary["runner_type"],
        "model_version": summary["model_version"],
        "prompt_version": summary["prompt_version"],
        "case_count": summary["case_count"],
        "passed_count": summary["passed_count"],
        "failed_count": summary["failed_count"],
        "accuracy": float(summary["accuracy"]),
        "relevance": float(summary["relevance"]),
        "consistency": float(summary["consistency"]),
        "total_cost_usd": float(summary["total_cost_usd"]),
        "avg_latency_ms": summary["avg_latency_ms"],
        "demo": True,
        "failed_cases": [
            {
                "case_id": r["case_id"],
                "typology": r["typology"],
                "expected_risk": r["expected_risk"],
                "actual_risk": r["actual_risk"],
                "reason": r["reason"],
                "version": summary["version"],
            }
            for r in summary["results"]
            if not r["passed"]
        ],
    }


async def run_real_agent_evals(
    version: str = "p4-baseline",
    limit: int = 6,
    dataset_path: Path | None = None,
) -> dict[str, Any]:
    """Run real Phase 4 investigator agent on fraud + normal accounts (never exposes labels).

    Rate limits, timeouts, and errors count strictly as FAIL (never pass/skip).
    """
    from sqlalchemy import select
    from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

    from app.core.config import get_settings
    from app.core.database import build_async_engine
    from app.models.core import Account
    from app.services.investigator_agent import run_real_investigation

    cases = load_eval_cases(dataset_path=dataset_path, limit=max(1, limit))
    engine = build_async_engine(get_settings().database_url)
    sm = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)

    results: list[dict[str, Any]] = []
    run_id = uuid.uuid4()
    total_latency = 0

    try:
        async with sm() as db:
            # Map fraud account numbers outside the agent prompt strictly for grading.
            fraud_accts = {a for c in cases for a in c.get("accounts", [])}
            all_accts = (await db.execute(select(Account))).scalars().all()
            acct_by_no = {a.account_no: a for a in all_accts}
            normal_accts = [a for a in all_accts if a.account_no not in fraud_accts][:2]

            # Build balanced small evaluation set (fraud cases + normal controls).
            eval_targets: list[tuple[str, str, str, Account]] = []
            for c in cases:
                if len(eval_targets) >= max(1, limit - len(normal_accts)):
                    break
                acct_no = (c.get("accounts") or [None])[0]
                acc = acct_by_no.get(acct_no)
                if acc is not None:
                    eval_targets.append((c["case_id"], c["typology"], c.get("expected_risk", "HIGH"), acc))
            for idx, n_acc in enumerate(normal_accts):
                eval_targets.append((f"NORMAL-{idx + 1:02d}", "NORMAL_CONTROL", "LOW", n_acc))

            for case_id, typology, expected_risk, acc in eval_targets:
                t0 = time.perf_counter()
                try:
                    out = await run_real_investigation(
                        db=db,
                        account_id_str=str(acc.id),
                        requested_by="eval-runner",
                        caller_role="ADMIN",
                    )
                    dur = int((time.perf_counter() - t0) * 1000)
                    total_latency += dur
                    actual = str(out.get("risk_level", "ERROR")).upper()
                    passed = out.get("status") == "DONE" and (
                        (expected_risk == "HIGH" and actual in {"HIGH", "MEDIUM"})
                        or (expected_risk == "LOW" and actual == "LOW")
                    )
                    reason = out.get("summary") or "Evaluated by real agent."
                except Exception as exc:
                    dur = int((time.perf_counter() - t0) * 1000)
                    total_latency += dur
                    actual = "ERROR"
                    passed = False
                    reason = f"Failed/rate-limited (counted as FAIL): {type(exc).__name__}: {str(exc)[:160]}"

                results.append(
                    {
                        "case_id": case_id,
                        "typology": typology,
                        "expected_risk": expected_risk,
                        "actual_risk": actual,
                        "passed": passed,
                        "score": Decimal("1.0000") if passed else Decimal("0.0000"),
                        "latency_ms": dur,
                        "reason": reason,
                    }
                )

            total = len(results)
            passed_count = sum(1 for r in results if r["passed"])
            failed_count = total - passed_count
            accuracy = (
                (Decimal(passed_count) / Decimal(total)).quantize(Decimal("0.0001"))
                if total
                else Decimal("0.0000")
            )
            avg_lat = int(total_latency / total) if total else 0

            db.add(
                EvalRun(
                    id=run_id,
                    version=version,
                    runner_type="real",
                    model_version=(get_settings().llm_model or "gemini-2.5-flash")[:64],
                    prompt_version="p4-single-v1",
                    case_count=total,
                    passed_count=passed_count,
                    failed_count=failed_count,
                    accuracy=accuracy,
                    relevance=accuracy,
                    consistency=accuracy,
                    total_cost_usd=Decimal("0.0000"),
                    avg_latency_ms=avg_lat,
                    demo=False,
                )
            )
            await db.flush()
            for r in results:
                db.add(EvalResult(eval_run_id=run_id, **r))
            await db.commit()

            return {
                "id": str(run_id),
                "version": version,
                "runner_type": "real",
                "case_count": total,
                "passed_count": passed_count,
                "failed_count": failed_count,
                "accuracy": float(accuracy),
                "total_cost_usd": 0.0,
                "avg_latency_ms": avg_lat,
                "demo": False,
                "failed_cases": [r["case_id"] for r in results if not r["passed"]],
            }
    finally:
        await engine.dispose()
