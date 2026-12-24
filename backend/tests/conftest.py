import os
import tempfile
from pathlib import Path

# Ensure unit tests can import app.main even when backend/.env is absent (e.g., CI).
os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://user:pass@localhost/testdb")
os.environ.setdefault("JWT_SECRET", "t" * 32)
os.environ.setdefault("APP_ENV", "test")

# Always isolate tests from the development external hash-chain anchor file.
_TEST_ANCHOR_DIR = Path(tempfile.mkdtemp(prefix="ledgersentinel_test_anchor_"))
os.environ["AUDIT_ANCHOR_PATH"] = str(_TEST_ANCHOR_DIR / "audit_tip.json")
