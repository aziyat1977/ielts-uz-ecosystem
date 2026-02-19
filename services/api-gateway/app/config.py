from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Database
    database_url: str = "postgresql+asyncpg://ielts_user:password@localhost:5432/ielts_uz"

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # JWT
    jwt_secret: str = "change_me"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60

    # CORS
    cors_origins: List[str] = ["http://localhost:3000"]

    # AI Agent
    ai_agent_url: str = "http://ai-agent:8001"

    # Logging
    log_level: str = "info"

    # Sentry
    sentry_dsn: str = ""


settings = Settings()
