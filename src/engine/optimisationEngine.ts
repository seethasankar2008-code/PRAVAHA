import {
  computeItLoadKw,
  evaluateCoolingStrategy,
  STRATEGY_ORDER,
} from './coolingEngine';
import type {
  CoolingStrategyEvaluation,
  CoolingStrategyId,
  FacilityProfile,
  ObjectiveScoreBreakdown,
  ObjectiveWeights,
  OperatingConditions,
  OptimisationResult,
  RankedStrategy,
  ResourceDelta,
} from './types';

export const DEFAULT_WEIGHTS: ObjectiveWeights = {
  energy: 25,
  water: 25,
  carbon: 20,
  performance: 15,
  cost: 15,
};

export function normalizeWeights(weights: ObjectiveWeights): ObjectiveWeights {
  const total =
    Math.max(0, weights.energy) +
    Math.max(0, weights.water) +
    Math.max(0, weights.carbon) +
    Math.max(0, weights.performance) +
    Math.max(0, weights.cost);
  if (total <= 0) {
    return { energy: 0.2, water: 0.2, carbon: 0.2, performance: 0.2, cost: 0.2 };
  }
  return {
    energy: Math.max(0, weights.energy) / total,
    water: Math.max(0, weights.water) / total,
    carbon: Math.max(0, weights.carbon) / total,
    performance: Math.max(0, weights.performance) / total,
    cost: Math.max(0, weights.cost) / total,
  };
}

function minMaxLowerBetter(val: number, min: number, max: number): number {
  const span = max - min;
  if (span < 1e-6) return 100;
  return Math.max(0, Math.min(100, ((max - val) / span) * 100));
}

function minMaxHigherBetter(val: number, min: number, max: number): number {
  const span = max - min;
  if (span < 1e-6) return 100;
  return Math.max(0, Math.min(100, ((val - min) / span) * 100));
}

function makeDelta(
  metric: string,
  unit: string,
  baseline: number,
  recommended: number,
  lowerIsBetter: boolean
): ResourceDelta {
  const delta = Math.round((recommended - baseline) * 100) / 100;
  const deltaPct =
    Math.abs(baseline) < 1e-6
      ? 0
      : Math.round(((recommended - baseline) / baseline) * 1000) / 10;
  let direction: ResourceDelta['direction'] = 'neutral';
  if (Math.abs(deltaPct) >= 0.4 || Math.abs(delta) >= 0.05) {
    if (lowerIsBetter) {
      direction = delta < 0 ? 'improved' : 'worsened';
    } else {
      direction = delta > 0 ? 'improved' : 'worsened';
    }
  }
  return { metric, unit, baseline, recommended, delta, deltaPct, direction, lowerIsBetter };
}

export function runOptimisation(
  facility: FacilityProfile,
  conditions: OperatingConditions,
  weights: ObjectiveWeights,
  baselineStrategyId: CoolingStrategyId
): OptimisationResult {
  const itLoadKw = computeItLoadKw(facility, conditions.cpuUtilPct, conditions.gpuUtilPct);
  const nw = normalizeWeights(weights);

  const evaluations: CoolingStrategyEvaluation[] = STRATEGY_ORDER.map((id) =>
    evaluateCoolingStrategy(id, facility, conditions, itLoadKw)
  );

  // Normalize across all 5 conceptual strategies so score shifts stay transparent & comparable
  const coolingVals = evaluations.map((e) => e.coolingPowerKw);
  const waterVals = evaluations.map((e) => e.waterConsumptionLph);
  const carbonVals = evaluations.map((e) => e.carbonKgPerHr);
  const perfVals = evaluations.map((e) => e.performanceFactorPct);
  const costVals = evaluations.map((e) => e.totalCostPerHr);

  const cMin = Math.min(...coolingVals),
    cMax = Math.max(...coolingVals);
  const wMin = Math.min(...waterVals),
    wMax = Math.max(...waterVals);
  const gMin = Math.min(...carbonVals),
    gMax = Math.max(...carbonVals);
  const pMin = Math.min(...perfVals),
    pMax = Math.max(...perfVals);
  const costMin = Math.min(...costVals),
    costMax = Math.max(...costVals);

  const rawRanked: RankedStrategy[] = evaluations.map((ev) => {
    const normalizedScores: ObjectiveScoreBreakdown = {
      energy: Math.round(minMaxLowerBetter(ev.coolingPowerKw, cMin, cMax) * 10) / 10,
      water: Math.round(minMaxLowerBetter(ev.waterConsumptionLph, wMin, wMax) * 10) / 10,
      carbon: Math.round(minMaxLowerBetter(ev.carbonKgPerHr, gMin, gMax) * 10) / 10,
      performance: Math.round(minMaxHigherBetter(ev.performanceFactorPct, pMin, pMax) * 10) / 10,
      cost: Math.round(minMaxLowerBetter(ev.totalCostPerHr, costMin, costMax) * 10) / 10,
    };

    const weightedContributions: ObjectiveScoreBreakdown = {
      energy: Math.round(normalizedScores.energy * nw.energy * 10) / 10,
      water: Math.round(normalizedScores.water * nw.water * 10) / 10,
      carbon: Math.round(normalizedScores.carbon * nw.carbon * 10) / 10,
      performance: Math.round(normalizedScores.performance * nw.performance * 10) / 10,
      cost: Math.round(normalizedScores.cost * nw.cost * 10) / 10,
    };

    const totalScore =
      Math.round(
        (weightedContributions.energy +
          weightedContributions.water +
          weightedContributions.carbon +
          weightedContributions.performance +
          weightedContributions.cost) *
          10
      ) / 10;

    return {
      evaluation: ev,
      normalizedScores,
      weightedContributions,
      totalScore,
      rank: null,
    };
  });

  const feasibleItems = rawRanked
    .filter((r) => r.evaluation.feasible)
    .sort((a, b) => b.totalScore - a.totalScore);
  const infeasibleItems = rawRanked
    .filter((r) => !r.evaluation.feasible)
    .sort((a, b) => b.totalScore - a.totalScore);

  feasibleItems.forEach((item, idx) => {
    item.rank = idx + 1;
  });

  const ranked = [...feasibleItems, ...infeasibleItems];
  const anyFallbackForced = feasibleItems.length === 0;
  const recommendedEntry = feasibleItems[0] ?? infeasibleItems[0];
  const recommended = recommendedEntry.evaluation;
  const baseline =
    evaluations.find((e) => e.id === baselineStrategyId) ?? evaluations[0];

  const deltas: ResourceDelta[] = [
    makeDelta('Cooling Power', 'kW', baseline.coolingPowerKw, recommended.coolingPowerKw, true),
    makeDelta('PUE', 'ratio', baseline.pue, recommended.pue, true),
    makeDelta('Water Demand', 'L/hr', baseline.waterConsumptionLph, recommended.waterConsumptionLph, true),
    makeDelta('WUE', 'L/kWh', baseline.wue, recommended.wue, true),
    makeDelta('Carbon Emissions', 'kgCO₂e/hr', baseline.carbonKgPerHr, recommended.carbonKgPerHr, true),
    makeDelta('Server Inlet Temp', '°C', baseline.inletTempC, recommended.inletTempC, true),
    makeDelta('Total OpEx', '$/hr', baseline.totalCostPerHr, recommended.totalCostPerHr, true),
    makeDelta('Compute Throughput', '%', baseline.performanceFactorPct, recommended.performanceFactorPct, false),
  ];

  const improvedResources = deltas.filter((d) => d.direction === 'improved');
  const worsenedResources = deltas.filter((d) => d.direction === 'worsened');
  const neutralResources = deltas.filter((d) => d.direction === 'neutral');

  const topDriver = (
    [
      ['energy efficiency', nw.energy],
      ['water conservation', nw.water],
      ['carbon reduction', nw.carbon],
      ['compute performance', nw.performance],
      ['operational cost', nw.cost],
    ] as [string, number][]
  ).sort((a, b) => b[1] - a[1])[0];

  const conditionSummary =
    `IT demand at ${itLoadKw.toFixed(0)} kW (CPU ${conditions.cpuUtilPct}%, GPU ${conditions.gpuUtilPct}%), ` +
    `ambient dry-bulb ${conditions.ambientTempC.toFixed(1)} °C at ${conditions.humidityPct}% RH, ` +
    `grid carbon ${conditions.carbonIntensity} gCO₂e/kWh, and ${conditions.waterStress.toUpperCase()} water-stress cap ` +
    `(${facility.waterCapLph[conditions.waterStress]} L/hr).`;

  const recommendedAction = anyFallbackForced
    ? `No single cooling strategy passes all hard constraints simultaneously. Closest candidate is ${recommended.name}; immediate flexible workload deferral is required to restore safety margins.`
    : recommended.id === baseline.id
      ? `Retain ${recommended.name} as the highest-ranked feasible strategy (score ${recommendedEntry.totalScore.toFixed(1)}/100) under the active ${topDriver[0]} weighting.`
      : `Select ${recommended.name} over ${baseline.name} (weighted score ${recommendedEntry.totalScore.toFixed(1)}/100) to satisfy safety and water caps while prioritising ${topDriver[0]}.`;

  const whyRecommended: string[] = [
    `Weighted objective score: ${recommendedEntry.totalScore.toFixed(1)} / 100 — Energy ${recommendedEntry.weightedContributions.energy.toFixed(1)}, Water ${recommendedEntry.weightedContributions.water.toFixed(1)}, Carbon ${recommendedEntry.weightedContributions.carbon.toFixed(1)}, Performance ${recommendedEntry.weightedContributions.performance.toFixed(1)}, Cost ${recommendedEntry.weightedContributions.cost.toFixed(1)}.`,
  ];

  if (!baseline.feasible) {
    whyRecommended.push(
      `Current baseline (${baseline.name}) fails hard feasibility constraint(s): ${baseline.blockingReasons.join('; ')}.`
    );
  }
  if (conditions.waterStress !== 'normal') {
    whyRecommended.push(
      `Under ${conditions.waterStress} water stress (cap ${facility.waterCapLph[conditions.waterStress]} L/hr), water-intensive open evaporative options are penalised or disqualified.`
    );
  }
  if (recommended.id === 'liquid' || recommended.id === 'hybrid') {
    whyRecommended.push(
      `High heat-rejection efficiency (COP ${recommended.cop.toFixed(2)}) limits inlet rise to ${recommended.inletTempC.toFixed(1)} °C (${recommended.thermalHeadroomC.toFixed(1)} °C margin below 32 °C limit).`
    );
  } else if (recommended.id === 'dry') {
    whyRecommended.push(
      `Near-zero water draw (${recommended.wue.toFixed(2)} L/kWh) preserves drought resilience, trading off against compressor electricity in warmer hours.`
    );
  }

  const assumptions: string[] = [
    'Transparent rule-based & min-max weighted utility model (no trained ML or deep-learning model claimed).',
    'ASHRAE thermal guidance modeled as 18–27 °C recommended, 32 °C allowable warning, >32 °C hard safety violation.',
    `Conceptual electricity tariff: $${facility.electricityTariffUsdPerKwh.toFixed(3)}/kWh; water tariff: $${facility.waterTariffUsdPerKL.toFixed(2)}/kL.`,
    'Cooling strategies represent conceptual facility design alternatives — physical retrofit is required before switching architectures.',
    'All hourly PUE, WUE, emissions, and cost figures are synthetic steady-state estimates derived from current parameters.',
  ];

  return {
    timestamp: new Date().toLocaleTimeString([], { hour12: false }),
    baselineStrategyId,
    recommendedStrategyId: recommended.id,
    baseline,
    recommended,
    ranked,
    normalizedWeights: nw,
    conditionSummary,
    recommendedAction,
    whyRecommended,
    improvedResources,
    worsenedResources,
    neutralResources,
    safetyChecks: recommended.constraints,
    assumptions,
    allFeasibleCount: feasibleItems.length,
    anyFallbackForced,
  };
}
