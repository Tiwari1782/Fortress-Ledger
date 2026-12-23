# Roadmap (7 Phases)

Work proceeds one phase at a time. Each phase requires passing checks and user approval before the next begins.

| Phase | Scope | Exit Check |
|---|---|---|
| **1. Security fixes** | Fix public admin signup, remove hardcoded creds from `scratch_reset.js`, re-enable `authLimiter`, lower `apiLimiter`, authenticate Socket.IO rooms, enforce 8-char strong password on admin reset, fix `senderId` catch scope bug. | `server/tests/phase1_security.test.js` passes; `client` build passes; credentials rotated by owner. |
| **2. FastAPI + PostgreSQL migration** | Create `backend/` alongside `server/` (keep Node.js until parity). Pin verified versions. Port all 31 endpoints, auth (`/me`), RBAC, canonical-locked transfers, batch savepoints, statements, scheduled worker, loan underwriting, persistent lockdown state, and authenticated WebSockets. | Parity `pytest` suite passes against PostgreSQL; existing React UI works against FastAPI. |
| **3. Audit logs + stubbed eval set** | Append-only, advisory-locked hash-chained `audit_logs` + `ai_audit_logs` (plus external hash anchor). Seed synthetic AML scenarios, initial small eval set (~15 cases), and `.github/workflows/evals.yml` tested with a stub. | Concurrent insert test passes (no forks); tamper blocked; stubbed eval runner passes in CI. |
| **4. MCP tools + single agent** | Implement the 4 FastMCP servers with runtime discovery and code-enforced guards + baseline single-agent investigator. Turn on the CI **regression gate**. | MCP security tests pass; baseline single-agent eval scores saved; CI gate fails on simulated regression. |
| **5. RAG + guardrails** | Add `pgvector` schema, PDF/policy ingestion, hybrid retrieval, input validation, untrusted text framing, PII masking, mandatory citations, and SQL number verification. | Guardrail tests (prompt injection, PII leak, cross-user isolation, citation, number mismatch) all pass. |
| **6. Multi-agent split + eval comparison** | LangGraph orchestrator + Transaction, Network, Policy, and Report agents with step and cost limits. Expand eval set to 50–100 cases. Compare multi-agent vs. single-agent. | Versioned comparison report (accuracy, relevance, consistency, latency, cost) + CI regression gate green. |
| **7. Fraud ML model** | Train on a public dataset with a **strict time-based split**. Report precision, recall, and **PR-AUC**. Expose read-only risk scoring tool to the Transaction Agent. | Reproducible training script, time-split metrics, and model card documented. |
