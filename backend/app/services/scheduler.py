from __future__ import annotations

import math
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import BorgJobEventRecord, BorgTaskUsageRecord, FacilityRecord, WorkloadJobRecord
from app.services.physics import evaluate_cooling_strategy


def build_hourly_profile(conditions: dict[str, Any]) -> list[dict[str, Any]]:
    ambient_base = float(conditions["ambientTempC"])
    humidity_base = float(conditions["humidityPct"])
    ci_base = float(conditions["carbonIntensity"])
    hours = []
    for h in range(24):
        diurnal = -4.2 * math.cos(((h - 3) / 24.0) * math.pi * 2.0)
        amb = round(ambient_base + diurnal, 1)
        rh = round(max(15.0, min(92.0, humidity_base - diurnal * 1.4)))
        solar_dip = -0.18 * math.sin(((h - 9.5) / 5.0) * math.pi) if 10 <= h <= 14 else 0.0
        eve_peak = 0.24 * math.sin(((h - 16.5) / 5.0) * math.pi) if 17 <= h <= 21 else 0.0
        night_low = -0.19 if h <= 5 else 0.0
        ci = max(75, round(ci_base * (1.0 + solar_dip + eve_peak + night_low)))
        headroom = round(max(0.65, min(1.12, 1.0 - (amb - 26.0) * 0.018)), 2)
        hours.append(
            {
                "hour": h,
                "label": f"{h:02d}:00",
                "carbonIntensity": ci,
                "ambientTempC": amb,
                "humidityPct": rh,
                "coolingHeadroomFactor": headroom,
                "baselineKw": 0.0,
                "proposedKw": 0.0,
                "baselineCarbonKg": 0.0,
                "proposedCarbonKg": 0.0,
            }
        )
    return hours


def _build_jobs_from_db_or_borg(db: Session, deadline_tightness: float, use_borg_profile: bool) -> tuple[list[dict[str, Any]], str]:
    tighten = round((deadline_tightness / 100.0) * 4)

    if use_borg_profile:
        # Select top 4 genuine SLA-bound jobs (scheduling_class >= 2) and top 4 genuine
        # flexible/batch jobs (scheduling_class <= 1) from persisted Borg trace tables.
        sla_borg = db.execute(
            select(
                BorgTaskUsageRecord.job_id,
                func.sum(BorgTaskUsageRecord.mean_cpu_usage_rate).label("norm_cpu"),
                func.count(BorgTaskUsageRecord.id).label("cnt"),
                func.max(BorgJobEventRecord.scheduling_class).label("sc"),
            )
            .join(BorgJobEventRecord, BorgJobEventRecord.job_id == BorgTaskUsageRecord.job_id)
            .where(BorgJobEventRecord.scheduling_class >= 2)
            .group_by(BorgTaskUsageRecord.job_id)
            .order_by(func.sum(BorgTaskUsageRecord.mean_cpu_usage_rate).desc())
            .limit(4)
        ).all()
        flex_borg = db.execute(
            select(
                BorgTaskUsageRecord.job_id,
                func.sum(BorgTaskUsageRecord.mean_cpu_usage_rate).label("norm_cpu"),
                func.count(BorgTaskUsageRecord.id).label("cnt"),
                func.min(BorgJobEventRecord.scheduling_class).label("sc"),
            )
            .join(BorgJobEventRecord, BorgJobEventRecord.job_id == BorgTaskUsageRecord.job_id)
            .where(BorgJobEventRecord.scheduling_class <= 1)
            .group_by(BorgTaskUsageRecord.job_id)
            .order_by(func.sum(BorgTaskUsageRecord.mean_cpu_usage_rate).desc())
            .limit(4)
        ).all()
        selected = list(sla_borg) + list(flex_borg)
        if selected:
            max_cpu = max(float(r.norm_cpu or 0.01) for r in selected)
            jobs = []
            for i, row in enumerate(selected):
                sc = int(row.sc)
                is_sla = sc >= 2
                rel = float(row.norm_cpu or 0.01) / max_cpu
                # Clearly labeled modeled kW mapping from normalized Borg CPU demand
                power_kw = round(22.0 + rel * 58.0, 1)
                dur = 4 if is_sla and i < 2 else 3 if i < 6 else 2
                base_start = (9 + i * 2) % 8 + 7  # clusters during peak daytime/evening
                jobs.append(
                    {
                        "id": f"BORG-{str(row.job_id)[-5:]}",
                        "name": f"Borg Job {row.job_id} (class {sc}, {row.cnt} pts)",
                        "cluster": "GPU-A" if is_sla else "GPU-B" if i % 2 == 0 else "CPU-Pool",
                        "type": "deadline-sensitive" if is_sla else "flexible",
                        "powerKw": power_kw,
                        "durationHrs": dur,
                        "baselineStartHr": min(base_start, 24 - dur),
                        "earliestStartHr": min(base_start, 24 - dur) if is_sla else 0,
                        "deadlineHr": min(24, base_start + dur) if is_sla else max(18, 24 - tighten),
                        "priority": "critical" if is_sla else "standard",
                        "sourceBorgJobId": str(row.job_id),
                        "dataSource": "google_borg_2011_2_mapped_kw",
                    }
                )
            return jobs, "google_borg_2011_2"

    stored_jobs = db.execute(select(WorkloadJobRecord).order_by(WorkloadJobRecord.id)).scalars().all()
    if stored_jobs:
        jobs = []
        for j in stored_jobs:
            dl = j.deadline_hr if j.job_type == "deadline-sensitive" else max(16, j.deadline_hr - tighten)
            jobs.append(
                {
                    "id": j.id,
                    "name": j.name,
                    "cluster": j.cluster,
                    "type": j.job_type,
                    "powerKw": j.power_kw,
                    "durationHrs": j.duration_hrs,
                    "baselineStartHr": j.baseline_start_hr,
                    "earliestStartHr": j.earliest_start_hr,
                    "deadlineHr": dl,
                    "priority": j.priority,
                    "sourceBorgJobId": str(j.source_borg_job_id) if j.source_borg_job_id else None,
                    "dataSource": j.data_source,
                }
            )
        return jobs, "synthetic_model"

    return [], "empty"


def simulate_schedule(
    db: Session,
    facility: FacilityRecord,
    conditions: dict[str, Any],
    strategy_id: str,
    use_borg_profile: bool = False,
) -> dict[str, Any]:
    workloads, profile_source = _build_jobs_from_db_or_borg(
        db, float(conditions.get("deadlineTightness", 30)), use_borg_profile
    )
    hourly = build_hourly_profile(conditions)
    base_kw = round(facility.max_it_capacity_kw * 0.24)
    base_load = [float(base_kw)] * 24
    prop_load = [float(base_kw)] * 24

    for job in workloads:
        for h in range(job["baselineStartHr"], min(24, job["baselineStartHr"] + job["durationHrs"])):
            base_load[h] += job["powerKw"]

    def eval_window(job: dict[str, Any], start_hr: int, load_arr: list[float]) -> dict[str, float]:
        carbon = water = energy = peak_t = 0.0
        for h in range(start_hr, min(24, start_hr + job["durationHrs"])):
            hr = hourly[h]
            cond_h = {
                **conditions,
                "ambientTempC": hr["ambientTempC"],
                "humidityPct": hr["humidityPct"],
                "carbonIntensity": hr["carbonIntensity"],
            }
            ev_with = evaluate_cooling_strategy(
                strategy_id, facility, cond_h, min(facility.max_it_capacity_kw, load_arr[h] + job["powerKw"])
            )
            ev_without = evaluate_cooling_strategy(
                strategy_id, facility, cond_h, min(facility.max_it_capacity_kw, load_arr[h])
            )
            mp = max(job["powerKw"], ev_with["totalPowerKw"] - ev_without["totalPowerKw"])
            mw = max(0.0, ev_with["waterConsumptionLph"] - ev_without["waterConsumptionLph"])
            energy += mp
            carbon += (mp * hr["carbonIntensity"]) / 1000.0
            water += mw
            peak_t = max(peak_t, ev_with["inletTempC"])
        return {
            "carbonKg": round(carbon, 1),
            "waterL": round(water, 1),
            "energyKwh": round(energy, 1),
            "peakTemp": round(peak_t, 1),
        }

    results_map: dict[str, dict[str, Any]] = {}
    sla_jobs = [j for j in workloads if j["type"] == "deadline-sensitive"]
    flex_jobs = sorted(
        [j for j in workloads if j["type"] == "flexible"],
        key=lambda j: (j["deadlineHr"], -j["powerKw"]),
    )

    for job in sla_jobs:
        st = job["baselineStartHr"]
        m_prop = eval_window(job, st, prop_load)
        for h in range(st, min(24, st + job["durationHrs"])):
            prop_load[h] += job["powerKw"]
        m_base = eval_window(job, st, [max(0.0, v - job["powerKw"]) for v in base_load])
        results_map[job["id"]] = {
            "job": job,
            "baselineStartHr": st,
            "baselineEndHr": st + job["durationHrs"],
            "proposedStartHr": st,
            "proposedEndHr": st + job["durationHrs"],
            "shiftedByHrs": 0,
            "baselineCarbonKg": m_base["carbonKg"],
            "proposedCarbonKg": m_prop["carbonKg"],
            "baselineWaterL": m_base["waterL"],
            "proposedWaterL": m_prop["waterL"],
            "baselineEnergyKwh": m_base["energyKwh"],
            "proposedEnergyKwh": m_prop["energyKwh"],
            "baselinePeakTempC": m_base["peakTemp"],
            "proposedPeakTempC": m_prop["peakTemp"],
            "deadlineMet": st + job["durationHrs"] <= job["deadlineHr"],
            "reason": "Locked to protect SLA deadline; never delayed past deadline.",
        }

    water_stress = str(conditions["waterStress"])
    w_weight = 0.08 if water_stress == "severe" else 0.035 if water_stress == "moderate" else 0.015

    for job in flex_jobs:
        dur = job["durationHrs"]
        max_start = max(job["earliestStartHr"], min(24 - dur, job["deadlineHr"] - dur))
        best_start = min(job["baselineStartHr"], 24 - dur)
        best_cost = float("inf")
        best_m = eval_window(job, best_start, prop_load)

        for cand in range(job["earliestStartHr"], max_start + 1):
            if any(prop_load[h] + job["powerKw"] > facility.max_it_capacity_kw * 0.98 for h in range(cand, cand + dur)):
                continue
            m = eval_window(job, cand, prop_load)
            thermal_pen = (m["peakTemp"] - 27.0) * 28.0 if m["peakTemp"] > 27.0 else 0.0
            score = m["carbonKg"] + m["waterL"] * w_weight + thermal_pen
            if score < best_cost:
                best_cost = score
                best_start = cand
                best_m = m

        for h in range(best_start, best_start + dur):
            prop_load[h] += job["powerKw"]
        m_base = eval_window(job, job["baselineStartHr"], [max(0.0, v - job["powerKw"]) for v in base_load])
        shifted = best_start - job["baselineStartHr"]
        results_map[job["id"]] = {
            "job": job,
            "baselineStartHr": job["baselineStartHr"],
            "baselineEndHr": job["baselineStartHr"] + dur,
            "proposedStartHr": best_start,
            "proposedEndHr": best_start + dur,
            "shiftedByHrs": shifted,
            "baselineCarbonKg": m_base["carbonKg"],
            "proposedCarbonKg": best_m["carbonKg"],
            "baselineWaterL": m_base["waterL"],
            "proposedWaterL": best_m["waterL"],
            "baselineEnergyKwh": m_base["energyKwh"],
            "proposedEnergyKwh": best_m["energyKwh"],
            "baselinePeakTempC": m_base["peakTemp"],
            "proposedPeakTempC": best_m["peakTemp"],
            "deadlineMet": best_start + dur <= job["deadlineHr"],
            "reason": (
                "Already positioned in optimal feasible window."
                if shifted == 0
                else f"Shifted {shifted:+d}h ({job['baselineStartHr']:02d}:00 → {best_start:02d}:00) toward lower carbon and cooler ambient hours."
            ),
        }

    base_c = prop_c = base_w = prop_w = base_pk = prop_pk = 0.0
    for h in range(24):
        hr = hourly[h]
        cond_h = {
            **conditions,
            "ambientTempC": hr["ambientTempC"],
            "humidityPct": hr["humidityPct"],
            "carbonIntensity": hr["carbonIntensity"],
        }
        b_ev = evaluate_cooling_strategy(strategy_id, facility, cond_h, min(facility.max_it_capacity_kw, base_load[h]))
        p_ev = evaluate_cooling_strategy(strategy_id, facility, cond_h, min(facility.max_it_capacity_kw, prop_load[h]))
        hr["baselineKw"] = round(base_load[h], 1)
        hr["proposedKw"] = round(prop_load[h], 1)
        hr["baselineCarbonKg"] = b_ev["carbonKgPerHr"]
        hr["proposedCarbonKg"] = p_ev["carbonKgPerHr"]
        base_c += b_ev["carbonKgPerHr"]
        prop_c += p_ev["carbonKgPerHr"]
        base_w += b_ev["waterConsumptionLph"]
        prop_w += p_ev["waterConsumptionLph"]
        base_pk = max(base_pk, base_load[h])
        prop_pk = max(prop_pk, prop_load[h])

    def pct(b: float, p: float) -> float:
        return 0.0 if abs(b) < 1e-6 else round(((p - b) / b) * 100.0, 1)

    ordered_jobs = [results_map[j["id"]] for j in workloads]
    return {
        "profileSource": profile_source,
        "simulationNote": (
            "Workload IDs, relative CPU weights, and scheduling classes originate from real Google Borg 2011-2 trace rows; "
            "kW power scaling, diurnal weather/carbon curves, and cooling impacts are physics-modeled simulations."
            if profile_source == "google_borg_2011_2"
            else "Workload jobs, power profiles, weather, and grid carbon curves are synthetic modeled simulation data."
        ),
        "jobs": ordered_jobs,
        "hourly": hourly,
        "baselineTotalCarbonKg": round(base_c, 1),
        "proposedTotalCarbonKg": round(prop_c, 1),
        "baselineTotalWaterL": round(base_w, 1),
        "proposedTotalWaterL": round(prop_w, 1),
        "baselinePeakKw": round(base_pk),
        "proposedPeakKw": round(prop_pk),
        "carbonDeltaPct": pct(base_c, prop_c),
        "waterDeltaPct": pct(base_w, prop_w),
        "peakKwDeltaPct": pct(base_pk, prop_pk),
        "allDeadlinesMet": all(j["deadlineMet"] for j in ordered_jobs),
        "flexibleJobsShifted": sum(1 for j in ordered_jobs if j["shiftedByHrs"] != 0),
    }
