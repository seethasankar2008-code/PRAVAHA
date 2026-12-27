"""
Independent Water Intelligence Engine (additive module — does not alter physics.py).

Compares ALL 4 cooling strategies with physically documented psychrometric & tower mass-balance terms:
  1. Air-based Cooling (CRAC/CRAH + DX/chilled-water loop)
  2. Evaporative Cooling (open cooling tower — evaporation + blowdown from cycles of concentration)
  3. Direct-to-Chip Liquid Cooling (warm-water CDU + trim tower — explicitly NON-ZERO water!)
  4. Dry Cooling (closed-loop air-cooled chiller — minimal flush makeup, steep ambient lift penalty)

Mass-balance equations:
- Wet-bulb: Stull (2011) empirical approximation
- Evaporation: W_evap = Q_heat * f_latent * (1.59 L / kWh_th) * f_approach
- Blowdown: W_blowdown = W_evap / (CoC - 1)
- Make-up water: W_makeup = W_evap + W_blowdown = W_evap * (CoC / (CoC - 1))
"""

from __future__ import annotations

import math
from typing import Any

# Latent heat of vaporization of water ~ 2,260 kJ/kg => ~1.59 L evaporated per kWh_th latent rejection
EVAP_L_PER_KWH_LATENT = 1.59


def wet_bulb_c(dry_bulb_c: float, rh_pct: float) -> float:
    t = dry_bulb_c
    rh = max(5.0, min(99.0, rh_pct))
    return (
        t * math.atan(0.151977 * math.sqrt(rh + 8.313659))
        + math.atan(t + rh)
        - math.atan(rh - 1.676331)
        + 0.00391838 * (rh**1.5) * math.atan(0.023101 * rh)
        - 4.686035
    )


def evaluate_three_way_cooling(
    it_load_kw: float,
    ambient_temp_c: float,
    humidity_pct: float,
    water_cap_lph: float,
    cycles_of_concentration: float = 4.0,
    electricity_tariff_usd: float = 0.115,
    water_tariff_usd_kl: float = 1.85,
    include_air: bool = False,
) -> dict[str, Any]:
    """
    Backward-compatible water-energy trade-off evaluator.
    Default include_air=False returns 3 strategies (Evaporative, Dry, Direct Liquid) for existing callers;
    include_air=True returns all 4 strategies (Air, Evaporative, Direct Liquid, Dry).
    """
    coc = max(2.0, min(8.0, float(cycles_of_concentration)))
    blowdown_ratio = 1.0 / (coc - 1.0)
    wb_c = wet_bulb_c(ambient_temp_c, humidity_pct)
    heat_kw = it_load_kw * 1.03

    # 1. Air-based Cooling (CRAC/CRAH + DX / chilled-water loop)
    air_cop = max(1.8, min(5.4, 3.15 - max(-1.0, (ambient_temp_c - 22.0) * 0.055)))
    if ambient_temp_c < 15.0:
        air_cop += (15.0 - ambient_temp_c) * 0.08
    air_elec_kw = round((heat_kw / air_cop) * 1.12, 1)
    air_evap_lph = round(heat_kw * 0.135, 1)  # minor humidification & coil purge
    air_blowdown_lph = round(air_evap_lph * blowdown_ratio, 1)
    air_inlet_c = round(21.4 + 1.4 + max(0.0, ambient_temp_c - 25.0) * 0.36, 1)
    air_eff = round(min(0.95, max(0.45, 0.72 - max(0.0, ambient_temp_c - 24.0) * 0.012)), 2)

    # 2. Evaporative Cooling (open tower, strong latent heat rejection)
    evap_latent_share = max(0.48, min(0.88, 0.85 - max(0.0, humidity_pct - 25.0) * 0.0055))
    evap_cop = max(2.2, min(6.2, 4.75 - max(-0.8, (ambient_temp_c - 22.0) * 0.03) - max(0.0, (humidity_pct - 45.0) * 0.015)))
    evap_elec_kw = round((heat_kw / evap_cop) * 1.04, 1)
    evap_lph = round(heat_kw * evap_latent_share * EVAP_L_PER_KWH_LATENT * 0.62, 1)
    evap_blowdown_lph = round(evap_lph * blowdown_ratio, 1)
    evap_inlet_c = round(19.6 + 1.5 + max(0.0, wb_c - 20.5) * 0.42, 1)
    evap_eff = round(min(0.95, max(0.42, 0.84 - max(0.0, humidity_pct - 40.0) * 0.004)), 2)

    # 3. Direct-to-Chip Liquid Cooling (warm-water CDU + NON-ZERO trim tower water!)
    liq_cop = max(2.8, min(6.8, 5.25 - max(-0.8, (ambient_temp_c - 22.0) * 0.026)))
    liq_elec_kw = round((heat_kw / liq_cop) * 1.04, 1)
    liq_trim_share = max(0.12, min(0.32, 0.15 + max(0.0, (ambient_temp_c - 24.0) * 0.008)))
    liq_evap_lph = round(heat_kw * liq_trim_share * EVAP_L_PER_KWH_LATENT * 0.55, 1)
    liq_blowdown_lph = round(liq_evap_lph * blowdown_ratio, 1)
    liq_inlet_c = round(19.6 + 0.7 + max(0.0, ambient_temp_c - 31.0) * 0.14, 1)
    liq_eff = round(min(0.96, max(0.65, 0.90 - max(0.0, ambient_temp_c - 32.0) * 0.006)), 2)

    # 4. Dry Cooling (closed-loop air-cooled chiller, steep ambient lift penalty)
    dry_cop = max(1.65, min(6.8, 3.35 - max(-1.6, (ambient_temp_c - 22.0) * 0.072)))
    if ambient_temp_c < 16.0:
        dry_cop = min(7.0, dry_cop + (16.0 - ambient_temp_c) * 0.14)
    dry_elec_kw = round((heat_kw / dry_cop) * 1.09, 1)
    dry_evap_lph = round(heat_kw * 0.03, 1)  # maintenance flush / seal loss equivalent
    dry_blowdown_lph = round(heat_kw * 0.015, 1)
    dry_inlet_c = round(21.2 + 1.8 + max(0.0, ambient_temp_c - 26.0) * 0.46, 1)
    dry_eff = round(min(0.92, max(0.38, 0.76 - max(0.0, ambient_temp_c - 22.0) * 0.018)), 2)

    def pack(
        sid: str,
        name: str,
        elec_kw: float,
        evap_w: float,
        blowdown_w: float,
        inlet_c: float,
        cop: float,
        effectiveness: float,
        maint: float,
        note: str,
    ) -> dict[str, Any]:
        makeup_lph = round(evap_w + blowdown_w, 1)
        total_kw = round(it_load_kw * 1.08 + elec_kw, 1)
        pue = round(total_kw / max(1.0, it_load_kw), 2)
        wue = round(makeup_lph / max(1.0, it_load_kw), 2)
        cost_hr = round(total_kw * electricity_tariff_usd + (makeup_lph / 1000.0) * water_tariff_usd_kl + maint, 2)
        water_ok = makeup_lph <= water_cap_lph
        thermal_ok = inlet_c <= 32.0
        return {
            "id": sid,
            "name": name,
            "coolingElecKw": elec_kw,
            "totalFacilityKw": total_kw,
            "pue": pue,
            "evaporationLph": evap_w,
            "blowdownLph": blowdown_w,
            "makeupWaterLph": makeup_lph,
            "waterLph": makeup_lph,  # backward-compatible alias
            "wue": wue,
            "cop": round(cop, 2),
            "coolingEffectiveness": effectiveness,
            "inletTempC": inlet_c,
            "costUsdPerHr": cost_hr,
            "waterConstraintMet": water_ok,
            "thermalConstraintMet": thermal_ok,
            "feasible": water_ok and thermal_ok,
            "engineeringNote": note,
        }

    strategies = []
    if include_air:
        strategies.append(
            pack(
                "air",
                "Air-Based Cooling",
                air_elec_kw,
                air_evap_lph,
                air_blowdown_lph,
                air_inlet_c,
                air_cop,
                air_eff,
                1.40,
                "Conventional CRAC/CRAH baseline; higher fan overhead under dense GPU loads.",
            )
        )
    strategies.extend(
        [
            pack(
                "evaporative",
                "Evaporative Cooling",
                evap_elec_kw,
                evap_lph,
                evap_blowdown_lph,
                evap_inlet_c,
                evap_cop,
                evap_eff,
                2.85,
                f"Low lift in warm-dry air; CoC={coc:.1f} blowdown adds {evap_blowdown_lph:.1f} L/hr.",
            ),
            pack(
                "dry",
                "Dry Cooling",
                dry_elec_kw,
                dry_evap_lph,
                dry_blowdown_lph,
                dry_inlet_c,
                dry_cop,
                dry_eff,
                1.95,
                "Lowest water draw; steeper compressor penalty above ~28 °C dry-bulb.",
            ),
            pack(
                "liquid",
                "Direct Liquid Cooling",
                liq_elec_kw,
                liq_evap_lph,
                liq_blowdown_lph,
                liq_inlet_c,
                liq_cop,
                liq_eff,
                4.10,
                f"NOT water-free: models {round(liq_trim_share*100)}% trim rejection + blowdown.",
            ),
        ]
    )

    crossover_curve = []
    for temp in (12, 18, 24, 30, 36, 42):
        wb_t = wet_bulb_c(float(temp), humidity_pct)
        c_air = max(1.8, min(5.4, 3.15 - max(-1.0, (temp - 22.0) * 0.055) + (max(0.0, 15.0 - temp) * 0.08)))
        c_evap = max(2.2, min(6.2, 4.75 - max(-0.8, (temp - 22.0) * 0.03) - max(0.0, (humidity_pct - 45.0) * 0.015)))
        c_dry = max(1.65, min(6.8, 3.35 - max(-1.6, (temp - 22.0) * 0.072) + (max(0.0, 16.0 - temp) * 0.14)))
        c_liq = max(2.8, min(6.8, 5.25 - max(-0.8, (temp - 22.0) * 0.026)))
        crossover_curve.append(
            {
                "ambientTempC": temp,
                "wetBulbC": round(wb_t, 1),
                "airKw": round((heat_kw / c_air) * 1.12, 1),
                "evapKw": round((heat_kw / c_evap) * 1.04, 1),
                "dryKw": round((heat_kw / c_dry) * 1.09, 1),
                "liquidKw": round((heat_kw / c_liq) * 1.04, 1),
            }
        )

    feasible = [s for s in strategies if s["feasible"]]
    best_by_energy = min(feasible, key=lambda s: s["coolingElecKw"]) if feasible else None
    best_by_water = min(feasible, key=lambda s: s["waterLph"]) if feasible else None

    if best_by_water and best_by_energy:
        explanation = (
            f"At {ambient_temp_c:.1f} °C dry-bulb ({wb_c:.1f} °C wet-bulb, {humidity_pct:.0f}% RH) "
            f"and cap {water_cap_lph:.0f} L/hr, {best_by_energy['name']} minimizes cooling electricity "
            f"({best_by_energy['coolingElecKw']} kW) while {best_by_water['name']} minimizes make-up water "
            f"({best_by_water['waterLph']} L/hr)."
        )
    else:
        explanation = (
            f"No cooling strategy simultaneously satisfies thermal (≤32 °C) and water ({water_cap_lph:.0f} L/hr) "
            "caps at this operating point; flexible workload deferral is recommended."
        )

    return {
        "modelType": "energy_water_psychrometric_coc",
        "dataSource": "synthetic_model",
        "inputs": {
            "itLoadKw": it_load_kw,
            "ambientTempC": ambient_temp_c,
            "humidityPct": humidity_pct,
            "wetBulbC": round(wb_c, 1),
            "waterCapLph": water_cap_lph,
            "cyclesOfConcentration": coc,
            "blowdownMultiplier": round(coc / (coc - 1.0), 2),
        },
        "strategies": strategies,
        "crossoverCurve": crossover_curve,
        "feasibleCount": len(feasible),
        "lowestEnergyFeasible": best_by_energy["id"] if best_by_energy else None,
        "lowestWaterFeasible": best_by_water["id"] if best_by_water else None,
        "recommendationExplanation": explanation,
        "assumptions": [
            "Make-up water = Evaporation + Blowdown, where Blowdown = Evaporation / (CoC - 1).",
            "Direct Liquid Cooling explicitly models non-zero trim tower evaporation & blowdown.",
            "Dry cooling saves water but does NOT always consume less total electricity.",
        ],
    }
