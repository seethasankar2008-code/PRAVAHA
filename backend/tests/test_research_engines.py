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


def test_energy_consolidation_never_shuts_down_non_migratable() -> None:
    res = analyze_energy_consolidation(
        cpu_util_pct=22.0,
        gpu_util_pct=25.0,
        active_non_migratable_gpu_nodes=3,
        active_non_migratable_cpu_nodes=2,
    )
    assert res["safetyVerified"] is True
    for n in res["nodes"]:
        if n["nonMigratable"]:
            assert n["state"] == "active"
    assert res["consolidated"]["itPowerKw"] <= res["baseline"]["itPowerKw"]


def test_water_engine_liquid_not_water_free_and_dry_crossover() -> None:
    hot = evaluate_three_way_cooling(
        it_load_kw=360,
        ambient_temp_c=38.0,
        humidity_pct=42.0,
        water_cap_lph=180.0,
        cycles_of_concentration=4.0,
    )
    by_id = {s["id"]: s for s in hot["strategies"]}
    assert by_id["liquid"]["waterLph"] > 0  # NEVER assumed water-free
    assert by_id["dry"]["coolingElecKw"] > by_id["evaporative"]["coolingElecKw"]  # Dry uses more elec in heat
    assert by_id["evaporative"]["feasible"] is False  # Blocked by 180 L/hr cap
    assert len(hot["crossoverCurve"]) == 6


def test_carbon_engine_preserves_urgent_sla_deadlines() -> None:
    jobs = [
        {"id": "U1", "name": "Urgent SLA", "type": "deadline-sensitive", "powerKw": 60, "durationHrs": 3, "baselineStartHr": 18, "earliestStartHr": 18, "deadlineHr": 21},
        {"id": "F1", "name": "Flex Batch", "type": "flexible", "powerKw": 55, "durationHrs": 3, "baselineStartHr": 18, "earliestStartHr": 0, "deadlineHr": 24},
    ]
    res = schedule_carbon_aware(jobs=jobs, base_carbon_intensity=620, solar_peak_pct=50, wind_base_pct=20)
    assert res["allDeadlinesMet"] is True
    u1 = next(j for j in res["jobs"] if j["id"] == "U1")
    f1 = next(j for j in res["jobs"] if j["id"] == "F1")
    assert u1["shiftedByHrs"] == 0
    assert f1["proposedCarbonKg"] <= f1["baselineCarbonKg"]


def test_research_api_endpoints_and_ablation() -> None:
    with TestClient(app) as client:
        st = client.get("/api/research/status")
        assert st.status_code == 200
        assert st.json()["nonDestructive"] is True

        en = client.post("/api/research/energy", json={"cpuUtilPct": 35, "gpuUtilPct": 40})
        assert en.status_code == 200
        assert en.json()["safetyVerified"] is True

        wt = client.post("/api/research/water", json={"facilityId": "BLR-HYD-01", "itLoadKw": 340, "waterStress": "severe"})
        assert wt.status_code == 200
        assert len(wt.json()["strategies"]) == 3

        cb = client.post("/api/research/carbon", json={"facilityId": "BLR-HYD-01", "useBorgProfile": True})
        assert cb.status_code == 200
        assert cb.json()["allDeadlinesMet"] is True

        ab = client.post("/api/research/ablation", json={"facilityId": "BLR-HYD-01", "waterStress": "severe", "useBorgProfile": True})
        assert ab.status_code == 200
        body = ab.json()
        assert len(body["ablation"]) == 5
        assert body["dataSource"] == "google_borg_2011_2"
        assert len(body["paretoFrontierIds"]) >= 1
