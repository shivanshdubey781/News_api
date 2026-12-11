"""
config.py — Settings loaded from environment via pydantic-settings.

Rules enforced here:
- Every secret is a SecretStr — it will NEVER appear in repr/logs.
- Required keys: MONGODB_URI, INTERNAL_SERVICE_TOKEN.
- LLM keys are optional at load time; degraded-mode flags are computed at startup.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Optional

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(_BASE_DIR / ".env", ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        # Do NOT echo extra fields — keeps secrets safe
        extra="ignore",
    )

    # ---------- LLM providers (optional — service may degrade) ----------
    groq_api_key: Optional[SecretStr] = Field(default=None)
    gemini_api_key: Optional[SecretStr] = Field(default=None)

    # ---------- External APIs (optional per-feature) ----------
    guardian_api_key: Optional[SecretStr] = Field(default=None)
    factcheck_api_key: Optional[SecretStr] = Field(default=None)
    newsdata_api_key: Optional[SecretStr] = Field(default=None)
    gnews_api_key: Optional[SecretStr] = Field(default=None)

    # ---------- Feature flags & Quotas ----------
    enable_news_addons: bool = Field(default=True)
    newsdata_daily_limit: int = Field(default=150)
    gnews_daily_limit: int = Field(default=80)

    # ---------- Required infrastructure ----------
    mongodb_uri: SecretStr = Field(...)
    internal_service_token: SecretStr = Field(...)
    ai_service_host: str = Field(default="127.0.0.1")
    ai_service_port: int = Field(default=8011, ge=1, le=65535)
    node_env: str = Field(default="development")

    # ---------- Model names (configurable so free-tier names can change) ----------
    groq_model: str = Field(default="openai/gpt-oss-120b")
    gemini_model: str = Field(default="gemini-2.5-flash")
    gemini_embedding_model: str = Field(default="models/gemini-embedding-001")

    # ---------- Storage ----------
    chroma_dir: str = Field(default="./chroma_data")

    # ---------- Behaviour ----------
    log_level: str = Field(default="INFO")
    long_context_token_threshold: int = Field(default=3000)
    max_retries: int = Field(default=3)
    http_timeout: float = Field(default=20.0)
    retrieval_k: int = Field(default=8)

    # ---------- Optional local chat fine-tuning (candidate adapters only) ----------
    enable_daily_chat_training: bool = Field(default=False)
    local_training_base_model: str = Field(default="Qwen/Qwen3-0.6B")
    local_training_output_dir: str = Field(default="./training_artifacts")
    local_training_min_examples: int = Field(default=10, ge=1)
    local_training_hour_utc: int = Field(default=3, ge=0, le=23)
    local_training_max_seq_length: int = Field(default=1024, ge=128, le=8192)

    # ---------- Computed degraded-mode flags (never exposed to client) ----------
    groq_available: bool = False
    gemini_available: bool = False
    newsdata_available: bool = False
    gnews_available: bool = False

    @model_validator(mode="after")
    def _compute_availability(self) -> "Settings":
        if self.node_env.lower() == "production":
            if len(self.internal_service_token.get_secret_value()) < 32:
                raise ValueError("INTERNAL_SERVICE_TOKEN must be at least 32 characters in production.")
        self.groq_available = self.groq_api_key is not None and bool(
            self.groq_api_key.get_secret_value()
        )
        self.gemini_available = self.gemini_api_key is not None and bool(
            self.gemini_api_key.get_secret_value()
        )
        self.newsdata_available = self.newsdata_api_key is not None and bool(
            self.newsdata_api_key.get_secret_value()
        )
        self.gnews_available = self.gnews_api_key is not None and bool(
            self.gnews_api_key.get_secret_value()
        )
        return self


def _check_env_file_not_tracked() -> None:
    """Fail loudly at startup if .env would be committed to git."""
    env_paths = [_BASE_DIR / ".env", Path(".env")]
    env_path = next((p for p in env_paths if p.exists()), None)
    if not env_path:
        return
    for gi in [_BASE_DIR / ".gitignore", _BASE_DIR.parent / ".gitignore", Path(".gitignore")]:
        if gi.exists():
            patterns = gi.read_text(encoding="utf-8").splitlines()
            if any(p.strip().startswith(".env") for p in patterns):
                return  # .env is ignored — safe
    # Also check .git/info/exclude
    git_exclude = _BASE_DIR.parent / ".git" / "info" / "exclude"
    if git_exclude.exists():
        patterns = git_exclude.read_text(encoding="utf-8").splitlines()
        if any(p.strip().startswith(".env") for p in patterns):
            return
    raise RuntimeError(
        "SECURITY: '.env' file exists but is NOT listed in .gitignore. "
        "Add '.env' to .gitignore before starting the service."
    )


# Singleton — import `settings` everywhere else
settings = Settings()

