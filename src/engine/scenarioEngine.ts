import { runOptimisation } from './optimisationEngine';
import type {
  CoolingStrategyId,
  FacilityProfile,
  ObjectiveWeights,
  OperatingConditions,
  OptimisationResult,
  SavedScenario,
} from './types';

let scenarioSeq = 1;

export function buildSavedScenario(
  name: string,
  facility: FacilityProfile,
  conditions: OperatingConditions,
  weights: ObjectiveWeights,
  baselineStrategyId: CoolingStrategyId
): { scenario: SavedScenario; result: OptimisationResult } {
  const result = runOptimisation(facility, conditions, weights, baselineStrategyId);
  const topEntry = result.ranked.find((r) => r.evaluation.id === result.recommendedStrategyId);
  const scenario: SavedScenario = {
    id: `SCN-${String(scenarioSeq++).padStart(2, '0')}-${Date.now().toString(36).slice(-4).toUpperCase()}`,
    name,
    createdAt: new Date().toLocaleTimeString([], { hour12: false }),
    facilityId: facility.id,
    conditions: { ...conditions },
    weights: { ...weights },
    baselineStrategyId,
    recommendedStrategyId: result.recommendedStrategyId,
    baselinePue: result.baseline.pue,
    recommendedPue: result.recommended.pue,
    baselineWue: result.baseline.wue,
    recommendedWue: result.recommended.wue,
    baselineCarbonKgHr: result.baseline.carbonKgPerHr,
    recommendedCarbonKgHr: result.recommended.carbonKgPerHr,
    baselineCostHr: result.baseline.totalCostPerHr,
    recommendedCostHr: result.recommended.totalCostPerHr,
    baselineInletC: result.baseline.inletTempC,
    recommendedInletC: result.recommended.inletTempC,
    score: topEntry?.totalScore ?? 0,
  };
  return { scenario, result };
}
