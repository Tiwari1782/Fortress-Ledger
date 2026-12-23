# Progress

Updated after every phase.

## Done
- **Audit & Blueprint:** Read-only code audit and LedgerSentinel architecture approved (with UI rule + 4 plan corrections).
- **Phase 1 — Security fixes (branch `phase-1/security-fixes`, committed `0e6ec1b`):**
  - Blocked public `ADMIN` signup; removed hardcoded credentials from `scratch_reset.js`; enabled `authLimiter`; lowered `apiLimiter` to 600/15 min; authenticated Socket.IO handshakes and rooms; updated `SocketContext.jsx` to connect after login and disconnect on logout without refresh; enforced 8-char strong password on admin reset; fixed `senderId` catch-scope bug; added safe login error logging.
  - Added `server/tests/phase1_security.test.js` (5/5 passing) and verified `client` production build.
  - Created `AGENTS.md`, updated `README.md`, and added `docs/*.md`.
- **Refactor — `Admin.jsx` split (branch `refactor/split-admin`, committed `224f6d4`):**
  - Split `Admin.jsx` (2,157 non-blank lines) into 16 focused components under `client/src/components/admin/` with zero UI/behavior changes; user-tested on Admin page.
- **Refactor — `Dashboard.jsx` split (branch `refactor/split-dashboard`, merged to `main` as `0adf65c`):**
  - Split `Dashboard.jsx` (690 non-blank lines) into 7 focused modules under `client/src/components/dashboard/` with zero UI/behavior changes; user-tested on Dashboard page.
- **Phase 2.1 — FastAPI setup (branch `phase-2/fastapi-migration`, committed `b6060f9`):**
  - Created `backend/` skeleton on Python 3.11.9 with pinned dependencies, Pydantic config, structured logging, unified error JSON, rate limits, and `/health`.
- **Phase 2.2 — Async SQLAlchemy & Alembic baseline (committed `ffc2ee5`):**
  - Enabled `pgcrypto` (1.4) and `vector` (0.8.7) on Neon PostgreSQL 18.7; created 10 tables; verified Alembic `upgrade head` → `downgrade base` → `upgrade head`.
- **Phase 2.3 — Auth & RBAC (strict test-branch + live Node parity verified locally):**
  - Ported `/api/auth/{register,login,logout}` + new `/api/auth/me`, bcrypt `$2a$`/`$2b$` compatibility, `HttpOnly`/`SameSite=strict`/1h cookie, `10/15min` auth rate limit, and `/health` rate-limit exemption.
  - Added strict `require_separate_test_db_url()` guard (fails if `TEST_DATABASE_URL` is missing or same host as `DATABASE_URL`); added `ALEMBIC_USE_TEST_DB=1` support in `alembic/env.py` and applied migrations to the separate Neon test branch (`TEST_BRANCH_UPGRADE_EXIT=0`).
  - Added live side-by-side HTTP parity suite (`backend/tests/test_step2_3_parity.py`) comparing FastAPI (Neon test branch) against the running old Node server (`:5001`, separate MySQL `fortress_ledger_test` DB).
  - Verified: `pytest` **22/22 passed (0 skipped)**, Node `phase1_security.test.js` **5/5 passed**, `npm --prefix client run build` **passed (4.94s)**.
  - Correction noted: earlier `4e15d09` ran live tests against `DATABASE_URL` before `TEST_DATABASE_URL` was saved and without live Node parity; now properly verified against both separate test databases.

## Pending
- **Step 2.4:** Banking & ledger core (preserving every function from `bankingController.js` & `profileController.js`).
- **Live testing is still pending:** full end-to-end login, transfer, and Socket.IO flows against a running MySQL database.
- **Password rotation is still pending:** owner must rotate the DB password and `admin@fortress.com` password (still in git history) and run the read-only admin account check.
- Approval of oversized frontend file split proposal (`Admin.jsx`, `Landing.jsx`, `AdminUserDetail.jsx`, `Dashboard.jsx`, `LockMatrix.jsx`).
- **Phase 2:** FastAPI + PostgreSQL migration (side-by-side `backend/`).
- **Phase 3:** Append-only hash-chained audit logs + external anchor + stubbed eval runner.
- **Phase 4:** 4 MCP servers + single agent + CI regression gate enabled.
- **Phase 5:** `pgvector` RAG + 5 guardrails.
- **Phase 6:** LangGraph multi-agent split + 50–100 case comparison vs. single agent.
- **Phase 7:** Fraud ML model (public dataset, time-based split, precision/recall/PR-AUC).

## Key Decisions & Corrections
1. Keep existing React UI unchanged; only minimal fix/migration edits, new tabs require prior approval.
2. Save latest audit `chain_hash` outside the DB to detect full-chain rewrites.
3. Restrict web search to approved query templates and block known customer values.
4. Test eval runner with a stub in Phase 3; enable CI regression gate in Phase 4.
5. Re-verify library versions before installing in Phase 2+ and pin exact versions.
6. Skip splitting `server/` files that FastAPI will replace.
7. Note: untracked `AI_ROADMAP.md` exists in the repo root (pre-existing/external; left untouched).
