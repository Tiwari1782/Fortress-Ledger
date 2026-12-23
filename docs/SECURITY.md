# Security

## Fixed in Phase 1 (Branch: `phase-1/security-fixes`, Uncommitted)
- **Public admin signup:** `authController.js` ignores `req.body.role` and always registers `CUSTOMER`; `AuthContext.jsx` and `Register.jsx` stop sending `role`.
- **Hardcoded credentials in active code:** `scratch_reset.js` now requires `DB_*`, `RESET_ADMIN_EMAIL`, and `RESET_ADMIN_PASSWORD` from env vars (min 8 chars).
- **Auth rate limiting:** `authRoutes.js` enables `authLimiter` on `/register` and `/login` (10 req / 15 min).
- **General rate limiting:** `rateLimiter.js` lowers `apiLimiter.max` from `10000` to `600` / 15 min. (One Admin `fetchData()` sends 13 requests, so 600 allows ~46 full reloads per 15 min.)
- **Socket.IO auth & room isolation:** `server.js` verifies the `HttpOnly` JWT cookie on handshake, checks account ownership on `join_account`, and scopes `matrix_lock_request`/`matrix_deadlock` to the `admins` room. `LockMatrix.jsx` sends `withCredentials: true` (confirmed `SocketContext.jsx` already does).
- **Admin password reset policy:** `adminController.js` and `AdminUserDetail.jsx` enforce 8+ chars with uppercase, lowercase, number, and special character.
- **Impossible-travel logging bug:** `bankingController.js` declares `senderId` outside `try` so `spatial_fraud_logs` inserts no longer hit a `ReferenceError`.

## Action Required by Owner
- Rotate the MySQL `DB_PASSWORD` and `admin@fortress.com` password — previous hardcoded values remain in git history.
- Rotate `JWT_SECRET` if weak or reused.
- Run the read-only admin SQL query in `docs/SKILL.md` to verify no unexpected `ADMIN` accounts exist.

## Still Open (Scheduled for Phase 2+)
- `global.IS_GLOBAL_LOCKDOWN` is in-memory only (move to PostgreSQL `system_state` in Phase 2).
- `AuthContext.jsx` trusts `localStorage` until an API call fails (add `GET /api/auth/me` in Phase 2).
- `sp_request_loan` is bypassed in `bankingController.js` (restore in Phase 2).
- `supplyCapital` disables `FOREIGN_KEY_CHECKS` unnecessarily (remove in Phase 2).
- `trg_audit_chain_hash` can fork under concurrent inserts (fix with `pg_advisory_xact_lock` + external latest-hash anchor in Phase 3).
- `/api/admin/backup` builds SQL strings manually (replace with `pg_dump` / managed snapshots in Phase 2).

## Planned AI Guardrails (Phases 3–6)
- Zero autonomous write tools (propose-only + human approval).
- Permissions, read-only DB role, single-folder file allowlist, and API host allowlists enforced in code.
- No LLM-generated SQL.
- Web search restricted to approved query templates with known customer value blocking.
- RAG treats retrieved text as untrusted, masks PII, requires citations, and checks numbers against SQL.
- Append-only, hash-chained audit logs with an external latest-hash anchor.
