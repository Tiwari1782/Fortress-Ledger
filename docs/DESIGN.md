# System Design

## Current Architecture
- **Frontend (`client/`):** React 19.2.4, Vite 8.0.1, React Router 7, Tailwind CSS 3.4, Axios, Recharts, Framer Motion, `react-force-graph-2d`, `jspdf`, `socket.io-client`.
  - `Admin.jsx` is a thin container composing 16 modular panels under `client/src/components/admin/` (`AdminModals`, `LiveTicker`, `StatsRow`, `LiquidityAndMintRow`, `SecondaryAnalyticsRow`, `InspectorAndLogsRow`, `AuditChainPanel`, `LoanClearancePanel`, `ExplainAndFraudPanels`, `LaunderingRingsPanel`, `TimeMachinePanel`, `SystemMonitorPanel`, `UserManagementPanel`, `WindowAnalyticsPanel`, `BackupPanel`, `MvccSandboxPanel`).
  - `Dashboard.jsx` is a thin container composing 7 modular files under `client/src/components/dashboard/` (`OverviewTab`, `AnalyticsTab`, `ScheduledTab`, `UnderwritingTab`, `TransferConfirmModal`, `TransactionDetailModal`, `statementPdf`).
- **Backend (`server/`):** Express 4.19.2, Socket.IO 4.8.3, `mysql2`, JWT `HttpOnly` cookies, `bcryptjs`, `express-validator`, `express-rate-limit`.
- **Database (`server/schema.sql`):** MySQL 8 (tables, composite indexes, triggers, stored procedures, views, scheduled events).

## Target Data Flow (LedgerSentinel)
```text
React 19 UI (unchanged)
  -> FastAPI (RBAC, rate limits, WebSockets, SSE)
       -> Guardrails (input check, PII mask, citation & SQL number verify)
       -> LangGraph Orchestrator (step + cost limits)
            -> Transaction | Network | Policy | Report agents
       -> MCP Runtime Discovery (Ledger RO | Files | Web Search | Allowlisted APIs)
       -> PostgreSQL + pgvector (core ledger, embeddings, append-only audit logs)
```

## The 5 AI Components
1. **MCP Assistant:** Four FastMCP servers discovered at runtime via `list_tools()`, filtered by caller role in Python: read-only ledger SQL, single-folder files, template-based web search with known-value blocking, and GET-only allowlisted APIs.
2. **Orchestration (LangGraph):** Orchestrator splits a goal across Transaction, Network (laundering rings), Policy (RAG), and Report agents. Enforces `max_steps`, `max_tool_calls`, `max_cost_usd`, and timeout. Agents emit `ProposedAction` items only.
3. **Evaluation:** 50–100 synthetic cases with known answers run in GitHub Actions on prompt/model/code changes. Stores outputs and accuracy, relevance, and consistency scores by version; fails on regressions (gate enabled in Phase 4).
4. **RAG with Guardrails:** `pgvector` + PostgreSQL `tsvector` hybrid retrieval over AML policies and uploaded docs. Validates inputs, treats retrieved text as untrusted, masks PII, requires chunk citations, and checks numbers against SQL outputs.
5. **Audit Logs:** Append-only, hash-chained records capturing tools, redacted inputs, data accessed, decisions, stated reasons, model and prompt versions. Uses `pg_advisory_xact_lock` + external latest-hash anchor to detect full-chain rewrites.

## Existing UI Style (Preserved)
- Dark/light CSS variables (`--bg-base`, `--bg-card`, `--border-default`, `--text-primary`, `--text-secondary`, `--brand-primary`).
- Emerald/rose/amber semantic badges, glass cards, Lucide icons, Framer Motion transitions, Recharts charts, and `react-hot-toast` notifications.
- Existing layout, colors, typography, and navigation stay unchanged across all phases.
