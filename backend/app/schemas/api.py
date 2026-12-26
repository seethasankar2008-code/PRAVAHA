from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

WaterStressLevel = Literal["normal", "moderate", "severe"]
CoolingStrategyId = Literal["air", "evaporative", "liquid", "dry", "hybrid"]
DataSourceKind = Literal["google_borg_2011_2", "synthetic_model", "http_ingest"]


class OperatingConditionsIn(BaseModel):
    cpuUtilPct: float = Field(ge=0, le=100, default=58)
    gpuUtilPct: float = Field(ge=0, le=100, default=68)
    ambientTempC: float = Field(ge=-10, le=55, default=30.5)
    humidityPct: float = Field(ge=5, le=99, default=54)
    waterStress: WaterStressLevel = "moderate"
    carbonIntensity: float = Field(ge=0, le=1500, default=620)
    coolingCapacityPct: float = Field(ge=40, le=150, default=95)
    deadlineTightness: float = Field(ge=0, le=100, default=30)


class ObjectiveWeightsIn(BaseModel):
    energy: float = Field(ge=0, le=100, default=25)
    water: float = Field(ge=0, le=100, default=25)
    carbon: float = Field(ge=0, le=100, default=20)
    performance: float = Field(ge=0, le=100, default=15)
    cost: float = Field(ge=0, le=100, default=15)


class EvaluateRequest(BaseModel):
    facilityId: str = "BLR-HYD-01"
    conditions: OperatingConditionsIn
    weights: ObjectiveWeightsIn = Field(default_factory=ObjectiveWeightsIn)
    baselineStrategyId: CoolingStrategyId = "evaporative"
    persistTelemetry: bool = False


class SensorIngestIn(BaseModel):
    facilityId: str = "BLR-HYD-01"
    sensorId: str = Field(min_length=2, max_length=32)
    category: str = Field(min_length=2, max_length=32)
    location: str = Field(min_length=2, max_length=96)
    value: float
    unit: str = Field(min_length=1, max_length=24)
    dataSource: str = "http_ingest"


class WorkloadJobCreateIn(BaseModel):
    id: str | None = None
    name: str = Field(min_length=2, max_length=120)
    cluster: Literal["GPU-A", "GPU-B", "CPU-Pool"] = "GPU-B"
    type: Literal["flexible", "deadline-sensitive"] = "flexible"
    powerKw: float = Field(gt=0, le=400)
    durationHrs: int = Field(ge=1, le=24)
    baselineStartHr: int = Field(ge=0, le=23)
    earliestStartHr: int = Field(ge=0, le=23)
    deadlineHr: int = Field(ge=1, le=24)
    priority: Literal["critical", "high", "standard"] = "standard"


class ScheduleRequest(BaseModel):
    facilityId: str = "BLR-HYD-01"
    conditions: OperatingConditionsIn
    strategyId: CoolingStrategyId = "evaporative"
    useBorgProfile: bool = False


class ScenarioCreateIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    facilityId: str = "BLR-HYD-01"
    conditions: OperatingConditionsIn
    weights: ObjectiveWeightsIn = Field(default_factory=ObjectiveWeightsIn)
    baselineStrategyId: CoolingStrategyId = "evaporative"


class DecisionCreateIn(BaseModel):
    facilityId: str = "BLR-HYD-01"
    conditions: OperatingConditionsIn
    weights: ObjectiveWeightsIn = Field(default_factory=ObjectiveWeightsIn)
    baselineStrategyId: CoolingStrategyId = "evaporative"
    origin: Literal["manual", "scenario", "presentation", "initial"] = "manual"


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    environment: str
    databaseDialect: str
    usingSqliteFallback: bool
    facilitiesCount: int
    telemetryCount: int
    scenariosCount: int
    decisionsCount: int
    borgUsageRows: int
    borgJobEventRows: int
    dataIntegrityNote: str
