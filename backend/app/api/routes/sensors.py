from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import FacilityRecord, SensorSampleRecord
from app.db.session import get_db
from app.schemas.api import SensorIngestIn

router = APIRouter(prefix="/api/sensors", tags=["sensors"])


@router.get("/samples")
def list_sensor_samples(
    facilityId: str = Query(default="BLR-HYD-01"),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    rows = (
        db.execute(
            select(SensorSampleRecord)
            .where(SensorSampleRecord.facility_id == facilityId)
            .order_by(SensorSampleRecord.recorded_at.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
    return {
        "facilityId": facilityId,
        "count": len(rows),
        "samples": [
            {
                "id": r.id,
                "sensorId": r.sensor_id,
                "category": r.category,
                "location": r.location,
                "value": r.value,
                "unit": r.unit,
                "recordedAt": r.recorded_at.isoformat(),
                "dataSource": r.data_source,
            }
            for r in rows
        ],
    }


@router.post("/ingest", status_code=201)
def ingest_sensor_sample(payload: SensorIngestIn, db: Session = Depends(get_db)) -> dict[str, Any]:
    """
    Persists a validated HTTP telemetry reading. Supports future ESP32/MQTT gateways
    without claiming physical hardware is attached today.
    """
    if db.get(FacilityRecord, payload.facilityId) is None:
        raise HTTPException(status_code=404, detail=f"Facility {payload.facilityId} not found")
    rec = SensorSampleRecord(
        facility_id=payload.facilityId,
        sensor_id=payload.sensorId,
        category=payload.category,
        location=payload.location,
        value=payload.value,
        unit=payload.unit,
        recorded_at=datetime.now(timezone.utc),
        data_source=payload.dataSource,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return {
        "id": rec.id,
        "status": "stored",
        "facilityId": rec.facility_id,
        "sensorId": rec.sensor_id,
        "dataSource": rec.data_source,
        "recordedAt": rec.recorded_at.isoformat(),
    }
