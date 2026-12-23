"""In-process background worker for scheduled transfers (replaces MySQL Event)."""

import asyncio
import logging

from app.core.database import get_session_factory
from app.services.statement_service import process_due_scheduled_transfers

logger = logging.getLogger("ledgersentinel.worker.scheduled")


async def run_scheduled_transfer_loop(interval_seconds: int = 60) -> None:
    """Periodically execute due scheduled transfers until cancelled."""
    logger.info("Scheduled transfer worker started (interval=%ss)", interval_seconds)
    session_factory = get_session_factory()
    try:
        while True:
            try:
                async with session_factory() as session:
                    result = await process_due_scheduled_transfers(session)
                    if result["processed"] or result["paused"]:
                        logger.info(
                            "Scheduled transfers tick: processed=%d paused=%d",
                            result["processed"],
                            result["paused"],
                        )
            except Exception as exc:
                logger.error("Scheduled transfer worker error: %s", type(exc).__name__)
            await asyncio.sleep(interval_seconds)
    except asyncio.CancelledError:
        logger.info("Scheduled transfer worker stopped")
        raise
