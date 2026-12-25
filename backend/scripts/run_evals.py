"""CLI entry point for Phase 3/4 evaluation runner + CI regression gate.

Usage (from backend/):
  python -m scripts.run_evals --stub --version v0-stub --limit 15 --gate-min-accuracy 0.70
  python -m scripts.run_evals --real --version p4-baseline --limit 6 --gate-min-accuracy 0.50
"""

import argparse
import asyncio
import json

from app.services.eval_runner import evaluate_stub_cases, run_real_agent_evals


def main() -> None:
    parser = argparse.ArgumentParser(description="Run LedgerSentinel evaluation suite.")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--stub", action="store_true", help="Run deterministic stub scorer.")
    mode.add_argument("--real", action="store_true", help="Run real Phase 4 investigator agent.")
    parser.add_argument("--version", default="v0-stub")
    parser.add_argument("--limit", type=int, default=6)
    parser.add_argument(
        "--split",
        choices=["dev", "held_out", "held_out_v2", "all"],
        default="dev",
        help="Dataset split for real evals (disjoint dev / held_out / held_out_v2).",
    )
    parser.add_argument(
        "--gate-min-accuracy",
        type=float,
        default=None,
        help="Fail with non-zero exit code if accuracy is below this threshold.",
    )
    args = parser.parse_args()

    if args.stub:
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
    else:
        printable = asyncio.run(
            run_real_agent_evals(version=args.version, limit=args.limit, split=args.split)
        )

    print(json.dumps(printable, indent=2))
    if printable["case_count"] == 0:
        raise SystemExit("Eval dataset is empty.")

    if args.gate_min_accuracy is not None and printable["accuracy"] < args.gate_min_accuracy:
        raise SystemExit(
            f"REGRESSION GATE FAILED: accuracy {printable['accuracy']:.4f} < {args.gate_min_accuracy:.4f}"
        )


if __name__ == "__main__":
    main()
