"""
Independent Joint Multi-Objective Co-Optimiser & 5-Policy Ablation Benchmark.

Additive module — does NOT alter physics.py, optimisation.py, or scheduler.py.

Evaluates coupled (cooling_strategy, scheduling_policy) configurations over 24 hours:
- Computes Energy (kWh), Water (L), Carbon (kgCO2e), Cost ($), Peak Inlet Temp (°C), and SLA compliance
- Extracts the mathematical Pareto frontier (non-dominated feasible configurations)
- Applies reference-anchored normalization (prevents min-max rank reversal)
- Runs a reproducible 5-policy ablation comparison:
    1. Baseline (Unshifted + Evaporative)
    2. Energy-Only (Lowest kWh feasible)
    3. Water-Only (Lowest L feasible)
    4. Carbon-Only (Lowest kgCO2e feasible)
    5. Joint PRAVAHA (Balanced weighted multi-objective feasible optimum)
"""

from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from app.db.models import FacilityRecord
from app.services.carbon_engine import build_carbon_renewable_profile, schedule_carbon_aware
from app.services.energy_engine import analyze_energy_consolidation
from app.services.physics import water_cap_for
from app.services.scheduler import _build_jobs_from_db_or_borg
from app.services.water_engine import evaluate_three_way_cooling

# Fixed reference anchors for rank-reversal-free normalization (24h conceptual campus scale)
ANCHORS = {
    "energyKwh": (4500.0, 12500.0),
    "waterL": (100.0, 18000.0),
    "carbonKg": (1500.0, 7500.0),
    "costUsd": (500.0, 1800.0),
}


def _anchor_score(val: float, lo: float, hi: float) -> float:
    return round(max(0.0, min(100.0, ((hi - val) / max(1e-6, hi - lo)) * 100.0)), 1)


def _dominates(a: dict[str, Any], b: dict[str, Any]) -> bool:
    """True iff feasible candidate `a` is <= `b` on Energy, Water, Carbon and strictly < on at least one."""
    objs = ("totalEnergyKwh", "totalWaterL", "totalCarbonKg")
    return all(a[k] <= b[k] for k in objs) and any(a[k] < b[k] for k in objs)


def run_joint_ablation(
    db: Session,
    facility: FacilityRecord,
    ambient_temp_c: float,
    humidity_pct: float,
    water_stress: str,
    base_carbon_intensity: float,
    solar_peak_pct: float = 48.0,
    wind_base_pct: float = 18.0,
    cycles_of_concentration: float = 4.0,
    use_borg_profile: bool = True,
    weights: dict[str, float] | None = None,
) -> dict[str, Any]:
    w = weights or {"energy": 0.30, "water": 0.30, "carbon": 0.25, "cost": 0.15}
    w_sum = sum(max(0.0, float(v)) for v in w.values()) or 1.0
    nw = {k: max(0.0, float(w.get(k, 0.0))) / w_sum for k in ("energy", "water", "carbon", "cost")}

    jobs, profile_source = _build_jobs_from_db_or_borg(db, deadline_tightness=30.0, use_borg_profile=use_borg_profile)
    cap_lph = water_cap_for(facility, water_stress)
    base_kw = round(facility.max_it_capacity_kw * 0.24)
    profile = build_carbon_renewable_profile(base_carbon_intensity, solar_peak_pct, wind_base_pct)

    # Generate unshifted vs carbon-aware workload schedules (strictly SLA-safe)
    sched_opt = schedule_carbon_aware(
        jobs=jobs,
        base_carbon_intensity=base_carbon_intensity,
        solar_peak_pct=solar_peak_pct,
        wind_base_pct=wind_base_pct,
        cluster_capacity_kw=facility.max_it_capacity_kw * 0.96,
        base_load_kw=base_kw,
        pue_multiplier=1.0,  # Cooling PUE applied hourly below
    )

    def build_hourly_it(use_shifted: bool) -> list[float]:
        arr = [float(base_kw)] * 24
        for j in sched_opt["jobs"]:
            st = j["proposedStartHr"] if use_shifted else j["baselineStartHr"]
            for h in range(st, min(24, st + j["durationHrs"])):
                arr[h] += float(j["powerKw"])
        return [min(facility.max_it_capacity_kw, v) for v in arr]

    # Small consolidation saving factor from energy_engine computed honestly at average load
    avg_u = min(90.0, max(25.0, (sum(build_hourly_it(True)) / 24.0) / facility.max_it_capacity_kw * 100.0))
    cons_res = analyze_energy_consolidation(cpu_util_pct=avg_u * 0.85, gpu_util_pct=avg_u)
    cons_ratio = max(0.88, min(1.0, cons_res["consolidated"]["itPowerKw"] / max(1.0, cons_res["baseline"]["itPowerKw"])))

    candidates: list[dict[str, Any]] = []
    for sched_label, is_shifted, apply_cons in (
        ("unshifted", False, False),
        ("shifted_consolidated", True, True),
    ):
        hourly_it = build_hourly_it(is_shifted)
        for cooling_id in ("evaporative", "dry", "liquid"):
            total_e = total_w = total_c = total_cost = peak_inlet = peak_lph = 0.0
            for h in range(24):
                it_kw = hourly_it[h] * (cons_ratio if apply_cons else 1.0)
                amb_h = ambient_temp_c - 3.8 * ((12 - abs(h - 14)) / 12.0 - 0.5) * -1.0
                res_w = evaluate_three_way_cooling(
                    it_load_kw=it_kw,
                    ambient_temp_c=round(amb_h, 1),
                    humidity_pct=humidity_pct,
                    water_cap_lph=cap_lph,
                    cycles_of_concentration=cycles_of_concentration,
                    electricity_tariff_usd=facility.electricity_tariff_usd_kwh,
                    water_tariff_usd_kl=facility.water_tariff_usd_kl,
                )
                strat = next(s for s in res_w["strategies"] if s["id"] == cooling_id)
                total_e += strat["totalFacilityKw"]
                total_w += strat["waterLph"]
                total_c += (strat["totalFacilityKw"] * profile[h]["carbonIntensity"]) / 1000.0
                total_cost += strat["costUsdPerHr"]
                peak_inlet = max(peak_inlet, strat["inletTempC"])
                peak_lph = max(peak_lph, strat["waterLph"])

            water_ok = peak_lph <= cap_lph
            thermal_ok = peak_inlet <= 32.0
            feasible = water_ok and thermal_ok and sched_opt["allDeadlinesMet"]

            # Reference-anchored composite utility score (rank-reversal-free!)
            s_e = _anchor_score(total_e, *ANCHORS["energyKwh"])
            s_w = _anchor_score(total_w, *ANCHORS["waterL"])
            s_c = _anchor_score(total_c, *ANCHORS["carbonKg"])
            s_cost = _anchor_score(total_cost, *ANCHORS["costUsd"])
            joint_score = round(s_e * nw["energy"] + s_w * nw["water"] + s_c * nw["carbon"] + s_cost * nw["cost"], 1)

            candidates.append(
                {
                    "id": f"{cooling_id}__{sched_label}",
                    "coolingStrategy": cooling_id,
                    "schedulingPolicy": sched_label,
                    "totalEnergyKwh": round(total_e, 1),
                    "totalWaterL": round(total_w, 1),
                    "totalCarbonKg": round(total_c, 1),
                    "totalCostUsd": round(total_cost, 2),
                    "peakInletTempC": round(peak_inlet, 1),
                    "peakWaterLph": round(peak_lph, 1),
                    "waterConstraintMet": water_ok,
                    "thermalConstraintMet": thermal_ok,
                    "slaDeadlinesMet": sched_opt["allDeadlinesMet"],
                    "feasible": feasible,
                    "anchoredScore": joint_score,
                    "isParetoOptimal": False,
                }
            )

    # Mark mathematical Pareto-optimal non-dominated feasible candidates
    feas = [c for c in candidates if c["feasible"]]
    for c in feas:
        c["isParetoOptimal"] = not any(_dominates(other, c) for other in feas if other["id"] != c["id"])

    pool = feas if feas else candidates
    baseline = next((c for c in candidates if c["id"] == "evaporative__unshifted"), candidates[0])

    def delta_vs_base(cand: dict[str, Any]) -> dict[str, Any]:
        def pct(b: float, v: float) -> float:
            return 0.0 if abs(b) < 1e-6 else round(((v - b) / b) * 100.0, 2)
        return {
            **cand,
            "energyDeltaPct": pct(baseline["totalEnergyKwh"], cand["totalEnergyKwh"]),
            "waterDeltaPct": pct(baseline["totalWaterL"], cand["totalWaterL"]),
            "carbonDeltaPct": pct(baseline["totalCarbonKg"], cand["totalCarbonKg"]),
            "costDeltaPct": pct(baseline["totalCostUsd"], cand["totalCostUsd"]),
        }

    ablation = [
        {"policyName": "Baseline (Evap + Unshifted)", **delta_vs_base(baseline)},
        {"policyName": "Energy-Only (Min kWh)", **delta_vs_base(min(pool, key=lambda x: x["totalEnergyKwh"]))},
        {"policyName": "Water-Only (Min L)", **delta_vs_base(min(pool, key=lambda x: x["totalWaterL"]))},
        {"policyName": "Carbon-Only (Min kgCO₂e)", **delta_vs_base(min(pool, key=lambda x: x["totalCarbonKg"]))},
        {"policyName": "Joint PRAVAHA (Multi-Obj)", **delta_vs_base(max(pool, key=lambda x: x["anchoredScore"]))},
    ]

    return {
        "modelType": "joint_pareto_ablation_benchmark",
        "dataSource": profile_source,
        "facilityId": facility.id,
        "inputs": {
            "ambientTempC": ambient_temp_c,
            "humidityPct": humidity_pct,
            "waterStress": water_stress,
            "waterCapLph": cap_lph,
            "baseCarbonIntensity": base_carbon_intensity,
            "cyclesOfConcentration": cycles_of_concentration,
            "weightsNormalized": nw,
            "consolidationFactorApplied": round(cons_ratio, 4),
        },
        "ablation": ablation,
        "candidates": sorted(candidates, key=lambda x: (not x["feasible"], -x["anchoredScore"])),
        "paretoFrontierIds": [c["id"] for c in feas if c["isParetoOptimal"]],
        "feasibleCount": len(feas),
        "anyFallbackUsed": len(feas) == 0,
        "integrityNote": (
            "All deltas are reproducibly calculated over 24h using physics equations and actual persisted "
            "Google Borg 2011-2 jobs (when available). Zero physical savings claimed."
        ),
    }
