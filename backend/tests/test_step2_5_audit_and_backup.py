"""Live audit-chain verification & SQL backup-restore proof strictly on TEST_DATABASE_URL."""

import asyncio
import uuid
from decimal import Decimal

import httpx
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.database import build_async_engine, get_db
from app.core.rate_limit import limiter
from app.core.security import AUTH_COOKIE_NAME, create_access_token
from app.main import create_app
from app.services.admin_analytics_service import BACKUP_TABLE_ORDER
from tests.test_step2_3_live import require_separate_test_db_url


async def _run_audit_and_backup_proof() -> None:
    test_db_url = require_separate_test_db_url()
    engine = build_async_engine(test_db_url)
    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)

    async def override_get_db():
        async with session_factory() as session:
            yield session

    limiter.reset()
    app = create_app()
    app.dependency_overrides[get_db] = override_get_db

    admin_tok = create_access_token(str(uuid.uuid4()), "ADMIN")
    restore_schema = "backup_restore_test"

    try:
        # 1. Verify real audit hash chain is INTACT with 0 tampered rows (and concurrent inserts don't fork)
        async with session_factory() as session:
            async def write_audit_entry(i: int):
                async with session_factory() as s:
                    await s.execute(
                        text(
                            "INSERT INTO audit_logs (entity_type, entity_id, action, new_value) "
                            "VALUES ('TEST', :eid, 'CHAIN_TEST', jsonb_build_object('i', CAST(:i AS int)))"
                        ),
                        {"eid": f"chain-{i}", "i": i},
                    )
                    await s.commit()

            await asyncio.gather(*(write_audit_entry(i) for i in range(6)))

        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            client.cookies.set(AUTH_COOKIE_NAME, admin_tok)
            ver = await client.get("/api/admin/audit-chain-verify")
            assert ver.status_code == 200
            summary = ver.json()["summary"]
            assert summary["chain_status"] == "INTACT", f"Unexpected chain status: {summary}"
            assert summary["tampered"] == 0
            assert summary["no_hash"] == 0
            assert summary["valid"] >= 6

            # 2. Export complete SQL dump and prove it restores cleanly into an empty schema
            bk = await client.get("/api/admin/backup")
            assert bk.status_code == 200
            assert "INSERT INTO" in bk.text
            sql_dump = bk.text

        async with session_factory() as session:
            # Capture source counts
            src_counts = {}
            for tbl in BACKUP_TABLE_ORDER:
                src_counts[tbl] = int(await session.scalar(text(f'SELECT COUNT(*) FROM public."{tbl}"')) or 0)

            # Create empty isolated restore schema with identical table structures (no triggers yet)
            await session.execute(text(f'DROP SCHEMA IF EXISTS "{restore_schema}" CASCADE'))
            await session.execute(text(f'CREATE SCHEMA "{restore_schema}"'))
            for tbl in BACKUP_TABLE_ORDER:
                await session.execute(
                    text(
                        f'CREATE TABLE "{restore_schema}"."{tbl}" '
                        f'(LIKE public."{tbl}" INCLUDING DEFAULTS INCLUDING IDENTITY INCLUDING CONSTRAINTS)'
                    )
                )
            await session.execute(text(f'SET LOCAL search_path TO "{restore_schema}", public'))
            raw_statements = []
            for raw_stmt in sql_dump.split(";\n"):
                lines = [ln for ln in raw_stmt.splitlines() if ln.strip() and not ln.strip().startswith("--")]
                stmt = "\n".join(lines).strip()
                if not stmt or stmt.upper().startswith("ALTER TABLE") or stmt.upper().startswith("SELECT SETVAL"):
                    continue
                raw_statements.append(stmt)
            # Execute the restore batch in chunks via asyncpg simple protocol for speed over Neon.
            sa_conn = await session.connection()
            raw_conn = await sa_conn.get_raw_connection()
            chunk_size = 200
            for i in range(0, len(raw_statements), chunk_size):
                batch_sql = ";\n".join(raw_statements[i : i + chunk_size]) + ";"
                await raw_conn.driver_connection.execute(batch_sql)

            for tbl in BACKUP_TABLE_ORDER:
                restored_count = int(
                    await session.scalar(text(f'SELECT COUNT(*) FROM "{restore_schema}"."{tbl}"')) or 0
                )
                assert restored_count == src_counts[tbl], (
                    f"Restore mismatch for {tbl}: expected {src_counts[tbl]}, got {restored_count}"
                )

            # Drop restore schema; leave append-only audit_logs rows intact (trigger stays enabled).
            await session.execute(text(f'DROP SCHEMA IF EXISTS "{restore_schema}" CASCADE'))
            await session.commit()
    finally:
        async with session_factory() as session:
            await session.execute(text(f'DROP SCHEMA IF EXISTS "{restore_schema}" CASCADE'))
            await session.commit()
        await engine.dispose()


def test_step2_5_live_audit_chain_and_backup_restore():
    asyncio.run(_run_audit_and_backup_proof())
