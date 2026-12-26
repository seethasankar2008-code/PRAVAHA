from __future__ import annotations

import logging
from collections.abc import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import normalize_database_url, settings

logger = logging.getLogger(__name__)


class Base(DeclarativeBase):
    pass


def _build_engine(url: str) -> Engine:
    normalized = normalize_database_url(url)
    kwargs: dict = {"pool_pre_ping": True}
    if normalized.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
    return create_engine(normalized, **kwargs)


def init_engine() -> tuple[Engine, str, bool]:
    """
    Connects to configured DATABASE_URL (PostgreSQL in production/Docker).
    If unavailable and ALLOW_SQLITE_FALLBACK=true, falls back cleanly to local SQLite
    and reports fallback_active=True so /api/health exposes exact storage provenance.
    """
    primary_url = normalize_database_url(settings.database_url)
    fallback_active = False
    engine = _build_engine(primary_url)

    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return engine, primary_url, fallback_active
    except Exception as exc:
        if settings.allow_sqlite_fallback and not primary_url.startswith("sqlite"):
            logger.warning(
                "Primary DB unreachable (%s); falling back to local SQLite at %s",
                exc,
                settings.sqlite_fallback_url,
            )
            fallback_active = True
            fb_engine = _build_engine(settings.sqlite_fallback_url)
            return fb_engine, settings.sqlite_fallback_url, fallback_active
        raise


engine, active_database_url, using_sqlite_fallback = init_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, class_=Session)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_db_dialect() -> str:
    return engine.dialect.name
