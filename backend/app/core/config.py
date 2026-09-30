from typing import Optional, List
from pydantic_settings import BaseSettings
import json


class Settings(BaseSettings):
    SECRET_KEY: str = "dev-secret-key-change-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440  # 24 hours
    DATABASE_URL: str = "sqlite:///./worksync.db"
    CORS_ORIGINS: List[str] = ["http://localhost:5173", "http://localhost:3000"]

    # Frontend URL for invite links
    FRONTEND_URL: str = "http://localhost:5173"

    # SMTP settings for sending emails
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = "noreply@shiftkiq.com"
    SMTP_FROM_NAME: str = "Shiftkiq"
    SMTP_TLS: bool = True

    # Stripe settings
    STRIPE_SECRET_KEY: str = ""
    STRIPE_WEBHOOK_SECRET: str = ""
    STRIPE_PRICE_STANDARD_MONTHLY: str = ""
    STRIPE_PRICE_STANDARD_YEARLY: str = ""
    STRIPE_PRICE_ENTERPRISE_MONTHLY: str = ""
    STRIPE_PRICE_ENTERPRISE_YEARLY: str = ""

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}

    # AI plain-language schedule edits (optional)
    ANTHROPIC_API_KEY: str = ""
    ANTHROPIC_MODEL: str = "claude-sonnet-5-5"

    # Shared secret for the cron endpoint that sends availability reminders
    CRON_SECRET: str = ""

    def model_post_init(self, __context):
        # Never sign login tokens with the public default key. If the server's
        # .env is missing SECRET_KEY, use a random one (users get logged out on
        # restart, which is far safer than forgeable tokens).
        if not self.SECRET_KEY or self.SECRET_KEY in _INSECURE_KEYS:
            import logging
            import secrets as _secrets
            logging.getLogger("uvicorn.error").warning(
                "SECRET_KEY is not set — using a random key for this process. "
                "Set SECRET_KEY in backend/.env for production."
            )
            self.SECRET_KEY = _secrets.token_urlsafe(48)


_INSECURE_KEYS = {"dev-secret-key-change-in-production", "change-this-to-a-strong-random-secret-key"}

settings = Settings()
