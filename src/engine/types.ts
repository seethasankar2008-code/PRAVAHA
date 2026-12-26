export type NavPageId =
  | 'command'
  | 'twin'
  | 'sensors'
  | 'resource'
  | 'cooling'
  | 'workloads'
  | 'analytics'
  | 'scenarios'
  | 'history'
  | 'reports';

export type WaterStressLevel = 'normal' | 'moderate' | 'severe';

export type CoolingStrategyId = 'air' | 'evaporative' | 'liquid' | 'dry' | 'hybrid';

export type ConstraintStatus = 'pass' | 'warning' | 'fail';

export interface FacilityProfile {
  id: string;
  name: string;
  shortName: string;
  region: string;
  climateClass: string;
  rackCount: number;
  maxItCapacityKw: number;
  maxCoolingCapacityKw: number;
  baseAmbientTempC: number;
  baseHumidityPct: number;
  baseCarbonIntensity: number; // gCO2e/kWh
  defaultWaterStress: WaterStressLevel;
  waterCapLph: Record<WaterStressLevel, number>;
  electricityTariffUsdPerKwh: number;
  waterTariffUsdPerKL: number;
  defaultCoolingStrategy: CoolingStrategyId;
  powerOverheadFactor: number; // UPS + PDU + lighting fraction of IT load
  description: string;
  heroImage: string;
}

export interface RackUnit {
  id: string;
  label: string;
  zone: 'A' | 'B';
  row: 1 | 2;
  col: number; // 1..4
  type: 'gpu-training' | 'gpu-inference' | 'cpu-compute' | 'storage';
  ratedKw: number;
  cpuUtilPct: number;
  gpuUtilPct: number;
  powerKw: number;
  inletTempC: number;
  outletTempC: number;
  coolingDemandKw: number;
  coolingSharePct: number;
  sensorStatus: 'online' | 'warning' | 'fault';
  lastSampleAt: string;
}

export interface SensorReading {
  id: string;
  name: string;
  category:
    | 'Temperature'
    | 'Humidity'
    | 'Power'
    | 'Compute'
    | 'Cooling'
    | 'Water'
    | 'Ambient';
  location: string;
  value: number;
  unit: string;
  minSafe: number;
  maxSafe: number;
  warnHigh: number;
  status: 'normal' | 'warning' | 'critical';
  deltaPerTick: number;
  history: { t: string; v: number }[];
}

export interface TelemetryPoint {
  time: string;
  itPowerKw: number;
  coolingPowerKw: number;
  totalPowerKw: number;
  pue: number;
  wue: number;
  inletTempC: number;
  ambientTempC: number;
  humidityPct: number;
  waterFlowLph: number;
  carbonIntensity: number;
  workloadUtilPct: number;
}

export interface OperationalAlert {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  category: 'Thermal' | 'Water' | 'Carbon' | 'Power' | 'Safety';
  title: string;
  detail: string;
  timestamp: string;
  source: string;
}

export interface OperatingConditions {
  cpuUtilPct: number;
  gpuUtilPct: number;
  ambientTempC: number;
  humidityPct: number;
  waterStress: WaterStressLevel;
  carbonIntensity: number; // gCO2e/kWh
  coolingCapacityPct: number; // % of facility rated cooling available
  deadlineTightness: number; // 0 (relaxed) .. 100 (strict)
}

export interface ObjectiveWeights {
  energy: number;
  water: number;
  carbon: number;
  performance: number;
  cost: number;
}

export interface ConstraintCheck {
  id: string;
  label: string;
  limitText: string;
  actualText: string;
  status: ConstraintStatus;
  explanation: string;
}

export interface CoolingStrategyEvaluation {
  id: CoolingStrategyId;
  name: string;
  shortName: string;
  architecture: string;
  image: string;
  imageCaption: string;
  coolingPowerKw: number;
  totalPowerKw: number;
  pue: number;
  waterConsumptionLph: number;
  wue: number; // L/kWh IT
  inletTempC: number;
  thermalHeadroomC: number;
  cop: number;
  carbonKgPerHr: number;
  electricityCostPerHr: number;
  waterCostPerHr: number;
  maintenanceCostPerHr: number;
  totalCostPerHr: number;
  performanceFactorPct: number; // 100% = zero thermal throttling
  feasible: boolean;
  blockingReasons: string[];
  constraints: ConstraintCheck[];
  pros: string[];
  cons: string[];
  applicabilityNote: string;
}

export interface ObjectiveScoreBreakdown {
  energy: number;
  water: number;
  carbon: number;
  performance: number;
  cost: number;
}

export interface RankedStrategy {
  evaluation: CoolingStrategyEvaluation;
  normalizedScores: ObjectiveScoreBreakdown;
  weightedContributions: ObjectiveScoreBreakdown;
  totalScore: number; // 0..100
  rank: number | null; // null if infeasible
}

export interface ResourceDelta {
  metric: string;
  unit: string;
  baseline: number;
  recommended: number;
  delta: number;
  deltaPct: number;
  direction: 'improved' | 'worsened' | 'neutral';
  lowerIsBetter: boolean;
}

export interface OptimisationResult {
  timestamp: string;
  baselineStrategyId: CoolingStrategyId;
  recommendedStrategyId: CoolingStrategyId;
  baseline: CoolingStrategyEvaluation;
  recommended: CoolingStrategyEvaluation;
  ranked: RankedStrategy[];
  normalizedWeights: ObjectiveWeights;
  conditionSummary: string;
  recommendedAction: string;
  whyRecommended: string[];
  improvedResources: ResourceDelta[];
  worsenedResources: ResourceDelta[];
  neutralResources: ResourceDelta[];
  safetyChecks: ConstraintCheck[];
  assumptions: string[];
  allFeasibleCount: number;
  anyFallbackForced: boolean;
}

export interface WorkloadJob {
  id: string;
  name: string;
  cluster: 'GPU-A' | 'GPU-B' | 'CPU-Pool';
  type: 'flexible' | 'deadline-sensitive';
  powerKw: number;
  durationHrs: number;
  baselineStartHr: number; // 0..23
  earliestStartHr: number;
  deadlineHr: number; // exclusive end hour (<=24)
  priority: 'critical' | 'high' | 'standard';
}

export interface ScheduledJobResult {
  job: WorkloadJob;
  baselineStartHr: number;
  baselineEndHr: number;
  proposedStartHr: number;
  proposedEndHr: number;
  shiftedByHrs: number;
  baselineCarbonKg: number;
  proposedCarbonKg: number;
  baselineWaterL: number;
  proposedWaterL: number;
  baselineEnergyKwh: number;
  proposedEnergyKwh: number;
  baselinePeakTempC: number;
  proposedPeakTempC: number;
  deadlineMet: boolean;
  reason: string;
}

export interface HourlyGridProfile {
  hour: number;
  label: string;
  carbonIntensity: number;
  ambientTempC: number;
  humidityPct: number;
  coolingHeadroomFactor: number;
  baselineKw: number;
  proposedKw: number;
  baselineCarbonKg: number;
  proposedCarbonKg: number;
}

export interface WorkloadScheduleSummary {
  jobs: ScheduledJobResult[];
  hourly: HourlyGridProfile[];
  baselineTotalCarbonKg: number;
  proposedTotalCarbonKg: number;
  baselineTotalWaterL: number;
  proposedTotalWaterL: number;
  baselinePeakKw: number;
  proposedPeakKw: number;
  carbonDeltaPct: number;
  waterDeltaPct: number;
  peakKwDeltaPct: number;
  allDeadlinesMet: boolean;
  flexibleJobsShifted: number;
}

export interface SavedScenario {
  id: string;
  name: string;
  createdAt: string;
  facilityId: string;
  conditions: OperatingConditions;
  weights: ObjectiveWeights;
  baselineStrategyId: CoolingStrategyId;
  recommendedStrategyId: CoolingStrategyId;
  baselinePue: number;
  recommendedPue: number;
  baselineWue: number;
  recommendedWue: number;
  baselineCarbonKgHr: number;
  recommendedCarbonKgHr: number;
  baselineCostHr: number;
  recommendedCostHr: number;
  baselineInletC: number;
  recommendedInletC: number;
  score: number;
}

export interface DecisionRecord {
  id: string;
  timestamp: string;
  facilityId: string;
  facilityName: string;
  waterStress: WaterStressLevel;
  ambientTempC: number;
  gpuUtilPct: number;
  cpuUtilPct: number;
  carbonIntensity: number;
  initialStrategy: CoolingStrategyId;
  selectedStrategy: CoolingStrategyId;
  alternativeStrategies: { id: CoolingStrategyId; score: number; feasible: boolean }[];
  score: number;
  pueBefore: number;
  pueAfter: number;
  wueBefore: number;
  wueAfter: number;
  carbonBeforeKgHr: number;
  carbonAfterKgHr: number;
  costBeforeHr: number;
  costAfterHr: number;
  safetyStatus: 'PASS' | 'WARNING' | 'FAIL';
  explanation: string;
  tradeOffSummary: string;
  origin: 'manual' | 'scenario' | 'presentation' | 'initial';
}

export interface SimulationState {
  facilityId: string;
  running: boolean;
  tickCount: number;
  currentTimeLabel: string;
  conditions: OperatingConditions;
  activeStrategyId: CoolingStrategyId;
  weights: ObjectiveWeights;
  racks: RackUnit[];
  sensors: SensorReading[];
  history: TelemetryPoint[];
  alerts: OperationalAlert[];
  lastOptimisation: OptimisationResult | null;
  scenarios: SavedScenario[];
  decisionHistory: DecisionRecord[];
}
