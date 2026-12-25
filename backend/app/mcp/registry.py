"""Runtime MCP protocol client registry (uses fastmcp.Client for list_tools & call_tool)."""

import json
from typing import Any

from fastmcp import Client

from app.mcp.api_server import api_mcp
from app.mcp.files_server import files_mcp
from app.mcp.guards import MCPAccessDenied, session_role_context, wrap_untrusted_text
from app.mcp.ledger_server import ledger_mcp
from app.mcp.web_server import web_mcp

SERVERS = {
    "mcp_ledger": ledger_mcp,
    "mcp_files": files_mcp,
    "mcp_web": web_mcp,
    "mcp_api": api_mcp,
}

# Runtime-populated map of tool_name -> server_key to avoid redundant list_tools scans.
_TOOL_SERVER_CACHE: dict[str, str] = {}


def _extract_result_payload(result: Any) -> Any:
    """Decode FastMCP CallToolResult into plain Python data."""
    if getattr(result, "is_error", False):
        raise RuntimeError(str(result.content))
    if getattr(result, "data", None) is not None:
        return result.data
    content = getattr(result, "content", None) or []
    texts = [getattr(c, "text", str(c)) for c in content]
    if len(texts) == 1:
        try:
            return json.loads(texts[0])
        except (TypeError, ValueError):
            return texts[0]
    return texts


async def discover_all_tools() -> list[dict[str, Any]]:
    """Discover all MCP tools at runtime over the MCP protocol via Client.list_tools()."""
    discovered: list[dict[str, Any]] = []
    _TOOL_SERVER_CACHE.clear()
    for server_key, server in SERVERS.items():
        async with Client(server) as client:
            tools = await client.list_tools()
            for t in tools:
                _TOOL_SERVER_CACHE[t.name] = server_key
                schema = getattr(t, "input_schema", None) or {}
                discovered.append(
                    {
                        "server": server_key,
                        "name": t.name,
                        "description": (t.description or "").strip(),
                        "input_schema": schema,
                    }
                )
    return discovered


def resolve_discovered_tool(tool_name: str) -> tuple[str | None, str]:
    """Resolve bare or `server.tool` prefixed names strictly against discovered tools.

    Only accepts a prefix if it names a real server in SERVERS AND the bare tool
    actually belongs to that exact server in `_TOOL_SERVER_CACHE`.
    """
    raw = (tool_name or "").strip()
    if not raw:
        return None, ""
    if raw in _TOOL_SERVER_CACHE:
        return _TOOL_SERVER_CACHE[raw], raw
    if "." in raw:
        prefix, bare = raw.split(".", 1)
        if prefix in SERVERS and _TOOL_SERVER_CACHE.get(bare) == prefix:
            return prefix, bare
    return None, raw


async def execute_mcp_tool(
    tool_name: str,
    arguments: dict[str, Any],
    authenticated_role: str | None = None,
) -> tuple[str, Any, str]:
    """Invoke an MCP tool over protocol using the verified session role (never tool args).

    Rejects any attempt by a caller or model to pass `caller_role` in `arguments`.
    Returns (server_key, raw_result, wrapped_untrusted_text).
    """
    if "caller_role" in (arguments or {}):
        raise MCPAccessDenied("Blocked: caller_role cannot be supplied as a tool argument.")

    role = (authenticated_role or "").strip().upper()
    if role != "ADMIN":
        raise MCPAccessDenied("Access denied: ADMIN role required for investigator MCP tools.")

    owner_key, resolved_name = resolve_discovered_tool(tool_name)
    if owner_key is None:
        await discover_all_tools()
        owner_key, resolved_name = resolve_discovered_tool(tool_name)
    if owner_key is None or owner_key not in SERVERS:
        raise MCPAccessDenied(f"Unknown or unapproved MCP tool: {tool_name}")

    server = SERVERS[owner_key]
    clean_args = dict(arguments or {})
    with session_role_context(role):
        async with Client(server) as client:
            result = await client.call_tool(resolved_name, clean_args)
    raw = _extract_result_payload(result)
    return owner_key, raw, wrap_untrusted_text(f"{owner_key}.{resolved_name}", raw)
