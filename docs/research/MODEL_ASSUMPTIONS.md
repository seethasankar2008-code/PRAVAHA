# PRAVAHA Model Assumptions

Every numeric projection produced by PRAVAHA depends on the following explicit, configurable assumptions:

1. **Conceptual Facility Scale (`BLR-HYD-01`)**:
   - 16 rack pods, 480 kW rated IT capacity, 540 kWth rated heat-rejection plant, 8% UPS/PDU/lighting overhead.
   - Water allocation caps: `1,100 L/hr` (normal), `520 L/hr` (moderate), `160 L/hr` (severe).
   - Tariffs: `$0.115/kWh` electricity, `$1.85/kL` water.
2. **Node Power Parameters**:
   - GPU pod default: `P_idle = 12.0 kW`, `P_peak = 44.0 kW` (`38.0 kW` inference), `α = 1.18` (`mixed-ai`).
   - CPU pod default: `P_idle = 5.5 kW`, `P_peak = 22.0 kW` (`18.0 kW` storage), `α = 1.10`.
   - Standby BMC draw: `8%` of `P_idle`.
   - Migration overhead: `0.45 kWh` per transitioned standby node.
3. **Cooling Physics Parameters**:
   - Latent heat of vaporization: `2,260 kJ/kg` (`≈ 1.59 L/kWh_th`).
   - Default Cycles of Concentration (`CoC`): `4.0` (`blowdown = evaporation / 3.0`, multiplier `1.333×`).
   - Direct-to-chip liquid cooling retains `12–32%` residual air/trim cooling rejection (ambient-dependent), so makeup water is explicitly **non-zero**.
   - Thermal envelope: `18–27 °C` recommended, `≤ 32.0 °C` hard operating ceiling.
4. **Carbon & Renewable Profiles**:
   - Diurnal solar bell centered at ~12:30 (`solar_peak_pct` default `48%`) + wind floor (`18%` daytime, `+8%` night).
   - Marginal grid intensity varies with evening fossil peak (`17:00–21:00`, `1.18×`).
5. **Scheduling Horizon**:
   - Discrete 24-hour horizon (`1-hour` slots), non-preemptive integer execution windows.
   - Google Borg `scheduling_class >= 2` jobs are treated as SLA-locked; `<= 1` jobs as flexible batch candidates.
