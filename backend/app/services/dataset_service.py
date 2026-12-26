from __future__ import annotations

import csv
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.models import BorgJobEventRecord, BorgTaskUsageRecord, DatasetImportRecord


def _opt_float(val: str) -> float | None:
    if val is None or val.strip() == "":
        return None
    try:
        return float(val)
    except ValueError:
        return None


def _opt_int(val: str) -> int | None:
    if val is None or val.strip() == "":
        return None
    try:
        return int(val)
    except ValueError:
        return None


def _sha256_path(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def import_borg_processed_files(db: Session, processed_dir: Path | None = None) -> dict[str, Any]:
    """
    Idempotently imports real preprocessed Google Borg clusterdata-2011-2 CSVs
    into PostgreSQL/SQLite. Never fabricates rows if files are absent.
    """
    pdir = processed_dir or settings.processed_data_dir
    manifest_path = pdir / "borg_manifest.json"
    if not manifest_path.exists():
        return {"status": "missing_manifest", "imported": 0}

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    imported_summary: dict[str, int] = {}

    # 1. Task Usage
    usage_path = pdir / "borg_task_usage_sample.csv"
    if usage_path.exists():
        sha = _sha256_path(usage_path)
        existing = db.execute(
            select(DatasetImportRecord).where(
                DatasetImportRecord.file_name == usage_path.name,
                DatasetImportRecord.sha256 == sha,
            )
        ).scalar_one_or_none()
        if existing is None:
            meta = manifest["files"].get(usage_path.name, {})
            imp = DatasetImportRecord(
                dataset_id=manifest["dataset_id"],
                dataset_name=manifest["dataset_name"],
                version=manifest["version"],
                license=manifest["license"],
                source_url=manifest["source_urls"]["task_usage"],
                file_name=usage_path.name,
                sha256=sha,
                row_count=0,
                min_time_us=meta.get("min_time_us"),
                max_time_us=meta.get("max_time_us"),
                timestamp_unit=manifest["timestamp_unit"],
                resource_unit=manifest["resource_unit"],
                imported_at=datetime.now(timezone.utc),
                notes=" | ".join(manifest.get("limitations", [])),
            )
            db.add(imp)
            db.flush()

            batch: list[BorgTaskUsageRecord] = []
            with usage_path.open("r", encoding="utf-8") as f:
                reader = csv.DictReader(f)
                for row in reader:
                    t_start = _opt_int(row.get("start_time_us", ""))
                    t_end = _opt_int(row.get("end_time_us", ""))
                    job_id = _opt_int(row.get("job_id", ""))
                    task_idx = _opt_int(row.get("task_index", ""))
                    if t_start is None or t_end is None or job_id is None or task_idx is None:
                        continue
                    batch.append(
                        BorgTaskUsageRecord(
                            import_id=imp.id,
                            start_time_us=t_start,
                            end_time_us=t_end,
                            job_id=job_id,
                            task_index=task_idx,
                            machine_id=_opt_int(row.get("machine_id", "")),
                            mean_cpu_usage_rate=_opt_float(row.get("mean_cpu_usage_rate", "")),
                            canonical_memory_usage=_opt_float(row.get("canonical_memory_usage", "")),
                            assigned_memory_usage=_opt_float(row.get("assigned_memory_usage", "")),
                            max_cpu_usage=_opt_float(row.get("max_cpu_usage", "")),
                            max_memory_usage=_opt_float(row.get("max_memory_usage", "")),
                            mean_disk_io_time=_opt_float(row.get("mean_disk_io_time", "")),
                            data_source="google_borg_2011_2",
                        )
                    )
            db.bulk_save_objects(batch)
            imp.row_count = len(batch)
            db.commit()
            imported_summary["task_usage"] = len(batch)
        else:
            imported_summary["task_usage"] = 0

    # 2. Job Events
    job_path = pdir / "borg_job_events_sample.csv"
    if job_path.exists():
        sha = _sha256_path(job_path)
        existing = db.execute(
            select(DatasetImportRecord).where(
                DatasetImportRecord.file_name == job_path.name,
                DatasetImportRecord.sha256 == sha,
            )
        ).scalar_one_or_none()
        if existing is None:
            meta = manifest["files"].get(job_path.name, {})
            imp = DatasetImportRecord(
                dataset_id=manifest["dataset_id"],
                dataset_name=manifest["dataset_name"],
                version=manifest["version"],
                license=manifest["license"],
                source_url=manifest["source_urls"]["job_events"],
                file_name=job_path.name,
                sha256=sha,
                row_count=0,
                min_time_us=meta.get("min_time_us"),
                max_time_us=meta.get("max_time_us"),
                timestamp_unit=manifest["timestamp_unit"],
                resource_unit=manifest["resource_unit"],
                imported_at=datetime.now(timezone.utc),
                notes=" | ".join(manifest.get("limitations", [])),
            )
            db.add(imp)
            db.flush()

            batch_ev: list[BorgJobEventRecord] = []
            with job_path.open("r", encoding="utf-8") as f:
                reader = csv.DictReader(f)
                for row in reader:
                    t_us = _opt_int(row.get("time_us", ""))
                    job_id = _opt_int(row.get("job_id", ""))
                    ev_type = _opt_int(row.get("event_type", ""))
                    if t_us is None or job_id is None or ev_type is None:
                        continue
                    batch_ev.append(
                        BorgJobEventRecord(
                            import_id=imp.id,
                            time_us=t_us,
                            job_id=job_id,
                            event_type=ev_type,
                            scheduling_class=_opt_int(row.get("scheduling_class", "")),
                            missing_info=row.get("missing_info") or None,
                            data_source="google_borg_2011_2",
                        )
                    )
            db.bulk_save_objects(batch_ev)
            imp.row_count = len(batch_ev)
            db.commit()
            imported_summary["job_events"] = len(batch_ev)
        else:
            imported_summary["job_events"] = 0

    return {"status": "ok", "imported": imported_summary}


def get_borg_summary(db: Session) -> dict[str, Any]:
    imports = db.execute(
        select(DatasetImportRecord).order_by(DatasetImportRecord.imported_at.desc())
    ).scalars().all()

    usage_count = db.execute(select(func.count(BorgTaskUsageRecord.id))).scalar_one()
    job_count = db.execute(select(func.count(BorgJobEventRecord.id))).scalar_one()

    avg_cpu = db.execute(select(func.avg(BorgTaskUsageRecord.mean_cpu_usage_rate))).scalar_one()
    max_cpu = db.execute(select(func.max(BorgTaskUsageRecord.max_cpu_usage))).scalar_one()
    avg_mem = db.execute(select(func.avg(BorgTaskUsageRecord.canonical_memory_usage))).scalar_one()
    distinct_jobs = db.execute(select(func.count(func.distinct(BorgTaskUsageRecord.job_id)))).scalar_one()
    distinct_machines = db.execute(select(func.count(func.distinct(BorgTaskUsageRecord.machine_id)))).scalar_one()

    # Scheduling class distribution from real job_events
    class_rows = db.execute(
        select(BorgJobEventRecord.scheduling_class, func.count(BorgJobEventRecord.id))
        .group_by(BorgJobEventRecord.scheduling_class)
        .order_by(BorgJobEventRecord.scheduling_class)
    ).all()

    # Top 8 real jobs by aggregate mean CPU usage (original normalized units preserved)
    top_jobs_rows = db.execute(
        select(
            BorgTaskUsageRecord.job_id,
            func.count(BorgTaskUsageRecord.id).label("task_samples"),
            func.sum(BorgTaskUsageRecord.mean_cpu_usage_rate).label("total_norm_cpu"),
            func.avg(BorgTaskUsageRecord.canonical_memory_usage).label("avg_norm_mem"),
            func.min(BorgTaskUsageRecord.start_time_us).label("min_start_us"),
            func.max(BorgTaskUsageRecord.end_time_us).label("max_end_us"),
        )
        .group_by(BorgTaskUsageRecord.job_id)
        .order_by(func.sum(BorgTaskUsageRecord.mean_cpu_usage_rate).desc())
        .limit(8)
    ).all()

    return {
        "hasDataset": usage_count > 0 or job_count > 0,
        "dataSource": "google_borg_2011_2",
        "license": "CC BY 4.0",
        "documentationUrl": "https://github.com/google/cluster-data/blob/master/ClusterData2011_2.md",
        "timestampUnit": "microseconds since trace epoch (trace begins at 600s = 600,000,000 µs)",
        "resourceUnit": "normalized to largest machine capacity in cell [0, 1+]",
        "limitations": [
            "Leading subset of shard 0 (part-00000-of-00500) from a May 2011 single-cell trace.",
            "Normalized CPU/memory metrics only — NOT measured watts, kW, GPU power, water, or carbon.",
            "Facility thermal/energy/water figures in PRAVAHA remain physics-modeled simulations.",
        ],
        "counts": {
            "taskUsageRows": int(usage_count),
            "jobEventRows": int(job_count),
            "distinctJobsInUsage": int(distinct_jobs),
            "distinctMachinesInUsage": int(distinct_machines),
        },
        "stats": {
            "avgMeanCpuRate": round(float(avg_cpu), 6) if avg_cpu is not None else None,
            "maxObservedCpu": round(float(max_cpu), 6) if max_cpu is not None else None,
            "avgCanonicalMemory": round(float(avg_mem), 6) if avg_mem is not None else None,
        },
        "schedulingClasses": [
            {"schedulingClass": c if c is not None else -1, "count": int(cnt)}
            for c, cnt in class_rows
        ],
        "topJobs": [
            {
                "jobId": str(r.job_id),
                "taskSamples": int(r.task_samples),
                "totalNormCpu": round(float(r.total_norm_cpu or 0.0), 5),
                "avgNormMem": round(float(r.avg_norm_mem or 0.0), 5),
                "minStartTimeUs": int(r.min_start_us),
                "maxEndTimeUs": int(r.max_end_us),
            }
            for r in top_jobs_rows
        ],
        "imports": [
            {
                "id": imp.id,
                "fileName": imp.file_name,
                "version": imp.version,
                "rowCount": imp.row_count,
                "sha256": imp.sha256[:16] + "…",
                "minTimeUs": imp.min_time_us,
                "maxTimeUs": imp.max_time_us,
                "importedAt": imp.imported_at.isoformat(),
            }
            for imp in imports
        ],
    }
