"""Initial PRAVAHA Phase 1 schema (PostgreSQL + SQLite compatible)

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-26
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "facilities",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("short_name", sa.String(32), nullable=False),
        sa.Column("region", sa.String(120), nullable=False),
        sa.Column("climate_class", sa.String(180), nullable=False),
        sa.Column("rack_count", sa.Integer(), nullable=False, server_default="16"),
        sa.Column("max_it_capacity_kw", sa.Float(), nullable=False),
        sa.Column("max_cooling_capacity_kw", sa.Float(), nullable=False),
        sa.Column("base_ambient_temp_c", sa.Float(), nullable=False),
        sa.Column("base_humidity_pct", sa.Float(), nullable=False),
        sa.Column("base_carbon_intensity", sa.Float(), nullable=False),
        sa.Column("default_water_stress", sa.String(16), nullable=False),
        sa.Column("water_cap_normal_lph", sa.Float(), nullable=False),
        sa.Column("water_cap_moderate_lph", sa.Float(), nullable=False),
        sa.Column("water_cap_severe_lph", sa.Float(), nullable=False),
        sa.Column("electricity_tariff_usd_kwh", sa.Float(), nullable=False),
        sa.Column("water_tariff_usd_kl", sa.Float(), nullable=False),
        sa.Column("default_cooling_strategy", sa.String(24), nullable=False),
        sa.Column("power_overhead_factor", sa.Float(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("hero_image", sa.String(160), nullable=False),
    )

    op.create_table(
        "telemetry_records",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("facility_id", sa.String(32), sa.ForeignKey("facilities.id"), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("strategy_id", sa.String(24), nullable=False),
        sa.Column("water_stress", sa.String(16), nullable=False),
        sa.Column("it_power_kw", sa.Float(), nullable=False),
        sa.Column("cooling_power_kw", sa.Float(), nullable=False),
        sa.Column("total_power_kw", sa.Float(), nullable=False),
        sa.Column("pue", sa.Float(), nullable=False),
        sa.Column("wue", sa.Float(), nullable=False),
        sa.Column("inlet_temp_c", sa.Float(), nullable=False),
        sa.Column("ambient_temp_c", sa.Float(), nullable=False),
        sa.Column("humidity_pct", sa.Float(), nullable=False),
        sa.Column("water_flow_lph", sa.Float(), nullable=False),
        sa.Column("carbon_intensity", sa.Float(), nullable=False),
        sa.Column("workload_util_pct", sa.Float(), nullable=False),
        sa.Column("data_source", sa.String(40), nullable=False, server_default="synthetic_model"),
    )
    op.create_index("ix_telemetry_records_facility_id", "telemetry_records", ["facility_id"])
    op.create_index("ix_telemetry_records_recorded_at", "telemetry_records", ["recorded_at"])

    op.create_table(
        "sensor_samples",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("facility_id", sa.String(32), sa.ForeignKey("facilities.id"), nullable=False),
        sa.Column("sensor_id", sa.String(32), nullable=False),
        sa.Column("category", sa.String(32), nullable=False),
        sa.Column("location", sa.String(96), nullable=False),
        sa.Column("value", sa.Float(), nullable=False),
        sa.Column("unit", sa.String(24), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("data_source", sa.String(40), nullable=False, server_default="http_ingest"),
    )
    op.create_index("ix_sensor_samples_facility_id", "sensor_samples", ["facility_id"])
    op.create_index("ix_sensor_samples_sensor_id", "sensor_samples", ["sensor_id"])

    op.create_table(
        "dataset_imports",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("dataset_id", sa.String(64), nullable=False),
        sa.Column("dataset_name", sa.String(160), nullable=False),
        sa.Column("version", sa.String(64), nullable=False),
        sa.Column("license", sa.String(64), nullable=False),
        sa.Column("source_url", sa.Text(), nullable=False),
        sa.Column("file_name", sa.String(160), nullable=False),
        sa.Column("sha256", sa.String(64), nullable=False),
        sa.Column("row_count", sa.Integer(), nullable=False),
        sa.Column("min_time_us", sa.BigInteger(), nullable=True),
        sa.Column("max_time_us", sa.BigInteger(), nullable=True),
        sa.Column("timestamp_unit", sa.String(96), nullable=False),
        sa.Column("resource_unit", sa.String(120), nullable=False),
        sa.Column("imported_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("notes", sa.Text(), nullable=False, server_default=""),
    )

    op.create_table(
        "borg_task_usage",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("import_id", sa.Integer(), sa.ForeignKey("dataset_imports.id"), nullable=False),
        sa.Column("start_time_us", sa.BigInteger(), nullable=False),
        sa.Column("end_time_us", sa.BigInteger(), nullable=False),
        sa.Column("job_id", sa.BigInteger(), nullable=False),
        sa.Column("task_index", sa.Integer(), nullable=False),
        sa.Column("machine_id", sa.BigInteger(), nullable=True),
        sa.Column("mean_cpu_usage_rate", sa.Float(), nullable=True),
        sa.Column("canonical_memory_usage", sa.Float(), nullable=True),
        sa.Column("assigned_memory_usage", sa.Float(), nullable=True),
        sa.Column("max_cpu_usage", sa.Float(), nullable=True),
        sa.Column("max_memory_usage", sa.Float(), nullable=True),
        sa.Column("mean_disk_io_time", sa.Float(), nullable=True),
        sa.Column("data_source", sa.String(48), nullable=False, server_default="google_borg_2011_2"),
    )
    op.create_index("ix_borg_task_usage_job_id", "borg_task_usage", ["job_id"])
    op.create_index("ix_borg_task_usage_start_time_us", "borg_task_usage", ["start_time_us"])

    op.create_table(
        "borg_job_events",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("import_id", sa.Integer(), sa.ForeignKey("dataset_imports.id"), nullable=False),
        sa.Column("time_us", sa.BigInteger(), nullable=False),
        sa.Column("job_id", sa.BigInteger(), nullable=False),
        sa.Column("event_type", sa.Integer(), nullable=False),
        sa.Column("scheduling_class", sa.Integer(), nullable=True),
        sa.Column("missing_info", sa.String(32), nullable=True),
        sa.Column("data_source", sa.String(48), nullable=False, server_default="google_borg_2011_2"),
    )
    op.create_index("ix_borg_job_events_job_id", "borg_job_events", ["job_id"])

    op.create_table(
        "scenarios",
        sa.Column("id", sa.String(48), primary_key=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("facility_id", sa.String(32), sa.ForeignKey("facilities.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("conditions_json", sa.Text(), nullable=False),
        sa.Column("weights_json", sa.Text(), nullable=False),
        sa.Column("baseline_strategy_id", sa.String(24), nullable=False),
        sa.Column("recommended_strategy_id", sa.String(24), nullable=False),
        sa.Column("baseline_pue", sa.Float(), nullable=False),
        sa.Column("recommended_pue", sa.Float(), nullable=False),
        sa.Column("baseline_wue", sa.Float(), nullable=False),
        sa.Column("recommended_wue", sa.Float(), nullable=False),
        sa.Column("baseline_carbon_kg_hr", sa.Float(), nullable=False),
        sa.Column("recommended_carbon_kg_hr", sa.Float(), nullable=False),
        sa.Column("baseline_cost_hr", sa.Float(), nullable=False),
        sa.Column("recommended_cost_hr", sa.Float(), nullable=False),
        sa.Column("baseline_inlet_c", sa.Float(), nullable=False),
        sa.Column("recommended_inlet_c", sa.Float(), nullable=False),
        sa.Column("score", sa.Float(), nullable=False),
        sa.Column("data_source", sa.String(40), nullable=False, server_default="synthetic_model"),
    )

    op.create_table(
        "decisions",
        sa.Column("id", sa.String(48), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("facility_id", sa.String(32), sa.ForeignKey("facilities.id"), nullable=False),
        sa.Column("facility_name", sa.String(64), nullable=False),
        sa.Column("water_stress", sa.String(16), nullable=False),
        sa.Column("ambient_temp_c", sa.Float(), nullable=False),
        sa.Column("gpu_util_pct", sa.Float(), nullable=False),
        sa.Column("cpu_util_pct", sa.Float(), nullable=False),
        sa.Column("carbon_intensity", sa.Float(), nullable=False),
        sa.Column("initial_strategy", sa.String(24), nullable=False),
        sa.Column("selected_strategy", sa.String(24), nullable=False),
        sa.Column("alternatives_json", sa.Text(), nullable=False),
        sa.Column("score", sa.Float(), nullable=False),
        sa.Column("pue_before", sa.Float(), nullable=False),
        sa.Column("pue_after", sa.Float(), nullable=False),
        sa.Column("wue_before", sa.Float(), nullable=False),
        sa.Column("wue_after", sa.Float(), nullable=False),
        sa.Column("carbon_before_kg_hr", sa.Float(), nullable=False),
        sa.Column("carbon_after_kg_hr", sa.Float(), nullable=False),
        sa.Column("cost_before_hr", sa.Float(), nullable=False),
        sa.Column("cost_after_hr", sa.Float(), nullable=False),
        sa.Column("safety_status", sa.String(16), nullable=False),
        sa.Column("explanation", sa.Text(), nullable=False),
        sa.Column("trade_off_summary", sa.Text(), nullable=False),
        sa.Column("origin", sa.String(24), nullable=False, server_default="manual"),
        sa.Column("data_source", sa.String(40), nullable=False, server_default="synthetic_model"),
    )

    op.create_table(
        "workload_jobs",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("cluster", sa.String(24), nullable=False),
        sa.Column("job_type", sa.String(24), nullable=False),
        sa.Column("power_kw", sa.Float(), nullable=False),
        sa.Column("duration_hrs", sa.Integer(), nullable=False),
        sa.Column("baseline_start_hr", sa.Integer(), nullable=False),
        sa.Column("earliest_start_hr", sa.Integer(), nullable=False),
        sa.Column("deadline_hr", sa.Integer(), nullable=False),
        sa.Column("priority", sa.String(16), nullable=False),
        sa.Column("source_borg_job_id", sa.BigInteger(), nullable=True),
        sa.Column("is_real_trace", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("data_source", sa.String(40), nullable=False, server_default="synthetic_model"),
    )


def downgrade() -> None:
    for tbl in [
        "workload_jobs",
        "decisions",
        "scenarios",
        "borg_job_events",
        "borg_task_usage",
        "dataset_imports",
        "sensor_samples",
        "telemetry_records",
        "facilities",
    ]:
        op.drop_table(tbl)
