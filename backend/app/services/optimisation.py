from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from app.db.models import FacilityRecord
from app.services.physics import (
    STRATEGY_ORDER,
    compute_it_load_kw,
    evaluate_cooling_strategy,
    water_cap_for,
)


def _norm_lower(val: float, lo: float, hi: float) -> float:
    span = hi - lo
    if span < 1e-9:
        return 100.0
    return max(0.0, min(100.0, ((hi - val) / span) * 100.0))


def _norm_higher(val: float, lo: float, hi: float) -> float:
    span = hi - lo
    if span < 1e-9:
        return 100.0
    return max(0.0, min(100.0, ((val - lo) / span) * 100.0))


def run_optimisation(
    facility: FacilityRecord,
    conditions: dict[str, Any],
    weights: dict[str, float],
    baseline_strategy_id: str,
) -> dict[str, Any]:
    it_load_kw = compute_it_load_kw(
        facility, float(conditions["cpuUtilPct"]), float(conditions["gpuUtilPct"])
    )
    total_w = sum(max(0.0, float(weights.get(k, 0.0))) for k in ("energy", "water", "carbon", "performance", "cost"))
    if total_w <= 0:
        nw = {k: 0.2 for k in ("energy", "water", "carbon", "performance", "cost")}
    else:
        nw = {k: max(0.0, float(weights.get(k, 0.0))) / total_w for k in ("energy", "water", "carbon", "performance", "cost")}

    evals = [evaluate_cooling_strategy(sid, facility, conditions, it_load_kw) for sid in STRATEGY_ORDER]

    c_vals = [e["coolingPowerKw"] for e in evals]
    w_vals = [e["waterConsumptionLph"] for e in evals]
    g_vals = [e["carbonKgPerHr"] for e in evals]
    p_vals = [e["performanceFactorPct"] for e in evals]
    cost_vals = [e["totalCostPerHr"] for e in evals]

    ranked = []
    for ev in evals:
        ns = {
            "energy": round(_norm_lower(ev["coolingPowerKw"], min(c_vals), max(c_vals)), 1),
            "water": round(_norm_lower(ev["waterConsumptionLph"], min(w_vals), max(w_vals)), 1),
            "carbon": round(_norm_lower(ev["carbonKgPerHr"], min(g_vals), max(g_vals)), 1),
            "performance": round(_norm_higher(ev["performanceFactorPct"], min(p_vals), max(p_vals)), 1),
            "cost": round(_norm_lower(ev["totalCostPerHr"], min(cost_vals), max(cost_vals)), 1),
        }
        wc = {k: round(ns[k] * nw[k], 1) for k in ns}
        total_score = round(sum(wc.values()), 1)
        ranked.append(
            {
                "evaluation": ev,
                "normalizedScores": ns,
                "weightedContributions": wc,
                "totalScore": total_score,
                "rank": None,
            }
        )

    feasible = sorted([r for r in ranked if r["evaluation"]["feasible"]], key=lambda x: x["totalScore"], reverse=True)
    infeasible = sorted([r for r in ranked if not r["evaluation"]["feasible"]], key=lambda x: x["totalScore"], reverse=True)
    for idx, item in enumerate(feasible, start=1):
        item["rank"] = idx

    ordered = feasible + infeasible
    fallback_forced = len(feasible) == 0
    rec_entry = ordered[0]
    rec = rec_entry["evaluation"]
    base = next((e for e in evals if e["id"] == baseline_strategy_id), evals[0])

    def make_delta(label: str, unit: str, b: float, r: float, lower_better: bool) -> dict[str, Any]:
        delta = round(r - b, 2)
        pct = 0.0 if abs(b) < 1e-6 else round(((r - b) / b) * 100.0, 1)
        direction = "neutral"
        if abs(pct) >= 0.4 or abs(delta) >= 0.05:
            if lower_better:
                direction = "improved" if delta < 0 else "worsened"
            else:
                direction = "improved" if delta > 0 else "worsened"
        return {
            "metric": label,
            "unit": unit,
            "baseline": b,
            "recommended": r,
            "delta": delta,
            "deltaPct": pct,
            "direction": direction,
            "lowerIsBetter": lower_better,
        }

    deltas = [
        make_delta("Cooling Power", "kW", base["coolingPowerKw"], rec["coolingPowerKw"], True),
        make_delta("PUE", "ratio", base["pue"], rec["pue"], True),
        make_delta("Water Demand", "L/hr", base["waterConsumptionLph"], rec["waterConsumptionLph"], True),
        make_delta("WUE", "L/kWh", base["wue"], rec["wue"], True),
        make_delta("Carbon Emissions", "kgCO₂e/hr", base["carbonKgPerHr"], rec["carbonKgPerHr"], True),
        make_delta("Server Inlet Temp", "°C", base["inletTempC"], rec["inletTempC"], True),
        make_delta("Total OpEx", "$/hr", base["totalCostPerHr"], rec["totalCostPerHr"], True),
        make_delta("Compute Throughput", "%", base["performanceFactorPct"], rec["performanceFactorPct"], False),
    ]

    cap = water_cap_for(facility, str(conditions["waterStress"]))
    cond_summary = (
        f"IT demand {it_load_kw:.0f} kW (CPU {conditions['cpuUtilPct']:.0f}%, GPU {conditions['gpuUtilPct']:.0f}%), "
        f"ambient {conditions['ambientTempC']:.1f} °C at {conditions['humidityPct']:.0f}% RH, "
        f"grid carbon {conditions['carbonIntensity']:.0f} gCO₂e/kWh, "
        f"{str(conditions['waterStress']).upper()} water cap ({cap:.0f} L/hr)."
    )
    action = (
        f"No single strategy passes all hard constraints; closest candidate is {rec['name']}."
        if fallback_forced
        else (
            f"Retain {rec['name']} (score {rec_entry['totalScore']:.1f}/100)."
            if rec["id"] == base["id"]
            else f"Select {rec['name']} over {base['name']} (score {rec_entry['totalScore']:.1f}/100)."
        )
    )

    return {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "dataSource": "synthetic_model",
        "baselineStrategyId": base["id"],
        "recommendedStrategyId": rec["id"],
        "baseline": base,
        "recommended": rec,
        "ranked": ordered,
        "normalizedWeights": nw,
        "conditionSummary": cond_summary,
        "recommendedAction": action,
        "improvedResources": [d for d in deltas if d["direction"] == "improved"],
        "worsenedResources": [d for d in deltas if d["direction"] == "worsened"],
        "neutralResources": [d for d in deltas if d["direction"] == "neutral"],
        "safetyChecks": rec["constraints"],
        "allFeasibleCount": len(feasible),
        "anyFallbackForced": fallback_forced,
    }
