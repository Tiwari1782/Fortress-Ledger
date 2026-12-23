"""Read-only laundering chain / suspicious path detail resolver (admin-only)."""

import uuid
from decimal import Decimal
from typing import Any

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas.banking import dec_str

MAX_PATH_NODES = 12


def _parse_uuid(raw: str, label: str) -> uuid.UUID:
    try:
        return uuid.UUID(raw.strip())
    except (ValueError, AttributeError) as exc:
        raise HTTPException(status_code=400, detail=f"Invalid {label} UUID") from exc


async def fetch_laundering_chain_detail(
    db: AsyncSession,
    tx_id: str,
    path_str: str | None = None,
) -> dict[str, Any]:
    target_uuid = _parse_uuid(tx_id, "transaction")

    target_row = (
        await db.execute(
            text(
                """
                SELECT t.id, t.sender_id, t.receiver_id, t.amount, t.type,
                       t.description, t.merchant, t.category, t.lat, t.lng, t.created_at
                FROM transactions t
                WHERE t.id = :tx_id
                """
            ),
            {"tx_id": target_uuid},
        )
    ).mappings().first()

    if target_row is None:
        raise HTTPException(status_code=404, detail="Transaction not found")

    node_ids: list[uuid.UUID] = []
    if path_str:
        parts = [p.strip() for p in path_str.split("->") if p.strip()]
        if len(parts) > MAX_PATH_NODES:
            raise HTTPException(status_code=400, detail="Path exceeds maximum supported depth")
        node_ids = [_parse_uuid(p, "path node") for p in parts]
    else:
        if target_row["sender_id"] is not None:
            node_ids.append(target_row["sender_id"])
        if target_row["receiver_id"] is not None:
            node_ids.append(target_row["receiver_id"])

    # Ensure the terminal transaction's receiver is included at the tail of the path.
    if target_row["receiver_id"] is not None and (
        not node_ids or node_ids[-1] != target_row["receiver_id"]
    ):
        node_ids.append(target_row["receiver_id"])

    unique_ids = list(dict.fromkeys(node_ids))
    acct_map: dict[uuid.UUID, dict[str, Any]] = {}
    if unique_ids:
        acct_rows = (
            await db.execute(
                text(
                    """
                    SELECT a.id AS account_id, a.user_id, a.account_no, a.balance, a.status,
                           u.email, u.role
                    FROM accounts a
                    JOIN users u ON u.id = a.user_id
                    WHERE a.id = ANY(:ids)
                    """
                ),
                {"ids": unique_ids},
            )
        ).mappings().all()
        for r in acct_rows:
            acct_map[r["account_id"]] = {
                "account_id": str(r["account_id"]),
                "user_id": str(r["user_id"]),
                "account_no": r["account_no"],
                "email": r["email"],
                "role": r["role"],
                "balance": dec_str(r["balance"]),
                "status": r["status"],
            }

    nodes: list[dict[str, Any]] = []
    for idx, nid in enumerate(node_ids):
        info = acct_map.get(nid)
        position_role = (
            "ORIGIN"
            if idx == 0
            else ("TERMINAL" if idx == len(node_ids) - 1 else "INTERIM")
        )
        nodes.append(
            {
                "step": idx + 1,
                "position_role": position_role,
                "account_id": str(nid),
                "user_id": info["user_id"] if info else None,
                "account_no": info["account_no"] if info else str(nid)[:8],
                "email": info["email"] if info else "SYSTEM / UNKNOWN",
                "balance": info["balance"] if info else "0.00",
                "status": info["status"] if info else "UNKNOWN",
            }
        )

    # Resolve each consecutive hop (node_ids[i] -> node_ids[i+1]).
    hops: list[dict[str, Any]] = []
    total_volume = Decimal("0.00")
    for idx in range(len(node_ids) - 1):
        src_id = node_ids[idx]
        dst_id = node_ids[idx + 1]
        is_final_target = (
            target_row["sender_id"] == src_id and target_row["receiver_id"] == dst_id
        )
        if is_final_target:
            hop_row = target_row
        else:
            hop_row = (
                await db.execute(
                    text(
                        """
                        SELECT id, sender_id, receiver_id, amount, type,
                               description, merchant, category, lat, lng, created_at
                        FROM transactions
                        WHERE sender_id = :src_id AND receiver_id = :dst_id
                        ORDER BY created_at DESC
                        LIMIT 1
                        """
                    ),
                    {"src_id": src_id, "dst_id": dst_id},
                )
            ).mappings().first()

        src_info = acct_map.get(src_id)
        dst_info = acct_map.get(dst_id)
        if hop_row is not None:
            amt = Decimal(str(hop_row["amount"]))
            total_volume += amt
            hops.append(
                {
                    "hop": idx + 1,
                    "tx_id": str(hop_row["id"]),
                    "from_account_id": str(src_id),
                    "from_account_no": src_info["account_no"] if src_info else str(src_id)[:8],
                    "from_email": src_info["email"] if src_info else "SYSTEM",
                    "to_account_id": str(dst_id),
                    "to_account_no": dst_info["account_no"] if dst_info else str(dst_id)[:8],
                    "to_email": dst_info["email"] if dst_info else "SYSTEM",
                    "amount": dec_str(amt),
                    "type": hop_row["type"],
                    "description": hop_row["description"],
                    "merchant": hop_row["merchant"],
                    "category": hop_row["category"],
                    "lat": hop_row["lat"],
                    "lng": hop_row["lng"],
                    "created_at": hop_row["created_at"].isoformat() if hop_row["created_at"] else None,
                    "is_target": str(hop_row["id"]) == str(target_row["id"]),
                }
            )
        else:
            hops.append(
                {
                    "hop": idx + 1,
                    "tx_id": None,
                    "from_account_id": str(src_id),
                    "from_account_no": src_info["account_no"] if src_info else str(src_id)[:8],
                    "from_email": src_info["email"] if src_info else "SYSTEM",
                    "to_account_id": str(dst_id),
                    "to_account_no": dst_info["account_no"] if dst_info else str(dst_id)[:8],
                    "to_email": dst_info["email"] if dst_info else "SYSTEM",
                    "amount": "0.00",
                    "type": "MISSING",
                    "description": "No direct transaction found between these accounts.",
                    "merchant": None,
                    "category": None,
                    "lat": None,
                    "lng": None,
                    "created_at": None,
                    "is_target": False,
                }
            )

    # Check if the tail account sends funds back to the origin (closed laundering loop).
    is_closed_loop = len(node_ids) != len(set(node_ids))
    if not is_closed_loop and len(node_ids) >= 2:
        loop_tx = await db.scalar(
            text(
                """
                SELECT id FROM transactions
                WHERE sender_id = :tail AND receiver_id = :origin
                LIMIT 1
                """
            ),
            {"tail": node_ids[-1], "origin": node_ids[0]},
        )
        is_closed_loop = loop_tx is not None

    # Fetch related DB risk signals for accounts/users along the path.
    fraud_alerts: list[dict[str, Any]] = []
    spatial_logs: list[dict[str, Any]] = []
    if unique_ids:
        fs_rows = (
            await db.execute(
                text(
                    """
                    SELECT account_no, tx_count, total_volume, window_start, refreshed_at
                    FROM fraud_summary
                    WHERE sender_id = ANY(:ids)
                    ORDER BY total_volume DESC
                    LIMIT 20
                    """
                ),
                {"ids": unique_ids},
            )
        ).mappings().all()
        fraud_alerts = [
            {
                "account_no": r["account_no"],
                "tx_count": int(r["tx_count"]),
                "total_volume": dec_str(r["total_volume"]),
                "window_start": r["window_start"].isoformat() if r["window_start"] else None,
                "refreshed_at": r["refreshed_at"].isoformat() if r["refreshed_at"] else None,
            }
            for r in fs_rows
        ]

        user_ids = [uuid.UUID(v["user_id"]) for v in acct_map.values() if v.get("user_id")]
        if user_ids:
            sp_rows = (
                await db.execute(
                    text(
                        """
                        SELECT s.user_id, u.email, s.calculated_speed_kmh,
                               s.previous_lat, s.previous_lng, s.attempted_lat, s.attempted_lng,
                               s.created_at
                        FROM spatial_fraud_logs s
                        LEFT JOIN users u ON u.id = s.user_id
                        WHERE s.user_id = ANY(:uids)
                        ORDER BY s.created_at DESC
                        LIMIT 20
                        """
                    ),
                    {"uids": user_ids},
                )
            ).mappings().all()
            spatial_logs = [
                {
                    "user_id": str(r["user_id"]),
                    "email": r["email"],
                    "calculated_speed_kmh": dec_str(r["calculated_speed_kmh"]) if r["calculated_speed_kmh"] is not None else "0.00",
                    "previous_coords": f"{r['previous_lat']}, {r['previous_lng']}",
                    "attempted_coords": f"{r['attempted_lat']}, {r['attempted_lng']}",
                    "created_at": r["created_at"].isoformat() if r["created_at"] else None,
                }
                for r in sp_rows
            ]

    return {
        "tx_id": str(target_row["id"]),
        "depth": max(len(hops), 1),
        "total_volume": dec_str(total_volume),
        "is_closed_loop": is_closed_loop,
        "target_amount": dec_str(target_row["amount"]),
        "target_created_at": target_row["created_at"].isoformat() if target_row["created_at"] else None,
        "nodes": nodes,
        "hops": hops,
        "fraud_signals": fraud_alerts,
        "spatial_logs": spatial_logs,
    }
