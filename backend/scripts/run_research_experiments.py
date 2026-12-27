"""
Reproducible P0–P4 research experiment harness.

Executes PRAVAHA's actual joint multi-objective optimisation engine against persisted
Google Borg 2011-2 trace jobs across three water-stress regimes (normal, moderate, severe)
and writes genuine computed results to docs/research/EXPERIMENTAL_RESULTS.md and JSON.
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = BACKEND_ROOT.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.db.models import FacilityRecord  # noqa: E402
from app.db.session import SessionLocal  # noqa: E402
from app.services.joint_optimiser import run_joint_ablation  # noqa: E402


def main() -> None:
    docs_dir = REPO_ROOT / "docs" / "research"
    docs_dir.mkdir(parents=True, exist_ok=True)

    db = SessionLocal()
    try:
        fac = db.get(FacilityRecord, "BLR-HYD-01")
        if fac is None:
            raise RuntimeError("BLR-HYD-01 facility not seeded. Start backend once or run seed.")

        regimes = [
            ("Normal Water Availability", "normal", 30.5, 54.0, 620.0),
            ("Moderate Water Stress", "moderate", 32.0, 50.0, 620.0),
            ("Severe Water Stress + Heat", "severe", 34.5, 48.0, 620.0),
        ]

        results = []
        md_lines = [
            "# PRAVAHA Experimental Results (Reproducible Simulation Output)",
            "",
            f"- **Generated (UTC)**: `{datetime.now(timezone.utc).isoformat()}`",
            "- **Facility Profile**: `BLR-HYD-01` (Conceptual 16-rack AI Research Campus, 480 kW IT rated)",
            "- **Workload Trace**: Google Borg 2011-2 (CC BY 4.0) — 4 SLA jobs (`class >= 2`) + 4 flexible jobs (`class <= 1`)",
            "- **Search Space**: 16 coupled configurations (`4 cooling × 2 scheduling × 2 consolidation`)",
            "- **Command to Reproduce**: `cd backend && python scripts/run_research_experiments.py`",
            "",
            "> **Integrity Notice**: Every figure below is computed directly by PRAVAHA's deterministic physics & optimisation engines over real Borg job classes. These are **modeled simulation projections**, NOT physical hardware or utility-meter measurements.",
            "",
        ]

        for title, stress, amb, rh, ci in regimes:
            res = run_joint_ablation(
                db=db,
                facility=fac,
                ambient_temp_c=amb,
                humidity_pct=rh,
                water_stress=stress,
                base_carbon_intensity=ci,
                use_borg_profile=True,
            )
            results.append({"regime": title, **res})
            md_lines.append(f"## {title} (`waterStress={stress}`, `cap={res['inputs']['waterCapLph']} L/hr`, `ambient={amb} °C`)")
            md_lines.append("")
            md_lines.append(f"- Feasible configurations: **{res['feasibleCount']} / {res['inputs']['totalCombinationsEvaluated']}**")
            md_lines.append(f"- Pareto-optimal frontier: `{', '.join(res['paretoFrontierIds']) or 'none'}`")
            md_lines.append("")
            md_lines.append("| Policy | Cooling + Schedule | Total kWh (Δ%) | Cooling kWh | Water L (Δ%) | Carbon kgCO₂e (Δ%) | Cost ($) | Avg PUE | SLA Viol. | Score | Pareto |")
            md_lines.append("|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|")
            for row in res["ablation"]:
                md_lines.append(
                    f"| **{row['policyCode']}** · {row['policyName']} | `{row['coolingStrategy']}` + `{row['schedulingPolicy']}` "
                    f"| {row['totalEnergyKwh']:.1f} ({row['energyDeltaPct']:+.2f}%) "
                    f"| {row['coolingEnergyKwh']:.1f} "
                    f"| {row['totalWaterL']:.1f} ({row['waterDeltaPct']:+.2f}%) "
                    f"| {row['totalCarbonKg']:.1f} ({row['carbonDeltaPct']:+.2f}%) "
                    f"| ${row['totalCostUsd']:.2f} "
                    f"| {row['avgPue']:.2f} "
                    f"| {row['slaViolations']} "
                    f"| {row['anchoredScore']:.1f} "
                    f"| {'Yes' if row['isParetoOptimal'] else 'No'} |"
                )
            md_lines.append("")

        out_json = docs_dir / "experiment_results.json"
        out_json.write_text(json.dumps(results, indent=2), encoding="utf-8")
        out_md = docs_dir / "EXPERIMENTAL_RESULTS.md"
        out_md.write_text("\n".join(md_lines), encoding="utf-8")
        print(f"Wrote {out_md} and {out_json}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
