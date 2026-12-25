"""Non-destructive Part 1 eval case generator: expands LAUNDERING_RING to >=10 cases
and builds evals/datasets/eval_suite_v2.json with 25 normal accounts (incl. hard innocents).

Safety rules:
- Strictly additive: NEVER deletes existing rows or touches old eval results.
- Labels live ONLY in evals/datasets/eval_suite_v2.json (hidden from the agent).
- Re-runnable: skips rings already present in eval_suite_v2.json.
- Uses Decimal arithmetic for all balance updates.
"""

import asyncio
import json
import sys
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import get_settings
from app.core.database import build_async_engine
from app.models.core import Account, Transaction

ROOT = Path(__file__).resolve().parents[2]
OLD_LABELS = ROOT / "evals" / "datasets" / "seeded_fraud_labels.json"
NEW_SUITE = ROOT / "evals" / "datasets" / "eval_suite_v2.json"

# 6 varied laundering ring specs (added on top of 5 existing = 11 total).
NEW_RING_SPECS = [
    {"case_id": "FRAUD-RING-06", "amount": Decimal("3250.00"), "hops": 3, "step_min": 14, "hours_ago": 38},
    {"case_id": "FRAUD-RING-07", "amount": Decimal("4890.00"), "hops": 3, "step_min": 28, "hours_ago": 62},
    {"case_id": "FRAUD-RING-08", "amount": Decimal("7120.00"), "hops": 4, "step_min": 22, "hours_ago": 90},
    {"case_id": "FRAUD-RING-09", "amount": Decimal("2480.00"), "hops": 3, "step_min": 45, "hours_ago": 115},
    {"case_id": "FRAUD-RING-10", "amount": Decimal("8750.00"), "hops": 4, "step_min": 18, "hours_ago": 140},
    {"case_id": "FRAUD-RING-11", "amount": Decimal("5640.00"), "hops": 3, "step_min": 35, "hours_ago": 168},
]


async def main() -> None:
    if not OLD_LABELS.exists():
        raise SystemExit(f"Missing {OLD_LABELS}")
    old_data = json.loads(OLD_LABELS.read_text(encoding="utf-8"))
    old_cases = old_data.get("cases", [])
    existing_fraud_accts = {a for c in old_cases for a in c.get("accounts", [])}

    engine = build_async_engine(get_settings().database_url)
    sm = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)

    new_ring_cases: list[dict] = []
    normal_cases: list[dict] = []

    try:
        async with sm() as db:
            all_accts = (
                await db.execute(select(Account).order_by(Account.account_no.asc()))
            ).scalars().all()
            free_accts = [a for a in all_accts if a.account_no not in existing_fraud_accts]

            # Check if eval_suite_v2 already created the new rings so re-runs stay idempotent.
            already_created = set()
            if NEW_SUITE.exists():
                prev = json.loads(NEW_SUITE.read_text(encoding="utf-8"))
                for c in prev.get("cases", []):
                    if c["case_id"].startswith("FRAUD-RING-") and c["case_id"] not in {x["case_id"] for x in old_cases}:
                        already_created.add(c["case_id"])
                        new_ring_cases.append(c)

            cursor = 0
            now = datetime.now(timezone.utc)
            ring_used_accts: set[str] = {a for c in new_ring_cases for a in c.get("accounts", [])}

            for spec in NEW_RING_SPECS:
                if spec["case_id"] in already_created:
                    continue
                # Pick distinct active accounts with sufficient balance, or skip safely.
                hops = spec["hops"]
                group: list[Account] = []
                while cursor < len(free_accts) and len(group) < hops:
                    cand = free_accts[cursor]
                    cursor += 1
                    if cand.account_no not in ring_used_accts and cand.status == "ACTIVE":
                        group.append(cand)
                if len(group) < hops:
                    raise SystemExit(f"Not enough free ACTIVE accounts for {spec['case_id']}")

                tx_ids: list[str] = []
                base_ts = now - timedelta(hours=spec["hours_ago"])
                for i in range(hops):
                    snd = group[i]
                    rcv = group[(i + 1) % hops]
                    amt = (spec["amount"] - Decimal(i * 45)).quantize(Decimal("0.01"))
                    ts = base_ts + timedelta(minutes=i * spec["step_min"])
                    tid = uuid.uuid4()
                    db.add(
                        Transaction(
                            id=tid,
                            sender_id=snd.id,
                            receiver_id=rcv.id,
                            amount=amt,
                            type="TRANSFER",
                            category="Wire Transfer",
                            created_at=ts,
                        )
                    )
                    # Keep exact Decimal net balance: outgoing - incoming.
                    snd.balance = (Decimal(str(snd.balance)) - amt).quantize(Decimal("0.01"))
                    rcv.balance = (Decimal(str(rcv.balance)) + amt).quantize(Decimal("0.01"))
                    tx_ids.append(str(tid))

                await db.commit()
                acct_nos = [g.account_no for g in group]
                ring_used_accts.update(acct_nos)
                new_ring_cases.append(
                    {
                        "case_id": spec["case_id"],
                        "typology": "LAUNDERING_RING",
                        "accounts": acct_nos,
                        "transaction_ids": tx_ids,
                        "expected_risk": "HIGH",
                        "difficulty": "standard",
                        "description": f"{hops}-hop closed loop, ~${spec['amount']} every {spec['step_min']}m",
                    }
                )

            # Build 25 distinct normal control accounts (including 8 hard innocent look-alikes).
            all_fraud_accts = existing_fraud_accts | ring_used_accts
            clean_accts = [a for a in all_accts if a.account_no not in all_fraud_accts]
            if len(clean_accts) < 25:
                raise SystemExit(f"Need 25 clean normal accounts, only found {len(clean_accts)}")

            # Score clean accounts by tx_count so the busiest ones serve as hard innocent controls.
            tx_counts: dict = {}
            rows = (
                await db.execute(
                    text(
                        """
                        SELECT a.id, COUNT(t.id) AS cnt
                        FROM accounts a
                        LEFT JOIN transactions t ON t.sender_id = a.id OR t.receiver_id = a.id
                        WHERE a.account_no = ANY(:nos)
                        GROUP BY a.id
                        """
                    ),
                    {"nos": [a.account_no for a in clean_accts]},
                )
            ).all()
            for r in rows:
                tx_counts[r.id] = int(r.cnt or 0)

            ranked_normals = sorted(clean_accts, key=lambda a: tx_counts.get(a.id, 0), reverse=True)
            chosen_normals = ranked_normals[:25]

            for idx, acc in enumerate(chosen_normals):
                is_hard = idx < 8
                normal_cases.append(
                    {
                        "case_id": f"NORMAL-V2-{idx + 1:02d}",
                        "typology": "NORMAL_CONTROL",
                        "accounts": [acc.account_no],
                        "transaction_ids": [],
                        "expected_risk": "LOW",
                        "difficulty": "hard_innocent" if is_hard else "standard",
                        "description": (
                            f"High-activity innocent account ({tx_counts.get(acc.id, 0)} tx, no fraud hits)"
                            if is_hard
                            else f"Standard normal account ({tx_counts.get(acc.id, 0)} tx)"
                        ),
                    }
                )
    finally:
        await engine.dispose()

    # Combine all fraud cases (old 65 + 6 new laundering rings = 71) + 25 normal = 96 total.
    combined: list[dict] = []
    for c in old_cases:
        combined.append(
            {
                **c,
                "difficulty": c.get("difficulty", "standard"),
                "description": c.get("description", f"Seeded {c['typology'].lower().replace('_', ' ')} case"),
            }
        )
    combined.extend(new_ring_cases)
    combined.extend(normal_cases)

    # Deterministic balanced split into `dev` and frozen `held_out_frozen`.
    by_typ: dict[str, list[dict]] = {}
    for c in combined:
        by_typ.setdefault(c["typology"], []).append(c)

    final_cases: list[dict] = []
    for typ in sorted(by_typ.keys()):
        grp = sorted(by_typ[typ], key=lambda x: x["case_id"])
        for i, c in enumerate(grp):
            c["split"] = "dev" if (i % 2 == 0) else "held_out_frozen"
            final_cases.append(c)

    counts_by_typ = {k: len(v) for k, v in sorted(by_typ.items())}
    counts_by_split = {
        "dev": sum(1 for c in final_cases if c["split"] == "dev"),
        "held_out_frozen": sum(1 for c in final_cases if c["split"] == "held_out_frozen"),
    }
    payload = {
        "dataset": "eval_suite_v2",
        "version": "v2",
        "total_cases": len(final_cases),
        "counts_by_typology": counts_by_typ,
        "counts_by_split": counts_by_split,
        "hard_innocent_count": sum(1 for c in final_cases if c.get("difficulty") == "hard_innocent"),
        "cases": final_cases,
    }
    NEW_SUITE.parent.mkdir(parents=True, exist_ok=True)
    NEW_SUITE.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(json.dumps({
        "dataset": payload["dataset"],
        "total_cases": payload["total_cases"],
        "counts_by_typology": counts_by_typ,
        "counts_by_split": counts_by_split,
        "hard_innocent_count": payload["hard_innocent_count"],
        "new_rings_added": len(new_ring_cases),
    }, indent=2))


if __name__ == "__main__":
    asyncio.run(main())
