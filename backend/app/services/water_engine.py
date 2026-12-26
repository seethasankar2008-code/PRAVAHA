"""
Independent Water Intelligence Engine (additive module — does not alter physics.py).

Focuses on the explicit energy-water-thermal trade-off comparing:
  A. Evaporative Cooling (open tower, high evaporation + blowdown from cycles of concentration)
  B. Dry Cooling (air-cooled chiller loop, minimal water, steeper ambient compressor penalty)
  C. Direct-to-Chip Liquid Cooling (warm-water CDU + trim tower — explicitly NON-ZERO water!)

Models:
- Stull (2011) wet-bulb temperature
- Evaporation + blowdown water formula: W_total = W_evap * (CoC / (CoC - 1))
- Ambient temperature crossover sweep showing where Dry vs Liquid vs Evaporative dominate
"""

from __future__ import annotations

import math
from typing import Any

# Latent heat of vaporization of water ~ 2,260 kJ/kg (0.6278 kWh/L)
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
) -> dict[str, Any]:
    """Evaluates Evaporative, Dry, and Direct Liquid cooling with explicit blowdown & crossover logic."""
    coc = max(2.0, min(8.0, float(cycles_of_concentration)))
    blowdown_factor = coc / (coc - 1.0)
    wb_c = wet_bulb_c(ambient_temp_c, humidity_pct)
    heat_kw = it_load_kw * 1.03

    # A. Evaporative Cooling (high latent fraction ~0.78 when RH is low/moderate)
    evap_latent_share = max(0.48, min(0.88, 0.85 - max(0.0, humidity_pct - 25.0) * 0.0055))
    evap_cop = max(2.2, min(6.2, 4.75 - max(-0.8, (ambient_temp_c - 22.0) * 0.03) - max(0.0, (humidity_pct - 45.0) * 0.015)))
    evap_elec_kw = round((heat_kw / evap_cop) * 1.04, 1)
    evap_water_evap_lph = heat_kw * evap_latent_share * EVAP_L_PER_KWH_LATENT * 0.62
    evap_water_lph = round(evap_water_evap_lph * blowdown_factor, 1)
    evap_inlet_c = round(19.6 + 1.5 + max(0.0, wb_c - 20.5) * 0.42, 1)

    # B. Dry Cooling (minimal closed-loop flush only; strong dry-bulb lift penalty)
    dry_cop = max(1.65, min(6.8, 3.35 - max(-1.6, (ambient_temp_c - 22.0) * 0.072)))
    if ambient_temp_c < 16.0:
        dry_cop = min(7.0, dry_cop + (16.0 - ambient_temp_c) * 0.14)
    dry_elec_kw = round((heat_kw / dry_cop) * 1.09, 1)
    # Near-zero makeup, NEVER claimed strictly zero due to maintenance flushing & seal losses
    dry_water_lph = round(heat_kw * 0.045, 1)
    dry_inlet_c = round(21.2 + 1.8 + max(0.0, ambient_temp_c - 26.0) * 0.46, 1)

    # C. Direct-to-Chip Liquid Cooling (warm-water loop + ~18% residual air/trim cooling!)
    # Explicitly models NON-ZERO indirect/trim water consumption (NOT assumed water-free!)
    liq_cop = max(2.8, min(6.8, 5.25 - max(-0.8, (ambient_temp_c - 22.0) * 0.026)))
    liq_elec_kw = round((heat_kw / liq_cop) * 1.04, 1)
    liq_trim_fraction = max(0.12, min(0.32, 0.15 + max(0.0, (ambient_temp_c - 24.0) * 0.008)))
    liq_water_lph = round(heat_kw * liq_trim_fraction * EVAP_L_PER_KWH_LATENT * 0.55 * blowdown_factor, 1)
    liq_inlet_c = round(19.6 + 0.7 + max(0.0, ambient_temp_c - 31.0) * 0.14, 1)

    def pack(
        sid: str, name: str, elec_kw: float, water_lph: float, inlet_c: float, cop: float, maint: float, note: str
    ) -> dict[str, Any]:
        total_kw = round(it_load_kw * 1.08 + elec_kw, 1)
        pue = round(total_kw / max(1.0, it_load_kw), 2)
        wue = round(water_lph / max(1.0, it_load_kw), 2)
        cost_hr = round(total_kw * electricity_tariff_usd + (water_lph / 1000.0) * water_tariff_usd_kl + maint, 2)
        water_ok = water_lph <= water_cap_lph
        thermal_ok = inlet_c <= 32.0
        return {
            "id": sid,
            "name": name,
            "coolingElecKw": elec_kw,
            "totalFacilityKw": total_kw,
            "pue": pue,
            "waterLph": water_lph,
            "wue": wue,
            "cop": round(cop, 2),
            "inletTempC": inlet_c,
            "costUsdPerHr": cost_hr,
            "waterConstraintMet": water_ok,
            "thermalConstraintMet": thermal_ok,
            "feasible": water_ok and thermal_ok,
            "engineeringNote": note,
        }

    strategies = [
        pack(
            "evaporative",
            "Evaporative Cooling",
            evap_elec_kw,
            evap_water_lph,
            evap_inlet_c,
            evap_cop,
            2.85,
            f"Includes evaporation + blowdown at CoC={coc:.1f} (factor {blowdown_factor:.2f}×).",
        ),
        pack(
            "dry",
            "Dry Cooling",
            dry_elec_kw,
            dry_water_lph,
            dry_inlet_c,
            dry_cop,
            1.95,
            "Low water draw; higher compressor electricity penalty above ~28 °C dry-bulb.",
        ),
        pack(
            "liquid",
            "Direct Liquid Cooling",
            liq_elec_kw,
            liq_water_lph,
            liq_inlet_c,
            liq_cop,
            4.10,
            f"NOT water-free: models {round(liq_trim_fraction*100)}% residual/trim rejection & blowdown.",
        ),
    ]

    # Ambient crossover sweep (12 °C to 42 °C in 6 °C steps) at fixed humidity & load
    crossover_curve = []
    for temp in (12, 18, 24, 30, 36, 42):
        wb_t = wet_bulb_c(float(temp), humidity_pct)
        c_evap = max(2.2, min(6.2, 4.75 - max(-0.8, (temp - 22.0) * 0.03) - max(0.0, (humidity_pct - 45.0) * 0.015)))
        c_dry = max(1.65, min(6.8, 3.35 - max(-1.6, (temp - 22.0) * 0.072) + (max(0.0, 16.0 - temp) * 0.14)))
        c_liq = max(2.8, min(6.8, 5.25 - max(-0.8, (temp - 22.0) * 0.026)))
        crossover_curve.append(
            {
                "ambientTempC": temp,
                "wetBulbC": round(wb_t, 1),
                "evapKw": round((heat_kw / c_evap) * 1.04, 1),
                "dryKw": round((heat_kw / c_dry) * 1.09, 1),
                "liquidKw": round((heat_kw / c_liq) * 1.04, 1),
            }
        )

    feasible = [s for s in strategies if s["feasible"]]
    best_by_energy = min(feasible, key=lambda s: s["coolingElecKw"]) if feasible else None
    best_by_water = min(feasible, key=lambda s: s["waterLph"]) if feasible else None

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
            "blowdownMultiplier": round(blowdown_factor, 2),
        },
        "strategies": strategies,
        "crossoverCurve": crossover_curve,
        "feasibleCount": len(feasible),
        "lowestEnergyFeasible": best_by_energy["id"] if best_by_energy else None,
        "lowestWaterFeasible": best_by_water["id"] if best_by_water else None,
        "assumptions": [
            "Liquid cooling explicitly includes non-zero residual air/trim cooling & blowdown makeup.",
            "Dry cooling saves water but does NOT always consume less electricity (exceeds Evaporative in hot ambient).",
            "Blowdown ratio modeled via CoC / (CoC - 1) assuming steady-state tower chemistry.",
        ],
    }
