# SKILL.md — Setup, Run, Test & Verify

## Prerequisites (Current Stack)
- Node.js 18+ (verified on v24.11.1) and npm
- MySQL 8.0+

## Environment
Copy `server/.env.example` to `server/.env` and fill in your values:
- `PORT=5000`
- `NODE_ENV=development`
- `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
- `JWT_SECRET` (32+ random characters)

For `server/scratch_reset.js`, also provide `RESET_ADMIN_EMAIL` and `RESET_ADMIN_PASSWORD` (min 8 chars) via environment variables.

## Database Initialization
```bash
mysql -u root -p < server/schema.sql
```

## Run the App
```bash
# Terminal 1 — Backend API + Socket.IO (http://localhost:5000)
cd server
npm install
npm run dev

# Terminal 2 — React Frontend (http://localhost:5173)
cd client
npm install
npm run dev
```

## Test & Verify
```bash
# Phase 1 security regression tests (mocked DB)
node server/tests/phase1_security.test.js

# Backend syntax checks
node --check server/server.js
node --check server/controllers/authController.js
node --check server/controllers/bankingController.js
node --check server/controllers/adminController.js
node --check server/routes/authRoutes.js
node --check server/middleware/rateLimiter.js
node --check server/scratch_reset.js

# Frontend production build
npm --prefix client run build

# Health endpoint (when server + MySQL are running)
curl http://localhost:5000/health
```

## Read-Only Admin Account Check (MySQL)
```sql
SELECT u.id, u.email, u.role, u.created_at,
       (SELECT COUNT(*) FROM accounts a WHERE a.user_id = u.id) AS account_count
FROM users u
WHERE u.role = 'ADMIN'
ORDER BY u.created_at ASC;
```

*FastAPI/PostgreSQL commands will be added here in Phase 2.*
