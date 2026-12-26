# PRAVAHA

**Resource-Aware Intelligence and Multi-Objective Optimisation for Sustainable AI Data Centres**

*Intelligence That Balances Every Resource.*

---

## Overview

PRAVAHA is an interactive, working prototype for sustainable AI data-centre decision support. Rather than optimising cooling electricity alone, it transparently evaluates how **computing workloads, cooling strategies, electrical energy, water consumption, grid carbon intensity, thermal safety, and operational costs** interact under changing environmental and water-stress conditions.

> **Data Integrity Notice:** This prototype runs entirely on a local, deterministic physics and rule-based optimisation engine. All sensor readings, telemetry trends, PUE/WUE figures, emissions, and costs are **synthetic simulated values**. No physical ESP32 hardware, live DCIM feeds, or trained ML/deep-learning models are claimed.

## Key Capabilities

1. **Command Centre** — 9 core operational KPIs (IT Energy, Cooling Energy, PUE, WUE, Inlet Temp, Humidity, Water Demand, Carbon Intensity, Workload Utilisation) with formula tooltips, live simulated trends, power breakdown, and alerts.
2. **Infrastructure Digital Twin** — Interactive 2D data-hall layout with Hot/Cold aisle containment, thermal/power/sensor overlay toggles, and click-to-inspect rack telemetry (`VIRTUAL 2D ENGINEERING TWIN`).
3. **Virtual Sensor Intelligence** — 12 simulated IoT nodes with Start/Pause/Reset controls, live workload/weather disturbance injection, category filters, and per-node history charts (`SIMULATED IoT DATA`).
4. **Resource Intelligence Engine** — Multi-objective weighted decision engine (Energy, Water, Carbon, Performance, Cost) with configurable priorities, preset profiles, stacked score decomposition, safety constraint validation, and explainable trade-offs.
5. **Water-Aware Cooling Strategies** — Compares 5 conceptual cooling architectures (Air, Evaporative, Direct-to-Chip Liquid, Dry, Hybrid Adiabatic + Liquid) across Normal, Moderate, and Severe water-stress regimes.
6. **Workload-Aware Orchestration** — 24-hour scheduling simulation distinguishing deadline-sensitive (SLA-locked) vs flexible workloads, shifting flexible compute toward lower-carbon and cooler ambient hours while preserving deadlines.
7. **Scenario Laboratory** — Interactive what-if simulator with 8 parameter controls, live baseline-vs-optimised comparison, and multi-scenario snapshot table.
8. **Sustainability Analytics** — Energy, Water, Carbon, and Performance pillars with explicit metric formulas.
9. **Decision History** — Filterable audit log of simulated decisions with CSV and JSON export.
10. **Reports & Presentation Mode** — Print-ready executive report with Wikimedia Commons attribution and a reproducible 10-step Presentation Mode walkthrough.

## Tech Stack

- React 19 + TypeScript + Vite
- Tailwind CSS v4
- Recharts
- Lucide React
- Locally bundled Wikimedia Commons reference photography (`public/assets/`, attributed in `src/data/assetCredits.ts`)

## Getting Started

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Photography Attribution

All equipment and facility photographs in `public/assets/` are verified Wikimedia Commons images stored locally for reliable offline/presentation loading. Full creator, license, and source URL credits are listed in [`src/data/assetCredits.ts`](src/data/assetCredits.ts) and inside the **Reports** view.
