from functools import lru_cache
from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "StockWise API"
    environment: str = "development"
    mongodb_uri: str = ""
    mongodb_database: str = "stockwise"
    jwt_secret: str = "development-only-change-this-secret"
    jwt_expire_minutes: int = 60
    frontend_origin: str = "http://localhost:3000"
    openai_api_key: str = ""
    openai_model: str = ""
    powerbi_tenant_id: str = ""
    powerbi_client_id: str = ""
    powerbi_client_secret: str = ""
    powerbi_workspace_id: str = ""
    powerbi_report_id: str = ""
    powerbi_data_api_key: str = ""
    ethereum_rpc_url: str = ""
    ethereum_chain_id: int = 0
    stockwise_contract_address: str = ""
    ethereum_private_key: str = ""

    model_config = SettingsConfigDict(env_file=Path(__file__).resolve().parents[3] / ".env", env_ignore_empty=True, extra="ignore")

    @model_validator(mode="after")
    def validate_production_settings(self):
        if self.environment.lower() == "production":
            if not self.mongodb_uri:
                raise ValueError("MONGODB_URI must be configured in production.")
            if len(self.jwt_secret) < 32 or self.jwt_secret == "development-only-change-this-secret":
                raise ValueError("JWT_SECRET must be a unique secret with at least 32 characters in production.")
            if not self.frontend_origin.startswith("https://"):
                raise ValueError("FRONTEND_ORIGIN must be the HTTPS URL of the deployed frontend in production.")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()

