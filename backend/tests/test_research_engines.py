from __future__ import annotations

import os
import sys
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

TEST_DB = BACKEND_ROOT / "test_research_pravaha.db"
if TEST_DB.exists():
    TEST_DB.unlink()
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"
os.environ["ALLOW_SQLITE_FALLBACK"] = "true"

from app.main import app  # noqa: E402
from app.services.carbon_engine import schedule_carbon_aware  # noqa: E402
from app.services.energy_engine import analyze_energy_consolidation  # noqa: E402
from app.services.water_engine import evaluate_three_way_cooling  # noqa: E402


def test_energy_consolidation_and_migration_overhead() -> None:
    res = analyze_energy_consolidation(
        cpu_util_pct=22.0,
        gpu_util_pct=25.0,
        active_non_migratable_gpu_nodes=3,
        active_non_migratable_cpu_nodes=2,
        workload_type="training-heavy",
        migration_energy_kwh_per_node=0.5,
    )
    assert res["safetyVerified"] is True
    for n in res["nodes"]:
        if n["nonMigratable"]:
            assert n["state"] == "active"
    assert res["consolidated"]["itPowerKw"] <= res["baseline"]["itPowerKw"]
    assert res["consolidated"]["migrationOverheadKwh"] == round(res["consolidated"]["standbyNodes"] * 0.5, 2)


def test_water_engine_mass_balance_four_strategies() -> None:
    hot = evaluate_three_way_cooling(
        it_load_kw=360,
        ambient_temp_c=38.0,
        humidity_pct=42.0,
        water_cap_lph=180.0,
        cycles_of_concentration=4.0,
        include_air=True,
    )
    assert len(hot["strategies"]) == 4
    by_id = {s["id"]: s for s in hot["strategies"]}
    for s in hot["strategies"]:
        assert abs(s["makeupWaterLph"] - (s["evaporationLph"] + s["blowdownLph"])) < 0.2
    assert by_id["liquid"]["waterLph"] > 0  # Liquid is NOT assumed water-free
    assert by_id["dry"]["coolingElecKw"] > by_id["evaporative"]["coolingElecKw"]
    assert by_id["evaporative"]["feasible"] is False
    assert len(hot["crossoverCurve"]) == 6


def test_carbon_engine_no_double_counting_and_sla_lock() -> None:
    jobs = [
        {"id": "U1", "name": "Urgent SLA", "type": "deadline-sensitive", "powerKw": 60, "durationHrs": 3, "baselineStartHr": 18, "earliestStartHr": 18, "deadlineHr": 21},
        {"id": "F1", "name": "Flex Batch", "type": "flexible", "powerKw": 55, "durationHrs": 3, "baselineStartHr": 18, "earliestStartHr": 0, "deadlineHr": 24},
    ]
    res = schedule_carbon_aware(jobs=jobs, base_carbon_intensity=620, solar_peak_pct=50, wind_base_pct=20)
    assert res["allDeadlinesMet"] is True
    assert res["accounting"]["noDoubleCountingVerified"] is True
    u1 = next(j for j in res["jobs"] if j["id"] == "U1")
    f1 = next(j for j in res["jobs"] if j["id"] == "F1")
    assert u1["shiftedByHrs"] == 0
    assert f1["proposedCarbonKg"] <= f1["baselineCarbonKg"]


def test_research_api_ablation_and_reproducibility() -> None:
    with TestClient(app) as client:
        st = client.get("/api/research/status")
        assert st.status_code == 200
        assert st.json()["nonDestructive"] is True

        payload = {"facilityId": "BLR-HYD-01", "waterStress": "severe", "useBorgProfile": True}
        ab1 = client.post("/api/research/ablation", json=payload)
        ab2 = client.post("/api/research/ablation", json=payload)
        assert ab1.status_code == 200
        b1, b2 = ab1.json(), ab2.json()
        assert b1["inputs"]["totalCombinationsEvaluated"] == 16
        assert [x["policyCode"] for x in b1["ablation"]] == ["P0", "P1", "P2", "P3", "P4"]
        assert b1["dataSource"] == "google_borg_2011_2"
        assert len(b1["paretoFrontierIds"]) >= 1
        # Exact reproducibility check
        assert b1["ablation"] == b2["ablation"]
        assert b1["paretoFrontierIds"] == b2["paretoFrontierIds"]
