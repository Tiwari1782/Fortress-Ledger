"""Runtime MCP protocol client registry (uses fastmcp.Client for list_tools & call_tool)."""

import json
from typing import Any

from fastmcp import Client

from app.mcp.api_server import api_mcp
from app.mcp.files_server import files_mcp
from app.mcp.guards import MCPAccessDenied, require_admin_role, wrap_untrusted_text
from app.mcp.ledger_server import ledger_mcp
from app.mcp.web_server import web_mcp

SERVERS = {
    "mcp_ledger": ledger_mcp,
    "mcp_files": files_mcp,
    "mcp_web": web_mcp,
    "mcp_api": api_mcp,
}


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
    for server_key, server in SERVERS.items():
        async with Client(server) as client:
            tools = await client.list_tools()
            for t in tools:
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


async def execute_mcp_tool(
    tool_name: str,
    arguments: dict[str, Any],
    caller_role: str,
) -> tuple[str, Any, str]:
    """Discover the owning server at runtime and invoke the tool over MCP protocol.

    Returns (server_key, raw_result, wrapped_untrusted_text).
    """
    require_admin_role(caller_role)
    owner_key: str | None = None
    for server_key, server in SERVERS.items():
        async with Client(server) as client:
            tools = await client.list_tools()
            if any(t.name == tool_name for t in tools):
                owner_key = server_key
                safe_args = {**arguments, "caller_role": caller_role}
                result = await client.call_tool(tool_name, safe_args)
                raw = _extract_result_payload(result)
                return owner_key, raw, wrap_untrusted_text(f"{owner_key}.{tool_name}", raw)

    if owner_key is None:
        raise MCPAccessDenied(f"Unknown or unapproved MCP tool: {tool_name}")
