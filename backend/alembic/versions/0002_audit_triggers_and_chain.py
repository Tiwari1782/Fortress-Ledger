"""Port MySQL audit triggers and race-free SHA-256 hash chain to PostgreSQL.

Revision ID: 0002_audit_triggers_and_chain
Revises: 0001_initial_schema
Create Date: 2026-12-23
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0002_audit_triggers_and_chain"
down_revision: Union[str, Sequence[str], None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")

    # 1. Race-free SHA-256 chain hash trigger using transaction-scoped advisory lock.
    op.execute(
        """
        CREATE OR REPLACE FUNCTION fn_audit_chain_hash()
        RETURNS TRIGGER AS $$
        DECLARE
            v_prev_hash TEXT;
            v_ts TEXT;
        BEGIN
            PERFORM pg_advisory_xact_lock(74829103);

            -- Re-assign id after acquiring the lock so id order ALWAYS matches chain order.
            NEW.id := nextval(pg_get_serial_sequence('audit_logs', 'id'));

            IF NEW.timestamp IS NULL THEN
                NEW.timestamp := NOW();
            END IF;

            SELECT chain_hash INTO v_prev_hash
            FROM audit_logs
            ORDER BY id DESC
            LIMIT 1;

            IF v_prev_hash IS NULL THEN
                v_prev_hash := 'GENESIS_BLOCK_FORTRESS_LEDGER';
            END IF;

            v_ts := to_char(NEW.timestamp AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"');

            NEW.chain_hash := encode(
                digest(
                    convert_to(
                        COALESCE(NEW.entity_id, '') ||
                        COALESCE(NEW.entity_type, '') ||
                        COALESCE(NEW.action, '') ||
                        COALESCE(NEW.old_value::text, '') ||
                        COALESCE(NEW.new_value::text, '') ||
                        v_ts ||
                        v_prev_hash,
                        'UTF8'
                    ),
                    'sha256'
                ),
                'hex'
            );
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
        """
    )
    op.execute("DROP TRIGGER IF EXISTS trg_audit_chain_hash ON audit_logs")
    op.execute(
        """
        CREATE TRIGGER trg_audit_chain_hash
        BEFORE INSERT ON audit_logs
        FOR EACH ROW
        EXECUTE FUNCTION fn_audit_chain_hash();
        """
    )

    # 2. Accounts UPDATE trigger
    op.execute(
        """
        CREATE OR REPLACE FUNCTION fn_audit_accounts_update()
        RETURNS TRIGGER AS $$
        BEGIN
            IF OLD.balance IS DISTINCT FROM NEW.balance OR OLD.status IS DISTINCT FROM NEW.status THEN
                INSERT INTO audit_logs (entity_type, entity_id, action, old_value, new_value, changed_by)
                VALUES (
                    'ACCOUNT',
                    NEW.id::text,
                    'UPDATE',
                    jsonb_build_object('balance', OLD.balance::text, 'status', OLD.status),
                    jsonb_build_object('balance', NEW.balance::text, 'status', NEW.status),
                    NULLIF(current_setting('app.current_user_id', true), '')
                );
            END IF;
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
        """
    )
    op.execute("DROP TRIGGER IF EXISTS trg_audit_accounts_update ON accounts")
    op.execute(
        """
        CREATE TRIGGER trg_audit_accounts_update
        AFTER UPDATE ON accounts
        FOR EACH ROW
        EXECUTE FUNCTION fn_audit_accounts_update();
        """
    )

    # 3. Accounts INSERT trigger
    op.execute(
        """
        CREATE OR REPLACE FUNCTION fn_audit_accounts_insert()
        RETURNS TRIGGER AS $$
        BEGIN
            INSERT INTO audit_logs (entity_type, entity_id, action, old_value, new_value, changed_by)
            VALUES (
                'ACCOUNT',
                NEW.id::text,
                'INSERT',
                NULL,
                jsonb_build_object(
                    'account_no', NEW.account_no,
                    'user_id', NEW.user_id::text,
                    'balance', NEW.balance::text,
                    'status', NEW.status
                ),
                NULLIF(current_setting('app.current_user_id', true), '')
            );
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
        """
    )
    op.execute("DROP TRIGGER IF EXISTS trg_audit_accounts_insert ON accounts")
    op.execute(
        """
        CREATE TRIGGER trg_audit_accounts_insert
        AFTER INSERT ON accounts
        FOR EACH ROW
        EXECUTE FUNCTION fn_audit_accounts_insert();
        """
    )

    # 4. Transactions INSERT trigger
    op.execute(
        """
        CREATE OR REPLACE FUNCTION fn_audit_transactions_insert()
        RETURNS TRIGGER AS $$
        BEGIN
            INSERT INTO audit_logs (entity_type, entity_id, action, old_value, new_value, changed_by)
            VALUES (
                'TRANSACTION',
                NEW.id::text,
                'INSERT',
                NULL,
                jsonb_build_object(
                    'sender_id', COALESCE(NEW.sender_id::text, 'SYSTEM'),
                    'receiver_id', COALESCE(NEW.receiver_id::text, 'SYSTEM'),
                    'amount', NEW.amount::text,
                    'type', NEW.type
                ),
                NULLIF(current_setting('app.current_user_id', true), '')
            );
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
        """
    )
    op.execute("DROP TRIGGER IF EXISTS trg_audit_transactions_insert ON transactions")
    op.execute(
        """
        CREATE TRIGGER trg_audit_transactions_insert
        AFTER INSERT ON transactions
        FOR EACH ROW
        EXECUTE FUNCTION fn_audit_transactions_insert();
        """
    )

    # 5. Users INSERT trigger
    op.execute(
        """
        CREATE OR REPLACE FUNCTION fn_audit_users_insert()
        RETURNS TRIGGER AS $$
        BEGIN
            INSERT INTO audit_logs (entity_type, entity_id, action, old_value, new_value, changed_by)
            VALUES (
                'USER',
                NEW.id::text,
                'INSERT',
                NULL,
                jsonb_build_object('email', NEW.email, 'role', NEW.role),
                NULLIF(current_setting('app.current_user_id', true), '')
            );
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
        """
    )
    op.execute("DROP TRIGGER IF EXISTS trg_audit_users_insert ON users")
    op.execute(
        """
        CREATE TRIGGER trg_audit_users_insert
        AFTER INSERT ON users
        FOR EACH ROW
        EXECUTE FUNCTION fn_audit_users_insert();
        """
    )

    # 6. Users UPDATE trigger
    op.execute(
        """
        CREATE OR REPLACE FUNCTION fn_audit_users_update()
        RETURNS TRIGGER AS $$
        BEGIN
            IF OLD.role IS DISTINCT FROM NEW.role OR OLD.email IS DISTINCT FROM NEW.email THEN
                INSERT INTO audit_logs (entity_type, entity_id, action, old_value, new_value, changed_by)
                VALUES (
                    'USER',
                    NEW.id::text,
                    'UPDATE',
                    jsonb_build_object('email', OLD.email, 'role', OLD.role),
                    jsonb_build_object('email', NEW.email, 'role', NEW.role),
                    NULLIF(current_setting('app.current_user_id', true), '')
                );
            END IF;
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
        """
    )
    op.execute("DROP TRIGGER IF EXISTS trg_audit_users_update ON users")
    op.execute(
        """
        CREATE TRIGGER trg_audit_users_update
        AFTER UPDATE ON users
        FOR EACH ROW
        EXECUTE FUNCTION fn_audit_users_update();
        """
    )


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS trg_audit_users_update ON users")
    op.execute("DROP FUNCTION IF EXISTS fn_audit_users_update()")
    op.execute("DROP TRIGGER IF EXISTS trg_audit_users_insert ON users")
    op.execute("DROP FUNCTION IF EXISTS fn_audit_users_insert()")
    op.execute("DROP TRIGGER IF EXISTS trg_audit_transactions_insert ON transactions")
    op.execute("DROP FUNCTION IF EXISTS fn_audit_transactions_insert()")
    op.execute("DROP TRIGGER IF EXISTS trg_audit_accounts_insert ON accounts")
    op.execute("DROP FUNCTION IF EXISTS fn_audit_accounts_insert()")
    op.execute("DROP TRIGGER IF EXISTS trg_audit_accounts_update ON accounts")
    op.execute("DROP FUNCTION IF EXISTS fn_audit_accounts_update()")
    op.execute("DROP TRIGGER IF EXISTS trg_audit_chain_hash ON audit_logs")
    op.execute("DROP FUNCTION IF EXISTS fn_audit_chain_hash()")
