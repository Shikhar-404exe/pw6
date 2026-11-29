"""Application configuration loaded from environment variables."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT_DIR / "data"
PROMPTS_DIR = ROOT_DIR / "prompts"


class Settings(BaseSettings):
    """Env-based settings; never hardcodes secrets."""

    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    log_level: str = "INFO"
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    rate_limit_per_minute: int = 30

    gemini_api_key: str = ""
    google_genai_use_vertexai: bool = False
    google_cloud_project: str = "burnished-block-516205-i2"
    google_cloud_location: str = "us-central1"
    gemini_parse_model: str = "gemini-2.5-flash"
    gemini_narrate_model: str = "gemini-2.5-pro"

    google_maps_api_key: str = ""
    use_firestore: bool = False
    firestore_collection: str = "worst_case_air_scenarios"

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()
