"""Phase 3: append-only audit triggers + AI audit, eval, run, and approval tables.

Revision ID: 0003_phase3_append_only_ai
Revises: 0002_audit_triggers_and_chain
Create Date: 2026-12-23
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0003_phase3_append_only_ai"
down_revision = "0002_audit_triggers_and_chain"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. Append-only lock trigger shared by audit_logs and ai_audit_logs.
    op.execute(
        """
        CREATE OR REPLACE FUNCTION fn_block_audit_mutation()
        RETURNS trigger
        LANGUAGE plpgsql
        AS $$
        BEGIN
            RAISE EXCEPTION '% is append-only: % is forbidden', TG_TABLE_NAME, TG_OP;
        END;
        $$;
        """
    )
    op.execute("DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;")
    op.execute(
        """
        CREATE TRIGGER trg_audit_logs_immutable
            BEFORE UPDATE OR DELETE ON audit_logs
            FOR EACH ROW
            EXECUTE FUNCTION fn_block_audit_mutation();
        """
    )

    # 2. ai_audit_logs (append-only, advisory-locked SHA-256 hash chain)
    op.create_table(
        "ai_audit_logs",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("run_id", sa.String(64), nullable=False),
        sa.Column("seq", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("actor", sa.String(64), nullable=False, server_default="system"),
        sa.Column("node", sa.String(40), nullable=False),
        sa.Column("edge", sa.String(80), nullable=True),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("action", sa.String(120), nullable=False),
        sa.Column("tool", sa.String(80), nullable=True),
        sa.Column("data_ref", sa.Text(), nullable=True),
        sa.Column("decision", sa.String(60), nullable=True),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("model_version", sa.String(64), nullable=False, server_default="stub-v0"),
        sa.Column("prompt_version", sa.String(32), nullable=False, server_default="p0"),
        sa.Column("duration_ms", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("demo", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("prev_hash", sa.String(64), nullable=True),
        sa.Column("chain_hash", sa.String(64), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("idx_ai_audit_run", "ai_audit_logs", ["run_id", "seq"])

    op.execute(
        """
        CREATE OR REPLACE FUNCTION fn_ai_audit_chain_hash()
        RETURNS trigger
        LANGUAGE plpgsql
        AS $$
        DECLARE
            v_prev_hash TEXT;
        BEGIN
            PERFORM pg_advisory_xact_lock(74829109);
            NEW.id := nextval(pg_get_serial_sequence('ai_audit_logs', 'id'));

            SELECT chain_hash INTO v_prev_hash
            FROM ai_audit_logs
            ORDER BY id DESC
            LIMIT 1;

            IF v_prev_hash IS NULL THEN
                v_prev_hash := 'GENESIS';
            END IF;

            NEW.prev_hash := v_prev_hash;
            NEW.chain_hash := encode(
                digest(
                    v_prev_hash || '|' ||
                    COALESCE(NEW.run_id, '') || '|' ||
                    COALESCE(NEW.node, '') || '|' ||
                    COALESCE(NEW.action, '') || '|' ||
                    COALESCE(NEW.model_version, '') || '|' ||
                    COALESCE(NEW.prompt_version, ''),
                    'sha256'
                ),
                'hex'
            );
            RETURN NEW;
        END;
        $$;
        """
    )
    op.execute("DROP TRIGGER IF EXISTS trg_ai_audit_chain_hash ON ai_audit_logs;")
    op.execute(
        """
        CREATE TRIGGER trg_ai_audit_chain_hash
            BEFORE INSERT ON ai_audit_logs
            FOR EACH ROW
            EXECUTE FUNCTION fn_ai_audit_chain_hash();
        """
    )
    op.execute("DROP TRIGGER IF EXISTS trg_ai_audit_logs_immutable ON ai_audit_logs;")
    op.execute(
        """
        CREATE TRIGGER trg_ai_audit_logs_immutable
            BEFORE UPDATE OR DELETE ON ai_audit_logs
            FOR EACH ROW
            EXECUTE FUNCTION fn_block_audit_mutation();
        """
    )

    # 3. eval_runs & eval_results
    op.create_table(
        "eval_runs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("version", sa.String(64), nullable=False),
        sa.Column("runner_type", sa.String(20), nullable=False, server_default="stub"),
        sa.Column("model_version", sa.String(64), nullable=False, server_default="stub-v0"),
        sa.Column("prompt_version", sa.String(32), nullable=False, server_default="p0"),
        sa.Column("case_count", sa.Integer(), nullable=False),
        sa.Column("passed_count", sa.Integer(), nullable=False),
        sa.Column("failed_count", sa.Integer(), nullable=False),
        sa.Column("accuracy", sa.Numeric(5, 4), nullable=False),
        sa.Column("relevance", sa.Numeric(5, 4), nullable=False),
        sa.Column("consistency", sa.Numeric(5, 4), nullable=False),
        sa.Column("total_cost_usd", sa.Numeric(10, 4), nullable=False, server_default="0.0000"),
        sa.Column("avg_latency_ms", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("demo", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("ix_eval_runs_version", "eval_runs", ["version"])

    op.create_table(
        "eval_results",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column(
            "eval_run_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("eval_runs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("case_id", sa.String(64), nullable=False),
        sa.Column("typology", sa.String(40), nullable=False),
        sa.Column("expected_risk", sa.String(20), nullable=False),
        sa.Column("actual_risk", sa.String(20), nullable=False),
        sa.Column("passed", sa.Boolean(), nullable=False),
        sa.Column("score", sa.Numeric(5, 4), nullable=False),
        sa.Column("latency_ms", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("idx_eval_results_run", "eval_results", ["eval_run_id"])

    # 4. agent_runs & proposed_actions
    op.create_table(
        "agent_runs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("target_account_masked", sa.String(32), nullable=False),
        sa.Column("target_account_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("requested_by", sa.String(64), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="RUNNING"),
        sa.Column("summary", sa.Text(), nullable=True),
        sa.Column("evidence_json", postgresql.JSONB(), nullable=True),
        sa.Column("demo", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column(
            "started_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
    )

    op.create_table(
        "proposed_actions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "run_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("agent_runs.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("target_masked", sa.String(32), nullable=False),
        sa.Column("action_type", sa.String(60), nullable=False),
        sa.Column("stated_reason", sa.Text(), nullable=False),
        sa.Column("evidence_json", postgresql.JSONB(), nullable=True),
        sa.Column("status", sa.String(20), nullable=False, server_default="PENDING"),
        sa.Column("decided_by", sa.String(64), nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decision_note", sa.Text(), nullable=True),
        sa.Column("demo", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.CheckConstraint(
            "status IN ('PENDING', 'APPROVED', 'REJECTED')",
            name="ck_proposed_action_status",
        ),
    )


def downgrade() -> None:
    op.drop_table("proposed_actions")
    op.drop_table("agent_runs")
    op.drop_index("idx_eval_results_run", table_name="eval_results")
    op.drop_table("eval_results")
    op.drop_index("ix_eval_runs_version", table_name="eval_runs")
    op.drop_table("eval_runs")
    op.execute("DROP TRIGGER IF EXISTS trg_ai_audit_logs_immutable ON ai_audit_logs;")
    op.execute("DROP TRIGGER IF EXISTS trg_ai_audit_chain_hash ON ai_audit_logs;")
    op.execute("DROP FUNCTION IF EXISTS fn_ai_audit_chain_hash();")
    op.drop_index("idx_ai_audit_run", table_name="ai_audit_logs")
    op.drop_table("ai_audit_logs")
    op.execute("DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;")
    op.execute("DROP FUNCTION IF EXISTS fn_block_audit_mutation();")
