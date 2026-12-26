"""
Independent Carbon-Aware Scheduling Engine (additive module — does not alter scheduler.py).

Implements:
- Time-varying 24-hour grid carbon intensity & renewable energy availability (%) profiles
- Clean execution window detection
- Strict SLA protection: urgent / non-flexible workloads are NEVER delayed past their deadline
- Side-by-side comparison: Baseline (unshifted) vs Carbon-Aware schedule
"""

from __future__ import annotations

import math
from typing import Any


def build_carbon_renewable_profile(
    base_carbon_intensity: float = 580.0,
    solar_peak_pct: float = 48.0,
    wind_base_pct: float = 18.0,
) -> list[dict[str, Any]]:
    """
    Generates a reproducible 24h profile pairing grid carbon intensity (gCO2e/kWh)
    with modeled renewable share (%) for scenario & ablation experiments.
    """
    hours: list[dict[str, Any]] = []
    for h in range(24):
        # Solar bell centered around 12:30
        solar = max(0.0, math.sin(((h - 6.0) / 13.0) * math.pi)) * solar_peak_pct if 6 <= h <= 19 else 0.0
        # Overnight wind bump
        wind = wind_base_pct + (8.0 if (h <= 5 or h >= 21) else 0.0)
        renewable_pct = round(min(92.0, solar + wind), 1)
        # Higher renewable share reduces grid carbon intensity proportionally (floor 55 gCO2e/kWh)
        evening_peak_bump = 1.18 if 17 <= h <= 21 else 1.0
        ci = max(55, round(base_carbon_intensity * (1.0 - renewable_pct / 135.0) * evening_peak_bump))
        hours.append(
            {
                "hour": h,
                "label": f"{h:02d}:00",
                "carbonIntensity": ci,
                "renewablePct": renewable_pct,
                "isCleanWindow": renewable_pct >= 40.0 or ci <= base_carbon_intensity * 0.72,
            }
        )
    return hours


def schedule_carbon_aware(
    jobs: list[dict[str, Any]],
    base_carbon_intensity: float = 580.0,
    solar_peak_pct: float = 48.0,
    wind_base_pct: float = 18.0,
    cluster_capacity_kw: float = 460.0,
    base_load_kw: float = 115.0,
    pue_multiplier: float = 1.32,
) -> dict[str, Any]:
    """
    Schedules flexible jobs into lowest-carbon feasible windows without ever delaying
    urgent / non-flexible SLA jobs beyond their specified deadlines.
    """
    profile = build_carbon_renewable_profile(base_carbon_intensity, solar_peak_pct, wind_base_pct)
    base_load = [float(base_load_kw)] * 24
    opt_load = [float(base_load_kw)] * 24

    for j in jobs:
        st = int(j["baselineStartHr"])
        dur = int(j["durationHrs"])
        for h in range(st, min(24, st + dur)):
            base_load[h] += float(j["powerKw"])

    urgent = [j for j in jobs if j["type"] == "deadline-sensitive"]
    flexible = sorted(
        [j for j in jobs if j["type"] == "flexible"],
        key=lambda x: (int(x["deadlineHr"]), -float(x["powerKw"])),
    )

    scheduled: dict[str, dict[str, Any]] = {}

    def window_carbon_kg(start_hr: int, dur: int, power_kw: float) -> tuple[float, float]:
        total_kg = 0.0
        ren_sum = 0.0
        for h in range(start_hr, min(24, start_hr + dur)):
            total_kg += (power_kw * pue_multiplier * profile[h]["carbonIntensity"]) / 1000.0
            ren_sum += profile[h]["renewablePct"]
        return round(total_kg, 2), round(ren_sum / max(1, dur), 1)

    # 1. Lock urgent / non-flexible jobs strictly on their baseline SLA window
    for j in urgent:
        st = int(j["baselineStartHr"])
        dur = int(j["durationHrs"])
        for h in range(st, min(24, st + dur)):
            opt_load[h] += float(j["powerKw"])
        c_kg, ren_pct = window_carbon_kg(st, dur, float(j["powerKw"]))
        scheduled[j["id"]] = {
            "id": j["id"],
            "name": j["name"],
            "type": j["type"],
            "powerKw": j["powerKw"],
            "durationHrs": dur,
            "baselineStartHr": st,
            "proposedStartHr": st,
            "deadlineHr": int(j["deadlineHr"]),
            "deadlineMet": st + dur <= int(j["deadlineHr"]),
            "baselineCarbonKg": c_kg,
            "proposedCarbonKg": c_kg,
            "renewableSharePct": ren_pct,
            "shiftedByHrs": 0,
            "reason": "Urgent / non-flexible workload locked inside SLA deadline.",
        }

    # 2. Shift flexible jobs to lowest-carbon feasible window inside [earliestStartHr, deadlineHr]
    for j in flexible:
        dur = int(j["durationHrs"])
        earliest = max(0, int(j["earliestStartHr"]))
        deadline = min(24, int(j["deadlineHr"]))
        max_start = max(earliest, min(24 - dur, deadline - dur))
        base_st = min(int(j["baselineStartHr"]), 24 - dur)

        best_st = base_st
        best_kg, best_ren = window_carbon_kg(base_st, dur, float(j["powerKw"]))
        for cand in range(earliest, max_start + 1):
            if any(opt_load[h] + float(j["powerKw"]) > cluster_capacity_kw for h in range(cand, cand + dur)):
                continue
            c_kg, ren_pct = window_carbon_kg(cand, dur, float(j["powerKw"]))
            if c_kg < best_kg - 0.01:
                best_kg, best_ren, best_st = c_kg, ren_pct, cand

        for h in range(best_st, min(24, best_st + dur)):
            opt_load[h] += float(j["powerKw"])
        b_kg, _ = window_carbon_kg(base_st, dur, float(j["powerKw"]))
        scheduled[j["id"]] = {
            "id": j["id"],
            "name": j["name"],
            "type": j["type"],
            "powerKw": j["powerKw"],
            "durationHrs": dur,
            "baselineStartHr": base_st,
            "proposedStartHr": best_st,
            "deadlineHr": deadline,
            "deadlineMet": best_st + dur <= deadline,
            "baselineCarbonKg": b_kg,
            "proposedCarbonKg": best_kg,
            "renewableSharePct": best_ren,
            "shiftedByHrs": best_st - base_st,
            "reason": (
                "Already inside lowest-carbon feasible window."
                if best_st == base_st
                else f"Shifted {best_st - base_st:+d}h ({base_st:02d}:00 → {best_st:02d}:00) to capture {best_ren}% renewable window."
            ),
        }

    # Totals including facility baseline draw
    base_total_kg = sum((base_load[h] * pue_multiplier * profile[h]["carbonIntensity"]) / 1000.0 for h in range(24))
    opt_total_kg = sum((opt_load[h] * pue_multiplier * profile[h]["carbonIntensity"]) / 1000.0 for h in range(24))
    delta_kg = round(opt_total_kg - base_total_kg, 1)
    delta_pct = 0.0 if base_total_kg <= 0 else round((delta_kg / base_total_kg) * 100.0, 2)

    clean_hours = [p["label"] for p in profile if p["isCleanWindow"]]
    ordered = [scheduled[j["id"]] for j in jobs]
    return {
        "modelType": "carbon_renewable_aware_scheduler",
        "dataSource": "synthetic_model_profile",
        "cleanExecutionWindows": clean_hours,
        "hourlyProfile": profile,
        "jobs": ordered,
        "baselineTotalCarbonKg": round(base_total_kg, 1),
        "proposedTotalCarbonKg": round(opt_total_kg, 1),
        "carbonDeltaKg": delta_kg,
        "carbonDeltaPct": delta_pct,
        "allDeadlinesMet": all(x["deadlineMet"] for x in ordered),
        "urgentJobsLocked": len(urgent),
        "flexibleJobsShifted": sum(1 for x in ordered if x["shiftedByHrs"] != 0),
        "assumptions": [
            "Diurnal solar/wind renewable shares are synthetic experimental curves until live grid APIs are connected.",
            "Urgent / non-flexible workloads are strictly locked and never delayed past SLA deadlines.",
            "Carbon delta reflects actual computed 24h sum across PUE-adjusted IT power.",
        ],
    }
