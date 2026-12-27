# PRAVAHA Data Provenance

| Data Stream | Origin | License | Units / Format | Classification |
|---|---|---|---|---|
| `borg_task_usage_sample.csv` (2,000 rows) | `storage.googleapis.com/clusterdata-2011-2/task_usage/part-00000-of-00500.csv.gz` | CC BY 4.0 | Timestamps in `µs`; CPU/mem normalized `[0, 1+]` | **Real historical dataset** |
| `borg_job_events_sample.csv` (1,500 rows) | `storage.googleapis.com/clusterdata-2011-2/job_events/part-00000-of-00500.csv.gz` | CC BY 4.0 | Timestamps in `µs`; `scheduling_class` `0–3` | **Real historical dataset** |
| Facility power, PUE, WUE, COP, emissions, costs | `physics.py`, `energy_engine.py`, `water_engine.py`, `carbon_engine.py` | Project code | kW, kWh, L/hr, °C, kgCO₂e, USD | **Modeled / calculated output** |
| Virtual IoT nodes & 16-rack thermal overlays | `sensorEngine.ts` | Project code | °C, %, kW, L/hr | **Simulated telemetry** |
| Facility & equipment photography (10 files) | Wikimedia Commons (`src/data/assetCredits.ts`) | CC0 / CC BY / CC BY-SA | Local JPEG assets | **Verified reference photography** |
| Physical sensor measurements | `POST /api/sensors/ingest` (`sensor_samples` table) | — | HTTP JSON ingest | **Not yet collected (hardware planned)** |

Integrity hashes (SHA-256) for preprocessed Borg CSVs are recorded in `backend/data/processed/borg_manifest.json`.
Reproduce extraction via:
```powershell
cd backend
python scripts/preprocess_borg_trace.py
```
