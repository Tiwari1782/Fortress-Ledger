"""External hash-chain anchor stored outside PostgreSQL to detect full-chain rewrites."""

import json
import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings


def _anchor_file(override_path: str | Path | None = None) -> Path:
    if override_path is not None:
        return Path(override_path)
    raw = get_settings().audit_anchor_path
    p = Path(raw)
    if p.is_absolute():
        return p
    return Path(__file__).resolve().parents[2] / p


async def _fetch_db_tip(db: AsyncSession) -> tuple[int | None, str | None]:
    row = (
        await db.execute(
            text("SELECT id, chain_hash FROM audit_logs ORDER BY id DESC LIMIT 1")
        )
    ).first()
    if row is None:
        return None, None
    return int(row.id), row.chain_hash


def write_anchor_payload(
    last_id: int,
    chain_hash: str,
    anchor_path: str | Path | None = None,
) -> dict[str, Any]:
    path = _anchor_file(anchor_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "last_id": last_id,
        "chain_hash": chain_hash,
        "updated_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
    }
    fd, tmp_name = tempfile.mkstemp(dir=str(path.parent), suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(payload, fh, indent=2)
        os.replace(tmp_name, path)
    finally:
        if os.path.exists(tmp_name):
            os.unlink(tmp_name)
    return payload


async def _verify_links_after(db: AsyncSession, start_id: int, expected_start_hash: str) -> tuple[bool, int, str | None]:
    """Verify historical row matches saved hash and every subsequent row has a valid chain hash."""
    rows = (
        await db.execute(
            text(
                "SELECT id, chain_hash FROM audit_logs "
                "WHERE id >= :sid ORDER BY id ASC"
            ),
            {"sid": start_id},
        )
    ).all()
    if not rows or int(rows[0].id) != start_id or rows[0].chain_hash != expected_start_hash:
        return False, 0, "Saved anchor hash no longer matches the database row."

    for r in rows[1:]:
        h = r.chain_hash or ""
        if len(h) != 64:
            return False, len(rows) - 1, f"Missing or invalid hash at audit block #{r.id}."
    return True, len(rows) - 1, None


async def save_audit_tip_anchor(
    db: AsyncSession,
    anchor_path: str | Path | None = None,
) -> dict[str, Any]:
    path = _anchor_file(anchor_path)
    last_id, tip_hash = await _fetch_db_tip(db)
    if last_id is None or not tip_hash:
        return {"status": "EMPTY", "last_id": None, "chain_hash": None}

    # Refuse to overwrite an existing anchor if tampering is detected.
    if path.exists():
        try:
            old = json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            return {
                "status": "BLOCKED_TAMPERED",
                "error": "Existing anchor file is unreadable; refusing to overwrite.",
            }
        old_id = old.get("last_id")
        old_hash = old.get("chain_hash")
        if not isinstance(old_id, int) or not old_hash:
            return {
                "status": "BLOCKED_TAMPERED",
                "error": "Existing anchor file is invalid; refusing to overwrite.",
            }
        ok, _, reason = await _verify_links_after(db, old_id, old_hash)
        if not ok:
            return {
                "status": "BLOCKED_TAMPERED",
                "error": f"Anchor update blocked: {reason}",
                "file_id": old_id,
                "file_hash": old_hash,
            }

    saved = write_anchor_payload(last_id, tip_hash, anchor_path=anchor_path)
    return {"status": "SAVED", "path": str(path.name), **saved}


async def verify_audit_tip_anchor(
    db: AsyncSession,
    anchor_path: str | Path | None = None,
) -> dict[str, Any]:
    path = _anchor_file(anchor_path)
    checked_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    db_id, db_hash = await _fetch_db_tip(db)
    if db_id is None or not db_hash:
        return {
            "status": "EMPTY",
            "db_id": None,
            "db_hash": None,
            "file_id": None,
            "file_hash": None,
            "behind_count": 0,
            "checked_at": checked_at,
        }

    if not path.exists():
        return {
            "status": "MISSING",
            "db_id": db_id,
            "db_hash": db_hash,
            "file_id": None,
            "file_hash": None,
            "behind_count": 0,
            "checked_at": checked_at,
            "anchor_file": path.name,
        }

    data = json.loads(path.read_text(encoding="utf-8"))
    file_id = data.get("last_id")
    file_hash = data.get("chain_hash")
    behind_count = 0

    if file_id == db_id and file_hash == db_hash:
        status = "MATCH"
    elif isinstance(file_id, int) and db_id > file_id and file_hash:
        ok, behind_count, _ = await _verify_links_after(db, file_id, file_hash)
        status = "MATCH_BEHIND" if ok else "DRIFT"
    else:
        status = "DRIFT"

    return {
        "status": status,
        "db_id": db_id,
        "db_hash": db_hash,
        "file_id": file_id,
        "file_hash": file_hash,
        "behind_count": behind_count,
        "checked_at": checked_at,
        "updated_at": data.get("updated_at"),
        "anchor_file": path.name,
    }
