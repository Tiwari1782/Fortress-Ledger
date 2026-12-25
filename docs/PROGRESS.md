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
  - **Full suite re-run on `8c68294`:** **34/34 pytest passed** (0 skipped, live Neon test branch + live Node parity on `:5001`/`fortress_ledger_test`), Node `phase1_security.test.js` **5/5 passed**, `npm --prefix client run build` **passed (7.01s)**.
  - **Neon dev DB updated:** Applied migration `0002_audit_triggers_and_chain` (`head`), expanded `seed_data.py`/`seed.py` and re-seeded both test and dev DBs: **152 users** (2 admins, 150 customers — 75 suspicious / 50% across 5 AML typologies), **150 accounts**, **1,377 transactions**, **60 loans**, **55 scheduled transfers**, **55 spatial fraud logs**, **60 fraud summaries**, **75 monthly statements**, **1,679 `audit_logs`**, **0 Decimal balance mismatches**, **65 fraud labels** saved to `evals/datasets/seeded_fraud_labels.json` (outside DB).
  - **Live browser bug fixes:** Installed & pinned `websockets==17.4` in `backend/requirements.txt` (uvicorn previously lacked a WS library); added `_json_text(...)` in `backend/app/api/v1/admin.py` to serialize JSONB `old_value`/`new_value` as strings on `/audit-trail` and `/users/{id}` (fixes React crash rendering objects inside `<span>`); smoothed `CONNECTING` WebSocket cleanup in `SocketContext.jsx` and `LockMatrix.jsx` for React 19 StrictMode.
- **Phase 2.7 — Minimal frontend switch (branch `phase-2/step-2-7-frontend-switch`, UNCOMMITTED pending browser test):**
  - Added `client/.env.example` (`VITE_API_URL=http://localhost:8000`).
  - Updated `client/src/api/axios.js`, `AuthContext.jsx` (verifies cookie session via `GET /api/auth/me` on mount), `SocketContext.jsx` (native `WebSocket` to `/ws` with reconnect backoff + clean logout), and `LockMatrix.jsx` (native `WebSocket` to `/ws`).
  - Removed all `socket.io` and `localhost:5000` references from `client/src/`; `server/` kept in place; React UI unchanged.
  - Verified `npm --prefix client run build` **passed (15.63s)** and HTTP smoke checks (`GET /health` → `200`, `GET /` → `200`).

- **Phase 3 — Append-only Audit, External Anchor, Stub Evals & AI Command Center (branch `AI`, READY TO COMMIT):**
  - Migration `0003_phase3_append_only_ai` (`upgrade → downgrade → upgrade` verified on Neon **test** branch `U1=0 D1=0 U2=0`, applied to Neon **dev** DB): blocks `UPDATE`/`DELETE` on `audit_logs` and `ai_audit_logs`, adds advisory-locked SHA-256 hash chain trigger on `ai_audit_logs`, and creates `eval_runs`, `eval_results`, `agent_runs`, and `proposed_actions`.
  - Added external tip-hash anchor (`backend/app/services/audit_anchor.py` → `backend/anchors/audit_tip.json`, gitignored) wired into `/api/admin/audit-chain-verify` and `/api/admin/ai/audit` (initialized on `dev`: **`MATCH`**).
  - Added deterministic stubbed eval runner (`backend/app/services/eval_runner.py`, `backend/scripts/run_evals.py --stub`) + `.github/workflows/evals.yml` (CLI verified: 15 cases, 13 passed, 2 failed, accuracy `0.8667`, cost `$0.00`).
  - Added AI Command Center backend (`backend/app/services/ai_stub_service.py`, `backend/app/api/v1/ai.py`) with admin-only `/api/admin/ai/*` routes, PII masking, real-DB stub investigation runner, persisted run-events replay endpoint, human-only RBAC approvals, and admin-only `/ws/ai` stream.
  - Rebuilt **AI Command Center** (`/admin/ai`) modularly under `client/src/components/ai/{shared,hooks,live,pipeline,evals,audit,approvals}/` (every file < 200 lines) styled strictly with FortressLedger's existing tokens/Navbar/cards/buttons, interactive `AccountPicker`, single queue-driven playback engine (`timings.js`, amber→green/red, `0.5x/1x/2x`, pause/replay), enlarged centered system map with active-process spotlight fade, mobile vertical map, sticky tabs, compact gauges, and all-typology eval board. Removed the 5 superseded draft files.
  - Verified: `npm --prefix client run build` **passed (13.54s)**; `pytest tests/test_phase3_audit_and_ai.py tests/test_step2_1_setup.py -v` **10/10 passed** (including `test_model_names_default_to_empty_config` now green!).

- **Phase 4 — 4 FastMCP Servers, Baseline Single Agent & CI Regression Gate (branch `AI`, READY TO COMMIT):**
  - Pinned verified versions in `backend/requirements.txt`: `fastmcp==4.2.10`, `groq==1.7.0`, `google-genai==3.12.0`.
  - Built 4 FastMCP servers under `backend/app/mcp/`:
    - `ledger_server.py` (read-only `SET TRANSACTION READ ONLY`, optional `READONLY_DATABASE_URL`, static parameterized SQL, PII-masked).
    - `files_server.py` (single-folder allowlist `backend/data/policies/`, blocks traversal/separators/non-text extensions; added 2 synthetic AML policy docs).
    - `web_server.py` (template-only queries, blocks emails/account numbers/known customer values; `WEB_SEARCH_ENABLED=false` by default — no paid billing).
    - `api_server.py` (GET-only HTTPS allowlist `ALLOWED_API_HOSTS`, blocks localhost/IPs/SSRF/non-GET).
    - `registry.py` (runtime `list_tools()` discovery, code-enforced `ADMIN` role guard, `<untrusted_tool_output>` wrapper).
  - Built `llm_client.py` (Gemini free tier → Groq free tier fallback, model names from config) and `investigator_agent.py` (step/call/time limits, never sees labels, persists every event to append-only `ai_audit_logs` FIRST then emits over `/ws/ai`, proposes actions only).
  - Wired `GET /api/admin/ai/tools` and `mode: "real" | "stub"` on `POST /api/admin/ai/runs`; updated `ActivityFeed.jsx` Details view (`model_version`, `evidence`, `tool`, `duration_ms`, `reason`, masked `ref`) and `AICommandCenter.jsx`.
  - Updated `eval_runner.py` + `scripts/run_evals.py` (`--real` + `--gate-min-accuracy`) and `.github/workflows/evals.yml` regression gate (verified: `0.70` → exit `0`, `0.99` → exit `1`).
  - Retired the 3 legacy Node parity tests in favor of pure PostgreSQL (`TEST_DATABASE_URL`) FastAPI contract tests; isolated test anchor file in `conftest.py`; removed `DELETE FROM audit_logs` teardowns (append-only trigger untouched); committed as `66c6926`.
  - Verified: `pytest tests/test_phase4_mcp_and_agent.py tests/test_phase3_audit_and_ai.py tests/test_step2_1_setup.py -v` **17/17 passed**; `npm --prefix client run build` **passed** (`46.57s`).
  - **Phase 4 Verification & Fixes:**
    - Replaced retired model defaults with live verified free-tier models: **`gemini-3.5-flash`** (primary) and **`openai/gpt-oss-20b`** (Groq fallback; `llama-3.1-8b-instant` retired).
    - Upgraded `mcp/registry.py` from direct Python calls to real **`fastmcp.Client` MCP protocol** (`list_tools()` + `call_tool()`); made all 4 servers standalone runnable (`if __name__ == "__main__": mcp.run()`).
    - Rewrote `investigator_agent.py` to remove the hardcoded tool plan so the **LLM itself chooses MCP tools dynamically** from runtime-discovered schemas.
    - Added `ping_policy_index` test tool to `files_server.py` and proved zero-code discovery over both `Client(server)` and standalone `StdioTransport` subprocess (**9/9** `test_phase4_mcp_and_agent.py` passed; external unauthenticated/customer calls denied by default).
    - Ran real live investigation on `FL1000000017` (`369878fd-...`): discovered 8 tools, LLM selected `get_account_summary`, executed over MCP protocol (`8.5s`), returned masked data, and sealed all 6 steps in hash-chained `ai_audit_logs`.
    - Ran real 4-case eval `p4-real-verify` (`d47ed2c3-...`, 2 fraud + 2 normal, zero tuning): **`1/4 passed` (`0.25` accuracy), avg latency `71,715ms`, cost `$0.00`, `demo=false`**. Failed cases: `FRAUD-RING-02`, `NORMAL-01`, `NORMAL-02`. Bumped `agent_timeout_seconds` to `90s`.
  - **Phase 4 Hardening & Fixes (before Phase 5):**
    - **Removed `caller_role` from all MCP tool inputs** (`guards.py`, `registry.py`, `ledger_server.py`, `files_server.py`, `web_server.py`, `api_server.py`): roles now come strictly from server-side `session_role_context()` (verified JWT session) or `MCP_SERVER_ROLE` env config on standalone servers; passing `caller_role` as a tool argument is rejected. Added subprocess test proving default standalone server denies access and claiming `ADMIN` is refused; enabling `MCP_SERVER_ROLE=ADMIN` in env allows it.
    - **Latency root causes fixed:** switched Gemini default from `gemini-3.5-flash` (`14.3s`/ping) to `gemini-2.5-flash` with `thinking_budget=0` + `response_mime_type="application/json"` (`1.56s`/ping); enabled Groq `response_format={"type":"json_object"}` (`0.75s`/ping); added 20s per-call timeouts; cached async SQLAlchemy sessionmaker in `ledger_server.py` (no longer creates/disposes a new Neon TLS engine per tool call).
    - **Incomplete/timeout handling fixed:** timed-out or step-exhausted runs now record `status="INCOMPLETE"`, `risk_level="INCOMPLETE"`, `verdict=None`, and **create NO `ProposedAction`** (previously turned into `DONE`/`MEDIUM` with a proposal).
    - **Eval diagnostics & disjoint splits:** added deterministic `dev` vs `held_out` split (`--split {dev,held_out,all}`), per-failure `tools_called`, actual answer, and cause (`timeout`, `rate_limit`, `missing_data`, `wrong_reasoning`), plus separate reporting of `false_alarms`, `missed_fraud`, `incomplete_count`, and `rate_limit_count`.
    - **Clean multi-tool live investigation:** `FRAUD-RING-02` (`held_out`) and `FL******0017` (`4b0a5cf7`) completed `DONE` with zero timeouts (e.g., `FRAUD-RING-02` called `get_account_summary`, `get_recent_transactions`, `check_laundering_loops` in `40.1s` → `HIGH`).
    - **Real eval results (honest, zero tuning to held-out):**
      - `p4-fix-dev` (`dev`, limit=6): **`2/6` (`0.3333`)**, `false_alarms=0`, `missed_fraud=0`, `incomplete=0`, **`rate_limit=4`** (Gemini `503` + Groq `400`), avg latency `24,412ms`.
      - `p4-fix-heldout` (`held_out`, limit=6): **`4/6` (`0.6667`)**, `missed_fraud=0` (4/4 fraud caught), `incomplete=0`, `rate_limit=0`, **`false_alarms=2`** (`HO-NORMAL-01`, `HO-NORMAL-02` both flagged `HIGH` due to coincidental closed loops created by random `enrich_chart_data.py` transactions), avg latency `47,966ms`.
    - **Full suite verified:** `pytest tests -q` from `backend/` → **`50 passed in 488.00s` (0 failed, 0 skipped)**.
  - **Part 1 — False Alarm Fix, Groq 400 Fix, 503 Backoff, Outdated Proposals & Unseen `held_out_v2`:**
    - Tightened `check_laundering_loops` in `ledger_server.py`: strictly forward-in-time within `72h`, amount tolerance `25%` (`>= $500`), closed loops returning to `account_id` (`depth >= 2`), returns `sample_loops` (`path_masked`, `min/max`, `elapsed_minutes`) and separate `open_chains_count`. Verified live: `FL1000000077` → `0` loops, `FL1000000079` → `0` loops, `FL1000000001` (real ring) → `1` loop (`50.0 min`, `$6,100–$6,200`).
    - Updated `investigator_agent.py` (`CURRENT_PROMPT_VERSION = "p4-react-v3"`): a loop alone must never be rated `HIGH` without corroborating signals.
    - Fixed Groq `400 tool_use_failed` and Gemini `503` instability in `llm_client.py`: Gemini `gemini-2.5-flash` retries `503`/`504` with exponential backoff (`0.8s`, `1.6s`); Groq default switched to `qwen/qwen3.8-27b` with `response_format={"type":"json_object"}` and automatic retry on `openai/gpt-oss-120b`.
    - Marked older proposals as `outdated` non-destructively in `GET /api/admin/ai/approvals` (compares linked `ai_audit_logs.prompt_version` against `p4-react-v3`, preserves all history) + subtle `Outdated` badge in `ApprovalsView.jsx`.
    - Created brand-new unseen `held_out_v2` split (`idx % 4 == 3`, `all_normals[3::4]`, disjoint from `dev` and inspected `held_out`).
    - **Real eval scores (zero tuning to `held_out_v2`):**
      - `p4-v3-dev` (`dev`, 6): **`5/6` (`0.8333`)**, `false_alarms=0`, `missed_fraud=1` (`FRAUD-TRAVEL-01`), `incomplete=0`, `rate_limit=0`, avg latency `44,736ms`.
      - `p4-v3-heldout-v2` (`held_out_v2`, 6): **`5/6` (`0.8333`)**, `false_alarms=0`, `missed_fraud=1` (`FRAUD-TRAVEL-04`), `incomplete=0`, `rate_limit=0`, avg latency `32,068ms`.
    - Verified: `tests/test_phase4_mcp_and_agent.py` **`12/12 passed`** (`40.14s`), `npm --prefix client run build` **passed** (`15.39s`).
  - **Part 2 — Restyled Approvals tab (committed separately as `f4d14da`):**
    - Modularized `client/src/components/ai/approvals/{approvalHelpers.js,ApprovalEvidence.jsx,ApprovalCard.jsx,ApprovalsView.jsx}` and wired `View investigation` + `loading`/`error` in `AICommandCenter.jsx`.
    - Added 4 clickable summary tiles (`Pending`, `High Risk (Current)`, `Approved`, `Rejected`), status & risk filters, sorting, risk-colored case-file cards, readable icon evidence chips (highlighting only risk-raising signals), real-data-only money-loop diagram, solid Approve / outlined Reject with inline confirmation note, and spring stamp animation.
  - **Spatial/Fraud Follow-up Guard (`p4-react-v4`, tested on `dev` only):**
    - Enforced in code + prompt (`investigator_agent.py`): any `spatial_log_hits > 0` or `fraud_summary_hits > 0` blocks premature verdict before calling at least one further tool (`REQUIRE_MORE_EVIDENCE`), and impossible travel cannot be rated `LOW` without explaining evidence.
    - Verified on **`dev` only** (`p4-v4-dev`, limit=6): **`6/6` (`1.0000` accuracy)**, `false_alarms=0`, `missed_fraud=0`, `incomplete=0`, `rate_limit=0`, avg latency `50,578ms`, cost `$0.00` (did not tune to or run `held_out`/`held_out_v2`).
    - Verified: `tests/test_phase4_mcp_and_agent.py` **`13/13 passed`** (`51.07s`), `npm --prefix client run build` **passed** (`17.85s`).
  - **Evals Part 1 — Expanded `eval_suite_v2.json` & Batch/Resume Runner:**
    - Added 6 varied synthetic `LAUNDERING_RING` cases non-destructively (`backend/scripts/expand_eval_cases.py`, `Decimal` balances, zero deletes) and 25 clean normal control accounts (incl. 8 hard innocent high-activity accounts).
    - `evals/datasets/eval_suite_v2.json`: **96 cases** (`LAUNDERING_RING: 11`, `STRUCTURING: 15`, `RAPID_TRANSFERS: 15`, `IMPOSSIBLE_TRAVEL: 15`, `MULE_ACCOUNT: 15`, `NORMAL_CONTROL: 25`), split into **`dev: 51`** / **`held_out_frozen: 45`**. Labels hidden from the agent.
    - Added `--dataset v2`, `--batch-size`, `--resume`, and `--list-only` to `run_evals.py` / `eval_runner.py`.
  - **Evals Part 2 — Truthful KPIs & Redesigned Evals UI:**
    - Added `backend/app/services/eval_metrics.py` (`precision`, `recall`, `F1`, `completion_rate`, `p95_latency_ms`, strict `INCOMPLETE`/`ERROR` handling, `None` → `"Not measured"` when unmeasured, e.g. consistency until 3-repeat run).
    - Updated `GET /api/admin/ai/evals` with computed `metrics` and optional `run_id` filter.
    - Redesigned `EvalsView.jsx` with `EvalMetricCard.jsx` (count-up, delta, sparkline, tooltip), `EvalConfusionAndBreakdown.jsx` (confusion matrix + score by fraud type), comparable-only run filter (`Auto`, `Dev`, `Held-out`, `Stub`), dial gauges (`Not measured` badge on unmeasured consistency), run progress bar, and filterable case table with detail drawer + Audit link.
    - Verified: `pytest tests/test_eval_metrics_and_suite.py tests/test_phase4_mcp_and_agent.py -q` **`16 passed`** (`66.93s`), `npm --prefix client run build` **passed** (`38.64s`).
  - **Approvals Tab Polish (committed separately):**
    - One open proposal per account (newer `PENDING` supersedes older non-destructively in `GET /api/admin/ai/approvals`); counts only open cases; hides outdated/superseded by default under `Outdated`.
    - Replaced `#1–#N` buttons with `History (N)` `StyledSelect` dropdown; fixed `"Closed loop found"`; friendly expandable tool timeline; clear `"Account already frozen"` badge; explicit `"Approve logs for analyst review only"` caption; split `Context` from `Checked, nothing found`; equal-height independently scrolling queue + case file.
  - **Audit Tab Fix & Polish (committed separately):**
    - Hardened `audit_anchor.py`: blocks anchor overwrite (`BLOCKED_TAMPERED` / HTTP `409`) if the saved hash no longer matches DB or any subsequent row lacks a valid 64-char hash; returns `behind_count` + `checked_at`.
    - Plain-English status (`"Verified"`, `"Verified, saved copy is N entries behind"`, `"Tampering detected"`), separated chain integrity vs run result, explained PostgreSQL sequence gaps, grouped entries by run with `Real`/`Demo`/`All` filter (`Real` default), hash copy buttons, `View case` link, side-by-side scrolling.
    - Verified: `test_phase3_audit_and_ai.py` **`5 passed`** (`27.34s`, incl. live tampered-anchor block on `TEST_DATABASE_URL`), `test_eval_metrics_and_suite.py` + `test_phase4_mcp_and_agent.py` **`16 passed`** (`66.93s`), `npm --prefix client run build` **passed** (`15.67s`).
  - **Audit Evidence Vault Redesign & Root-Cause Fixes (committed separately):**
    - Diagnosed `ai_audit_logs` even-number IDs (`2, 4, 6…`, 392 gaps of 1): `fn_ai_audit_chain_hash()` calls `nextval()` inside its advisory lock after PostgreSQL reserves the initial sequence ID (chain links remain intact). Updated UI note truthfully (no renumbering).
    - Diagnosed 20 `TOOL_ERROR`s from server-prefixed names (`mcp_ledger.get_recent_transactions`, `mcp_ledger.check_laundering_loops`); added `resolve_discovered_tool()` in `mcp/registry.py` (accepts `server.tool` ONLY when server & bare tool match runtime discovery; rejects mismatched/unknown prefixes).
    - Upgraded `useAiData.js` from `Promise.all` to `Promise.allSettled` so any failing request is named explicitly with HTTP status without blanking other tabs.
    - Redesigned Audit tab into modular **Evidence Vault**: `VaultHero.jsx`, `AuditRunChain.jsx`, `AuditBlockCard.jsx`, `AuditChainView.jsx` (vault seal ring animation, green lock/red broken link, compact run folders with step dots/duration/model/result, horizontal chain + duration bars, hash fingerprint index card with raw toggle, search/filters by account/result/tool/Real-or-Demo).
    - Verified: `tests/test_phase4_mcp_and_agent.py` **`15 passed`** (`42.13s`), `npm --prefix client run build` **passed** (`14.67s`).
  - **Evals Scorecard Polish (committed separately):**
    - Added `exact_match_count`, `partial_match_count` (`MEDIUM` for expected `HIGH`), `exact_match_rate`, `fraud_total`, `normal_total` to `eval_metrics.py`.
    - Replaced duplicate gauges in `EvalsView.jsx` with a single plain-English top scorecard, `"Small development set, not proof of real accuracy"` warning, 4 KPIs (`Fraud caught`, `False alarms`, `Exact match`, `Average time`), clickable 4-tier case strip, `What changed`, `Needs attention`, collapsible `More metrics`, `"Run eval"` button, and measured-only bar chart in `EvalTrendChart.jsx`.
    - Verified: `test_eval_metrics_and_suite.py` **`2 passed`** (`0.18s`), `npm --prefix client run build` **passed** (`10.81s`).

## Pending
- **User setup for live Phase 4 runs:** Optionally set `LLM_MODEL` (e.g. `gemini-2.5-flash`), `GROQ_MODEL` (e.g. `llama-3.1-8b-instant`), and a dedicated `READONLY_DATABASE_URL` role in `backend/.env`. Web search remains disabled (`WEB_SEARCH_ENABLED=false`) since paid search billing is avoided.
- **Phase 5:** `pgvector` RAG over AML policies/documents + 5 guardrails.
- **Browser E2E testing of Step 2.7 (BLOCKED — not committed yet):** Chrome DevTools remote debugging is not enabled (`DevToolsActivePort` missing), so interactive browser verification of customer/admin screens, live WS notifications, lockdown, lock matrix, PDF export, and backup download could not run.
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
