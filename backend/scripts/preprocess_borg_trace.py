"""
Reproducible preprocessor for official Google Borg Cluster Data (2011-2, v2 trace).

Source:
  Google Cloud Storage public bucket: https://storage.googleapis.com/clusterdata-2011-2/
  Official documentation: https://github.com/google/cluster-data/blob/master/ClusterData2011_2.md
  License: Creative Commons Attribution 4.0 International (CC BY 4.0)

Important Data Integrity Notes:
  - This script downloads ONLY genuine official Google Borg trace files over HTTPS.
  - It preserves original timestamps (microseconds since trace start, offset by 600s)
    and original normalized units (CPU/memory normalized to largest machine = 1.0).
  - It NEVER fabricates missing fields or invents synthetic rows.
"""

from __future__ import annotations

import csv
import gzip
import hashlib
import io
import json
import os
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

BASE_URL = "https://storage.googleapis.com/clusterdata-2011-2"
SCHEMA_URL = f"{BASE_URL}/schema.csv"
JOB_EVENTS_URL = f"{BASE_URL}/job_events/part-00000-of-00500.csv.gz"
TASK_USAGE_URL = f"{BASE_URL}/task_usage/part-00000-of-00500.csv.gz"

ROOT_DIR = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT_DIR / "data" / "raw"
PROCESSED_DIR = ROOT_DIR / "data" / "processed"

MAX_JOB_EVENTS = 1500
MAX_TASK_USAGE = 2000


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def download_file(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "PRAVAHA-Research-Loader/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp, dest.open("wb") as out:
        while True:
            chunk = resp.read(65536)
            if not chunk:
                break
            out.write(chunk)


def stream_gzip_csv_subset(url: str, max_rows: int) -> list[list[str]]:
    """
    Streams the leading records of a large remote .csv.gz shard without loading
    the entire 90+ MB compressed file into memory or fabricating records.
    """
    req = urllib.request.Request(url, headers={"User-Agent": "PRAVAHA-Research-Loader/1.0"})
    rows: list[list[str]] = []
    with urllib.request.urlopen(req, timeout=60) as resp:
        with gzip.GzipFile(fileobj=resp, mode="rb") as gz:
            text = io.TextIOWrapper(gz, encoding="utf-8", errors="replace")
            reader = csv.reader(text)
            for row in reader:
                if row:
                    rows.append(row)
                if len(rows) >= max_rows:
                    break
    return rows


def main() -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Download official schema reference
    schema_path = RAW_DIR / "schema.csv"
    if not schema_path.exists():
        print(f"Downloading schema.csv from {SCHEMA_URL} ...")
        download_file(SCHEMA_URL, schema_path)

    # 2. Download full job_events shard 0 (~752 KB compressed)
    job_gz = RAW_DIR / "job_events_part-00000-of-00500.csv.gz"
    if not job_gz.exists():
        print(f"Downloading job_events shard 0 from {JOB_EVENTS_URL} ...")
        download_file(JOB_EVENTS_URL, job_gz)

    # Official ClusterData2011_2 job_events columns (no header in raw CSV)
    job_headers = [
        "time_us",
        "missing_info",
        "job_id",
        "event_type",
        "user",
        "scheduling_class",
        "job_name",
        "logical_job_name",
    ]
    job_out_path = PROCESSED_DIR / "borg_job_events_sample.csv"
    job_rows_written = 0
    job_min_time: int | None = None
    job_max_time: int | None = None
    with gzip.open(job_gz, mode="rt", encoding="utf-8", errors="replace") as gz_in, job_out_path.open(
        "w", newline="", encoding="utf-8"
    ) as csv_out:
        reader = csv.reader(gz_in)
        writer = csv.writer(csv_out)
        writer.writerow(job_headers)
        for row in reader:
            if not row or len(row) < 8:
                continue
            try:
                t_us = int(row[0])
            except ValueError:
                continue
            job_min_time = t_us if job_min_time is None else min(job_min_time, t_us)
            job_max_time = t_us if job_max_time is None else max(job_max_time, t_us)
            writer.writerow(row[:8])
            job_rows_written += 1
            if job_rows_written >= MAX_JOB_EVENTS:
                break

    # 3. Stream leading slice of official task_usage shard 0 (real rows, no fabrication)
    print(f"Streaming first {MAX_TASK_USAGE} rows from {TASK_USAGE_URL} ...")
    usage_headers = [
        "start_time_us",
        "end_time_us",
        "job_id",
        "task_index",
        "machine_id",
        "mean_cpu_usage_rate",
        "canonical_memory_usage",
        "assigned_memory_usage",
        "unmapped_page_cache",
        "total_page_cache",
        "max_memory_usage",
        "mean_disk_io_time",
        "mean_local_disk_space_used",
        "max_cpu_usage",
        "max_disk_io_time",
        "cycles_per_instruction",
        "memory_accesses_per_instruction",
        "sample_portion",
        "aggregation_type",
        "sampled_cpu_usage",
    ]
    usage_rows = stream_gzip_csv_subset(TASK_USAGE_URL, MAX_TASK_USAGE)
    usage_out_path = PROCESSED_DIR / "borg_task_usage_sample.csv"
    usage_min_time: int | None = None
    usage_max_time: int | None = None
    usage_rows_written = 0
    with usage_out_path.open("w", newline="", encoding="utf-8") as csv_out:
        writer = csv.writer(csv_out)
        writer.writerow(usage_headers)
        for row in usage_rows:
            if len(row) < 15:
                continue
            padded = row[:20] + [""] * max(0, 20 - len(row))
            try:
                t_start = int(padded[0])
                t_end = int(padded[1])
            except ValueError:
                continue
            usage_min_time = t_start if usage_min_time is None else min(usage_min_time, t_start)
            usage_max_time = t_end if usage_max_time is None else max(usage_max_time, t_end)
            writer.writerow(padded)
            usage_rows_written += 1

    # 4. Write provenance manifest
    manifest = {
        "dataset_id": "google-borg-clusterdata-2011-2",
        "dataset_name": "Google Cluster Workload Traces (Borg v2, May 2011)",
        "version": "clusterdata-2011-2 (v2.1 schema)",
        "license": "CC BY 4.0",
        "documentation_url": "https://github.com/google/cluster-data/blob/master/ClusterData2011_2.md",
        "source_urls": {
            "schema": SCHEMA_URL,
            "job_events": JOB_EVENTS_URL,
            "task_usage": TASK_USAGE_URL,
        },
        "extracted_at_utc": datetime.now(timezone.utc).isoformat(),
        "timestamp_unit": "microseconds since trace epoch (trace begins at 600s = 600000000 us)",
        "resource_unit": "normalized to largest machine capacity in cell (dimensionless [0, 1+])",
        "limitations": [
            "Subset contains only leading rows from shard 0 (part-00000-of-00500) of a 29-day single-cell 2011 trace.",
            "CPU/memory values are obfuscated/normalized — NOT raw watts, kilowatts, or GPU metrics.",
            "Contains NO facility cooling, water, ambient weather, or grid carbon measurements.",
            "Used strictly as real historical compute-activity shape/demand provenance inside PRAVAHA.",
        ],
        "files": {
            "borg_job_events_sample.csv": {
                "rows": job_rows_written,
                "min_time_us": job_min_time,
                "max_time_us": job_max_time,
                "sha256": sha256_file(job_out_path),
            },
            "borg_task_usage_sample.csv": {
                "rows": usage_rows_written,
                "min_time_us": usage_min_time,
                "max_time_us": usage_max_time,
                "sha256": sha256_file(usage_out_path),
            },
        },
    }
    manifest_path = PROCESSED_DIR / "borg_manifest.json"
    with manifest_path.open("w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)

    print(
        f"Done! job_events={job_rows_written} rows, task_usage={usage_rows_written} rows. "
        f"Manifest saved to {manifest_path}"
    )


if __name__ == "__main__":
    main()
