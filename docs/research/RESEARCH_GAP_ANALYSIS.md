# PRAVAHA Research Gap Analysis

Audit conducted against commit `c8d04d4` (non-destructive upgrade preserving all existing dashboards, APIs, database tables, and 2D/3D digital twins).

| Requirement Area | Classification | Existing Evidence / Location | Gap Addressed / Remaining |
|---|---|---|---|
| 10 Operational Dashboards + 2D/3D Twin | **Fully implemented** | `src/pages/*`, `src/components/judges/*` | Preserved unchanged; 3D twin clearly marked illustrative |
| Server-level nonlinear power model (`P_idle + (P_peak - P_idle) * u^α`) | **Fully implemented** | `backend/app/services/energy_engine.py` | Configurable idle/peak/α + migration overhead added |
| SLA-safe workload consolidation & standby candidates | **Fully implemented** | `energy_engine.py`, `test_research_engines.py` | Non-migratable nodes strictly pinned active |
| Psychrometric 4-strategy cooling & CoC blowdown mass balance | **Fully implemented** | `backend/app/services/water_engine.py` | Air, Evaporative, Direct Liquid (non-zero water!), Dry |
| Double-counting-free renewable + grid carbon accounting | **Fully implemented** | `backend/app/services/carbon_engine.py` | `Grid kWh = Total kWh - Renewable kWh` verified by unit test |
| Joint `(cooling × scheduling × consolidation)` Pareto optimisation | **Fully implemented** | `backend/app/services/joint_optimiser.py` | 16 combinations, reference-anchored score, strict Pareto dominance |
| Reproducible P0–P4 ablation framework & export | **Fully implemented** | `scripts/run_research_experiments.py`, `ResearchBenchmarkPanel.tsx` | Live outputs + JSON/CSV export + `EXPERIMENTAL_RESULTS.md` |
| Historical workload dataset provenance | **Partially implemented** | `backend/data/processed/*` (`clusterdata-2011-2`, 3,500 rows) | Shard-0 slice only; CPU-era 2011 trace (no GPU power telemetry) |
| Live external weather / grid carbon APIs | **Not implemented** | Diurnal curves synthetic | Planned for Phase 2 cloud deployment |
| Dynamic transient thermal RC / CFD modelling | **Not implemented** | Steady-state hourly thermal model | Planned research extension |
| Physical hardware sensor validation | **Requires real-world validation** | `POST /api/sensors/ingest` ready & tested | ESP32 + SHT31 / DS18B20 / flow rig in preparation |
| Statistical ML forecasting / MILP global solver | **Not implemented** | Deterministic greedy + exhaustive 16-config grid | Planned after real sensor data accumulation |

## Identified Limitations & Potential Regressions Avoided
- **No duplicated replacement**: Existing `physics.py`, `optimisation.py`, and `scheduler.py` remain untouched for 100% API backward compatibility.
- **No rank reversal**: New `joint_optimiser.py` uses fixed `ANCHORS` instead of candidate-set min-max scaling.
- **No double-counting**: `carbon_engine.py` enforces `grid_kwh + renewable_kwh == total_kwh`.
- **No water-free myth**: Direct-to-chip liquid cooling explicitly models trim-tower evaporation and blowdown.
