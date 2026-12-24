"""Runtime MCP tool discovery and guarded execution registry (list_tools())."""

from typing import Any

from app.mcp.api_server import api_mcp, fetch_allowlisted_get
from app.mcp.files_server import files_mcp, list_policy_files, read_policy_file
from app.mcp.guards import MCPAccessDenied, require_admin_role, wrap_untrusted_text
from app.mcp.ledger_server import (
    check_laundering_loops,
    get_account_summary,
    get_recent_transactions,
    ledger_mcp,
)
from app.mcp.web_server import search_aml_typology, web_mcp

SERVERS = {
    "mcp_ledger": ledger_mcp,
    "mcp_files": files_mcp,
    "mcp_web": web_mcp,
    "mcp_api": api_mcp,
}

# Explicit allowlist mapping discovered tool names to (server_key, callable).
_TOOL_DISPATCH = {
    "get_account_summary": ("mcp_ledger", get_account_summary),
    "get_recent_transactions": ("mcp_ledger", get_recent_transactions),
    "check_laundering_loops": ("mcp_ledger", check_laundering_loops),
    "list_policy_files": ("mcp_files", list_policy_files),
    "read_policy_file": ("mcp_files", read_policy_file),
    "search_aml_typology": ("mcp_web", search_aml_typology),
    "fetch_allowlisted_get": ("mcp_api", fetch_allowlisted_get),
}


async def discover_all_tools() -> list[dict[str, Any]]:
    """Discover all MCP tools at runtime using FastMCP list_tools()."""
    discovered: list[dict[str, Any]] = []
    for server_key, server in SERVERS.items():
        tools = await server.list_tools()
        for t in tools:
            discovered.append(
                {
                    "server": server_key,
                    "name": t.name,
                    "description": (t.description or "").strip(),
                }
            )
    return discovered


async def execute_mcp_tool(
    tool_name: str,
    arguments: dict[str, Any],
    caller_role: str,
) -> tuple[str, Any, str]:
    """Execute a discovered MCP tool with code-enforced role guard.

    Returns (server_key, raw_result, wrapped_untrusted_text).
    """
    require_admin_role(caller_role)
    entry = _TOOL_DISPATCH.get(tool_name)
    if entry is None:
        raise MCPAccessDenied(f"Unknown or unapproved MCP tool: {tool_name}")

    server_key, fn = entry
    safe_args = {**arguments, "caller_role": caller_role}
    # FastMCP @tool() returns a FunctionTool wrapper in v4 or the raw callable; support both cleanly.
    target = getattr(fn, "fn", fn)
    import inspect

    if inspect.iscoroutinefunction(target):
        raw = await target(**safe_args)
    else:
        raw = target(**safe_args)

    return server_key, raw, wrap_untrusted_text(f"{server_key}.{tool_name}", raw)
