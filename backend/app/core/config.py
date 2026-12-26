from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent.parent  # backend/


def _parse_origins(raw: str) -> list[str]:
    return [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]


@dataclass(frozen=True)
class Settings:
    app_name: str = "PRAVAHA Backend API"
    app_version: str = "1.0.0-phase1"
    app_env: str = os.getenv("APP_ENV", "development")
    database_url: str = os.getenv(
        "DATABASE_URL",
        f"sqlite:///{(BASE_DIR / 'pravaha.db').as_posix()}",
    )
    allow_sqlite_fallback: bool = os.getenv("ALLOW_SQLITE_FALLBACK", "true").lower() in {
        "1",
        "true",
        "yes",
    }
    sqlite_fallback_url: str = f"sqlite:///{(BASE_DIR / 'pravaha.db').as_posix()}"
    cors_origins: tuple[str, ...] = tuple(
        _parse_origins(
            os.getenv(
                "CORS_ORIGINS",
                "http://localhost:5173,http://127.0.0.1:5173,https://pravaha-ten.vercel.app",
            )
        )
    )
    processed_data_dir: Path = BASE_DIR / "data" / "processed"


def normalize_database_url(url: str) -> str:
    # Render sometimes provides postgres:// which SQLAlchemy 2.x expects as postgresql+psycopg2://
    if url.startswith("postgres://"):
        return "postgresql+psycopg2://" + url[len("postgres://") :]
    if url.startswith("postgresql://") and "+psycopg2" not in url and "+psycopg" not in url:
        return "postgresql+psycopg2://" + url[len("postgresql://") :]
    return url


settings = Settings()
