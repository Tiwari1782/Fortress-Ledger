"""Shared security helpers for Phase 4 FastMCP servers (enforced in Python code)."""

from typing import Any


class MCPAccessDenied(PermissionError):
    """Raised when a role, path, host, or data-leak guard blocks an MCP tool call."""


def require_admin_role(role: str | None) -> None:
    if (role or "").upper() != "ADMIN":
        raise MCPAccessDenied("Access denied: ADMIN role required for investigator MCP tools.")


def wrap_untrusted_text(source: str, content: Any) -> str:
    """Delimit tool/web output so the LLM treats it strictly as untrusted data."""
    text = str(content)
    return f"<untrusted_tool_output source=\"{source}\">\n{text}\n</untrusted_tool_output>"
