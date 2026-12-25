import logging
from functools import lru_cache

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger("ledgersentinel.config")


class Settings(BaseSettings):
    """Application settings loaded from environment / backend/.env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    host: str = "0.0.0.0"
    port: int = 8000
    app_env: str = "development"
    client_origin: str = "http://localhost:5173"

    database_url: str = Field(..., min_length=1)
    direct_database_url: str | None = None
    jwt_secret: str = Field(..., min_length=1)

    # Model names stay in config, never hardcoded in agent/RAG modules.
    llm_model: str = ""
    groq_model: str = ""
    embedding_model: str = ""
    gemini_api_key: str = ""
    groq_api_key: str = ""
    readonly_database_url: str | None = None
    web_search_enabled: bool = False
    allowed_api_hosts: str = ""
    agent_max_steps: int = 6
    agent_max_tool_calls: int = 6
    agent_timeout_seconds: int = 90
    audit_anchor_path: str = "anchors/audit_tip.json"

    # Background scheduled-transfer worker (disabled automatically in tests).
    enable_background_worker: bool = True
    scheduled_worker_interval_seconds: int = 60

    @field_validator("jwt_secret")
    @classmethod
    def warn_short_jwt_secret(cls, value: str) -> str:
        if len(value) < 32:
            logger.warning(
                "JWT_SECRET is shorter than 32 characters; use a stronger secret in production."
            )
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
