"""FastMCP server 3: Template-only web search (blocks PII; disabled by default if billing needed)."""

import re
from typing import Any

from fastmcp import FastMCP

from app.core.config import get_settings
from app.mcp.guards import MCPAccessDenied, require_admin_role

web_mcp = FastMCP("ledgersentinel-web")

APPROVED_TEMPLATES: dict[str, str] = {
    "structuring": "FATF AML structuring smurfing typology thresholds",
    "laundering_ring": "circular fund flow layering money laundering typology",
    "mule_account": "money mule pass-through account red flags AML",
    "impossible_travel": "impossible travel velocity account takeover fraud indicators",
}

_EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_ACCT_RE = re.compile(r"\bFL\d{6,}\b", re.IGNORECASE)


def _block_customer_values(text: str, blocked_values: list[str] | None = None) -> None:
    if _EMAIL_RE.search(text) or _ACCT_RE.search(text):
        raise MCPAccessDenied("Blocked: customer email or account number cannot be sent to web search.")
    lower = text.lower()
    for val in blocked_values or []:
        cleaned = (val or "").strip().lower()
        if cleaned and len(cleaned) >= 4 and cleaned in lower:
            raise MCPAccessDenied("Blocked: known customer value detected in web search input.")


@web_mcp.tool()
def search_aml_typology(
    template_key: str,
    blocked_values: list[str] | None = None,
    caller_role: str = "",
) -> dict[str, Any]:
    """Run an approved AML typology query template (never sends customer data)."""
    require_admin_role(caller_role)
    _block_customer_values(template_key, blocked_values=blocked_values)

    if template_key not in APPROVED_TEMPLATES:
        raise MCPAccessDenied(
            f"Blocked: unapproved web search template '{template_key}'. "
            f"Allowed: {sorted(APPROVED_TEMPLATES.keys())}"
        )

    if not get_settings().web_search_enabled:
        return {
            "enabled": False,
            "query": APPROVED_TEMPLATES[template_key],
            "message": "Web search is disabled (WEB_SEARCH_ENABLED=false; no paid search billing used).",
            "results": [],
        }

    return {
        "enabled": True,
        "query": APPROVED_TEMPLATES[template_key],
        "message": "Template validated (no external paid search provider configured).",
        "results": [],
    }


if __name__ == "__main__":
    web_mcp.run()
