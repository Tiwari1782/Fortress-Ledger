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


def split_eval_cases(
    cases: list[dict[str, Any]],
    split: str = "dev",
) -> list[dict[str, Any]]:
    """Deterministically partition fraud cases into disjoint splits.

    - `dev`: idx % 2 == 0
    - `held_out`: idx % 2 == 1 (previously inspected in p4-fix-heldout)
    - `held_out_v2`: idx % 4 == 3 (fresh unseen holdout never used before)
    - `all`: all cases
    """
    if split == "all":
        return list(cases)
    by_type: dict[str, list[dict[str, Any]]] = {}
    for c in cases:
        t = str(c.get("typology", "UNKNOWN"))
        by_type.setdefault(t, []).append(c)

    selected: list[dict[str, Any]] = []
    for t in sorted(by_type.keys()):
        group = by_type[t]
        for idx, case in enumerate(group):
            if split == "dev" and (idx % 2) == 0:
                selected.append(case)
            elif split == "held_out" and (idx % 2) == 1 and (idx % 4) != 3:
                selected.append(case)
            elif split == "held_out_v2" and (idx % 4) == 3:
                selected.append(case)
    return selected


def _classify_failure_cause(out: dict[str, Any] | None, exc: Exception | None = None) -> str:
    """Classify a failed eval case as timeout, rate_limit, missing_data, or wrong_reasoning."""
    if exc is not None:
        txt = f"{type(exc).__name__}: {exc}".lower()
        if "429" in txt or "rate" in txt or "quota" in txt or "resourceexhausted" in txt:
            return "rate_limit"
        if "timeout" in txt or "timed out" in txt:
            return "timeout"
        return "missing_data"

    assert out is not None
    fc = str(out.get("failure_cause") or "").lower()
    if fc in {"timeout", "step_limit"}:
        return "timeout"
    if fc == "rate_limit":
        return "rate_limit"
    if fc == "provider_error":
        return "rate_limit"

    tools_called = out.get("tools_called") or []
    summary_low = str(out.get("summary") or "").lower()
    if len(tools_called) == 0 or "found': false" in summary_low or '"found": false' in summary_low:
        return "missing_data"
    return "wrong_reasoning"


async def run_real_agent_evals(
    version: str = "p4-baseline",
    limit: int = 6,
    split: str = "dev",
    dataset_path: Path | None = None,
    batch_size: int = 0,
    resume_path: Path | None = None,
) -> dict[str, Any]:
    """Run real Phase 4 investigator agent on fraud + normal accounts (never exposes labels).

    - Supports explicit `split` tags in `eval_suite_v2.json` (`dev` / `held_out_frozen`)
      as well as legacy `seeded_fraud_labels.json` splits.
    - Supports `batch_size` and `resume_path` checkpointing for free-tier rate limits.
    - Rate limits, timeouts, skipped, and errored cases NEVER count as passes.
    """
    from sqlalchemy import select
    from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

    from app.core.config import get_settings
    from app.core.database import build_async_engine
    from app.models.core import Account
    from app.services.eval_metrics import compute_binary_metrics
    from app.services.investigator_agent import run_real_investigation

    all_cases = load_eval_cases(dataset_path=dataset_path, limit=0)
    fraud_accts = {
        a for c in all_cases if c.get("typology") != "NORMAL_CONTROL" for a in c.get("accounts", [])
    }
    has_explicit_split = any("split" in c for c in all_cases)
    if has_explicit_split:
        split_cases = [c for c in all_cases if split == "all" or c.get("split") == split]
    else:
        split_cases = split_eval_cases(all_cases, split=split)

    checkpoint: dict[str, dict[str, Any]] = {}
    if resume_path and resume_path.exists():
        loaded = json.loads(resume_path.read_text(encoding="utf-8"))
        checkpoint = {r["case_id"]: r for r in loaded.get("results", [])}

    engine = build_async_engine(get_settings().database_url)
    sm = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)

    results: list[dict[str, Any]] = []
    failed_details: list[dict[str, Any]] = []
    run_id = uuid.uuid4()
    total_latency = 0
    false_alarms = 0
    missed_fraud = 0
    incomplete_count = 0
    rate_limit_count = 0
    batch_executed = 0

    try:
        async with sm() as db:
            # Map accounts outside the agent prompt strictly for grading.
            all_accts = (await db.execute(select(Account).order_by(Account.account_no.asc()))).scalars().all()
            acct_by_no = {a.account_no: a for a in all_accts}
            eval_targets: list[tuple[str, str, str, Account]] = []

            if has_explicit_split:
                target_pool = split_cases[:limit] if limit > 0 else split_cases
                for c in target_pool:
                    acct_no = (c.get("accounts") or [None])[0]
                    acc = acct_by_no.get(acct_no)
                    if acc is not None:
                        eval_targets.append((c["case_id"], c["typology"], c.get("expected_risk", "HIGH"), acc))
            else:
                all_normals = [a for a in all_accts if a.account_no not in fraud_accts]
                if split == "dev":
                    normal_pool = all_normals[0::4]
                elif split == "held_out":
                    normal_pool = all_normals[1::4]
                elif split == "held_out_v2":
                    normal_pool = all_normals[3::4]
                else:
                    normal_pool = all_normals

                n_normals = min(2, max(1, limit // 3), len(normal_pool))
                n_fraud = max(1, limit - n_normals)
                seen_ids: set[str] = set()
                by_typ: dict[str, list[dict[str, Any]]] = {}
                for c in split_cases:
                    by_typ.setdefault(str(c.get("typology", "UNKNOWN")), []).append(c)
                typ_keys = sorted(by_typ.keys())
                round_idx = 0
                while len(eval_targets) < n_fraud and typ_keys:
                    added_any = False
                    for tk in typ_keys:
                        if len(eval_targets) >= n_fraud:
                            break
                        grp = by_typ[tk]
                        if round_idx < len(grp):
                            c = grp[round_idx]
                            acct_no = (c.get("accounts") or [None])[0]
                            acc = acct_by_no.get(acct_no)
                            if acc is not None and c["case_id"] not in seen_ids:
                                seen_ids.add(c["case_id"])
                                eval_targets.append((c["case_id"], c["typology"], c.get("expected_risk", "HIGH"), acc))
                                added_any = True
                    if not added_any:
                        break
                    round_idx += 1

                prefix = (
                    "DEV-NORMAL" if split == "dev"
                    else ("HO2-NORMAL" if split == "held_out_v2"
                          else ("HO-NORMAL" if split == "held_out" else "NORMAL"))
                )
                for idx, n_acc in enumerate(normal_pool[:n_normals]):
                    eval_targets.append((f"{prefix}-{idx + 1:02d}", "NORMAL_CONTROL", "LOW", n_acc))

            for case_id, typology, expected_risk, acc in eval_targets:
                if case_id in checkpoint:
                    prev = checkpoint[case_id]
                    results.append(
                        {
                            "case_id": prev["case_id"],
                            "typology": prev["typology"],
                            "expected_risk": prev["expected_risk"],
                            "actual_risk": prev["actual_risk"],
                            "passed": bool(prev["passed"]),
                            "score": Decimal(str(prev["score"])),
                            "latency_ms": int(prev["latency_ms"]),
                            "reason": prev["reason"],
                        }
                    )
                    total_latency += int(prev["latency_ms"])
                    continue

                if batch_size > 0 and batch_executed >= batch_size:
                    break
                batch_executed += 1

                t0 = time.perf_counter()
                tools_called: list[str] = []
                cause: str | None = None
                try:
                    out = await run_real_investigation(
                        db=db,
                        account_id_str=str(acc.id),
                        requested_by="eval-runner",
                        caller_role="ADMIN",
                    )
                    dur = int((time.perf_counter() - t0) * 1000)
                    total_latency += dur
                    tools_called = list(out.get("tools_called") or [])
                    actual = str(out.get("risk_level", "ERROR")).upper()
                    status = str(out.get("status", "FAILED")).upper()

                    passed = status == "DONE" and (
                        (expected_risk == "HIGH" and actual in {"HIGH", "MEDIUM"})
                        or (expected_risk == "LOW" and actual == "LOW")
                    )
                    summary_txt = str(out.get("summary") or "Evaluated by real agent.")
                    if not passed:
                        cause = _classify_failure_cause(out)
                        if cause == "timeout":
                            incomplete_count += 1
                        elif cause == "rate_limit":
                            rate_limit_count += 1
                        elif expected_risk == "LOW" and actual in {"HIGH", "MEDIUM"}:
                            false_alarms += 1
                        elif expected_risk == "HIGH" and actual == "LOW":
                            missed_fraud += 1
                    reason = (
                        f"tools={','.join(tools_called) or 'none'}"
                        + (f" | cause={cause}" if cause else "")
                        + f" | {summary_txt}"
                    )
                except Exception as exc:
                    dur = int((time.perf_counter() - t0) * 1000)
                    total_latency += dur
                    actual = "ERROR"
                    passed = False
                    cause = _classify_failure_cause(None, exc=exc)
                    if cause == "timeout":
                        incomplete_count += 1
                    elif cause == "rate_limit":
                        rate_limit_count += 1
                    reason = f"tools=none | cause={cause} | {type(exc).__name__}: {str(exc)[:160]}"

                results.append(
                    {
                        "case_id": case_id,
                        "typology": typology,
                        "expected_risk": expected_risk,
                        "actual_risk": actual,
                        "passed": passed,
                        "score": Decimal("1.0000") if passed else Decimal("0.0000"),
                        "latency_ms": dur,
                        "reason": reason[:1000],
                    }
                )
                if not passed:
                    failed_details.append(
                        {
                            "case_id": case_id,
                            "typology": typology,
                            "expected_risk": expected_risk,
                            "actual_risk": actual,
                            "tools_called": tools_called,
                            "cause": cause,
                            "latency_ms": dur,
                            "reason": reason[:500],
                        }
                    )
                if resume_path:
                    resume_path.parent.mkdir(parents=True, exist_ok=True)
                    resume_path.write_text(
                        json.dumps(
                            {
                                "version": version,
                                "split": split,
                                "results": [
                                    {**row, "score": float(row["score"])} for row in results
                                ],
                            },
                            indent=2,
                        ),
                        encoding="utf-8",
                    )

            metrics = compute_binary_metrics(results)
            total = len(results)
            passed_count = metrics["passed_count"]
            failed_count = metrics["failed_count"]
            accuracy = Decimal(str(metrics["accuracy"] or 0)).quantize(Decimal("0.0001"))
            avg_lat = metrics["avg_latency_ms"] or 0
            cfg_model = get_settings().llm_model.strip() or "gemini-2.5-flash"

            db.add(
                EvalRun(
                    id=run_id,
                    version=version,
                    runner_type="real",
                    model_version=cfg_model[:64],
                    prompt_version="p4-react-v4",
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
                "split": split,
                "runner_type": "real",
                "model_version": cfg_model,
                "case_count": total,
                "passed_count": passed_count,
                "failed_count": failed_count,
                "false_alarms": false_alarms,
                "missed_fraud": missed_fraud,
                "incomplete_count": incomplete_count,
                "rate_limit_count": rate_limit_count,
                "accuracy": float(accuracy),
                "precision": metrics["precision"],
                "recall": metrics["recall"],
                "f1": metrics["f1"],
                "completion_rate": metrics["completion_rate"],
                "p95_latency_ms": metrics["p95_latency_ms"],
                "total_cost_usd": 0.0,
                "avg_latency_ms": avg_lat,
                "resumed_count": len(checkpoint),
                "batch_executed": batch_executed,
                "demo": False,
                "failed_cases": failed_details,
            }
    finally:
        await engine.dispose()
