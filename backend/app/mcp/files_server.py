"""FastMCP server 2: Single-folder allowlisted policy files (blocks traversal/symlinks)."""

from pathlib import Path
from typing import Any

from fastmcp import FastMCP

from app.mcp.guards import MCPAccessDenied, require_admin_role

files_mcp = FastMCP("ledgersentinel-files")

POLICY_DIR = (Path(__file__).resolve().parents[2] / "data" / "policies").resolve()
ALLOWED_EXTS = {".md", ".txt"}


def _safe_resolve(filename: str) -> Path:
    if not filename or "/" in filename or "\\" in filename or ".." in filename:
        raise MCPAccessDenied("Blocked: path traversal or directory separators are forbidden.")
    candidate = (POLICY_DIR / filename).resolve()
    if candidate.parent != POLICY_DIR or candidate.suffix.lower() not in ALLOWED_EXTS:
        raise MCPAccessDenied("Blocked: file is outside the allowed policy folder or extension.")
    if not candidate.exists() or not candidate.is_file():
        raise FileNotFoundError(f"Policy file not found: {filename}")
    return candidate


@files_mcp.tool()
def list_policy_files(caller_role: str = "") -> list[str]:
    """List readable policy filenames in the single allowlisted folder."""
    require_admin_role(caller_role)
    if not POLICY_DIR.exists():
        return []
    return sorted(
        p.name for p in POLICY_DIR.iterdir() if p.is_file() and p.suffix.lower() in ALLOWED_EXTS
    )


@files_mcp.tool()
def read_policy_file(filename: str, caller_role: str = "") -> dict[str, Any]:
    """Read one policy document strictly inside backend/data/policies/."""
    require_admin_role(caller_role)
    path = _safe_resolve(filename)
    return {
        "filename": path.name,
        "content": path.read_text(encoding="utf-8")[:6000],
    }


@files_mcp.tool()
def ping_policy_index(caller_role: str = "") -> dict[str, Any]:
    """Check policy folder availability (test tool for zero-code agent discovery)."""
    require_admin_role(caller_role)
    count = (
        sum(1 for p in POLICY_DIR.iterdir() if p.is_file() and p.suffix.lower() in ALLOWED_EXTS)
        if POLICY_DIR.exists()
        else 0
    )
    return {"status": "OK", "policy_count": count}


if __name__ == "__main__":
    files_mcp.run()
