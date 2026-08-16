"""Application configuration for Kaoyan Test Platform."""
from pydantic_settings import BaseSettings
from typing import List
from functools import lru_cache


class Settings(BaseSettings):
    """Application Configuration."""

    # Application Info
    APP_NAME: str = "Kaoyan Test Platform"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = True

    # Database Configuration
    DATABASE_URL: str = "postgresql+asyncpg://kaoyan:kaoyan2026@localhost:5432/kaoyan_db"
    DATABASE_POOL_SIZE: int = 20
    DATABASE_MAX_OVERFLOW: int = 10

    # Redis Configuration
    REDIS_URL: str = "redis://:kaoyan2026@localhost:6379/0"
    REDIS_MAX_CONNECTIONS: int = 50

    # JWT Configuration
    JWT_SECRET_KEY: str = "your-super-secret-key-change-in-production-2026"
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440  # 24 hours

    # CORS Configuration
    ALLOWED_ORIGINS: str = "http://localhost:5173,http://localhost:3000"

    # Celery Configuration
    CELERY_BROKER_URL: str = "redis://:kaoyan2026@localhost:6379/1"
    CELERY_RESULT_BACKEND: str = "redis://:kaoyan2026@localhost:6379/2"

    # OCR Configuration
    OCR_MODE: str = "tesseract"
    PADDLE_OCR_URL: str = "http://localhost:8001/predict"

    # Crawler Configuration
    CRAWLER_USER_AGENT: str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"

    # Email Configuration
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    ADMIN_EMAIL: str = ""

    # Notification Configuration
    DINGTALK_WEBHOOK: str = ""
    WECHAT_WORK_WEBHOOK: str = ""

    @property
    def allowed_origins_list(self) -> List[str]:
        """Get CORS allowed origins list."""
        return [origin.strip() for origin in self.ALLOWED_ORIGINS.split(",")]

    class Config:
        env_file = ".env"
        case_sensitive = True


@lru_cache()
def get_settings() -> Settings:
    """Get configuration singleton."""
    return Settings()


settings = get_settings()
