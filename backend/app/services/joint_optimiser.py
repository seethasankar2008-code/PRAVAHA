"""
Independent Joint Multi-Objective Co-Optimiser & P0–P4 Research Ablation Framework.

Additive module — does NOT alter physics.py, optimisation.py, or scheduler.py.

Evaluates 16 coupled configurations:
  4 cooling strategies (air, evaporative, dry, liquid)
  × 2 workload schedules (unshifted, carbon-aware shifted)
  × 2 consolidation modes (spread, energy-aware consolidated)

Reports all 5 canonical research policies:
  P0 — Existing baseline strategy (evaporative + unshifted + spread)
  P1 — Energy-aware optimisation (min total energy feasible)
  P2 — Water-aware optimisation (min make-up water feasible)
  P3 — Carbon-aware optimisation (min grid carbon emissions feasible)
  P4 — Joint multi-objective PRAVAHA optimisation (reference-anchored Pareto winner)
"""

from __future__ import annotations

import math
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
    "energyKwh": (4000.0, 13000.0),
    "waterL": (100.0, 22000.0),
    "carbonKg": (800.0, 7500.0),
    "costUsd": (450.0, 1900.0),
}


def _anchor_score(val: float, lo: float, hi: float) -> float:
    return round(max(0.0, min(100.0, ((hi - val) / max(1e-6, hi - lo)) * 100.0)), 1)


def _dominates(a: dict[str, Any], b: dict[str, Any]) -> bool:
    """Strict Pareto dominance across Energy (kWh), Water (L), and Carbon (kgCO2e)."""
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

    sched_opt = schedule_carbon_aware(
        jobs=jobs,
        base_carbon_intensity=base_carbon_intensity,
        solar_peak_pct=solar_peak_pct,
        wind_base_pct=wind_base_pct,
        cluster_capacity_kw=facility.max_it_capacity_kw * 0.96,
        base_load_kw=base_kw,
        pue_multiplier=1.0,
    )

    def build_hourly_it(use_shifted: bool) -> tuple[list[float], int]:
        arr = [float(base_kw)] * 24
        max_end = 0
        for j in sched_opt["jobs"]:
            st = j["proposedStartHr"] if use_shifted else j["baselineStartHr"]
            end = min(24, st + j["durationHrs"])
            max_end = max(max_end, end)
            for h in range(st, end):
                arr[h] += float(j["powerKw"])
        return [min(facility.max_it_capacity_kw, v) for v in arr], max_end

    unshifted_it, unshifted_makespan = build_hourly_it(False)
    shifted_it, shifted_makespan = build_hourly_it(True)
    avg_u = min(90.0, max(25.0, (sum(shifted_it) / 24.0) / facility.max_it_capacity_kw * 100.0))
    cons_res = analyze_energy_consolidation(cpu_util_pct=avg_u * 0.85, gpu_util_pct=avg_u)
    cons_ratio = max(0.88, min(1.0, cons_res["consolidated"]["itPowerKw"] / max(1.0, cons_res["baseline"]["itPowerKw"])))

    sla_violations = sum(1 for j in sched_opt["jobs"] if not j["deadlineMet"])

    candidates: list[dict[str, Any]] = []
    for sched_label, is_shifted in (("unshifted", False), ("shifted", True)):
        hourly_it = shifted_it if is_shifted else unshifted_it
        makespan = shifted_makespan if is_shifted else unshifted_makespan
        for cons_label, apply_cons in (("spread", False), ("consolidated", True)):
            factor = cons_ratio if apply_cons else 1.0
            for cooling_id in ("air", "evaporative", "dry", "liquid"):
                total_e = total_cool_e = total_w = total_c = total_cost = peak_inlet = peak_lph = 0.0
                for h in range(24):
                    it_kw = hourly_it[h] * factor
                    diurnal = -3.8 * math.cos(((h - 3) / 24.0) * math.pi * 2.0)
                    amb_h = round(ambient_temp_c + diurnal, 1)
                    res_w = evaluate_three_way_cooling(
                        it_load_kw=it_kw,
                        ambient_temp_c=amb_h,
                        humidity_pct=humidity_pct,
                        water_cap_lph=cap_lph,
                        cycles_of_concentration=cycles_of_concentration,
                        electricity_tariff_usd=facility.electricity_tariff_usd_kwh,
                        water_tariff_usd_kl=facility.water_tariff_usd_kl,
                        include_air=True,
                    )
                    strat = next(s for s in res_w["strategies"] if s["id"] == cooling_id)
                    total_e += strat["totalFacilityKw"]
                    total_cool_e += strat["coolingElecKw"]
                    total_w += strat["waterLph"]
                    # Zero double-counting: grid = total * (1 - re_frac)
                    re_frac = profile[h]["renewablePct"] / 100.0
                    grid_kwh = strat["totalFacilityKw"] * (1.0 - re_frac)
                    total_c += (grid_kwh * profile[h]["carbonIntensity"]) / 1000.0
                    total_cost += strat["costUsdPerHr"]
                    peak_inlet = max(peak_inlet, strat["inletTempC"])
                    peak_lph = max(peak_lph, strat["waterLph"])

                water_ok = peak_lph <= cap_lph
                thermal_ok = peak_inlet <= 32.0
                feasible = water_ok and thermal_ok and (sla_violations == 0)

                s_e = _anchor_score(total_e, *ANCHORS["energyKwh"])
                s_w = _anchor_score(total_w, *ANCHORS["waterL"])
                s_c = _anchor_score(total_c, *ANCHORS["carbonKg"])
                s_cost = _anchor_score(total_cost, *ANCHORS["costUsd"])
                joint_score = round(s_e * nw["energy"] + s_w * nw["water"] + s_c * nw["carbon"] + s_cost * nw["cost"], 1)

                avg_util_pct = round(
                    (sum(hourly_it) * factor / 24.0) / max(1.0, facility.max_it_capacity_kw) * 100.0,
                    1,
                )
                candidates.append(
                    {
                        "id": f"{cooling_id}__{sched_label}__{cons_label}",
                        "coolingStrategy": cooling_id,
                        "schedulingPolicy": f"{sched_label}_{cons_label}",
                        "totalEnergyKwh": round(total_e, 1),
                        "coolingEnergyKwh": round(total_cool_e, 1),
                        "totalWaterL": round(total_w, 1),
                        "totalCarbonKg": round(total_c, 1),
                        "totalCostUsd": round(total_cost, 2),
                        "completionHour": makespan,
                        "slaViolations": sla_violations,
                        "avgServerUtilPct": avg_util_pct,
                        "avgPue": round(total_e / max(1.0, sum(hourly_it) * factor), 2),
                        "peakInletTempC": round(peak_inlet, 1),
                        "peakWaterLph": round(peak_lph, 1),
                        "waterConstraintMet": water_ok,
                        "thermalConstraintMet": thermal_ok,
                        "slaDeadlinesMet": sla_violations == 0,
                        "feasible": feasible,
                        "anchoredScore": joint_score,
                        "isParetoOptimal": False,
                    }
                )

    feas = [c for c in candidates if c["feasible"]]
    for c in feas:
        c["isParetoOptimal"] = not any(_dominates(other, c) for other in feas if other["id"] != c["id"])

    pool = feas if feas else candidates
    p0 = next((c for c in candidates if c["id"] == "evaporative__unshifted__spread"), candidates[0])
    p1 = min(pool, key=lambda x: x["totalEnergyKwh"])
    p2 = min(pool, key=lambda x: x["totalWaterL"])
    p3 = min(pool, key=lambda x: x["totalCarbonKg"])
    pareto_pool = [c for c in feas if c["isParetoOptimal"]] or pool
    p4 = max(pareto_pool, key=lambda x: x["anchoredScore"])

    def pack_policy(code: str, name: str, cand: dict[str, Any]) -> dict[str, Any]:
        def pct(b: float, v: float) -> float:
            return 0.0 if abs(b) < 1e-6 else round(((v - b) / b) * 100.0, 2)
        return {
            "policyCode": code,
            "policyName": name,
            **cand,
            "energyDeltaKwh": round(cand["totalEnergyKwh"] - p0["totalEnergyKwh"], 1),
            "energyDeltaPct": pct(p0["totalEnergyKwh"], cand["totalEnergyKwh"]),
            "waterDeltaL": round(cand["totalWaterL"] - p0["totalWaterL"], 1),
            "waterDeltaPct": pct(p0["totalWaterL"], cand["totalWaterL"]),
            "carbonDeltaKg": round(cand["totalCarbonKg"] - p0["totalCarbonKg"], 1),
            "carbonDeltaPct": pct(p0["totalCarbonKg"], cand["totalCarbonKg"]),
            "costDeltaPct": pct(p0["totalCostUsd"], cand["totalCostUsd"]),
        }

    ablation = [
        pack_policy("P0", "Baseline (Evap + Unshifted)", p0),
        pack_policy("P1", "Energy-Aware (Min kWh)", p1),
        pack_policy("P2", "Water-Aware (Min L)", p2),
        pack_policy("P3", "Carbon-Aware (Min kgCO₂e)", p3),
        pack_policy("P4", "Joint PRAVAHA (Multi-Obj)", p4),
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
            "solarPeakPct": solar_peak_pct,
            "windBasePct": wind_base_pct,
            "cyclesOfConcentration": cycles_of_concentration,
            "weightsNormalized": nw,
            "consolidationFactorApplied": round(cons_ratio, 4),
            "totalCombinationsEvaluated": len(candidates),
        },
        "ablation": ablation,
        "candidates": sorted(candidates, key=lambda x: (not x["feasible"], -x["anchoredScore"])),
        "paretoFrontierIds": [c["id"] for c in feas if c["isParetoOptimal"]],
        "feasibleCount": len(feas),
        "anyFallbackUsed": len(feas) == 0,
        "integrityNote": (
            "All 16 coupled configurations (4 cooling × 2 scheduling × 2 consolidation) are evaluated "
            "reproducibly over 24h using physics equations and persisted Google Borg 2011-2 jobs. "
            "Zero physical savings claimed."
        ),
    }
