"""Deterministic synthetic banking & AML fraud dataset generator.

Generates:
- 2 admins and 50 customers with @example.com emails
- 500+ transactions over 6 months (normal + normal-but-unusual + 20 labelled fraud cases)
- Loans and scheduled transfers
- Exact Decimal-reconciled balances matching transaction history
- Separate ground-truth fraud labels dict (saved outside the DB in evals/datasets/)
"""

import random
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any

from app.core.security import hash_password

CITIES = {
    "NYC": (40.7128, -74.0060),
    "LON": (51.5074, -0.1278),
    "TYO": (35.6762, 139.6503),
    "BLR": (12.9716, 77.5946),
    "SFO": (37.7749, -122.4194),
    "SIN": (1.3521, 103.8198),
}

MERCHANTS = [
    ("CloudHost Pro", "Software"),
    ("Metro Grocer", "Groceries"),
    ("City Transit", "Transport"),
    ("Apex Electronics", "Retail"),
    ("Harbor Bistro", "Dining"),
    ("Summit Health", "Healthcare"),
    ("NorthStar Utilities", "Utilities"),
    ("BluePeak Travel", "Travel"),
    ("Freelance Invoice", "Income"),
    ("Vendor Settlement", "Business"),
]


def _uid(rng: random.Random) -> uuid.UUID:
    return uuid.UUID(int=rng.getrandbits(128), version=4)


def _money(val: float | str | Decimal) -> Decimal:
    return Decimal(str(val)).quantize(Decimal("0.01"))


def build_seed_bundle(admin_password: str, customer_password: str) -> dict[str, Any]:
    rng = random.Random(42)
    now = datetime.now(timezone.utc).replace(microsecond=0)
    six_months_ago = now - timedelta(days=180)

    admin_hash = hash_password(admin_password)
    cust_hash = hash_password(customer_password)

    users: list[dict[str, Any]] = []
    accounts: list[dict[str, Any]] = []
    transactions: list[dict[str, Any]] = []
    loans: list[dict[str, Any]] = []
    scheduled: list[dict[str, Any]] = []
    spatial_logs: list[dict[str, Any]] = []
    fraud_labels: list[dict[str, Any]] = []

    # Track balances strictly via Decimal from transaction legs.
    balances: dict[uuid.UUID, Decimal] = {}

    def record_tx(
        sender_id: uuid.UUID | None,
        receiver_id: uuid.UUID | None,
        amount: Decimal,
        tx_type: str,
        created_at: datetime,
        description: str,
        merchant: str | None = None,
        category: str | None = None,
        lat: float | None = None,
        lng: float | None = None,
    ) -> uuid.UUID:
        amt = _money(amount)
        assert amt > 0
        tx_id = _uid(rng)
        transactions.append(
            {
                "id": tx_id,
                "sender_id": sender_id,
                "receiver_id": receiver_id,
                "amount": amt,
                "type": tx_type,
                "lat": lat,
                "lng": lng,
                "description": description,
                "merchant": merchant,
                "category": category,
                "category_source": "RULE" if category else None,
                "created_at": created_at,
            }
        )
        if sender_id is not None:
            balances[sender_id] -= amt
        if receiver_id is not None:
            balances[receiver_id] += amt
        return tx_id

    # 2 Admins
    for i in range(1, 3):
        users.append(
            {
                "id": _uid(rng),
                "email": f"admin{i}@example.com",
                "password_hash": admin_hash,
                "role": "ADMIN",
                "created_at": six_months_ago,
            }
        )

    # 50 Customers + accounts
    cust_users: list[dict[str, Any]] = []
    cust_accounts: list[dict[str, Any]] = []
    for i in range(1, 51):
        uid = _uid(rng)
        aid = _uid(rng)
        created = six_months_ago + timedelta(hours=i)
        user = {
            "id": uid,
            "email": f"cust{i:02d}@example.com",
            "password_hash": cust_hash,
            "role": "CUSTOMER",
            "created_at": created,
        }
        acct_no = f"FL{1000000000 + i:010d}"
        acct = {
            "id": aid,
            "user_id": uid,
            "account_no": acct_no,
            "balance": Decimal("0.00"),
            "status": "ACTIVE",
            "created_at": created,
        }
        users.append(user)
        accounts.append(acct)
        cust_users.append(user)
        cust_accounts.append(acct)
        balances[aid] = Decimal("0.00")

        # Explicit initial capital deposit so balance == sum of tx legs.
        init_amt = _money(rng.randint(80000, 180000))
        record_tx(
            None,
            aid,
            init_amt,
            "DEPOSIT",
            created + timedelta(minutes=5),
            "Initial account funding",
            "Central Mint",
            "Deposit",
        )

    # Background normal activity (~480 transfers over 6 months)
    for _ in range(480):
        s_idx = rng.randrange(0, 50)
        r_idx = rng.randrange(0, 50)
        if s_idx == r_idx:
            r_idx = (r_idx + 1) % 50
        s_acc = cust_accounts[s_idx]
        r_acc = cust_accounts[r_idx]
        amt = _money(rng.uniform(25, 1800))
        if balances[s_acc["id"]] - amt < Decimal("500.00"):
            continue
        days_offset = rng.uniform(1, 175)
        ts = six_months_ago + timedelta(days=days_offset)
        merch, cat = rng.choice(MERCHANTS)
        city_lat, city_lng = CITIES["NYC"] if s_idx % 2 == 0 else CITIES["BLR"]
        record_tx(
            s_acc["id"],
            r_acc["id"],
            amt,
            "TRANSFER",
            ts,
            f"Payment to {merch}",
            merch,
            cat,
            city_lat,
            city_lng,
        )

    # Normal-but-unusual legitimate activity (so fraud isn't trivially obvious)
    for idx in (42, 43, 44):
        acc = cust_accounts[idx]
        record_tx(
            None,
            acc["id"],
            Decimal("22500.00"),
            "DEPOSIT",
            now - timedelta(days=12 - (idx - 42)),
            "Legitimate quarterly bonus / property escrow deposit",
            "Employer Payroll",
            "Income",
        )
    # Normal long-haul flight (~800 km/h, below 1,200 km/h trigger)
    flight_acc = cust_accounts[45]
    record_tx(
        flight_acc["id"],
        cust_accounts[46]["id"],
        Decimal("450.00"),
        "TRANSFER",
        now - timedelta(days=4, hours=10),
        "Airport lounge booking",
        "BluePeak Travel",
        "Travel",
        *CITIES["NYC"],
    )
    record_tx(
        flight_acc["id"],
        cust_accounts[46]["id"],
        Decimal("310.00"),
        "TRANSFER",
        now - timedelta(days=4, hours=2),
        "Hotel check-in London",
        "BluePeak Travel",
        "Travel",
        *CITIES["LON"],
    )

    # ── 20 Labelled Fraud Cases (4 per typology, stored ONLY in fraud_labels) ──

    # 1. Laundering rings (4 closed 3-hop cycles)
    for case_num in range(4):
        base = case_num * 3  # accounts 0..11
        ring = [cust_accounts[base], cust_accounts[base + 1], cust_accounts[base + 2]]
        amt = _money(6200 + case_num * 450)
        t0 = now - timedelta(days=6 + case_num, hours=5)
        tx_ids = []
        for hop in range(3):
            tx_ids.append(
                str(
                    record_tx(
                        ring[hop]["id"],
                        ring[(hop + 1) % 3]["id"],
                        amt - Decimal(hop * 50),
                        "TRANSFER",
                        t0 + timedelta(minutes=hop * 25),
                        f"Invoice settlement ref-{case_num}-{hop}",
                        "Vendor Settlement",
                        "Business",
                    )
                )
            )
        fraud_labels.append(
            {
                "case_id": f"FRAUD-RING-{case_num + 1:02d}",
                "typology": "LAUNDERING_RING",
                "accounts": [a["account_no"] for a in ring],
                "transaction_ids": tx_ids,
                "expected_risk": "HIGH",
            }
        )

    # 2. Structuring (4 accounts sending multiple just-under-$10,000 transfers)
    for case_num in range(4):
        src = cust_accounts[12 + case_num]
        dst = cust_accounts[28 + case_num]
        t0 = now - timedelta(days=9 + case_num)
        tx_ids = []
        for k in range(3):
            amt = _money(9500 + k * 140)
            tx_ids.append(
                str(
                    record_tx(
                        src["id"],
                        dst["id"],
                        amt,
                        "TRANSFER",
                        t0 + timedelta(hours=k * 6),
                        f"Consulting fee tranche {k + 1}",
                        "Freelance Invoice",
                        "Business",
                    )
                )
            )
        fraud_labels.append(
            {
                "case_id": f"FRAUD-STRUCT-{case_num + 1:02d}",
                "typology": "STRUCTURING",
                "accounts": [src["account_no"], dst["account_no"]],
                "transaction_ids": tx_ids,
                "expected_risk": "HIGH",
            }
        )

    # 3. Rapid velocity bursts (4 accounts firing 12 transfers in 30 minutes)
    for case_num in range(4):
        src = cust_accounts[16 + case_num]
        t0 = now - timedelta(minutes=45)
        tx_ids = []
        for k in range(12):
            dst = cust_accounts[(30 + k + case_num) % 50]
            if dst["id"] == src["id"]:
                dst = cust_accounts[(31 + k + case_num) % 50]
            tx_ids.append(
                str(
                    record_tx(
                        src["id"],
                        dst["id"],
                        _money(1200 + k * 35),
                        "TRANSFER",
                        t0 + timedelta(minutes=k * 2),
                        f"Rapid payout #{k + 1}",
                        "Vendor Settlement",
                        "Business",
                    )
                )
            )
        fraud_labels.append(
            {
                "case_id": f"FRAUD-VEL-{case_num + 1:02d}",
                "typology": "RAPID_TRANSFERS",
                "accounts": [src["account_no"]],
                "transaction_ids": tx_ids,
                "expected_risk": "HIGH",
            }
        )

    # 4. Impossible travel (4 cases logged in spatial_fraud_logs)
    pairs = [("NYC", "TYO"), ("LON", "SIN"), ("BLR", "SFO"), ("NYC", "SIN")]
    for case_num in range(4):
        src = cust_accounts[20 + case_num]
        src_user = cust_users[20 + case_num]
        c1, c2 = pairs[case_num]
        t0 = now - timedelta(days=2 + case_num, hours=3)
        prev_tx_id = record_tx(
            src["id"],
            cust_accounts[40 + case_num]["id"],
            Decimal("320.00"),
            "TRANSFER",
            t0,
            f"Purchase in {c1}",
            "Apex Electronics",
            "Retail",
            *CITIES[c1],
        )
        spatial_logs.append(
            {
                "user_id": src_user["id"],
                "attempted_tx_id": _uid(rng),
                "previous_lat": CITIES[c1][0],
                "previous_lng": CITIES[c1][1],
                "attempted_lat": CITIES[c2][0],
                "attempted_lng": CITIES[c2][1],
                "calculated_speed_kmh": Decimal("8450.00") + Decimal(case_num * 310),
                "created_at": t0 + timedelta(minutes=30),
            }
        )
        fraud_labels.append(
            {
                "case_id": f"FRAUD-TRAVEL-{case_num + 1:02d}",
                "typology": "IMPOSSIBLE_TRAVEL",
                "accounts": [src["account_no"]],
                "transaction_ids": [str(prev_tx_id)],
                "expected_risk": "HIGH",
            }
        )

    # 5. Mule accounts (4 pass-through accounts receiving from 3 senders & forwarding ~95%)
    for case_num in range(4):
        mule = cust_accounts[24 + case_num]
        sink = cust_accounts[47 + (case_num % 3)]
        t0 = now - timedelta(days=5 + case_num, hours=8)
        tx_ids = []
        total_in = Decimal("0.00")
        for s_off in range(3):
            sender = cust_accounts[35 + ((case_num * 2 + s_off) % 10)]
            amt = _money(2800 + s_off * 350)
            total_in += amt
            tx_ids.append(
                str(
                    record_tx(
                        sender["id"],
                        mule["id"],
                        amt,
                        "TRANSFER",
                        t0 + timedelta(minutes=s_off * 10),
                        f"Incoming mule transfer {s_off + 1}",
                        "Freelance Invoice",
                        "Business",
                    )
                )
            )
        fwd_amt = (total_in * Decimal("0.95")).quantize(Decimal("0.01"))
        tx_ids.append(
            str(
                record_tx(
                    mule["id"],
                    sink["id"],
                    fwd_amt,
                    "TRANSFER",
                    t0 + timedelta(minutes=50),
                    "Immediate pass-through payout",
                    "Vendor Settlement",
                    "Business",
                )
            )
        )
        fraud_labels.append(
            {
                "case_id": f"FRAUD-MULE-{case_num + 1:02d}",
                "typology": "MULE_ACCOUNT",
                "accounts": [mule["account_no"], sink["account_no"]],
                "transaction_ids": tx_ids,
                "expected_risk": "HIGH",
            }
        )

    # Reconcile final balances strictly from transaction history (Decimal).
    for acct in accounts:
        final_bal = balances[acct["id"]]
        assert final_bal >= Decimal("0.00"), f"Negative balance for {acct['account_no']}: {final_bal}"
        acct["balance"] = final_bal

    # Loans (mix of PENDING, APPROVED, DENIED)
    for i, status in enumerate(["PENDING", "PENDING", "PENDING", "APPROVED", "APPROVED", "DENIED", "DENIED"]):
        loans.append(
            {
                "id": _uid(rng),
                "user_id": cust_users[i]["id"],
                "amount": _money(5000 + i * 2500),
                "interest_rate": Decimal("5.00"),
                "status": status,
                "reason": f"Synthetic underwriting case ({status}).",
                "created_at": now - timedelta(days=20 - i),
            }
        )

    # Scheduled transfers (mix of ACTIVE, PAUSED)
    for i in range(6):
        scheduled.append(
            {
                "sender_id": cust_accounts[i]["id"],
                "receiver_account": cust_accounts[i + 10]["account_no"],
                "amount": _money(250 + i * 100),
                "interval_days": 30 if i % 2 == 0 else 7,
                "next_execution": now + timedelta(days=3 + i),
                "status": "ACTIVE" if i < 4 else "PAUSED",
                "created_at": now - timedelta(days=15 - i),
            }
        )

    return {
        "users": users,
        "accounts": accounts,
        "transactions": transactions,
        "loans": loans,
        "scheduled_transfers": scheduled,
        "spatial_fraud_logs": spatial_logs,
        "fraud_labels": fraud_labels,
    }
