import asyncio
import os
from logging.config import fileConfig
from urllib.parse import urlparse

from alembic import context
from dotenv import dotenv_values
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.config import get_settings
from app.core.database import Base, normalize_asyncpg_url
from app import models  # noqa: F401 - register all ORM models on Base.metadata

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def get_migration_url() -> str:
    if os.getenv("ALEMBIC_USE_TEST_DB") == "1":
        env = dotenv_values(".env")
        main_url = (env.get("DATABASE_URL") or "").strip()
        test_url = (env.get("TEST_DATABASE_URL") or "").strip()
        if not test_url:
            raise RuntimeError("TEST_DATABASE_URL is required when ALEMBIC_USE_TEST_DB=1")
        if urlparse(test_url).hostname == urlparse(main_url).hostname:
            raise RuntimeError("TEST_DATABASE_URL must point to a different branch than DATABASE_URL")
        return normalize_asyncpg_url(test_url)

    settings = get_settings()
    raw = settings.direct_database_url or settings.database_url
    return normalize_asyncpg_url(raw)


def run_migrations_offline() -> None:
    url = get_migration_url()
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
    connectable = create_async_engine(
        get_migration_url(),
        pool_pre_ping=True,
        connect_args={"statement_cache_size": 0},
    )
    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)
    await connectable.dispose()


def run_migrations_online() -> None:
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
