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

- **Seed script (`backend/scripts/seed.py`, `seed_data.py`):**
  - Re-runnable synthetic generator (`--target {test,dev}`, requires `--reset`, refuses `APP_ENV=production`, prints counts before delete, never touches MySQL).
  - Tested on Neon **test** branch first, then seeded Neon **dev** DB: **52 users** (2 admins, 50 customers), **50 accounts**, **627 transactions** (6 months, normal + unusual + 20 fraud cases), **7 loans**, **6 scheduled transfers**, **4 spatial fraud logs**, **0 Decimal balance mismatches**.
  - Saved 20 ground-truth fraud labels (4 each: laundering rings, structuring, rapid transfers, impossible travel, mule accounts) to `evals/datasets/seeded_fraud_labels.json` (outside DB).
- **Phase 2.4 — Banking & Ledger Core (committed locally on `phase-2/fastapi-migration`):**
  - Ported every route from `bankingController.js` & `profileController.js`: `/balance`, `/history`, `/transfer`, `/batch-transfer`, `/statement/{year}/{month}`, `/profile`, `/transaction/{id}`, `/analytics`, `/scheduled` (`GET`/`POST` + worker), `/loan`.
  - **Intentional bug-fix differences vs. Node:**
    1. Monthly statement computes real opening balance (removed MySQL hardcoded `+$1,000`).
    2. Scheduled transfer worker advances by `DAY` instead of demo `MINUTE`.
    3. Loan underwriting restores `sp_request_loan` heuristic scoring instead of Node's hardcoded `score: 750`.
    4. Global lockdown reads persistent `system_state` table instead of process memory.
  - **Concurrency bug caught & fixed:** live 6-way parallel transfer test caught SQLAlchemy returning a stale pre-lock `Account` balance from the identity map; fixed by selecting only `Account.id` before acquiring `SELECT ... FOR UPDATE` with `execution_options(populate_existing=True)`.
  - **Scheduled transfer worker added (pre-Step 2.5 check):** added `backend/app/workers/scheduled_worker.py` wired into FastAPI `lifespan` (disabled when `APP_ENV=test`) with `SELECT ... FOR UPDATE SKIP LOCKED` + immediate `next_execution` advance so each due transfer executes only once under concurrent workers.
  - Verified in one single run: **27/27 pytest tests passed, 0 skipped** (including live `TEST_DATABASE_URL` concurrency, double-worker once-only execution, and live Node parity on `:5001`/`fortress_ledger_test`), Node `phase1_security.test.js` **5/5 passed**.

  - **Loan underwriting updated (approved):** every valid loan request now stays `PENDING` for admin review (never auto-denied); computes the real heuristic score (`500`, `+100` if balance > `$5,000`, `+50` if 90-day tx > `5`) and stores a recommendation (`APPROVE` or `REVIEW / HIGH RISK`) in `reason`, which the existing Admin UI already displays. Tested on a `$1,000` new user.
- **Phase 2.5 — Admin & Security APIs (committed locally on `phase-2/fastapi-migration`):**
  - Ported all **29** admin routes from `adminRoutes.js` / `adminController.js` into modular `schemas/admin.py`, `services/admin_ops_service.py`, `services/admin_analytics_service.py`, and `api/v1/admin.py` (every route guarded by `require_admin`).
  - Added row-level locks (`SELECT ... FOR UPDATE` + `populate_existing=True`) for loan approval (prevents double-minting), capital supply, freeze, password reset, and user delete (blocks self-delete).
  - Documented Postgres differences honestly: `READ UNCOMMITTED` behaves as `READ COMMITTED` in MVCC simulation; `audit-chain-verify` returns `NO_HASH`/`UNINITIALIZED` until Phase 3 adds the advisory-locked hash-chain trigger + external anchor; `backup` exports a safe read-only SQL comment/JSON snapshot.
  - **Audit triggers, hash chain & backup restore (migration `0002_audit_triggers_and_chain`):**
    - Ported all 6 MySQL audit triggers (`trg_audit_chain_hash`, `accounts`/`transactions`/`users` insert/update) to PostgreSQL with `pgcrypto` SHA-256 and `pg_advisory_xact_lock`.
    - Caught & fixed a real concurrency bug where `IDENTITY` sequence IDs were assigned before acquiring the advisory lock (3/46 concurrent rows hashed out of `id` order); fixed with `NEW.id := nextval(...)` inside the lock.
    - Upgraded `/api/admin/audit-chain-verify` to recompute SHA-256 and verify chain links; upgraded `/api/admin/backup` to emit a complete, executable PostgreSQL `INSERT` dump in FK order (with `OVERRIDING SYSTEM VALUE` + `setval`).
    - Verified `0002` `upgrade → downgrade → upgrade` on Neon **test** branch (`dev` DB awaits your go-ahead); proved backup restores into empty `backup_restore_test` schema with exact row counts on all 10 tables; automated test confirms **29/29 Node admin routes** exist in FastAPI.
    - *(Note: append-only `UPDATE/DELETE` lock trigger and external latest-hash anchor remain in Phase 3.)*
- **Phase 2.6 — Real-time Authenticated WebSockets (pushed on `phase-2/fastapi-migration`, frontend NOT switched yet):**
  - Added `app/services/ws_manager.py` and `app/api/v1/ws.py` (`/ws`) checking `Origin` and `HttpOnly` JWT cookie on connect, isolating `transfer_received` per owner-verified account room, restricting `matrix_lock_request` to admins, broadcasting `DEFCON_ACTIVATED` to all logged-in clients, and handling `ping`/`pong`, `logout`, and token expiry.
  - Verified: **33/34** pytest passed in the full run (`task-646`), then fixed hash-chain trigger + re-ran `test_step2_5_audit_and_backup.py` (**1/1 passed**, `task-658`), **0 skipped**; Node `phase1_security.test.js` **5/5 passed**; `npm --prefix client run build` **passed (4.41s)**.

## Pending
- **Step 2.7:** Minimal frontend switch (`VITE_API_URL`, `/api/auth/me`, native `WebSocket`).
- Apply Alembic `0002` to Neon `dev` DB once approved.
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
