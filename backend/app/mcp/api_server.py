"""FastMCP server 4: GET-only allowlisted external APIs (blocks SSRF/non-GET)."""

import ipaddress
from typing import Any
from urllib.parse import urlparse

import httpx
from fastmcp import FastMCP

from app.core.config import get_settings
from app.mcp.guards import MCPAccessDenied, require_admin_role

api_mcp = FastMCP("ledgersentinel-apis")


def _allowed_hosts() -> set[str]:
    raw = get_settings().allowed_api_hosts
    return {h.strip().lower() for h in raw.split(",") if h.strip()}


def validate_allowlisted_get_url(url: str, method: str = "GET") -> str:
    if method.upper() != "GET":
        raise MCPAccessDenied(f"Blocked: HTTP method {method} is forbidden (GET only).")
    parsed = urlparse(url)
    if parsed.scheme != "https":
        raise MCPAccessDenied("Blocked: only HTTPS allowlisted hosts are permitted.")
    host = (parsed.hostname or "").lower()
    if not host or host in {"localhost", "127.0.0.1", "::1"}:
        raise MCPAccessDenied("Blocked: localhost and loopback targets are forbidden.")
    try:
        ipaddress.ip_address(host)
        raise MCPAccessDenied("Blocked: raw IP addresses are forbidden (use allowlisted hostname).")
    except ValueError:
        pass
    allowed = _allowed_hosts()
    if host not in allowed:
        raise MCPAccessDenied(f"Blocked: host '{host}' is not in ALLOWED_API_HOSTS.")
    return url


@api_mcp.tool()
async def fetch_allowlisted_get(url: str, method: str = "GET", caller_role: str = "") -> dict[str, Any]:
    """Perform a GET-only request strictly to hostnames listed in ALLOWED_API_HOSTS."""
    require_admin_role(caller_role)
    safe_url = validate_allowlisted_get_url(url, method=method)
    async with httpx.AsyncClient(timeout=8.0, follow_redirects=False) as client:
        resp = await client.get(safe_url)
        return {
            "url": safe_url,
            "status_code": resp.status_code,
            "body_preview": resp.text[:2000],
        }


if __name__ == "__main__":
    api_mcp.run()
