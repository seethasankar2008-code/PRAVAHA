from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.models import FacilityRecord
from app.db.session import get_db
from app.services.carbon_engine import schedule_carbon_aware
from app.services.energy_engine import analyze_energy_consolidation
from app.services.joint_optimiser import run_joint_ablation
from app.services.physics import water_cap_for
from app.services.scheduler import _build_jobs_from_db_or_borg
from app.services.water_engine import evaluate_three_way_cooling

router = APIRouter(prefix="/api/research", tags=["research"])


class EnergyReq(BaseModel):
    cpuUtilPct: float = Field(ge=0, le=100, default=48)
    gpuUtilPct: float = Field(ge=0, le=100, default=56)
    activeNonMigratableGpuNodes: int = Field(ge=0, le=8, default=2)
    activeNonMigratableCpuNodes: int = Field(ge=0, le=8, default=2)
    pueMultiplier: float = Field(ge=1.0, le=2.5, default=1.32)


class WaterReq(BaseModel):
    facilityId: str = "BLR-HYD-01"
    itLoadKw: float = Field(gt=0, le=2000, default=350)
    ambientTempC: float = Field(ge=-5, le=50, default=32)
    humidityPct: float = Field(ge=5, le=99, default=52)
    waterStress: str = "severe"
    cyclesOfConcentration: float = Field(ge=2.0, le=8.0, default=4.0)


class CarbonReq(BaseModel):
    facilityId: str = "BLR-HYD-01"
    baseCarbonIntensity: float = Field(ge=50, le=1200, default=580)
    solarPeakPct: float = Field(ge=0, le=80, default=48)
    windBasePct: float = Field(ge=0, le=60, default=18)
    useBorgProfile: bool = True


class AblationReq(BaseModel):
    facilityId: str = "BLR-HYD-01"
    ambientTempC: float = Field(ge=-5, le=50, default=33.0)
    humidityPct: float = Field(ge=5, le=99, default=50.0)
    waterStress: str = "severe"
    baseCarbonIntensity: float = Field(ge=50, le=1200, default=600.0)
    solarPeakPct: float = Field(ge=0, le=80, default=48.0)
    windBasePct: float = Field(ge=0, le=60, default=18.0)
    cyclesOfConcentration: float = Field(ge=2.0, le=8.0, default=4.0)
    useBorgProfile: bool = True
    weights: dict[str, float] | None = None


@router.get("/status")
def research_status() -> dict[str, Any]:
    return {
        "status": "ok",
        "modules": [
            "energy_engine (nonlinear node power + safe consolidation)",
            "water_engine (Evaporative vs Dry vs Direct Liquid + CoC blowdown)",
            "carbon_engine (time-varying carbon + renewables + SLA locks)",
            "joint_optimiser (reference-anchored Pareto frontier + 5-policy ablation)",
        ],
        "nonDestructive": True,
    }


@router.post("/energy")
def research_energy(req: EnergyReq) -> dict[str, Any]:
    return analyze_energy_consolidation(
        cpu_util_pct=req.cpuUtilPct,
        gpu_util_pct=req.gpuUtilPct,
        active_non_migratable_gpu_nodes=req.activeNonMigratableGpuNodes,
        active_non_migratable_cpu_nodes=req.activeNonMigratableCpuNodes,
        pue_multiplier=req.pueMultiplier,
    )


@router.post("/water")
def research_water(req: WaterReq, db: Session = Depends(get_db)) -> dict[str, Any]:
    fac = db.get(FacilityRecord, req.facilityId)
    if fac is None:
        raise HTTPException(status_code=404, detail=f"Facility {req.facilityId} not found")
    cap = water_cap_for(fac, req.waterStress)
    return evaluate_three_way_cooling(
        it_load_kw=req.itLoadKw,
        ambient_temp_c=req.ambientTempC,
        humidity_pct=req.humidityPct,
        water_cap_lph=cap,
        cycles_of_concentration=req.cyclesOfConcentration,
        electricity_tariff_usd=fac.electricity_tariff_usd_kwh,
        water_tariff_usd_kl=fac.water_tariff_usd_kl,
    )


@router.post("/carbon")
def research_carbon(req: CarbonReq, db: Session = Depends(get_db)) -> dict[str, Any]:
    fac = db.get(FacilityRecord, req.facilityId)
    if fac is None:
        raise HTTPException(status_code=404, detail=f"Facility {req.facilityId} not found")
    jobs, source = _build_jobs_from_db_or_borg(db, deadline_tightness=30.0, use_borg_profile=req.useBorgProfile)
    res = schedule_carbon_aware(
        jobs=jobs,
        base_carbon_intensity=req.baseCarbonIntensity,
        solar_peak_pct=req.solarPeakPct,
        wind_base_pct=req.windBasePct,
        cluster_capacity_kw=fac.max_it_capacity_kw * 0.96,
        base_load_kw=round(fac.max_it_capacity_kw * 0.24),
    )
    res["workloadSource"] = source
    return res


@router.post("/ablation")
def research_ablation(req: AblationReq, db: Session = Depends(get_db)) -> dict[str, Any]:
    fac = db.get(FacilityRecord, req.facilityId)
    if fac is None:
        raise HTTPException(status_code=404, detail=f"Facility {req.facilityId} not found")
    return run_joint_ablation(
        db=db,
        facility=fac,
        ambient_temp_c=req.ambientTempC,
        humidity_pct=req.humidityPct,
        water_stress=req.waterStress,
        base_carbon_intensity=req.baseCarbonIntensity,
        solar_peak_pct=req.solarPeakPct,
        wind_base_pct=req.windBasePct,
        cycles_of_concentration=req.cyclesOfConcentration,
        use_borg_profile=req.useBorgProfile,
        weights=req.weights,
    )
