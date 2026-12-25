"""CLI entry point for Phase 3/4 evaluation runner + CI regression gate.

Usage (from backend/):
  python -m scripts.run_evals --stub --version v0-stub --limit 15 --gate-min-accuracy 0.70
  python -m scripts.run_evals --real --version p4-baseline --split dev --limit 6
  python -m scripts.run_evals --real --dataset v2 --split dev --batch-size 5 --resume evals/checkpoints/dev.json
  python -m scripts.run_evals --real --dataset v2 --split dev --list-only
"""

import argparse
import asyncio
import json
from pathlib import Path

from app.services.eval_runner import evaluate_stub_cases, run_real_agent_evals

DATASET_PATHS = {
    "v1": Path(__file__).resolve().parents[2] / "evals" / "datasets" / "seeded_fraud_labels.json",
    "v2": Path(__file__).resolve().parents[2] / "evals" / "datasets" / "eval_suite_v2.json",
}


def _list_dataset_cases(dataset_path: Path, split: str) -> None:
    raw = json.loads(dataset_path.read_text(encoding="utf-8"))
    cases = raw.get("cases", [])
    if split != "all":
        cases = [c for c in cases if c.get("split") == split]
    summary = {
        "dataset": dataset_path.name,
        "split": split,
        "count": len(cases),
        "cases": [
            {
                "case_id": c["case_id"],
                "typology": c["typology"],
                "expected_risk": c.get("expected_risk"),
                "difficulty": c.get("difficulty", "standard"),
                "split": c.get("split", "unspecified"),
            }
            for c in cases
        ],
    }
    print(json.dumps(summary, indent=2))


def main() -> None:
    parser = argparse.ArgumentParser(description="Run LedgerSentinel evaluation suite.")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--stub", action="store_true", help="Run deterministic stub scorer.")
    mode.add_argument("--real", action="store_true", help="Run real Phase 4 investigator agent.")
    parser.add_argument("--dataset", choices=["v1", "v2"], default="v1")
    parser.add_argument("--version", default="v0-stub")
    parser.add_argument("--limit", type=int, default=6)
    parser.add_argument("--batch-size", type=int, default=0, help="Max cases to run in this batch (0 = all).")
    parser.add_argument("--resume", default=None, help="Path to checkpoint JSON for resuming interrupted runs.")
    parser.add_argument("--list-only", action="store_true", help="Print case list without running the agent.")
    parser.add_argument(
        "--split",
        choices=["dev", "held_out", "held_out_v2", "held_out_frozen", "all"],
        default="dev",
        help="Dataset split for real evals.",
    )
    parser.add_argument(
        "--gate-min-accuracy",
        type=float,
        default=None,
        help="Fail with non-zero exit code if accuracy is below this threshold.",
    )
    args = parser.parse_args()
    ds_path = DATASET_PATHS[args.dataset]

    if args.list_only:
        _list_dataset_cases(ds_path, args.split)
        return

    if args.stub:
        out = evaluate_stub_cases(version=args.version, dataset_path=ds_path, limit=args.limit)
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
            run_real_agent_evals(
                version=args.version,
                limit=args.limit,
                split=args.split,
                dataset_path=ds_path,
                batch_size=args.batch_size,
                resume_path=Path(args.resume) if args.resume else None,
            )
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
