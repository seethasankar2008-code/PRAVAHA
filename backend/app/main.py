from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import health, metrics, research, scenarios, sensors, workloads
from app.core.config import settings
from app.db.seed import seed_database
from app.db.session import Base, SessionLocal, engine


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Ensure schema exists for quick local SQLite dev; production uses Alembic migrations
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "PRAVAHA Phase 1 backend combining persistent PostgreSQL/SQLite storage, "
        "real Google Borg 2011-2 workload trace provenance, and transparent "
        "physics-based multi-objective optimisation."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(metrics.router)
app.include_router(sensors.router)
app.include_router(workloads.router)
app.include_router(scenarios.router)
app.include_router(research.router)
