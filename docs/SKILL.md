# SKILL.md — Setup, Run, Test & Verify

## Prerequisites
- Python 3.11+ (`backend/.venv/`)
- Node.js 18+ and npm (`client/`)
- Hosted PostgreSQL (Neon) with `DATABASE_URL` and a separate **`TEST_DATABASE_URL`** branch

## Environment (`backend/.env`)
Copy `backend/.env.example` to `backend/.env` and fill in:
- `DATABASE_URL` (development Neon branch)
- `TEST_DATABASE_URL` (separate Neon test branch — **required** for live DB tests; tests fail if missing or same host as `DATABASE_URL`)
- `JWT_SECRET` (32+ random characters)
- `CLIENT_ORIGIN=http://localhost:5173`
- `SEED_ADMIN_PASSWORD`, `SEED_CUSTOMER_PASSWORD` (for `python -m scripts.seed`)
- `LLM_MODEL`, `GROQ_MODEL`, `EMBEDDING_MODEL` (configured in Phase 4+; never hardcoded)

## Migrations & Seed
```powershell
cd backend
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\python.exe -m scripts.seed --target dev --reset
```

## Run the App
```powershell
# Terminal 1 — FastAPI Backend (http://localhost:8000)
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000 --reload

# Terminal 2 — React Frontend (http://localhost:5173)
cd client
npm run dev
```

## Test & Verify (PostgreSQL Only — Local MySQL Not Required)
```powershell
# Full FastAPI + PostgreSQL suite (uses TEST_DATABASE_URL + isolated temp anchor file)
cd backend
.\.venv\Scripts\pytest.exe tests -v

# Stubbed AI eval runner (CI-safe)
.\.venv\Scripts\python.exe -m scripts.run_evals --stub --version v0-stub --limit 15

# Legacy Phase 1 security unit tests (mocked DB)
node server/tests/phase1_security.test.js

# Frontend production build
npm --prefix client run build
```

> Legacy `server/` (Express + Socket.IO + MySQL) is kept temporarily in the repo, but local MySQL is no longer required for tests.
