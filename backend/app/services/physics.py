from __future__ import annotations

import math
from typing import Any

from app.db.models import FacilityRecord

STRATEGY_ORDER = ["air", "evaporative", "liquid", "dry", "hybrid"]

STRATEGY_META: dict[str, dict[str, Any]] = {
    "air": {
        "name": "Precision Air Cooling",
        "shortName": "Air",
        "architecture": "CRAC / CRAH Raised-Floor + DX / Chilled-Water Loop",
        "baseCop": 3.15,
        "ambientPenaltyPerC": 0.055,
        "waterLitresPerKwhHeat": 0.18,
        "approachTempC": 2.8,
        "maxRackKwDensity": 26,
        "maintenanceUsdPerHr": 1.4,
    },
    "evaporative": {
        "name": "Evaporative Cooling",
        "shortName": "Evaporative",
        "architecture": "Open Cooling Tower + Indirect/Direct Evaporative Assist",
        "baseCop": 4.55,
        "ambientPenaltyPerC": 0.032,
        "waterLitresPerKwhHeat": 1.75,
        "approachTempC": 1.4,
        "maxRackKwDensity": 34,
        "maintenanceUsdPerHr": 2.85,
    },
    "liquid": {
        "name": "Direct-to-Chip Liquid",
        "shortName": "Liquid",
        "architecture": "Warm-Water CDU + Cold Plates + Rear-Door Heat Exchanger",
        "baseCop": 5.2,
        "ambientPenaltyPerC": 0.025,
        "waterLitresPerKwhHeat": 0.32,
        "approachTempC": 0.6,
        "maxRackKwDensity": 65,
        "maintenanceUsdPerHr": 4.1,
    },
    "dry": {
        "name": "Dry Cooling",
        "shortName": "Dry",
        "architecture": "Closed-Loop Air-Cooled Chiller + Dry Cooler Free-Cooling",
        "baseCop": 3.35,
        "ambientPenaltyPerC": 0.068,
        "waterLitresPerKwhHeat": 0.04,
        "approachTempC": 3.2,
        "maxRackKwDensity": 30,
        "maintenanceUsdPerHr": 1.95,
    },
    "hybrid": {
        "name": "Hybrid Adiabatic + Liquid",
        "shortName": "Hybrid",
        "architecture": "Closed-Loop Liquid Assist + Trim Adiabatic Dry/Wet Switching",
        "baseCop": 4.45,
        "ambientPenaltyPerC": 0.036,
        "waterLitresPerKwhHeat": 0.68,
        "approachTempC": 1.1,
        "maxRackKwDensity": 52,
        "maintenanceUsdPerHr": 3.35,
    },
}


def water_cap_for(facility: FacilityRecord, level: str) -> float:
    if level == "normal":
        return float(facility.water_cap_normal_lph)
    if level == "moderate":
        return float(facility.water_cap_moderate_lph)
    return float(facility.water_cap_severe_lph)


def estimate_wet_bulb_c(dry_bulb_c: float, rh_pct: float) -> float:
    """Stull (2011) empirical wet-bulb approximation."""
    t = dry_bulb_c
    rh = max(5.0, min(99.0, rh_pct))
    return (
        t * math.atan(0.151977 * math.sqrt(rh + 8.313659))
        + math.atan(t + rh)
        - math.atan(rh - 1.676331)
        + 0.00391838 * (rh**1.5) * math.atan(0.023101 * rh)
        - 4.686035
    )


def compute_it_load_kw(facility: FacilityRecord, cpu_util_pct: float, gpu_util_pct: float) -> float:
    weighted_util = 0.35 * (cpu_util_pct / 100.0) + 0.65 * (gpu_util_pct / 100.0)
    load_fraction = min(1.0, 0.28 + 0.72 * weighted_util)
    return round(facility.max_it_capacity_kw * load_fraction, 1)


def evaluate_cooling_strategy(
    strategy_id: str,
    facility: FacilityRecord,
    conditions: dict[str, Any],
    it_load_kw: float,
) -> dict[str, Any]:
    meta = STRATEGY_META[strategy_id]
    ambient = float(conditions["ambientTempC"])
    rh = float(conditions["humidityPct"])
    water_stress = str(conditions["waterStress"])
    ci = float(conditions["carbonIntensity"])
    cap_pct = float(conditions.get("coolingCapacityPct", 95.0))

    wet_bulb = estimate_wet_bulb_c(ambient, rh)
    avg_rack_kw = it_load_kw / max(1, facility.rack_count)
    heat_load_kw = it_load_kw * 1.03
    avail_cooling_kw = facility.max_cooling_capacity_kw * max(0.4, cap_pct / 100.0)

    ambient_delta = ambient - 22.0
    humidity_factor = 1.0
    if strategy_id == "evaporative":
        humidity_factor = max(0.72, 1.0 - (rh - 35.0) * 0.0045)
    elif strategy_id == "hybrid":
        humidity_factor = max(0.84, 1.0 - (rh - 45.0) * 0.0022)

    raw_cop = meta["baseCop"] - max(-0.9, ambient_delta * meta["ambientPenaltyPerC"])
    if strategy_id in ("evaporative", "hybrid"):
        raw_cop *= humidity_factor
    if strategy_id == "dry" and ambient < 16.0:
        raw_cop += (16.0 - ambient) * 0.14
    if strategy_id == "air" and ambient < 15.0:
        raw_cop += (15.0 - ambient) * 0.08
    cop = round(max(1.65, min(7.2, raw_cop)), 2)

    fan_overhead = 1.12 if strategy_id == "air" else 1.08 if strategy_id == "dry" else 1.04
    base_cooling_kw = round((heat_load_kw / cop) * fan_overhead, 1)

    water_mult = 1.0
    if strategy_id == "evaporative":
        water_mult = 0.78 + max(0.0, (ambient - 18.0) * 0.018) + max(0.0, (60.0 - rh) * 0.005)
    elif strategy_id == "hybrid":
        trim_demand = max(0.15, min(1.0, (ambient - 19.0) / 18.0))
        stress_trim = 0.28 if water_stress == "severe" else 0.62 if water_stress == "moderate" else 1.0
        water_mult = trim_demand * stress_trim
    elif strategy_id == "liquid":
        water_mult = max(0.55, 0.75 + max(0.0, (ambient - 26.0) * 0.025))
    elif strategy_id == "dry":
        water_mult = 1.2 if ambient > 34.0 else 0.85

    hybrid_penalty = 0.0
    if strategy_id == "hybrid" and water_stress == "severe":
        hybrid_penalty = round(heat_load_kw * 0.045, 1)
    elif strategy_id == "hybrid" and water_stress == "moderate":
        hybrid_penalty = round(heat_load_kw * 0.018, 1)

    cooling_kw = round(base_cooling_kw + hybrid_penalty, 1)
    overhead_kw = round(it_load_kw * facility.power_overhead_factor, 1)
    total_kw = round(it_load_kw + cooling_kw + overhead_kw, 1)
    pue = round(total_kw / max(1.0, it_load_kw), 2)

    water_lph = round(heat_load_kw * meta["waterLitresPerKwhHeat"] * water_mult, 1)
    wue = round(water_lph / max(1.0, it_load_kw), 2)

    load_ratio = heat_load_kw / max(1.0, avail_cooling_kw)
    density_penalty = max(0.0, avg_rack_kw - meta["maxRackKwDensity"] * 0.72) * 0.34
    if strategy_id == "dry":
        amb_inlet = max(0.0, ambient - 28.0) * 0.48
    elif strategy_id == "air":
        amb_inlet = max(0.0, ambient - 26.0) * 0.34
    elif strategy_id == "evaporative":
        amb_inlet = max(0.0, wet_bulb - 21.0) * 0.38
    elif strategy_id == "hybrid":
        amb_inlet = max(0.0, ambient - 30.0) * 0.22 + (1.4 if water_stress == "severe" else 0.0)
    else:
        amb_inlet = max(0.0, ambient - 32.0) * 0.12

    cap_stress = max(0.0, load_ratio - 0.78) * 14.5
    inlet_c = round(19.8 + meta["approachTempC"] + amb_inlet + density_penalty + cap_stress, 1)
    headroom_c = round(32.0 - inlet_c, 1)
    perf_pct = 100.0 if inlet_c <= 28.5 else round(max(76.0, 100.0 - (inlet_c - 28.5) * 3.1), 1)

    carbon_kg_hr = round((total_kw * ci) / 1000.0, 1)
    elec_cost = round(total_kw * facility.electricity_tariff_usd_kwh, 2)
    water_cost = round((water_lph / 1000.0) * facility.water_tariff_usd_kl, 2)
    maint_cost = float(meta["maintenanceUsdPerHr"])
    total_cost = round(elec_cost + water_cost + maint_cost, 2)

    cap_water = water_cap_for(facility, water_stress)
    constraints = [
        {
            "id": "thermal-inlet",
            "label": "Server Inlet Thermal Envelope",
            "limitText": "≤ 32.0 °C (hard cap)",
            "actualText": f"{inlet_c:.1f} °C",
            "status": "pass" if inlet_c <= 27.0 else "warning" if inlet_c <= 32.0 else "fail",
        },
        {
            "id": "cooling-cap",
            "label": "Thermal Heat Rejection Capacity",
            "limitText": f"≤ {avail_cooling_kw:.0f} kWth",
            "actualText": f"{heat_load_kw:.0f} kWth ({round(load_ratio * 100)}%)",
            "status": "pass" if load_ratio <= 0.88 else "warning" if load_ratio <= 1.0 else "fail",
        },
        {
            "id": "water-cap",
            "label": f"Water Allocation ({water_stress.upper()} stress)",
            "limitText": f"≤ {cap_water:.0f} L/hr",
            "actualText": f"{water_lph:.0f} L/hr",
            "status": (
                "pass"
                if water_lph <= cap_water * 0.85
                else "warning"
                if water_lph <= cap_water
                else "fail"
            ),
        },
        {
            "id": "rack-density",
            "label": "Rack Power Density Suitability",
            "limitText": f"≤ {meta['maxRackKwDensity']} kW/rack",
            "actualText": f"{avg_rack_kw:.1f} kW/rack avg",
            "status": (
                "pass"
                if avg_rack_kw <= meta["maxRackKwDensity"] * 0.85
                else "warning"
                if avg_rack_kw <= meta["maxRackKwDensity"]
                else "fail"
            ),
        },
        {
            "id": "throttle-margin",
            "label": "GPU/CPU Thermal Throttle Margin",
            "limitText": "≥ 92% compute throughput",
            "actualText": f"{perf_pct:.1f}%",
            "status": "pass" if perf_pct >= 97 else "warning" if perf_pct >= 92 else "fail",
        },
    ]
    blocking = [
        f"{c['label']}: {c['actualText']} (limit {c['limitText']})"
        for c in constraints
        if c["status"] == "fail"
    ]

    return {
        "id": strategy_id,
        "name": meta["name"],
        "shortName": meta["shortName"],
        "architecture": meta["architecture"],
        "coolingPowerKw": cooling_kw,
        "totalPowerKw": total_kw,
        "pue": pue,
        "waterConsumptionLph": water_lph,
        "wue": wue,
        "inletTempC": inlet_c,
        "thermalHeadroomC": headroom_c,
        "cop": cop,
        "carbonKgPerHr": carbon_kg_hr,
        "electricityCostPerHr": elec_cost,
        "waterCostPerHr": water_cost,
        "maintenanceCostPerHr": maint_cost,
        "totalCostPerHr": total_cost,
        "performanceFactorPct": perf_pct,
        "feasible": len(blocking) == 0,
        "blockingReasons": blocking,
        "constraints": constraints,
        "dataSource": "synthetic_model",
    }
