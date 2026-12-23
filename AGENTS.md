# AGENTS.md — Working Rules for LedgerSentinel

## Scope
- Work only inside `DBMS - Fortress Ledger`. Never read or modify other projects.
- Current codebase: React 19 + Vite 8 (`client/`), Node.js + Express + Socket.IO (`server/`), MySQL 8 (`server/schema.sql`).
- Target platform: **LedgerSentinel** — FastAPI + PostgreSQL (`pgvector`) multi-agent fraud and AML investigator.

## Safety Rules (Non-Negotiable)
- **No autonomous side effects:** Agents never move money, freeze or delete accounts, or approve/reject loans. They only propose actions; a human approves via standard RBAC endpoints.
- **Permissions in code, not prompts:** Enforce RBAC, `user_id` scoping, read-only DB roles, single-folder file allowlist, and API host allowlists in Python/Postgres.
- **No LLM-generated SQL:** Use static parameterized SQL/SQLAlchemy queries only.
- **Web search isolation:** Never send customer data to web search. Restrict search to approved query templates and block known customer values.
- **Data & secrets:** Use only synthetic or public data. Never print, read into output, or commit secrets (`.env`, passwords, keys).
- **Ask first:** Confirm with the user before deleting files, rewriting git history, or modifying any live database.

## UI Rule (All Phases)
- Keep the existing React UI. No redesign and no changes to layout, colors, typography, navigation, or existing screens.
- Only change frontend code when a fix or backend migration requires it.
- Any new UI must match the existing style (e.g., one new tab in Admin) and be described for approval before building.

## Working Style
- Work strictly **one phase at a time**. Run tests, summarize changes honestly, and wait for approval.
- Report anything unfinished, mocked, or failing clearly.
- Re-verify library versions in official docs before installing and pin exact versions.
- Keep LLM and embedding model names in configuration, never hardcoded.
- Update `docs/PROGRESS.md` after every phase.
- Skip splitting `server/` files that FastAPI will replace; keep new Python files small (ideally under 300 lines).
