from app import models  # noqa: F401
from app.core.database import Base, normalize_asyncpg_url

EXPECTED_TABLES = {
    "users",
    "accounts",
    "transactions",
    "audit_logs",
    "loans",
    "spatial_fraud_logs",
    "scheduled_transfers",
    "fraud_summary",
    "monthly_statements",
    "system_state",
}


def test_all_expected_tables_registered():
    assert EXPECTED_TABLES.issubset(set(Base.metadata.tables.keys()))


def test_accounts_has_non_negative_balance_check():
    table = Base.metadata.tables["accounts"]
    names = {c.name for c in table.constraints}
    assert "chk_positive_balance" in names


def test_transactions_has_expected_composite_indexes_and_enrichment_columns():
    table = Base.metadata.tables["transactions"]
    index_names = {idx.name for idx in table.indexes}
    assert {
        "idx_tx_sender_time",
        "idx_tx_receiver_time",
        "idx_tx_type_time",
        "idx_tx_created",
    }.issubset(index_names)
    for col in ("lat", "lng", "description", "merchant", "category", "category_source"):
        assert col in table.c


def test_normalize_asyncpg_url_handles_neon_style_params():
    raw = "postgresql://user:pass@host/db?sslmode=require&channel_binding=require"
    normalized = normalize_asyncpg_url(raw)
    assert normalized == "postgresql+asyncpg://user:pass@host/db?ssl=require"
