"""Unit tests for eval_suite_v2 dataset integrity and truthful KPI computation."""

import json
from pathlib import Path

from app.services.eval_metrics import compute_binary_metrics, compute_percentile

SUITE_V2 = Path(__file__).resolve().parents[2] / "evals" / "datasets" / "eval_suite_v2.json"


def test_eval_suite_v2_counts_and_disjoint_splits():
    assert SUITE_V2.exists(), "eval_suite_v2.json must exist"
    data = json.loads(SUITE_V2.read_text(encoding="utf-8"))
    counts = data["counts_by_typology"]

    for fraud_type in [
        "LAUNDERING_RING",
        "STRUCTURING",
        "RAPID_TRANSFERS",
        "IMPOSSIBLE_TRAVEL",
        "MULE_ACCOUNT",
    ]:
        assert counts.get(fraud_type, 0) >= 10, f"{fraud_type} must have >=10 cases"

    assert counts.get("NORMAL_CONTROL", 0) >= 25
    assert data.get("hard_innocent_count", 0) >= 5

    cases = data["cases"]
    dev_ids = {c["case_id"] for c in cases if c["split"] == "dev"}
    frozen_ids = {c["case_id"] for c in cases if c["split"] == "held_out_frozen"}
    assert dev_ids and frozen_ids
    assert dev_ids.isdisjoint(frozen_ids)


def test_compute_binary_metrics_truthful_and_strict():
    rows = [
        {"expected_risk": "HIGH", "actual_risk": "HIGH", "passed": True, "latency_ms": 1000, "reason": "ok"},
        {"expected_risk": "HIGH", "actual_risk": "MEDIUM", "passed": True, "latency_ms": 1500, "reason": "partial"},
        {"expected_risk": "HIGH", "actual_risk": "LOW", "passed": False, "latency_ms": 2000, "reason": "wrong_reasoning"},
        {"expected_risk": "LOW", "actual_risk": "HIGH", "passed": False, "latency_ms": 3000, "reason": "wrong_reasoning"},
        {"expected_risk": "LOW", "actual_risk": "LOW", "passed": True, "latency_ms": 4000, "reason": "ok"},
        {"expected_risk": "HIGH", "actual_risk": "INCOMPLETE", "passed": False, "latency_ms": 5000, "reason": "cause=timeout"},
        {"expected_risk": "LOW", "actual_risk": "ERROR", "passed": False, "latency_ms": 6000, "reason": "cause=rate_limit"},
    ]
    m = compute_binary_metrics(rows)
    assert m["case_count"] == 7
    assert m["passed_count"] == 3
    assert m["exact_match_count"] == 2
    assert m["partial_match_count"] == 1
    assert m["fraud_total"] == 4
    assert m["tp"] == 2
    assert m["fp"] == 1
    assert m["tn"] == 1
    assert m["fn"] == 2  # 1 missed fraud + 1 incomplete fraud
    assert m["incomplete_count"] == 1
    assert m["rate_limit_count"] == 1
    assert m["completion_rate"] == 0.7143
    assert m["p95_latency_ms"] == 6000
    assert compute_percentile([], 95) is None


def test_exact_match_and_normal_counts_for_dev_six_cases():
    rows = [
        {"expected_risk": "HIGH", "actual_risk": "HIGH", "passed": True, "latency_ms": 20000, "reason": "ok"},
        {"expected_risk": "HIGH", "actual_risk": "HIGH", "passed": True, "latency_ms": 21000, "reason": "ok"},
        {"expected_risk": "HIGH", "actual_risk": "HIGH", "passed": True, "latency_ms": 22000, "reason": "ok"},
        {"expected_risk": "HIGH", "actual_risk": "MEDIUM", "passed": True, "latency_ms": 25000, "reason": "partial"},
        {"expected_risk": "LOW", "actual_risk": "LOW", "passed": True, "latency_ms": 18000, "reason": "ok"},
        {"expected_risk": "LOW", "actual_risk": "LOW", "passed": True, "latency_ms": 19000, "reason": "ok"},
    ]
    m = compute_binary_metrics(rows)
    assert m["case_count"] == 6
    assert m["passed_count"] == 6
    assert m["exact_match_count"] == 5
    assert m["partial_match_count"] == 1
    assert m["fraud_total"] == 4
    assert m["normal_total"] == 2
    assert m["fp"] == 0
    assert m["tn"] == 2
