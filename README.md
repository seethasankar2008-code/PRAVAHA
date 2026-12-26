# PRAVAHA

**Resource-Aware Intelligence and Multi-Objective Optimisation for Sustainable AI Data Centres**

*Intelligence That Balances Every Resource.*

---

## Architecture (Phase 1 — Data-Backed Platform)

- **Frontend** (Vercel-ready): React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + Recharts 3 + Lucide React
  - Typed REST client (`src/api/pravahaApi.ts`) with automatic graceful fallback to local simulation when the backend is unreachable
  - Explicit **LIVE API / SIMULATION / DATASET** provenance badges across the header, Command Centre, and Workload Orchestration
- **Backend** (Render-ready): Python FastAPI + Pydantic v2 + SQLAlchemy 2.x + Alembic migrations (`backend/`)
  - Endpoints: `/api/health`, `/api/facilities`, `/api/metrics/*`, `/api/optimise`, `/api/sensors/*`, `/api/workloads/*`, `/api/scenarios/*`, `/api/decisions/*`
  - CORS configured for local dev (`http://localhost:5173`, `http://127.0.0.1:5173`) and Vercel production (`https://pravaha-ten.vercel.app`)
- **Database**:
  - **Production / Docker**: PostgreSQL 16 (with optional TimescaleDB hypertable DDL in `backend/migrations/001_postgres_timescale_optional.sql`)
  - **Local dev fallback**: SQLite (`backend/pravaha.db`) when PostgreSQL is unavailable
- **Real Dataset Integration (Google Borg Cluster Data 2011-2, CC BY 4.0)**:
  - Reproducible extractor: `backend/scripts/preprocess_borg_trace.py`
  - Verified local subset in `backend/data/processed/`:
    - `borg_task_usage_sample.csv` — **2,000 real rows** (`600,000,000–900,000,000 µs`, 220 distinct jobs, 1,770 machines)
    - `borg_job_events_sample.csv` — **1,500 real rows**
    - `borg_manifest.json` — SHA-256 checksums, source URLs, license, and limitations
  - See [`backend/data/README.md`](backend/data/README.md) for full provenance and limitations.

> **Data Integrity Notice:** Google Borg 2011-2 records are genuine historical workload traces in original normalized CPU/memory units and microsecond timestamps. All power (kW), cooling, water (L/hr, WUE), inlet temperature (°C), carbon (gCO₂e/kWh), and cost figures are deterministic physics simulations — no physical ESP32 hardware or trained ML models are claimed in Phase 1.

## Running Locally (Windows PowerShell)

### 1. Option A — Local SQLite (Zero-Setup Dev)

**Terminal 1 — FastAPI Backend:**
```powershell
cd C:\Users\seeth\.gemini\antigravity\scratch\pravaha\backend
python -m pip install -r requirements.txt
python -m alembic upgrade head
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

**Terminal 2 — React + Vite Frontend:**
```powershell
cd C:\Users\seeth\.gemini\antigravity\scratch\pravaha
npm.cmd install
npm.cmd run dev
```

### 2. Option B — Local PostgreSQL via Docker Compose

```powershell
cd C:\Users\seeth\.gemini\antigravity\scratch\pravaha
docker compose up -d postgres

# Point backend at PostgreSQL and run Alembic migrations
cd backend
$env:DATABASE_URL="postgresql+psycopg2://pravaha:pravaha_dev_password@127.0.0.1:5432/pravaha"
$env:ALLOW_SQLITE_FALLBACK="false"
python -m alembic upgrade head
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

*(Or run both PostgreSQL + FastAPI inside Docker with `docker compose up --build`.)*

### 3. Re-running Dataset Preprocessing & Tests

```powershell
# Re-download and preprocess real Google Borg 2011-2 trace subset
cd C:\Users\seeth\.gemini\antigravity\scratch\pravaha\backend
python scripts/preprocess_borg_trace.py

# Run backend API & persistence tests
python -m pytest -v tests/test_api.py

# Run frontend type-check & production build
cd C:\Users\seeth\.gemini\antigravity\scratch\pravaha
npm.cmd run build
```

## Deployment

- **Frontend (Vercel)**: `vercel.json` preserves Vite SPA routing. Set `VITE_API_BASE_URL` in Vercel environment variables once Render is deployed (if unset/offline, PRAVAHA automatically runs in explicit `OFFLINE · LOCAL SIMULATION` mode).
- **Backend (Render)**: Deploy using `render.yaml` Blueprint (`pravaha-api` web service + `pravaha-db` PostgreSQL database).

## Photography Attribution

All equipment and facility photographs in `public/assets/` are verified Wikimedia Commons images attributed in [`src/data/assetCredits.ts`](src/data/assetCredits.ts) and inside the **Reports** view.
