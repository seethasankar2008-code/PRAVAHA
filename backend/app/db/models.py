from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class FacilityRecord(Base):
    __tablename__ = "facilities"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    short_name: Mapped[str] = mapped_column(String(32), nullable=False)
    region: Mapped[str] = mapped_column(String(120), nullable=False)
    climate_class: Mapped[str] = mapped_column(String(180), nullable=False)
    rack_count: Mapped[int] = mapped_column(Integer, nullable=False, default=16)
    max_it_capacity_kw: Mapped[float] = mapped_column(Float, nullable=False)
    max_cooling_capacity_kw: Mapped[float] = mapped_column(Float, nullable=False)
    base_ambient_temp_c: Mapped[float] = mapped_column(Float, nullable=False)
    base_humidity_pct: Mapped[float] = mapped_column(Float, nullable=False)
    base_carbon_intensity: Mapped[float] = mapped_column(Float, nullable=False)
    default_water_stress: Mapped[str] = mapped_column(String(16), nullable=False)
    water_cap_normal_lph: Mapped[float] = mapped_column(Float, nullable=False)
    water_cap_moderate_lph: Mapped[float] = mapped_column(Float, nullable=False)
    water_cap_severe_lph: Mapped[float] = mapped_column(Float, nullable=False)
    electricity_tariff_usd_kwh: Mapped[float] = mapped_column(Float, nullable=False)
    water_tariff_usd_kl: Mapped[float] = mapped_column(Float, nullable=False)
    default_cooling_strategy: Mapped[str] = mapped_column(String(24), nullable=False)
    power_overhead_factor: Mapped[float] = mapped_column(Float, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    hero_image: Mapped[str] = mapped_column(String(160), nullable=False)


class TelemetryRecord(Base):
    __tablename__ = "telemetry_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    facility_id: Mapped[str] = mapped_column(String(32), ForeignKey("facilities.id"), index=True)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    strategy_id: Mapped[str] = mapped_column(String(24), nullable=False)
    water_stress: Mapped[str] = mapped_column(String(16), nullable=False)
    it_power_kw: Mapped[float] = mapped_column(Float, nullable=False)
    cooling_power_kw: Mapped[float] = mapped_column(Float, nullable=False)
    total_power_kw: Mapped[float] = mapped_column(Float, nullable=False)
    pue: Mapped[float] = mapped_column(Float, nullable=False)
    wue: Mapped[float] = mapped_column(Float, nullable=False)
    inlet_temp_c: Mapped[float] = mapped_column(Float, nullable=False)
    ambient_temp_c: Mapped[float] = mapped_column(Float, nullable=False)
    humidity_pct: Mapped[float] = mapped_column(Float, nullable=False)
    water_flow_lph: Mapped[float] = mapped_column(Float, nullable=False)
    carbon_intensity: Mapped[float] = mapped_column(Float, nullable=False)
    workload_util_pct: Mapped[float] = mapped_column(Float, nullable=False)
    data_source: Mapped[str] = mapped_column(String(40), nullable=False, default="synthetic_model")


class SensorSampleRecord(Base):
    __tablename__ = "sensor_samples"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    facility_id: Mapped[str] = mapped_column(String(32), ForeignKey("facilities.id"), index=True)
    sensor_id: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    location: Mapped[str] = mapped_column(String(96), nullable=False)
    value: Mapped[float] = mapped_column(Float, nullable=False)
    unit: Mapped[str] = mapped_column(String(24), nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    data_source: Mapped[str] = mapped_column(String(40), nullable=False, default="http_ingest")


class DatasetImportRecord(Base):
    __tablename__ = "dataset_imports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    dataset_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    dataset_name: Mapped[str] = mapped_column(String(160), nullable=False)
    version: Mapped[str] = mapped_column(String(64), nullable=False)
    license: Mapped[str] = mapped_column(String(64), nullable=False)
    source_url: Mapped[str] = mapped_column(Text, nullable=False)
    file_name: Mapped[str] = mapped_column(String(160), nullable=False)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    row_count: Mapped[int] = mapped_column(Integer, nullable=False)
    min_time_us: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    max_time_us: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    timestamp_unit: Mapped[str] = mapped_column(String(96), nullable=False)
    resource_unit: Mapped[str] = mapped_column(String(120), nullable=False)
    imported_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")


class BorgTaskUsageRecord(Base):
    __tablename__ = "borg_task_usage"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    import_id: Mapped[int] = mapped_column(Integer, ForeignKey("dataset_imports.id"), index=True)
    start_time_us: Mapped[int] = mapped_column(BigInteger, nullable=False, index=True)
    end_time_us: Mapped[int] = mapped_column(BigInteger, nullable=False)
    job_id: Mapped[int] = mapped_column(BigInteger, nullable=False, index=True)
    task_index: Mapped[int] = mapped_column(Integer, nullable=False)
    machine_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    mean_cpu_usage_rate: Mapped[float | None] = mapped_column(Float, nullable=True)
    canonical_memory_usage: Mapped[float | None] = mapped_column(Float, nullable=True)
    assigned_memory_usage: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_cpu_usage: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_memory_usage: Mapped[float | None] = mapped_column(Float, nullable=True)
    mean_disk_io_time: Mapped[float | None] = mapped_column(Float, nullable=True)
    data_source: Mapped[str] = mapped_column(String(48), nullable=False, default="google_borg_2011_2")


class BorgJobEventRecord(Base):
    __tablename__ = "borg_job_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    import_id: Mapped[int] = mapped_column(Integer, ForeignKey("dataset_imports.id"), index=True)
    time_us: Mapped[int] = mapped_column(BigInteger, nullable=False, index=True)
    job_id: Mapped[int] = mapped_column(BigInteger, nullable=False, index=True)
    event_type: Mapped[int] = mapped_column(Integer, nullable=False)
    scheduling_class: Mapped[int | None] = mapped_column(Integer, nullable=True)
    missing_info: Mapped[str | None] = mapped_column(String(32), nullable=True)
    data_source: Mapped[str] = mapped_column(String(48), nullable=False, default="google_borg_2011_2")


class ScenarioRecord(Base):
    __tablename__ = "scenarios"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    facility_id: Mapped[str] = mapped_column(String(32), ForeignKey("facilities.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    conditions_json: Mapped[str] = mapped_column(Text, nullable=False)
    weights_json: Mapped[str] = mapped_column(Text, nullable=False)
    baseline_strategy_id: Mapped[str] = mapped_column(String(24), nullable=False)
    recommended_strategy_id: Mapped[str] = mapped_column(String(24), nullable=False)
    baseline_pue: Mapped[float] = mapped_column(Float, nullable=False)
    recommended_pue: Mapped[float] = mapped_column(Float, nullable=False)
    baseline_wue: Mapped[float] = mapped_column(Float, nullable=False)
    recommended_wue: Mapped[float] = mapped_column(Float, nullable=False)
    baseline_carbon_kg_hr: Mapped[float] = mapped_column(Float, nullable=False)
    recommended_carbon_kg_hr: Mapped[float] = mapped_column(Float, nullable=False)
    baseline_cost_hr: Mapped[float] = mapped_column(Float, nullable=False)
    recommended_cost_hr: Mapped[float] = mapped_column(Float, nullable=False)
    baseline_inlet_c: Mapped[float] = mapped_column(Float, nullable=False)
    recommended_inlet_c: Mapped[float] = mapped_column(Float, nullable=False)
    score: Mapped[float] = mapped_column(Float, nullable=False)
    data_source: Mapped[str] = mapped_column(String(40), nullable=False, default="synthetic_model")


class DecisionRecord(Base):
    __tablename__ = "decisions"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    facility_id: Mapped[str] = mapped_column(String(32), ForeignKey("facilities.id"), index=True)
    facility_name: Mapped[str] = mapped_column(String(64), nullable=False)
    water_stress: Mapped[str] = mapped_column(String(16), nullable=False)
    ambient_temp_c: Mapped[float] = mapped_column(Float, nullable=False)
    gpu_util_pct: Mapped[float] = mapped_column(Float, nullable=False)
    cpu_util_pct: Mapped[float] = mapped_column(Float, nullable=False)
    carbon_intensity: Mapped[float] = mapped_column(Float, nullable=False)
    initial_strategy: Mapped[str] = mapped_column(String(24), nullable=False)
    selected_strategy: Mapped[str] = mapped_column(String(24), nullable=False)
    alternatives_json: Mapped[str] = mapped_column(Text, nullable=False)
    score: Mapped[float] = mapped_column(Float, nullable=False)
    pue_before: Mapped[float] = mapped_column(Float, nullable=False)
    pue_after: Mapped[float] = mapped_column(Float, nullable=False)
    wue_before: Mapped[float] = mapped_column(Float, nullable=False)
    wue_after: Mapped[float] = mapped_column(Float, nullable=False)
    carbon_before_kg_hr: Mapped[float] = mapped_column(Float, nullable=False)
    carbon_after_kg_hr: Mapped[float] = mapped_column(Float, nullable=False)
    cost_before_hr: Mapped[float] = mapped_column(Float, nullable=False)
    cost_after_hr: Mapped[float] = mapped_column(Float, nullable=False)
    safety_status: Mapped[str] = mapped_column(String(16), nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    trade_off_summary: Mapped[str] = mapped_column(Text, nullable=False)
    origin: Mapped[str] = mapped_column(String(24), nullable=False, default="manual")
    data_source: Mapped[str] = mapped_column(String(40), nullable=False, default="synthetic_model")


class WorkloadJobRecord(Base):
    __tablename__ = "workload_jobs"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    cluster: Mapped[str] = mapped_column(String(24), nullable=False)
    job_type: Mapped[str] = mapped_column(String(24), nullable=False)
    power_kw: Mapped[float] = mapped_column(Float, nullable=False)
    duration_hrs: Mapped[int] = mapped_column(Integer, nullable=False)
    baseline_start_hr: Mapped[int] = mapped_column(Integer, nullable=False)
    earliest_start_hr: Mapped[int] = mapped_column(Integer, nullable=False)
    deadline_hr: Mapped[int] = mapped_column(Integer, nullable=False)
    priority: Mapped[str] = mapped_column(String(16), nullable=False)
    source_borg_job_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    is_real_trace: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    data_source: Mapped[str] = mapped_column(String(40), nullable=False, default="synthetic_model")
