import asyncio
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from slowapi.middleware import SlowAPIMiddleware

from app.api.v1 import admin as admin_router
from app.api.v1 import ai as ai_router
from app.api.v1 import auth as auth_router
from app.api.v1 import banking as banking_router
from app.api.v1 import ws as ws_router
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.core.rate_limit import limiter
from app.workers.scheduled_worker import run_scheduled_transfer_loop


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(settings.app_env)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        task: asyncio.Task | None = None
        if settings.enable_background_worker and settings.app_env != "test":
            task = asyncio.create_task(
                run_scheduled_transfer_loop(settings.scheduled_worker_interval_seconds)
            )
        try:
            yield
        finally:
            if task is not None:
                task.cancel()
                try:
                    await task
                except asyncio.CancelledError:
                    pass

    app = FastAPI(
        title="LedgerSentinel API",
        version="0.1.0",
        docs_url="/docs" if settings.app_env != "production" else None,
        redoc_url=None,
        lifespan=lifespan,
    )
    app.state.limiter = limiter
    app.state.started_at = time.monotonic()

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.client_origin],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_middleware(SlowAPIMiddleware)

    @app.middleware("http")
    async def security_headers(request: Request, call_next) -> Response:
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response

    register_exception_handlers(app)
    app.include_router(auth_router.router)
    app.include_router(banking_router.router)
    app.include_router(admin_router.router)
    app.include_router(ai_router.router)
    app.include_router(ws_router.router)

    @app.get("/health")
    @limiter.exempt
    async def health(request: Request) -> dict[str, str]:
        uptime_seconds = int(time.monotonic() - app.state.started_at)
        return {
            "status": "UP",
            "service": "FortressLedger API",
            "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            "uptime": f"{uptime_seconds}s",
        }

    return app


app = create_app()
