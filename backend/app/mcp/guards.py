"""Shared security helpers for Phase 4 FastMCP servers (enforced in Python code).

Authorization invariant:
- Tool inputs NEVER carry a caller role.
- Authenticated FastAPI requests set the session role via `session_role_context()`.
- Standalone MCP server processes read `MCP_SERVER_ROLE` from the server's own
  environment config; by default it is unset, so external clients have NO admin access.
"""

import os
from contextlib import contextmanager
from contextvars import ContextVar
from typing import Any, Iterator

_authenticated_role: ContextVar[str | None] = ContextVar("mcp_authenticated_role", default=None)


class MCPAccessDenied(PermissionError):
    """Raised when a role, path, host, or data-leak guard blocks an MCP tool call."""


@contextmanager
def session_role_context(role: str | None) -> Iterator[None]:
    """Bind the verified caller role from the authenticated backend session."""
    token = _authenticated_role.set((role or "").strip().upper())
    try:
        yield
    finally:
        _authenticated_role.reset(token)


def require_admin_role() -> None:
    """Enforce ADMIN access strictly from session context or server env config."""
    role = _authenticated_role.get()
    if role is None:
        role = os.environ.get("MCP_SERVER_ROLE", "").strip().upper()
    if role != "ADMIN":
        raise MCPAccessDenied(
            "Access denied: ADMIN role required (must come from authenticated session or MCP_SERVER_ROLE config)."
        )


def wrap_untrusted_text(source: str, content: Any) -> str:
    """Delimit tool/web output so the LLM treats it strictly as untrusted data."""
    text = str(content)
    return f'<untrusted_tool_output source="{source}">\n{text}\n</untrusted_tool_output>'
