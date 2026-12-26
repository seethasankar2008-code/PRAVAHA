from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import FacilityRecord, WorkloadJobRecord
from app.db.session import get_db
from app.schemas.api import ScheduleRequest, WorkloadJobCreateIn
from app.services.dataset_service import get_borg_summary, import_borg_processed_files
from app.services.scheduler import simulate_schedule

router = APIRouter(prefix="/api/workloads", tags=["workloads"])


@router.get("")
def list_workloads(db: Session = Depends(get_db)) -> dict[str, Any]:
    rows = db.execute(select(WorkloadJobRecord).order_by(WorkloadJobRecord.id)).scalars().all()
    return {
        "count": len(rows),
        "jobs": [
            {
                "id": j.id,
                "name": j.name,
                "cluster": j.cluster,
                "type": j.job_type,
                "powerKw": j.power_kw,
                "durationHrs": j.duration_hrs,
                "baselineStartHr": j.baseline_start_hr,
                "earliestStartHr": j.earliest_start_hr,
                "deadlineHr": j.deadline_hr,
                "priority": j.priority,
                "sourceBorgJobId": str(j.source_borg_job_id) if j.source_borg_job_id else None,
                "dataSource": j.data_source,
            }
            for j in rows
        ],
    }


@router.post("", status_code=201)
def create_workload(payload: WorkloadJobCreateIn, db: Session = Depends(get_db)) -> dict[str, Any]:
    if payload.deadlineHr < payload.earliestStartHr + payload.durationHrs:
        raise HTTPException(
            status_code=422,
            detail="deadlineHr must be >= earliestStartHr + durationHrs so the job is schedulable.",
        )
    job_id = payload.id or f"JOB-{uuid.uuid4().hex[:6].upper()}"
    rec = WorkloadJobRecord(
        id=job_id,
        name=payload.name,
        cluster=payload.cluster,
        job_type=payload.type,
        power_kw=payload.powerKw,
        duration_hrs=payload.durationHrs,
        baseline_start_hr=payload.baselineStartHr,
        earliest_start_hr=payload.earliestStartHr,
        deadline_hr=payload.deadlineHr,
        priority=payload.priority,
        is_real_trace=False,
        data_source="synthetic_model",
    )
    db.add(rec)
    db.commit()
    return {"id": rec.id, "status": "created"}


@router.post("/schedule")
def schedule_workloads(req: ScheduleRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    fac = db.get(FacilityRecord, req.facilityId)
    if fac is None:
        raise HTTPException(status_code=404, detail=f"Facility {req.facilityId} not found")
    return simulate_schedule(
        db, fac, req.conditions.model_dump(), req.strategyId, req.useBorgProfile
    )


@router.get("/traces/summary")
def borg_trace_summary(db: Session = Depends(get_db)) -> dict[str, Any]:
    return get_borg_summary(db)


@router.post("/traces/import")
def trigger_borg_import(db: Session = Depends(get_db)) -> dict[str, Any]:
    return import_borg_processed_files(db)
