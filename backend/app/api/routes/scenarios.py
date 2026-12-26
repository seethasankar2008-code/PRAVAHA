from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import DecisionRecord, FacilityRecord, ScenarioRecord
from app.db.session import get_db
from app.schemas.api import DecisionCreateIn, ScenarioCreateIn
from app.services.optimisation import run_optimisation

router = APIRouter(prefix="/api", tags=["scenarios-decisions"])


def _serialize_scenario(s: ScenarioRecord) -> dict[str, Any]:
    return {
        "id": s.id,
        "name": s.name,
        "createdAt": s.created_at.strftime("%H:%M:%S"),
        "createdAtIso": s.created_at.isoformat(),
        "facilityId": s.facility_id,
        "conditions": json.loads(s.conditions_json),
        "weights": json.loads(s.weights_json),
        "baselineStrategyId": s.baseline_strategy_id,
        "recommendedStrategyId": s.recommended_strategy_id,
        "baselinePue": s.baseline_pue,
        "recommendedPue": s.recommended_pue,
        "baselineWue": s.baseline_wue,
        "recommendedWue": s.recommended_wue,
        "baselineCarbonKgHr": s.baseline_carbon_kg_hr,
        "recommendedCarbonKgHr": s.recommended_carbon_kg_hr,
        "baselineCostHr": s.baseline_cost_hr,
        "recommendedCostHr": s.recommended_cost_hr,
        "baselineInletC": s.baseline_inlet_c,
        "recommendedInletC": s.recommended_inlet_c,
        "score": s.score,
        "dataSource": s.data_source,
    }


def _serialize_decision(d: DecisionRecord) -> dict[str, Any]:
    return {
        "id": d.id,
        "timestamp": d.created_at.strftime("%H:%M:%S"),
        "createdAtIso": d.created_at.isoformat(),
        "facilityId": d.facility_id,
        "facilityName": d.facility_name,
        "waterStress": d.water_stress,
        "ambientTempC": d.ambient_temp_c,
        "gpuUtilPct": d.gpu_util_pct,
        "cpuUtilPct": d.cpu_util_pct,
        "carbonIntensity": d.carbon_intensity,
        "initialStrategy": d.initial_strategy,
        "selectedStrategy": d.selected_strategy,
        "alternativeStrategies": json.loads(d.alternatives_json),
        "score": d.score,
        "pueBefore": d.pue_before,
        "pueAfter": d.pue_after,
        "wueBefore": d.wue_before,
        "wueAfter": d.wue_after,
        "carbonBeforeKgHr": d.carbon_before_kg_hr,
        "carbonAfterKgHr": d.carbon_after_kg_hr,
        "costBeforeHr": d.cost_before_hr,
        "costAfterHr": d.cost_after_hr,
        "safetyStatus": d.safety_status,
        "explanation": d.explanation,
        "tradeOffSummary": d.trade_off_summary,
        "origin": d.origin,
        "dataSource": d.data_source,
    }


@router.get("/scenarios")
def list_scenarios(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    rows = db.execute(select(ScenarioRecord).order_by(ScenarioRecord.created_at.desc())).scalars().all()
    return [_serialize_scenario(r) for r in rows]


@router.post("/scenarios", status_code=201)
def create_scenario(payload: ScenarioCreateIn, db: Session = Depends(get_db)) -> dict[str, Any]:
    fac = db.get(FacilityRecord, payload.facilityId)
    if fac is None:
        raise HTTPException(status_code=404, detail=f"Facility {payload.facilityId} not found")
    cond = payload.conditions.model_dump()
    weights = payload.weights.model_dump()
    res = run_optimisation(fac, cond, weights, payload.baselineStrategyId)
    rec = ScenarioRecord(
        id=f"SCN-{uuid.uuid4().hex[:8].upper()}",
        name=payload.name.strip(),
        facility_id=fac.id,
        created_at=datetime.now(timezone.utc),
        conditions_json=json.dumps(cond),
        weights_json=json.dumps(weights),
        baseline_strategy_id=payload.baselineStrategyId,
        recommended_strategy_id=res["recommendedStrategyId"],
        baseline_pue=res["baseline"]["pue"],
        recommended_pue=res["recommended"]["pue"],
        baseline_wue=res["baseline"]["wue"],
        recommended_wue=res["recommended"]["wue"],
        baseline_carbon_kg_hr=res["baseline"]["carbonKgPerHr"],
        recommended_carbon_kg_hr=res["recommended"]["carbonKgPerHr"],
        baseline_cost_hr=res["baseline"]["totalCostPerHr"],
        recommended_cost_hr=res["recommended"]["totalCostPerHr"],
        baseline_inlet_c=res["baseline"]["inletTempC"],
        recommended_inlet_c=res["recommended"]["inletTempC"],
        score=res["ranked"][0]["totalScore"],
        data_source="synthetic_model",
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return _serialize_scenario(rec)


@router.delete("/scenarios/{scenario_id}")
def delete_scenario(scenario_id: str, db: Session = Depends(get_db)) -> dict[str, str]:
    rec = db.get(ScenarioRecord, scenario_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="Scenario not found")
    db.delete(rec)
    db.commit()
    return {"deleted": scenario_id}


@router.get("/decisions")
def list_decisions(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    rows = db.execute(select(DecisionRecord).order_by(DecisionRecord.created_at.desc()).limit(60)).scalars().all()
    return [_serialize_decision(r) for r in rows]


@router.post("/decisions", status_code=201)
def create_decision(payload: DecisionCreateIn, db: Session = Depends(get_db)) -> dict[str, Any]:
    fac = db.get(FacilityRecord, payload.facilityId)
    if fac is None:
        raise HTTPException(status_code=404, detail=f"Facility {payload.facilityId} not found")
    cond = payload.conditions.model_dump()
    weights = payload.weights.model_dump()
    res = run_optimisation(fac, cond, weights, payload.baselineStrategyId)
    safety = "PASS"
    if any(c["status"] == "fail" for c in res["safetyChecks"]):
        safety = "FAIL"
    elif any(c["status"] == "warning" for c in res["safetyChecks"]):
        safety = "WARNING"

    imp = ", ".join(f"{d['metric']} {d['deltaPct']:+.1f}%" for d in res["improvedResources"][:2])
    wor = ", ".join(f"{d['metric']} {d['deltaPct']:+.1f}%" for d in res["worsenedResources"][:2])
    summary = " | ".join(x for x in [f"Improved: {imp}" if imp else "", f"Trade-off: {wor}" if wor else ""] if x) or "No delta vs baseline"

    rec = DecisionRecord(
        id=f"DEC-{uuid.uuid4().hex[:8].upper()}",
        created_at=datetime.now(timezone.utc),
        facility_id=fac.id,
        facility_name=fac.short_name,
        water_stress=cond["waterStress"],
        ambient_temp_c=cond["ambientTempC"],
        gpu_util_pct=cond["gpuUtilPct"],
        cpu_util_pct=cond["cpuUtilPct"],
        carbon_intensity=cond["carbonIntensity"],
        initial_strategy=payload.baselineStrategyId,
        selected_strategy=res["recommendedStrategyId"],
        alternatives_json=json.dumps(
            [
                {
                    "id": r["evaluation"]["id"],
                    "score": r["totalScore"],
                    "feasible": r["evaluation"]["feasible"],
                }
                for r in res["ranked"]
            ]
        ),
        score=res["ranked"][0]["totalScore"],
        pue_before=res["baseline"]["pue"],
        pue_after=res["recommended"]["pue"],
        wue_before=res["baseline"]["wue"],
        wue_after=res["recommended"]["wue"],
        carbon_before_kg_hr=res["baseline"]["carbonKgPerHr"],
        carbon_after_kg_hr=res["recommended"]["carbonKgPerHr"],
        cost_before_hr=res["baseline"]["totalCostPerHr"],
        cost_after_hr=res["recommended"]["totalCostPerHr"],
        safety_status=safety,
        explanation=res["recommendedAction"],
        trade_off_summary=summary,
        origin=payload.origin,
        data_source="synthetic_model",
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return _serialize_decision(rec)
