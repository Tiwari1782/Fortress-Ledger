# Fortress Ledger

Banking ledger and fraud monitoring web app undergoing a phased migration to **LedgerSentinel** (Python/FastAPI, PostgreSQL/`pgvector`, MCP, LangGraph).

> **Current state:** Existing stack is React + Express + MySQL. Phase 1 security fixes are applied on branch `phase-1/security-fixes` (uncommitted). FastAPI, PostgreSQL, MCP, RAG, and agent features are planned and not yet built.

## Actual Tech Stack
| Layer | Technologies |
|---|---|
| **Frontend (`client/`)** | React 19.2.4, Vite 8.0.1, React Router 7, Tailwind CSS 3.4, Axios, Recharts, Framer Motion, `react-force-graph-2d`, `jspdf`, `socket.io-client` 4.8.3 |
| **Backend (`server/`)** | Node.js, Express 4.19.2, Socket.IO 4.8.3, `mysql2` 3.9.7, `jsonwebtoken`, `bcryptjs`, `express-validator`, `express-rate-limit`, `helmet`, `cors`, `cookie-parser`, `morgan` |
| **Database** | MySQL 8.0+ (`server/schema.sql` — tables, composite indexes, triggers, stored procedures, views, scheduled events) |

## Project Structure
```text
DBMS - Fortress Ledger/
├── client/                  # React 19 + Vite frontend
│   └── src/
│       ├── api/axios.js     # Axios client (withCredentials: true)
│       ├── components/      # BatchTransferModal, LockMatrix, ProtectedRoute, ui/*
│       ├── context/         # AuthContext, SocketContext, ThemeContext
│       └── pages/           # Landing, Login, Register, Dashboard, Profile, Admin, AdminUserDetail, NotFound
├── server/                  # Node.js + Express + Socket.IO backend (until FastAPI parity)
│   ├── config/db.js         # mysql2 pool
│   ├── controllers/         # auth, banking, profile, admin
│   ├── middleware/          # authMiddleware, rateLimiter, validate, errorHandler
│   ├── routes/              # authRoutes, bankingRoutes, adminRoutes
│   ├── tests/               # phase1_security.test.js
│   ├── schema.sql           # Consolidated MySQL 8 schema
│   ├── scratch_reset.js     # Env-var-gated admin password reset script
│   └── server.js            # Express + authenticated Socket.IO entry point
├── docs/                    # PROBLEM, DESIGN, ROADMAP, SKILL, SECURITY, EVALS, PROGRESS
└── AGENTS.md                # Engineering & safety rules
```

## Main API Routes
- **Auth (`/api/auth`):** `POST /register`, `POST /login`, `POST /logout`
- **Banking (`/api/banking`, JWT):** `GET /balance`, `GET /history`, `POST /transfer`, `POST /batch-transfer`, `GET /statement/:year/:month`, `GET /profile`, `GET /transaction/:id`, `GET /analytics`, `GET|POST /scheduled`, `POST /loan`
- **Admin (`/api/admin`, JWT + `ADMIN`):** `GET /dashboard`, `GET /fraud-alerts`, `PATCH /freeze/:id`, `GET /audit-trail`, `GET /chart`, `GET /ticker`, `POST /supply`, `GET /account/:account_no`, `GET /system-status`, `POST /system-lockdown`, `GET /fraud-summary`, `GET /audit-chain-verify`, `GET /explain-fraud`, `GET /dbms-concepts`, `GET /laundering-rings`, `POST /point-in-time`, `GET /system-monitor`, `POST /isolation-test`, `GET /phase3-stats`, `GET /spatial-logs`, `GET /pending-loans`, `POST /loan/:id/:action`, `GET /users`, `GET /user/:id`, `DELETE /user/:id`, `PATCH /user/:id/reset-password`, `GET /window-analytics`, `GET /backup`, `GET /backup/info`
- **Health:** `GET /health`

## Setup & Run
Copy `server/.env.example` to `server/.env` and set `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and `JWT_SECRET` (32+ chars). Initialize MySQL with `server/schema.sql`.

```bash
# Terminal 1 — backend (http://localhost:5000)
cd server && npm install && npm run dev

# Terminal 2 — frontend (http://localhost:5173)
cd client && npm install && npm run dev
```

See [docs/SKILL.md](docs/SKILL.md) for tests and verification commands, [docs/ROADMAP.md](docs/ROADMAP.md) for the 7-phase plan, and [docs/SECURITY.md](docs/SECURITY.md) for security status and rotation steps.

## License
MIT
