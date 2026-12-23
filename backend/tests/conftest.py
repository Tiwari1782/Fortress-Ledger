import os

# Ensure unit tests can import app.main even when backend/.env is absent (e.g., CI).
os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://user:pass@localhost/testdb")
os.environ.setdefault("JWT_SECRET", "t" * 32)
os.environ.setdefault("APP_ENV", "test")
