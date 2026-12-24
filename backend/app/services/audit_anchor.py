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


async def save_audit_tip_anchor(
    db: AsyncSession,
    anchor_path: str | Path | None = None,
) -> dict[str, Any]:
    last_id, tip_hash = await _fetch_db_tip(db)
    if last_id is None or not tip_hash:
        return {"status": "EMPTY", "last_id": None, "chain_hash": None}
    saved = write_anchor_payload(last_id, tip_hash, anchor_path=anchor_path)
    return {"status": "SAVED", "path": str(_anchor_file(anchor_path).name), **saved}


async def verify_audit_tip_anchor(
    db: AsyncSession,
    anchor_path: str | Path | None = None,
) -> dict[str, Any]:
    path = _anchor_file(anchor_path)
    db_id, db_hash = await _fetch_db_tip(db)
    if db_id is None or not db_hash:
        return {"status": "EMPTY", "db_id": None, "db_hash": None, "file_id": None, "file_hash": None}

    if not path.exists():
        return {
            "status": "MISSING",
            "db_id": db_id,
            "db_hash": db_hash,
            "file_id": None,
            "file_hash": None,
            "anchor_file": path.name,
        }

    data = json.loads(path.read_text(encoding="utf-8"))
    file_id = data.get("last_id")
    file_hash = data.get("chain_hash")

    if file_id == db_id and file_hash == db_hash:
        status = "MATCH"
    elif isinstance(file_id, int) and db_id > file_id:
        # Verify the anchored historical row itself still matches its saved hash.
        anchored_hash = await db.scalar(
            text("SELECT chain_hash FROM audit_logs WHERE id = :id"),
            {"id": file_id},
        )
        status = "MATCH_BEHIND" if anchored_hash == file_hash else "DRIFT"
    else:
        status = "DRIFT"

    return {
        "status": status,
        "db_id": db_id,
        "db_hash": db_hash,
        "file_id": file_id,
        "file_hash": file_hash,
        "updated_at": data.get("updated_at"),
        "anchor_file": path.name,
    }
