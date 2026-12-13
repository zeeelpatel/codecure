from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "CodeCure API"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    piston_api_url: str = "http://localhost:2000/api/v2"
    piston_api_key: str = ""
    allowed_origins: str = "http://localhost:5173,http://localhost:3000"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]


settings = Settings()