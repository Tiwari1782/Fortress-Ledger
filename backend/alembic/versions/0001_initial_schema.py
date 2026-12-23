"""Initial LedgerSentinel PostgreSQL schema

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-23
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial_schema"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")

    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("email", sa.String(255), nullable=False, unique=True),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("role", sa.String(20), nullable=False, server_default="CUSTOMER"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("role IN ('ADMIN', 'CUSTOMER')", name="ck_users_role"),
    )

    op.create_table(
        "accounts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("account_no", sa.String(20), nullable=False, unique=True),
        sa.Column("balance", sa.Numeric(15, 2), nullable=False, server_default="0.00"),
        sa.Column("status", sa.String(20), nullable=False, server_default="ACTIVE"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("balance >= 0", name="chk_positive_balance"),
        sa.CheckConstraint("status IN ('ACTIVE', 'FROZEN')", name="ck_accounts_status"),
    )
    op.create_index("ix_accounts_user_id", "accounts", ["user_id"])

    op.create_table(
        "transactions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("sender_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("accounts.id"), nullable=True),
        sa.Column("receiver_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("accounts.id"), nullable=True),
        sa.Column("amount", sa.Numeric(15, 2), nullable=False),
        sa.Column("type", sa.String(20), nullable=False),
        sa.Column("lat", sa.Double(), nullable=True),
        sa.Column("lng", sa.Double(), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("merchant", sa.String(150), nullable=True),
        sa.Column("category", sa.String(64), nullable=True),
        sa.Column("category_source", sa.String(20), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("amount > 0", name="ck_transactions_amount_positive"),
        sa.CheckConstraint("type IN ('TRANSFER', 'DEPOSIT', 'WITHDRAWAL')", name="ck_transactions_type"),
    )
    op.create_index("idx_tx_sender_time", "transactions", ["sender_id", "created_at"])
    op.create_index("idx_tx_receiver_time", "transactions", ["receiver_id", "created_at"])
    op.create_index("idx_tx_type_time", "transactions", ["type", "created_at"])
    op.create_index("idx_tx_created", "transactions", ["created_at"])

    op.create_table(
        "audit_logs",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True, nullable=False),
        sa.Column("entity_id", sa.String(64), nullable=False),
        sa.Column("entity_type", sa.String(20), nullable=False, server_default="ACCOUNT"),
        sa.Column("action", sa.String(50), nullable=False),
        sa.Column("old_value", postgresql.JSONB(), nullable=True),
        sa.Column("new_value", postgresql.JSONB(), nullable=True),
        sa.Column("admin_id", sa.String(64), nullable=True),
        sa.Column("changed_by", sa.String(64), nullable=True),
        sa.Column("chain_hash", sa.String(64), nullable=True),
        sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("idx_audit_entity", "audit_logs", ["entity_id", "timestamp"])

    op.create_table(
        "loans",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("amount", sa.Numeric(15, 2), nullable=False),
        sa.Column("interest_rate", sa.Numeric(5, 2), nullable=False, server_default="5.00"),
        sa.Column("status", sa.String(20), nullable=False, server_default="PENDING"),
        sa.Column("reason", sa.String(255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("amount > 0", name="ck_loans_amount_positive"),
        sa.CheckConstraint("status IN ('PENDING', 'APPROVED', 'DENIED', 'REPAID')", name="ck_loans_status"),
    )
    op.create_index("ix_loans_user_id", "loans", ["user_id"])

    op.create_table(
        "spatial_fraud_logs",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True, nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("attempted_tx_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("previous_lat", sa.Double(), nullable=True),
        sa.Column("previous_lng", sa.Double(), nullable=True),
        sa.Column("attempted_lat", sa.Double(), nullable=True),
        sa.Column("attempted_lng", sa.Double(), nullable=True),
        sa.Column("calculated_speed_kmh", sa.Numeric(10, 2), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_spatial_fraud_logs_user_id", "spatial_fraud_logs", ["user_id"])

    op.create_table(
        "scheduled_transfers",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True, nullable=False),
        sa.Column("sender_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("receiver_account", sa.String(20), nullable=False),
        sa.Column("amount", sa.Numeric(15, 2), nullable=False),
        sa.Column("interval_days", sa.Integer(), nullable=False),
        sa.Column("next_execution", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="ACTIVE"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("amount > 0", name="ck_scheduled_amount_positive"),
        sa.CheckConstraint("interval_days > 0", name="ck_scheduled_interval_positive"),
        sa.CheckConstraint("status IN ('ACTIVE', 'PAUSED')", name="ck_scheduled_status"),
    )
    op.create_index("idx_st_execution", "scheduled_transfers", ["next_execution", "status"])

    op.create_table(
        "fraud_summary",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True, nullable=False),
        sa.Column("sender_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("account_no", sa.String(20), nullable=True),
        sa.Column("tx_count", sa.Integer(), nullable=False),
        sa.Column("total_volume", sa.Numeric(15, 2), nullable=False),
        sa.Column("window_start", sa.DateTime(timezone=True), nullable=True),
        sa.Column("refreshed_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("idx_fraud_sender", "fraud_summary", ["sender_id"])

    op.create_table(
        "monthly_statements",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True, nullable=False),
        sa.Column("account_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("tx_id", sa.String(64), nullable=True),
        sa.Column("tx_date", sa.DateTime(timezone=True), nullable=True),
        sa.Column("description", sa.String(100), nullable=True),
        sa.Column("debit", sa.Numeric(15, 2), nullable=False, server_default="0.00"),
        sa.Column("credit", sa.Numeric(15, 2), nullable=False, server_default="0.00"),
        sa.Column("running_balance", sa.Numeric(15, 2), nullable=True),
        sa.Column("statement_period", sa.String(7), nullable=True),
        sa.Column("generated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("idx_stmt_account", "monthly_statements", ["account_id", "statement_period"])

    op.create_table(
        "system_state",
        sa.Column("key", sa.String(64), primary_key=True, nullable=False),
        sa.Column("value_bool", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("updated_by", sa.String(64), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("system_state")
    op.drop_index("idx_stmt_account", table_name="monthly_statements")
    op.drop_table("monthly_statements")
    op.drop_index("idx_fraud_sender", table_name="fraud_summary")
    op.drop_table("fraud_summary")
    op.drop_index("idx_st_execution", table_name="scheduled_transfers")
    op.drop_table("scheduled_transfers")
    op.drop_index("ix_spatial_fraud_logs_user_id", table_name="spatial_fraud_logs")
    op.drop_table("spatial_fraud_logs")
    op.drop_index("ix_loans_user_id", table_name="loans")
    op.drop_table("loans")
    op.drop_index("idx_audit_entity", table_name="audit_logs")
    op.drop_table("audit_logs")
    op.drop_index("idx_tx_created", table_name="transactions")
    op.drop_index("idx_tx_type_time", table_name="transactions")
    op.drop_index("idx_tx_receiver_time", table_name="transactions")
    op.drop_index("idx_tx_sender_time", table_name="transactions")
    op.drop_table("transactions")
    op.drop_index("ix_accounts_user_id", table_name="accounts")
    op.drop_table("accounts")
    op.drop_table("users")
