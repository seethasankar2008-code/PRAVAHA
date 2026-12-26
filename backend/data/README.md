# PRAVAHA Dataset Provenance & Preprocessing

## Selected Dataset: Google Borg Cluster Workload Traces (`clusterdata-2011-2`, v2)

Why `clusterdata-2011-2` for Phase 1 instead of full `clusterdata-2019`?
- **`clusterdata-2019` (v3)** spans **~2.4 TiB compressed** and is hosted primarily in Google BigQuery (requiring cloud credentials/billing to query).
- **`clusterdata-2011-2` (v2)** is published directly over open HTTPS on Google Cloud Storage (`https://storage.googleapis.com/clusterdata-2011-2/`) under the same official `google/cluster-data` repository, allowing reproducible, unauthenticated local extraction of a real, verifiable trace subset.

### Source & License
- **Repository / Docs**: https://github.com/google/cluster-data/blob/master/ClusterData2011_2.md
- **Direct Shards Used**:
  - `https://storage.googleapis.com/clusterdata-2011-2/schema.csv`
  - `https://storage.googleapis.com/clusterdata-2011-2/job_events/part-00000-of-00500.csv.gz` (leading 1,500 rows)
  - `https://storage.googleapis.com/clusterdata-2011-2/task_usage/part-00000-of-00500.csv.gz` (streamed leading 2,000 rows)
- **Version**: `clusterdata-2011-2` (May 2011 single-cell trace, v2.1 schema)
- **License**: Creative Commons Attribution 4.0 International (`CC BY 4.0`)

### Preserved Units & Timestamps
- **Timestamps**: Original `int64` **microseconds** since trace epoch (`time_us`, `start_time_us`, `end_time_us`). The trace begins at `t = 600s` (`600,000,000 µs`).
- **Resource Usage**: Original normalized values (`mean_cpu_usage_rate`, `canonical_memory_usage`, `assigned_memory_usage`, `max_cpu_usage`, `max_memory_usage`), normalized to the largest machine in the cell (`[0, 1]` scale per machine capacity).

### Explicit Limitations
1. **No physical power / cooling / water / carbon data**: Borg traces capture cluster scheduler events and normalized compute usage only — they do *not* contain facility kW, inlet °C, WUE, PUE, or grid gCO₂e/kWh measurements.
2. **2011 CPU-centric hardware era**: Does not include modern GPU AI training telemetry (H100/B200 power draws).
3. **Subset scope**: Extracted rows represent the leading slice of shard 0 (`part-00000-of-00500`), not the full 29-day cluster trace.
4. **Honest labeling in PRAVAHA**: Real trace records are tagged `DATASET: GOOGLE BORG 2011-2` in the API and UI; thermal, power, cooling, water, and carbon outputs derived from facility models remain explicitly tagged `SIMULATION`.

### Reproducing Locally

```powershell
cd backend
python scripts/preprocess_borg_trace.py
```

Outputs are saved in `backend/data/processed/`:
- `borg_job_events_sample.csv`
- `borg_task_usage_sample.csv`
- `borg_manifest.json` (includes SHA-256 checksums, row counts, timestamp bounds, and limitations)
