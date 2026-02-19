from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    vertex_ai_project: str = "your-gcp-project-id"
    vertex_ai_location: str = "us-central1"
    gemini_model: str = "gemini-2.0-flash"
    gemini_api_key: str = ""
    log_level: str = "info"
    sentry_dsn: str = ""


settings = Settings()
