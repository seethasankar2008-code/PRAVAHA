from __future__ import annotations

import json
import math
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import (
    DecisionRecord,
    FacilityRecord,
    ScenarioRecord,
    TelemetryRecord,
    WorkloadJobRecord,
)
from app.services.dataset_service import import_borg_processed_files
from app.services.optimisation import run_optimisation
from app.services.physics import compute_it_load_kw, evaluate_cooling_strategy


DEFAULT_FACILITIES = [
    dict(
        id="BLR-HYD-01",
        name="Bengaluru AI Research Campus",
        short_name="BLR-01",
        region="Karnataka, India (Conceptual)",
        climate_class="Tropical Plateau — Moderate Dry-Bulb / Seasonal Water Stress",
        rack_count=16,
        max_it_capacity_kw=480,
        max_cooling_capacity_kw=540,
        base_ambient_temp_c=30.5,
        base_humidity_pct=54,
        base_carbon_intensity=620,
        default_water_stress="moderate",
        water_cap_normal_lph=1100,
        water_cap_moderate_lph=520,
        water_cap_severe_lph=160,
        electricity_tariff_usd_kwh=0.115,
        water_tariff_usd_kl=1.85,
        default_cooling_strategy="evaporative",
        power_overhead_factor=0.08,
        description="Conceptual 16-rack AI research hall modeled with mixed GPU training pods and CPU batch clusters. Subject to seasonal reservoir stress and elevated daytime grid carbon.",
        hero_image="/assets/datacenter-interior.jpg",
    ),
    dict(
        id="PHX-DES-02",
        name="Maricopa High-Density Pod",
        short_name="PHX-02",
        region="Arizona, USA (Conceptual)",
        climate_class="Hot Arid — High Ambient / Severe Water Stress",
        rack_count=16,
        max_it_capacity_kw=560,
        max_cooling_capacity_kw=620,
        base_ambient_temp_c=37.2,
        base_humidity_pct=24,
        base_carbon_intensity=410,
        default_water_stress="severe",
        water_cap_normal_lph=1250,
        water_cap_moderate_lph=500,
        water_cap_severe_lph=120,
        electricity_tariff_usd_kwh=0.098,
        water_tariff_usd_kl=2.95,
        default_cooling_strategy="evaporative",
        power_overhead_factor=0.075,
        description="Conceptual arid-climate AI inference pod illustrating sharp trade-offs between high dry-bulb chiller power and strict municipal water conservation caps.",
        hero_image="/assets/air-chiller.jpg",
    ),
    dict(
        id="DUB-NTH-03",
        name="North Sea Edge Cluster",
        short_name="DUB-03",
        region="Temperate Maritime (Conceptual)",
        climate_class="Cool Maritime — Low Ambient / Low Carbon Grid",
        rack_count=16,
        max_it_capacity_kw=440,
        max_cooling_capacity_kw=490,
        base_ambient_temp_c=15.8,
        base_humidity_pct=72,
        base_carbon_intensity=185,
        default_water_stress="normal",
        water_cap_normal_lph=1000,
        water_cap_moderate_lph=480,
        water_cap_severe_lph=130,
        electricity_tariff_usd_kwh=0.142,
        water_tariff_usd_kl=1.45,
        default_cooling_strategy="air",
        power_overhead_factor=0.07,
        description="Conceptual temperate edge facility where free-cooling economics and low-carbon wind-heavy electricity strongly favor dry and low-water cooling architectures.",
        hero_image="/assets/cern-aisle.jpg",
    ),
]

DEFAULT_JOBS = [
    dict(id="JOB-101", name="Clinical Imaging Inference API", cluster="GPU-A", job_type="deadline-sensitive", power_kw=68, duration_hrs=6, baseline_start_hr=9, earliest_start_hr=9, deadline_hr=15, priority="critical", is_real_trace=False, data_source="synthetic_model"),
    dict(id="JOB-102", name="Financial Fraud Stream Scoring", cluster="CPU-Pool", job_type="deadline-sensitive", power_kw=42, duration_hrs=8, baseline_start_hr=10, earliest_start_hr=10, deadline_hr=18, priority="critical", is_real_trace=False, data_source="synthetic_model"),
    dict(id="JOB-103", name="SLA Fine-Tuning Checkpoint #14", cluster="GPU-A", job_type="deadline-sensitive", power_kw=76, duration_hrs=4, baseline_start_hr=13, earliest_start_hr=12, deadline_hr=18, priority="high", is_real_trace=False, data_source="synthetic_model"),
    dict(id="JOB-201", name="LLM Eval Benchmark Suite", cluster="GPU-B", job_type="flexible", power_kw=72, duration_hrs=4, baseline_start_hr=14, earliest_start_hr=0, deadline_hr=24, priority="standard", is_real_trace=False, data_source="synthetic_model"),
    dict(id="JOB-202", name="Batch Vector Embedding Index", cluster="GPU-B", job_type="flexible", power_kw=58, duration_hrs=3, baseline_start_hr=15, earliest_start_hr=0, deadline_hr=23, priority="standard", is_real_trace=False, data_source="synthetic_model"),
    dict(id="JOB-203", name="Synthetic Dataset Preprocessing", cluster="CPU-Pool", job_type="flexible", power_kw=38, duration_hrs=3, baseline_start_hr=13, earliest_start_hr=1, deadline_hr=22, priority="standard", is_real_trace=False, data_source="synthetic_model"),
    dict(id="JOB-204", name="Nightly Model Distillation Sweep", cluster="GPU-A", job_type="flexible", power_kw=64, duration_hrs=3, baseline_start_hr=16, earliest_start_hr=0, deadline_hr=24, priority="high", is_real_trace=False, data_source="synthetic_model"),
    dict(id="JOB-205", name="Cold Archive Compression & Parity", cluster="CPU-Pool", job_type="flexible", power_kw=26, duration_hrs=2, baseline_start_hr=12, earliest_start_hr=0, deadline_hr=24, priority="standard", is_real_trace=False, data_source="synthetic_model"),
]


def seed_database(db: Session) -> None:
    # 1. Seed facilities idempotently
    for fac in DEFAULT_FACILITIES:
        if db.get(FacilityRecord, fac["id"]) is None:
            db.add(FacilityRecord(**fac))
    db.commit()

    # 2. Seed conceptual workload jobs
    for job in DEFAULT_JOBS:
        if db.get(WorkloadJobRecord, job["id"]) is None:
            db.add(WorkloadJobRecord(**job))
    db.commit()

    # 3. Seed baseline synthetic telemetry history if empty (explicitly tagged synthetic_model)
    tel_count = db.execute(select(func.count(TelemetryRecord.id))).scalar_one()
    if tel_count == 0:
        now = datetime.now(timezone.utc)
        for fac in db.execute(select(FacilityRecord)).scalars().all():
            for i in range(18):
                ts = now - timedelta(minutes=(17 - i) * 5)
                wave = math.sin(i * 0.7) * 2.2
                cond = {
                    "cpuUtilPct": round(max(15, min(95, 58 + wave * 0.8)), 1),
                    "gpuUtilPct": round(max(15, min(95, 68 + wave * 1.4)), 1),
                    "ambientTempC": round(fac.base_ambient_temp_c + math.cos(i * 0.4) * 0.6, 1),
                    "humidityPct": round(fac.base_humidity_pct + math.sin(i * 0.5) * 1.5, 1),
                    "waterStress": fac.default_water_stress,
                    "carbonIntensity": fac.base_carbon_intensity,
                    "coolingCapacityPct": 95,
                }
                it_kw = compute_it_load_kw(fac, cond["cpuUtilPct"], cond["gpuUtilPct"])
                ev = evaluate_cooling_strategy(fac.default_cooling_strategy, fac, cond, it_kw)
                wu = round(0.35 * cond["cpuUtilPct"] + 0.65 * cond["gpuUtilPct"], 1)
                db.add(
                    TelemetryRecord(
                        facility_id=fac.id,
                        recorded_at=ts,
                        strategy_id=fac.default_cooling_strategy,
                        water_stress=fac.default_water_stress,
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
                )
        db.commit()

    # 4. Seed initial scenarios & decision if empty
    if db.execute(select(func.count(ScenarioRecord.id))).scalar_one() == 0:
        blr = db.get(FacilityRecord, "BLR-HYD-01")
        if blr is not None:
            weights = {"energy": 25, "water": 25, "carbon": 20, "performance": 15, "cost": 15}
            base_cond = {
                "cpuUtilPct": 58,
                "gpuUtilPct": 68,
                "ambientTempC": blr.base_ambient_temp_c,
                "humidityPct": blr.base_humidity_pct,
                "waterStress": "moderate",
                "carbonIntensity": blr.base_carbon_intensity,
                "coolingCapacityPct": 95,
                "deadlineTightness": 30,
            }
            opt_base = run_optimisation(blr, base_cond, weights, "evaporative")
            db.add(
                ScenarioRecord(
                    id="SCN-INIT-01",
                    name="Baseline — Moderate Stress",
                    facility_id=blr.id,
                    conditions_json=json.dumps(base_cond),
                    weights_json=json.dumps(weights),
                    baseline_strategy_id="evaporative",
                    recommended_strategy_id=opt_base["recommendedStrategyId"],
                    baseline_pue=opt_base["baseline"]["pue"],
                    recommended_pue=opt_base["recommended"]["pue"],
                    baseline_wue=opt_base["baseline"]["wue"],
                    recommended_wue=opt_base["recommended"]["wue"],
                    baseline_carbon_kg_hr=opt_base["baseline"]["carbonKgPerHr"],
                    recommended_carbon_kg_hr=opt_base["recommended"]["carbonKgPerHr"],
                    baseline_cost_hr=opt_base["baseline"]["totalCostPerHr"],
                    recommended_cost_hr=opt_base["recommended"]["totalCostPerHr"],
                    baseline_inlet_c=opt_base["baseline"]["inletTempC"],
                    recommended_inlet_c=opt_base["recommended"]["inletTempC"],
                    score=opt_base["ranked"][0]["totalScore"],
                    data_source="synthetic_model",
                )
            )
            if db.execute(select(func.count(DecisionRecord.id))).scalar_one() == 0:
                safety = "PASS"
                if any(c["status"] == "fail" for c in opt_base["safetyChecks"]):
                    safety = "FAIL"
                elif any(c["status"] == "warning" for c in opt_base["safetyChecks"]):
                    safety = "WARNING"
                db.add(
                    DecisionRecord(
                        id="DEC-INIT-01",
                        facility_id=blr.id,
                        facility_name=blr.short_name,
                        water_stress="moderate",
                        ambient_temp_c=base_cond["ambientTempC"],
                        gpu_util_pct=base_cond["gpuUtilPct"],
                        cpu_util_pct=base_cond["cpuUtilPct"],
                        carbon_intensity=base_cond["carbonIntensity"],
                        initial_strategy="evaporative",
                        selected_strategy=opt_base["recommendedStrategyId"],
                        alternatives_json=json.dumps(
                            [
                                {
                                    "id": r["evaluation"]["id"],
                                    "score": r["totalScore"],
                                    "feasible": r["evaluation"]["feasible"],
                                }
                                for r in opt_base["ranked"]
                            ]
                        ),
                        score=opt_base["ranked"][0]["totalScore"],
                        pue_before=opt_base["baseline"]["pue"],
                        pue_after=opt_base["recommended"]["pue"],
                        wue_before=opt_base["baseline"]["wue"],
                        wue_after=opt_base["recommended"]["wue"],
                        carbon_before_kg_hr=opt_base["baseline"]["carbonKgPerHr"],
                        carbon_after_kg_hr=opt_base["recommended"]["carbonKgPerHr"],
                        cost_before_hr=opt_base["baseline"]["totalCostPerHr"],
                        cost_after_hr=opt_base["recommended"]["totalCostPerHr"],
                        safety_status=safety,
                        explanation=opt_base["recommendedAction"],
                        trade_off_summary="Initial baseline audit record (synthetic modeled state).",
                        origin="initial",
                        data_source="synthetic_model",
                    )
                )
            db.commit()

    # 5. Auto-import real preprocessed Google Borg trace subset if present
    import_borg_processed_files(db)
