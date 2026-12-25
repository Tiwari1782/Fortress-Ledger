"""Truthful evaluation KPI computation (no invented defaults; None when unmeasured)."""

from decimal import Decimal
from typing import Any


def compute_percentile(values: list[int], pct: float) -> int | None:
    if not values:
        return None
    ordered = sorted(values)
    idx = int(round((pct / 100.0) * (len(ordered) - 1)))
    idx = max(0, min(len(ordered) - 1, idx))
    return int(ordered[idx])


def compute_binary_metrics(results: list[dict[str, Any]]) -> dict[str, Any]:
    """Compute truthful classification + operational KPIs from eval results.

    - Fraud expected = HIGH/MEDIUM; predicted positive = HIGH/MEDIUM (on DONE runs).
    - Normal expected = LOW; predicted positive = HIGH/MEDIUM (false alarm).
    - Timed-out, rate-limited, or errored cases count as NOT passed and NOT completed.
    """
    total = len(results)
    if total == 0:
        return {
            "case_count": 0,
            "passed_count": 0,
            "failed_count": 0,
            "tp": 0,
            "fp": 0,
            "tn": 0,
            "fn": 0,
            "incomplete_count": 0,
            "rate_limit_count": 0,
            "accuracy": None,
            "precision": None,
            "recall": None,
            "f1": None,
            "completion_rate": None,
            "avg_latency_ms": None,
            "p95_latency_ms": None,
        }

    tp = fp = tn = fn = 0
    passed = 0
    exact_match = 0
    partial_match = 0
    fraud_total = 0
    normal_total = 0
    incomplete = 0
    rate_limited = 0
    latencies: list[int] = []

    for r in results:
        exp = str(r.get("expected_risk", "")).upper()
        act = str(r.get("actual_risk", "")).upper()
        reason = str(r.get("reason") or "").lower()
        is_passed = bool(r.get("passed"))
        if is_passed:
            passed += 1
        lat = int(r.get("latency_ms") or 0)
        if lat > 0:
            latencies.append(lat)

        exp_pos = exp in {"HIGH", "MEDIUM"}
        if exp_pos:
            fraud_total += 1
        else:
            normal_total += 1

        if act == "INCOMPLETE" or "cause=timeout" in reason:
            incomplete += 1
            if exp_pos:
                fn += 1
            continue
        if act == "ERROR" or "cause=rate_limit" in reason:
            rate_limited += 1
            if exp_pos:
                fn += 1
            continue

        if act == exp:
            exact_match += 1
        elif exp == "HIGH" and act == "MEDIUM":
            partial_match += 1

        pred_pos = act in {"HIGH", "MEDIUM"}
        if exp_pos and pred_pos:
            tp += 1
        elif not exp_pos and pred_pos:
            fp += 1
        elif not exp_pos and not pred_pos:
            tn += 1
        else:
            fn += 1

    completed = total - incomplete - rate_limited
    accuracy = round(passed / total, 4)
    exact_match_rate = round(exact_match / total, 4)
    precision = round(tp / (tp + fp), 4) if (tp + fp) > 0 else None
    recall = round(tp / (tp + fn), 4) if (tp + fn) > 0 else None
    f1 = (
        round((2 * precision * recall) / (precision + recall), 4)
        if (precision is not None and recall is not None and (precision + recall) > 0)
        else None
    )
    completion_rate = round(completed / total, 4)
    avg_lat = int(sum(latencies) / len(latencies)) if latencies else None
    p95_lat = compute_percentile(latencies, 95.0)

    return {
        "case_count": total,
        "passed_count": passed,
        "failed_count": total - passed,
        "exact_match_count": exact_match,
        "partial_match_count": partial_match,
        "exact_match_rate": exact_match_rate,
        "fraud_total": fraud_total,
        "normal_total": normal_total,
        "tp": tp,
        "fp": fp,
        "tn": tn,
        "fn": fn,
        "incomplete_count": incomplete,
        "rate_limit_count": rate_limited,
        "accuracy": accuracy,
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "completion_rate": completion_rate,
        "avg_latency_ms": avg_lat,
        "p95_latency_ms": p95_lat,
    }


def score_decimal(val: float | None) -> Decimal:
    return Decimal(str(val)).quantize(Decimal("0.0001")) if val is not None else Decimal("0.0000")
