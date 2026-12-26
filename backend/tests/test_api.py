from __future__ import annotations

import os
import sys
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

# Use isolated temp SQLite test DB
TEST_DB = BACKEND_ROOT / "test_pravaha.db"
if TEST_DB.exists():
    TEST_DB.unlink()
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"
os.environ["ALLOW_SQLITE_FALLBACK"] = "true"

from app.main import app  # noqa: E402


def test_health_and_borg_seed() -> None:
    with TestClient(app) as client:
        resp = client.get("/api/health")
        assert resp.status_code == 200
        body = resp.json()
        assert body["status"] == "ok"
        assert body["facilitiesCount"] == 3
        assert body["telemetryCount"] >= 54
        assert body["borgUsageRows"] == 2000
        assert body["borgJobEventRows"] == 1500
        assert body["databaseDialect"] == "sqlite"


def test_metrics_and_optimisation_endpoints() -> None:
    with TestClient(app) as client:
        hist = client.get("/api/metrics/history?facilityId=BLR-HYD-01&limit=10")
        assert hist.status_code == 200
        data = hist.json()
        assert data["dataSource"] == "synthetic_model"
        assert len(data["points"]) == 10

        opt = client.post(
            "/api/optimise",
            json={
                "facilityId": "BLR-HYD-01",
                "conditions": {
                    "cpuUtilPct": 76,
                    "gpuUtilPct": 92,
                    "ambientTempC": 35.0,
                    "humidityPct": 52,
                    "waterStress": "severe",
                    "carbonIntensity": 620,
                    "coolingCapacityPct": 95,
                    "deadlineTightness": 30,
                },
                "weights": {"energy": 20, "water": 35, "carbon": 20, "performance": 15, "cost": 10},
                "baselineStrategyId": "evaporative",
            },
        )
        assert opt.status_code == 200
        res = opt.json()
        evap = next(r for r in res["ranked"] if r["evaluation"]["id"] == "evaporative")
        assert evap["evaluation"]["feasible"] is False
        assert res["recommendedStrategyId"] != "evaporative"


def test_persistence_across_requests_and_validation() -> None:
    with TestClient(app) as client:
        # Invalid GPU utilization (>100) rejected by Pydantic
        bad = client.post(
            "/api/metrics/evaluate",
            json={
                "facilityId": "BLR-HYD-01",
                "conditions": {"gpuUtilPct": 150},
            },
        )
        assert bad.status_code == 422

        # Sensor HTTP ingestion persists
        ing = client.post(
            "/api/sensors/ingest",
            json={
                "facilityId": "BLR-HYD-01",
                "sensorId": "TEST-T01",
                "category": "Temperature",
                "location": "Lab Rack 1",
                "value": 24.3,
                "unit": "°C",
                "dataSource": "http_ingest",
            },
        )
        assert ing.status_code == 201
        samples = client.get("/api/sensors/samples?facilityId=BLR-HYD-01").json()
        assert any(s["sensorId"] == "TEST-T01" for s in samples["samples"])

        # Scenario create -> list -> delete
        sc = client.post(
            "/api/scenarios",
            json={
                "name": "Pytest Drought Check",
                "facilityId": "BLR-HYD-01",
                "conditions": {"waterStress": "severe", "gpuUtilPct": 85},
                "baselineStrategyId": "evaporative",
            },
        )
        assert sc.status_code == 201
        sid = sc.json()["id"]
        assert any(x["id"] == sid for x in client.get("/api/scenarios").json())
        assert client.delete(f"/api/scenarios/{sid}").status_code == 200

        # Decision persist
        dec = client.post(
            "/api/decisions",
            json={
                "facilityId": "BLR-HYD-01",
                "conditions": {"waterStress": "moderate", "gpuUtilPct": 70},
                "origin": "manual",
            },
        )
        assert dec.status_code == 201
        did = dec.json()["id"]
        assert any(x["id"] == did for x in client.get("/api/decisions").json())


def test_borg_trace_summary_and_scheduling() -> None:
    with TestClient(app) as client:
        summary = client.get("/api/workloads/traces/summary").json()
        assert summary["hasDataset"] is True
        assert summary["license"] == "CC BY 4.0"
        assert summary["counts"]["taskUsageRows"] == 2000
        assert summary["counts"]["jobEventRows"] == 1500
        assert len(summary["topJobs"]) == 8

        sched_borg = client.post(
            "/api/workloads/schedule",
            json={
                "facilityId": "BLR-HYD-01",
                "conditions": {"waterStress": "severe", "ambientTempC": 33.0, "carbonIntensity": 600},
                "strategyId": "liquid",
                "useBorgProfile": True,
            },
        )
        assert sched_borg.status_code == 200
        sbody = sched_borg.json()
        assert sbody["profileSource"] == "google_borg_2011_2"
        assert sbody["allDeadlinesMet"] is True
        assert len(sbody["jobs"]) == 8
