# PRAVAHA Experimental Results (Reproducible Simulation Output)

- **Generated (UTC)**: `2026-12-26T19:36:29.518601+00:00`
- **Facility Profile**: `BLR-HYD-01` (Conceptual 16-rack AI Research Campus, 480 kW IT rated)
- **Workload Trace**: Google Borg 2011-2 (CC BY 4.0) — 4 SLA jobs (`class >= 2`) + 4 flexible jobs (`class <= 1`)
- **Search Space**: 16 coupled configurations (`4 cooling × 2 scheduling × 2 consolidation`)
- **Command to Reproduce**: `cd backend && python scripts/run_research_experiments.py`

> **Integrity Notice**: Every figure below is computed directly by PRAVAHA's deterministic physics & optimisation engines over real Borg job classes. These are **modeled simulation projections**, NOT physical hardware or utility-meter measurements.

## Normal Water Availability (`waterStress=normal`, `cap=1100.0 L/hr`, `ambient=30.5 °C`)

- Feasible configurations: **16 / 16**
- Pareto-optimal frontier: `dry__unshifted__consolidated, liquid__unshifted__consolidated, dry__shifted__consolidated, liquid__shifted__consolidated`

| Policy | Cooling + Schedule | Total kWh (Δ%) | Cooling kWh | Water L (Δ%) | Carbon kgCO₂e (Δ%) | Cost ($) | Avg PUE | SLA Viol. | Score | Pareto |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **P0** · Baseline (Evap + Unshifted) | `evaporative` + `unshifted_spread` | 5168.0 (+0.00%) | 961.2 | 3641.1 (+0.00%) | 1544.0 (+0.00%) | $669.47 | 1.33 | 0 | 86.2 | No |
| **P1** · Energy-Aware (Min kWh) | `liquid` + `unshifted_consolidated` | 4434.5 (-14.19%) | 732.7 | 850.6 (-76.64%) | 1325.2 (-14.17%) | $609.95 | 1.29 | 0 | 93.9 | Yes |
| **P2** · Water-Aware (Min L) | `dry` + `unshifted_consolidated` | 5136.0 (-0.62%) | 1434.2 | 159.3 (-95.62%) | 1530.2 (-0.89%) | $637.74 | 1.50 | 0 | 91.5 | Yes |
| **P3** · Carbon-Aware (Min kgCO₂e) | `liquid` + `shifted_consolidated` | 4434.7 (-14.19%) | 732.9 | 852.0 (-76.60%) | 1316.5 (-14.73%) | $609.97 | 1.29 | 0 | 94.0 | Yes |
| **P4** · Joint PRAVAHA (Multi-Obj) | `liquid` + `shifted_consolidated` | 4434.7 (-14.19%) | 732.9 | 852.0 (-76.60%) | 1316.5 (-14.73%) | $609.97 | 1.29 | 0 | 94.0 | Yes |

## Moderate Water Stress (`waterStress=moderate`, `cap=520.0 L/hr`, `ambient=32.0 °C`)

- Feasible configurations: **16 / 16**
- Pareto-optimal frontier: `dry__unshifted__consolidated, liquid__unshifted__consolidated, dry__shifted__consolidated, liquid__shifted__consolidated`

| Policy | Cooling + Schedule | Total kWh (Δ%) | Cooling kWh | Water L (Δ%) | Carbon kgCO₂e (Δ%) | Cost ($) | Avg PUE | SLA Viol. | Score | Pareto |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **P0** · Baseline (Evap + Unshifted) | `evaporative` + `unshifted_spread` | 5164.6 (+0.00%) | 957.8 | 3757.0 (+0.00%) | 1543.0 (+0.00%) | $669.27 | 1.33 | 0 | 86.1 | No |
| **P1** · Energy-Aware (Min kWh) | `liquid` + `unshifted_consolidated` | 4439.8 (-14.03%) | 738.0 | 900.1 (-76.04%) | 1326.7 (-14.02%) | $610.64 | 1.30 | 0 | 93.8 | Yes |
| **P2** · Water-Aware (Min L) | `dry` + `unshifted_consolidated` | 5196.5 (+0.62%) | 1494.7 | 159.3 (-95.76%) | 1547.9 (+0.32%) | $644.68 | 1.52 | 0 | 91.1 | Yes |
| **P3** · Carbon-Aware (Min kgCO₂e) | `liquid` + `shifted_consolidated` | 4439.9 (-14.03%) | 738.1 | 901.7 (-76.00%) | 1318.0 (-14.58%) | $610.65 | 1.30 | 0 | 93.8 | Yes |
| **P4** · Joint PRAVAHA (Multi-Obj) | `liquid` + `unshifted_consolidated` | 4439.8 (-14.03%) | 738.0 | 900.1 (-76.04%) | 1326.7 (-14.02%) | $610.64 | 1.30 | 0 | 93.8 | Yes |

## Severe Water Stress + Heat (`waterStress=severe`, `cap=160.0 L/hr`, `ambient=34.5 °C`)

- Feasible configurations: **12 / 16**
- Pareto-optimal frontier: `dry__unshifted__consolidated, liquid__unshifted__consolidated, dry__shifted__consolidated, liquid__shifted__consolidated`

| Policy | Cooling + Schedule | Total kWh (Δ%) | Cooling kWh | Water L (Δ%) | Carbon kgCO₂e (Δ%) | Cost ($) | Avg PUE | SLA Viol. | Score | Pareto |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **P0** · Baseline (Evap + Unshifted) | `evaporative` + `unshifted_spread` | 5174.4 (+0.00%) | 967.6 | 3816.2 (+0.00%) | 1545.9 (+0.00%) | $670.52 | 1.33 | 0 | 85.9 | No |
| **P1** · Energy-Aware (Min kWh) | `liquid` + `unshifted_consolidated` | 4449.7 (-14.01%) | 747.9 | 982.9 (-74.24%) | 1329.6 (-13.99%) | $611.93 | 1.30 | 0 | 93.6 | Yes |
| **P2** · Water-Aware (Min L) | `dry` + `unshifted_consolidated` | 5309.8 (+2.62%) | 1608.0 | 159.3 (-95.83%) | 1580.9 (+2.26%) | $657.71 | 1.55 | 0 | 90.5 | Yes |
| **P3** · Carbon-Aware (Min kgCO₂e) | `liquid` + `shifted_consolidated` | 4449.9 (-14.00%) | 748.1 | 984.3 (-74.21%) | 1320.9 (-14.55%) | $611.96 | 1.30 | 0 | 93.7 | Yes |
| **P4** · Joint PRAVAHA (Multi-Obj) | `liquid` + `shifted_consolidated` | 4449.9 (-14.00%) | 748.1 | 984.3 (-74.21%) | 1320.9 (-14.55%) | $611.96 | 1.30 | 0 | 93.7 | Yes |
