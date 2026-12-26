from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import FacilityRecord, TelemetryRecord
from app.db.session import get_db
from app.schemas.api import EvaluateRequest
from app.services.optimisation import run_optimisation
from app.services.physics import compute_it_load_kw, evaluate_cooling_strategy

router = APIRouter(prefix="/api", tags=["metrics"])


def _serialize_facility(f: FacilityRecord) -> dict[str, Any]:
    return {
        "id": f.id,
        "name": f.name,
        "shortName": f.short_name,
        "region": f.region,
        "climateClass": f.climate_class,
        "rackCount": f.rack_count,
        "maxItCapacityKw": f.max_it_capacity_kw,
        "maxCoolingCapacityKw": f.max_cooling_capacity_kw,
        "baseAmbientTempC": f.base_ambient_temp_c,
        "baseHumidityPct": f.base_humidity_pct,
        "baseCarbonIntensity": f.base_carbon_intensity,
        "defaultWaterStress": f.default_water_stress,
        "waterCapLph": {
            "normal": f.water_cap_normal_lph,
            "moderate": f.water_cap_moderate_lph,
            "severe": f.water_cap_severe_lph,
        },
        "electricityTariffUsdPerKwh": f.electricity_tariff_usd_kwh,
        "waterTariffUsdPerKL": f.water_tariff_usd_kl,
        "defaultCoolingStrategy": f.default_cooling_strategy,
        "powerOverheadFactor": f.power_overhead_factor,
        "description": f.description,
        "heroImage": f.hero_image,
    }


def _serialize_telemetry(t: TelemetryRecord) -> dict[str, Any]:
    return {
        "id": t.id,
        "facilityId": t.facility_id,
        "recordedAt": t.recorded_at.isoformat(),
        "time": t.recorded_at.strftime("%H:%M"),
        "strategyId": t.strategy_id,
        "waterStress": t.water_stress,
        "itPowerKw": t.it_power_kw,
        "coolingPowerKw": t.cooling_power_kw,
        "totalPowerKw": t.total_power_kw,
        "pue": t.pue,
        "wue": t.wue,
        "inletTempC": t.inlet_temp_c,
        "ambientTempC": t.ambient_temp_c,
        "humidityPct": t.humidity_pct,
        "waterFlowLph": t.water_flow_lph,
        "carbonIntensity": t.carbon_intensity,
        "workloadUtilPct": t.workload_util_pct,
        "dataSource": t.data_source,
    }


@router.get("/facilities")
def list_facilities(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    rows = db.execute(select(FacilityRecord).order_by(FacilityRecord.id)).scalars().all()
    return [_serialize_facility(r) for r in rows]


@router.get("/metrics/history")
def metrics_history(
    facilityId: str = Query(default="BLR-HYD-01"),
    limit: int = Query(default=24, ge=1, le=200),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    rows = (
        db.execute(
            select(TelemetryRecord)
            .where(TelemetryRecord.facility_id == facilityId)
            .order_by(TelemetryRecord.recorded_at.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
    rows.reverse()
    return {
        "facilityId": facilityId,
        "dataSource": "synthetic_model",
        "count": len(rows),
        "points": [_serialize_telemetry(r) for r in rows],
    }


@router.get("/metrics/latest")
def metrics_latest(
    facilityId: str = Query(default="BLR-HYD-01"),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.execute(
        select(TelemetryRecord)
        .where(TelemetryRecord.facility_id == facilityId)
        .order_by(TelemetryRecord.recorded_at.desc())
        .limit(1)
    ).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=404, detail=f"No telemetry found for facility {facilityId}")
    return _serialize_telemetry(row)


@router.post("/metrics/evaluate")
def evaluate_metrics(req: EvaluateRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    fac = db.get(FacilityRecord, req.facilityId)
    if fac is None:
        raise HTTPException(status_code=404, detail=f"Facility {req.facilityId} not found")
    cond = req.conditions.model_dump()
    it_kw = compute_it_load_kw(fac, cond["cpuUtilPct"], cond["gpuUtilPct"])
    ev = evaluate_cooling_strategy(req.baselineStrategyId, fac, cond, it_kw)

    persisted_id = None
    if req.persistTelemetry:
        wu = round(0.35 * cond["cpuUtilPct"] + 0.65 * cond["gpuUtilPct"], 1)
        rec = TelemetryRecord(
            facility_id=fac.id,
            recorded_at=datetime.now(timezone.utc),
            strategy_id=req.baselineStrategyId,
            water_stress=cond["waterStress"],
            it_power_kw=it_kw,
            cooling_power_kw=ev["coolingPowerKw"],
            total_power_kw=ev["totalPowerKw"],
            pue=ev["pue"],
            wue=ev["wue"],
            inlet_temp_c=ev["inletTempC"],
            ambient_temp_c=cond["ambientTempC"],
            humidity_pct=cond["humidityPct"],
            water_flow_lph=ev["waterConsumptionLph"],
            carbon_intensity=cond["carbonIntensity"],
            workload_util_pct=wu,
            data_source="synthetic_model",
        )
        db.add(rec)
        db.commit()
        db.refresh(rec)
        persisted_id = rec.id

    return {"itPowerKw": it_kw, "evaluation": ev, "persistedTelemetryId": persisted_id}


@router.post("/optimise")
def optimise_endpoint(req: EvaluateRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    fac = db.get(FacilityRecord, req.facilityId)
    if fac is None:
        raise HTTPException(status_code=404, detail=f"Facility {req.facilityId} not found")
    return run_optimisation(
        fac, req.conditions.model_dump(), req.weights.model_dump(), req.baselineStrategyId
    )
