"""CLI entry point for the Phase 3 stubbed evaluation runner (used by CI & local checks).

Usage (from backend/):
  python -m scripts.run_evals --stub --version v0-stub --limit 15
"""

import argparse
import json

from app.services.eval_runner import evaluate_stub_cases


def main() -> None:
    parser = argparse.ArgumentParser(description="Run LedgerSentinel evaluation suite.")
    parser.add_argument("--stub", action="store_true", help="Run deterministic Phase 3 stub scorer.")
    parser.add_argument("--version", default="v0-stub")
    parser.add_argument("--limit", type=int, default=15)
    args = parser.parse_args()

    if not args.stub:
        raise SystemExit("Only --stub is available in Phase 3. Real agent evals arrive in Phase 4.")

    out = evaluate_stub_cases(version=args.version, limit=args.limit)
    printable = {
        "version": out["version"],
        "runner_type": out["runner_type"],
        "case_count": out["case_count"],
        "passed_count": out["passed_count"],
        "failed_count": out["failed_count"],
        "accuracy": float(out["accuracy"]),
        "relevance": float(out["relevance"]),
        "consistency": float(out["consistency"]),
        "total_cost_usd": float(out["total_cost_usd"]),
        "avg_latency_ms": out["avg_latency_ms"],
        "demo": True,
    }
    print(json.dumps(printable, indent=2))
    if out["case_count"] == 0:
        raise SystemExit("Eval dataset is empty.")


if __name__ == "__main__":
    main()
