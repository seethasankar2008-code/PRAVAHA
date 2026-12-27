# PRAVAHA Limitations & Validity Threats

1. **No Physical Hardware Validation Yet**: All thermal, electrical, water, and carbon figures are deterministic simulation outputs. Real ESP32/sensor bench-top validation is planned in Phase 2.
2. **Legacy 2011 CPU-Centric Trace**: Google Borg `clusterdata-2011-2` reflects 2011 CPU-heavy tasks rather than modern GPU AI training clusters (H100/B200 burst profiles). Relative normalized CPU weights are mapped to modeled rack kW strictly for scheduling structure.
3. **Shard-0 Subset Scope**: Preprocessed trace files capture the leading 2,000 `task_usage` and 1,500 `job_events` records from shard 0 rather than the full 29-day cluster trace.
4. **Steady-State Hourly Thermal Model**: Does not capture sub-minute thermal RC inertia, airflow recirculation CFD, or transient chiller ramp rates.
5. **Synthetic Weather & Grid Carbon Curves**: Diurnal ambient, humidity, solar/wind renewable share, and carbon intensity are parameterized scenario inputs until live utility/weather API feeds are integrated.
6. **Discrete Strategy Assumption**: Real data centres cannot switch instantly between Air, Evaporative, Liquid, and Dry cooling infrastructure; these strategies represent conceptual design alternatives or staged hybrid retrofit comparisons.
7. **Heuristic Greedy Scheduler**: Uses earliest-deadline-first discrete hourly shifting rather than a global MILP / CP-SAT solver; may be suboptimal on tightly coupled multi-day queues.
8. **No Novelty Claim Without Empirical Benchmark**: Energy consolidation, water-aware cooling, and carbon-aware scheduling are established research areas. PRAVAHA's contribution is an integrated, transparent, safety-constrained, multi-objective decision framework with honest provenance separation.
