import asyncio
from sqlalchemy import text
from app.core.database import build_async_engine
async def main() -> None:
    engine = build_async_engine()
    try:
        async with engine.connect() as conn:
            version = await conn.scalar(text("SELECT version()"))
            tables = (
                await conn.execute(
                    text(
                        "SELECT tablename FROM pg_tables "
                        "WHERE schemaname = 'public' ORDER BY tablename"
                    )
                )
            ).scalars().all()
            exts = (
                await conn.execute(
                    text(
                        "SELECT name, default_version, installed_version "
                        "FROM pg_available_extensions "
                        "WHERE name IN ('vector', 'pgcrypto') ORDER BY name"
                    )
                )
            ).all()
            print("CONNECTED_OK")
            print("PG_VERSION:", (version or "").split(",")[0])
            print("PUBLIC_TABLES:", tables)
            print("EXTENSIONS:", [tuple(row) for row in exts])
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
