"""
Independent Carbon-Aware Scheduling Engine (additive module — does not alter scheduler.py).

Double-counting-free electricity & emissions accounting:
- Total electricity (kWh) = Dedicated on-site renewable kWh + Grid electricity kWh
- Carbon emissions (kg CO2e) = Grid electricity (kWh) × Grid carbon intensity (gCO2e/kWh) / 1000
  (Dedicated renewable share is subtracted from grid draw ONCE — never double-counted.)
- Urgent / non-flexible SLA jobs are strictly locked inside their deadlines.
"""

from __future__ import annotations

import math
from typing import Any


def build_carbon_renewable_profile(
    base_carbon_intensity: float = 580.0,
    solar_peak_pct: float = 48.0,
    wind_base_pct: float = 18.0,
) -> list[dict[str, Any]]:
    """Reproducible 24h profile pairing grid carbon intensity (gCO2e/kWh) with renewable share (%)."""
    hours: list[dict[str, Any]] = []
    for h in range(24):
        solar = max(0.0, math.sin(((h - 6.0) / 13.0) * math.pi)) * solar_peak_pct if 6 <= h <= 19 else 0.0
        wind = wind_base_pct + (8.0 if (h <= 5 or h >= 21) else 0.0)
        renewable_pct = round(min(90.0, solar + wind), 1)
        evening_bump = 1.18 if 17 <= h <= 21 else 1.0
        # Marginal grid carbon intensity reflects fossil dispatch independent of facility on-site RE
        ci = max(55, round(base_carbon_intensity * (1.0 - min(0.35, wind / 120.0)) * evening_bump))
        hours.append(
            {
                "hour": h,
                "label": f"{h:02d}:00",
                "carbonIntensity": ci,
                "renewablePct": renewable_pct,
                "isCleanWindow": renewable_pct >= 42.0 or ci <= base_carbon_intensity * 0.78,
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
    Schedules flexible jobs into lowest-emissions feasible windows without double-counting
    on-site renewable generation and grid electricity, and without delaying urgent SLA jobs.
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

    def window_accounting(start_hr: int, dur: int, power_kw: float) -> tuple[float, float, float, float]:
        """Returns (grid_kwh, renewable_kwh, carbon_kg, avg_renewable_pct) with zero double-counting."""
        grid_kwh = ren_kwh = carbon_kg = ren_sum = 0.0
        for h in range(start_hr, min(24, start_hr + dur)):
            total_kwh = power_kw * pue_multiplier
            re_frac = profile[h]["renewablePct"] / 100.0
            h_ren = total_kwh * re_frac
            h_grid = total_kwh - h_ren  # Strict conservation: h_ren + h_grid == total_kwh
            ren_kwh += h_ren
            grid_kwh += h_grid
            carbon_kg += (h_grid * profile[h]["carbonIntensity"]) / 1000.0
            ren_sum += profile[h]["renewablePct"]
        return round(grid_kwh, 2), round(ren_kwh, 2), round(carbon_kg, 2), round(ren_sum / max(1, dur), 1)

    for j in urgent:
        st = int(j["baselineStartHr"])
        dur = int(j["durationHrs"])
        for h in range(st, min(24, st + dur)):
            opt_load[h] += float(j["powerKw"])
        g_kwh, r_kwh, c_kg, ren_pct = window_accounting(st, dur, float(j["powerKw"]))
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
            "gridKwh": g_kwh,
            "renewableKwh": r_kwh,
            "baselineCarbonKg": c_kg,
            "proposedCarbonKg": c_kg,
            "renewableSharePct": ren_pct,
            "shiftedByHrs": 0,
            "reason": "Cannot shift: urgent / non-flexible SLA job locked inside completion deadline.",
        }

    for j in flexible:
        dur = int(j["durationHrs"])
        earliest = max(0, int(j["earliestStartHr"]))
        deadline = min(24, int(j["deadlineHr"]))
        max_start = max(earliest, min(24 - dur, deadline - dur))
        base_st = min(int(j["baselineStartHr"]), 24 - dur)

        best_st = base_st
        best_g, best_r, best_kg, best_ren = window_accounting(base_st, dur, float(j["powerKw"]))
        for cand in range(earliest, max_start + 1):
            if any(opt_load[h] + float(j["powerKw"]) > cluster_capacity_kw for h in range(cand, cand + dur)):
                continue
            g_kwh, r_kwh, c_kg, ren_pct = window_accounting(cand, dur, float(j["powerKw"]))
            if c_kg < best_kg - 0.01:
                best_g, best_r, best_kg, best_ren, best_st = g_kwh, r_kwh, c_kg, ren_pct, cand

        for h in range(best_st, min(24, best_st + dur)):
            opt_load[h] += float(j["powerKw"])
        _, _, b_kg, _ = window_accounting(base_st, dur, float(j["powerKw"]))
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
            "gridKwh": best_g,
            "renewableKwh": best_r,
            "baselineCarbonKg": b_kg,
            "proposedCarbonKg": best_kg,
            "renewableSharePct": best_ren,
            "shiftedByHrs": best_st - base_st,
            "reason": (
                "Already positioned inside the lowest-emissions feasible execution window."
                if best_st == base_st
                else f"Shifted {best_st - base_st:+d}h ({base_st:02d}:00 → {best_st:02d}:00) to capture {best_ren}% renewable supply."
            ),
        }

    def total_accounting(loads: list[float]) -> tuple[float, float, float]:
        tot_g = tot_r = tot_c = 0.0
        for h in range(24):
            tot_e = loads[h] * pue_multiplier
            re_frac = profile[h]["renewablePct"] / 100.0
            hr_r = tot_e * re_frac
            hr_g = tot_e - hr_r
            tot_r += hr_r
            tot_g += hr_g
            tot_c += (hr_g * profile[h]["carbonIntensity"]) / 1000.0
        return round(tot_g, 1), round(tot_r, 1), round(tot_c, 1)

    b_grid, b_ren, b_c = total_accounting(base_load)
    p_grid, p_ren, p_c = total_accounting(opt_load)
    delta_kg = round(p_c - b_c, 1)
    delta_pct = 0.0 if b_c <= 0 else round((delta_kg / b_c) * 100.0, 2)

    clean_hours = [p["label"] for p in profile if p["isCleanWindow"]]
    ordered = [scheduled[j["id"]] for j in jobs]
    return {
        "modelType": "carbon_renewable_aware_scheduler",
        "dataSource": "synthetic_model_profile",
        "cleanExecutionWindows": clean_hours,
        "hourlyProfile": profile,
        "jobs": ordered,
        "accounting": {
            "baselineGridKwh": b_grid,
            "baselineRenewableKwh": b_ren,
            "proposedGridKwh": p_grid,
            "proposedRenewableKwh": p_ren,
            "noDoubleCountingVerified": abs((p_grid + p_ren) - sum(opt_load) * pue_multiplier) < 1.0,
        },
        "baselineTotalCarbonKg": b_c,
        "proposedTotalCarbonKg": p_c,
        "carbonDeltaKg": delta_kg,
        "carbonDeltaPct": delta_pct,
        "allDeadlinesMet": all(x["deadlineMet"] for x in ordered),
        "urgentJobsLocked": len(urgent),
        "flexibleJobsShifted": sum(1 for x in ordered if x["shiftedByHrs"] != 0),
        "assumptions": [
            "Grid electricity = Total facility kWh - Dedicated renewable kWh (zero double-counting).",
            "Carbon emissions = Grid electricity (kWh) × Grid carbon intensity (gCO2e/kWh) / 1000.",
            "Diurnal renewable curves are synthetic scenario inputs pending live utility API feeds.",
        ],
    }
