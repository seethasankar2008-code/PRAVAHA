from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.models import (
    BorgJobEventRecord,
    BorgTaskUsageRecord,
    DecisionRecord,
    FacilityRecord,
    ScenarioRecord,
    TelemetryRecord,
)
from app.db.session import get_db, get_db_dialect, using_sqlite_fallback
from app.schemas.api import HealthResponse

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health", response_model=HealthResponse)
def health_check(db: Session = Depends(get_db)) -> HealthResponse:
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.app_env,
        databaseDialect=get_db_dialect(),
        usingSqliteFallback=using_sqlite_fallback,
        facilitiesCount=db.execute(select(func.count(FacilityRecord.id))).scalar_one(),
        telemetryCount=db.execute(select(func.count(TelemetryRecord.id))).scalar_one(),
        scenariosCount=db.execute(select(func.count(ScenarioRecord.id))).scalar_one(),
        decisionsCount=db.execute(select(func.count(DecisionRecord.id))).scalar_one(),
        borgUsageRows=db.execute(select(func.count(BorgTaskUsageRecord.id))).scalar_one(),
        borgJobEventRows=db.execute(select(func.count(BorgJobEventRecord.id))).scalar_one(),
        dataIntegrityNote=(
            "Google Borg 2011-2 rows are genuine historical workload traces (normalized units, CC BY 4.0); "
            "power, cooling, water, thermal, and carbon figures are deterministic physics simulations."
        ),
    )
