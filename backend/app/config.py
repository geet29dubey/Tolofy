from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Server-side settings. Read from the environment (or .env); never from the app bundle."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    supabase_url: str = ""
    # Legacy HS256 projects: the JWT secret from Supabase settings. Newer projects use JWKS (asymmetric keys).
    supabase_jwt_secret: str = ""
    supabase_jwt_audience: str = "authenticated"
    database_url: str = ""
    cors_origins: list[str] = []
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""
    cron_secret: str = ""
    expo_access_token: str = ""
    whatsapp_cloud_api_token: str = ""
    whatsapp_phone_number_id: str = ""

    @property
    def jwks_url(self) -> str:
        return f"{self.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json" if self.supabase_url else ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
