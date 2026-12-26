import type {
  ConstraintCheck,
  CoolingStrategyEvaluation,
  CoolingStrategyId,
  FacilityProfile,
  OperatingConditions,
} from './types';

export interface StrategyMeta {
  id: CoolingStrategyId;
  name: string;
  shortName: string;
  architecture: string;
  image: string;
  imageCaption: string;
  baseCop: number;
  ambientPenaltyPerC: number;
  waterLitresPerKwhHeat: number; // baseline makeup evaporation + blowdown at reference approach
  approachTempC: number; // inlet - baseline supply offset
  maxRackKwDensity: number; // practical conceptual ceiling
  maintenanceUsdPerHr: number;
  pros: string[];
  cons: string[];
  applicabilityNote: string;
}

export const STRATEGY_META: Record<CoolingStrategyId, StrategyMeta> = {
  air: {
    id: 'air',
    name: 'Precision Air Cooling',
    shortName: 'Air',
    architecture: 'CRAC / CRAH Raised-Floor + DX / Chilled-Water Loop',
    image: '/assets/cern-aisle.jpg',
    imageCaption: 'Containment aisle representing conventional precision air distribution.',
    baseCop: 3.15,
    ambientPenaltyPerC: 0.055,
    waterLitresPerKwhHeat: 0.18, // minor humidifier / coil purge make-up
    approachTempC: 2.8,
    maxRackKwDensity: 26,
    maintenanceUsdPerHr: 1.4,
    pros: [
      'Lowest capital complexity and familiar operations workflow',
      'Minimal direct on-site water withdrawal compared to open cooling towers',
    ],
    cons: [
      'Fan power scales steeply under high GPU rack densities (>25 kW/rack)',
      'Higher compressor lift penalty during hot ambient afternoons',
    ],
    applicabilityNote:
      'Conceptual reference baseline for legacy or mixed CPU/inference halls. Not typically viable alone for sustained ultra-dense GPU clusters.',
  },
  evaporative: {
    id: 'evaporative',
    name: 'Evaporative Cooling',
    shortName: 'Evaporative',
    architecture: 'Open Cooling Tower + Indirect/Direct Evaporative Assist',
    image: '/assets/cooling-tower.jpg',
    imageCaption: 'Rooftop evaporative cooling tower plant.',
    baseCop: 4.55,
    ambientPenaltyPerC: 0.032,
    waterLitresPerKwhHeat: 1.75,
    approachTempC: 1.4,
    maxRackKwDensity: 34,
    maintenanceUsdPerHr: 2.85,
    pros: [
      'High thermodynamic efficiency in warm, low-humidity climates',
      'Strong chiller electricity reduction relative to air-only compression',
    ],
    cons: [
      'Significant evaporative and blowdown water consumption (elevated WUE)',
      'Vulnerable to municipal water-stress restrictions and high wet-bulb humidity',
    ],
    applicabilityNote:
      'Conceptual water-cooled strategy. Requires reliable water supply and water treatment chemistry controls.',
  },
  liquid: {
    id: 'liquid',
    name: 'Direct-to-Chip Liquid',
    shortName: 'Liquid',
    architecture: 'Warm-Water CDU + Cold Plates + Rear-Door Heat Exchanger',
    image: '/assets/liquid-cooling.jpg',
    imageCaption: 'Warm-water direct liquid cooling cluster (LRZ CooLMUC reference photo).',
    baseCop: 5.2,
    ambientPenaltyPerC: 0.025,
    waterLitresPerKwhHeat: 0.32, // closed-loop glycol/water + small trim dry/hybrid tower
    approachTempC: 0.6,
    maxRackKwDensity: 65,
    maintenanceUsdPerHr: 4.1,
    pros: [
      'Highest heat capture density and lowest thermal resistance at GPU die',
      'Low on-site water usage when paired with warm-water closed-loop rejection',
    ],
    cons: [
      'Higher maintenance overhead, leak-detection requirements, and retrofit cost',
      'Still needs residual air cooling (~15–20%) for non-cold-plated components',
    ],
    applicabilityNote:
      'Conceptual direct-to-chip architecture. Cannot be toggled instantaneously on an air-only hall; requires CDU and manifold hardware.',
  },
  dry: {
    id: 'dry',
    name: 'Dry Cooling',
    shortName: 'Dry',
    architecture: 'Closed-Loop Air-Cooled Chiller + Dry Cooler Free-Cooling',
    image: '/assets/air-chiller.jpg',
    imageCaption: 'Air-cooled dry liquid chiller rejecting heat directly to ambient air.',
    baseCop: 3.35,
    ambientPenaltyPerC: 0.068,
    waterLitresPerKwhHeat: 0.04, // near-zero makeup, periodic closed-loop flushing only
    approachTempC: 3.2,
    maxRackKwDensity: 30,
    maintenanceUsdPerHr: 1.95,
    pros: [
      'Near-zero operational water consumption (ideal for severe drought caps)',
      'Resilient to municipal water curtailment and eliminates tower legionella risk',
    ],
    cons: [
      'Higher electrical demand and peak PUE during hot ambient temperatures',
      'Limited thermal headroom above 36–39 °C ambient dry-bulb without oversizing',
    ],
    applicabilityNote:
      'Conceptual zero-evaporation option. Trade-off shifts burden from water (WUE) to grid electricity and carbon emissions (PUE).',
  },
  hybrid: {
    id: 'hybrid',
    name: 'Hybrid Adiabatic + Liquid',
    shortName: 'Hybrid',
    architecture: 'Closed-Loop Liquid Assist + Trim Adiabatic Dry/Wet Switching',
    image: '/assets/chiller-plant.jpg',
    imageCaption: 'Multi-mode district cooling chiller plant illustrating hybrid rejection.',
    baseCop: 4.45,
    ambientPenaltyPerC: 0.036,
    waterLitresPerKwhHeat: 0.68,
    approachTempC: 1.1,
    maxRackKwDensity: 52,
    maintenanceUsdPerHr: 3.35,
    pros: [
      'Balances PUE and WUE by engaging evaporative trim only during thermal peaks',
      'Flexible operating envelope across moderate water-stress conditions',
    ],
    cons: [
      'Higher controls complexity across dry/wet transition valves and sensors',
      'Slightly higher electricity use than liquid-only or pure evaporative in ideal weather',
    ],
    applicabilityNote:
      'Conceptual staged strategy balancing seasonal water stress and peak ambient heat loads.',
  },
};

export const STRATEGY_ORDER: CoolingStrategyId[] = [
  'air',
  'evaporative',
  'liquid',
  'dry',
  'hybrid',
];

/**
 * Stull (2011) empirical wet-bulb approximation valid for RH 5%–99% and T -20..50 °C.
 */
export function estimateWetBulbC(dryBulbC: number, rhPct: number): number {
  const T = dryBulbC;
  const RH = Math.max(5, Math.min(99, rhPct));
  return (
    T * Math.atan(0.151977 * Math.pow(RH + 8.313659, 0.5)) +
    Math.atan(T + RH) -
    Math.atan(RH - 1.676331) +
    0.00391838 * Math.pow(RH, 1.5) * Math.atan(0.023101 * RH) -
    4.686035
  );
}

/**
 * Compute IT electrical load (kW) from facility rated capacity and CPU/GPU utilisation.
 * Assumes ~38% static/idle baseline draw plus dynamic scaling weighted toward GPUs (65%).
 */
export function computeItLoadKw(
  facility: FacilityProfile,
  cpuUtilPct: number,
  gpuUtilPct: number
): number {
  const weightedUtil = 0.35 * (cpuUtilPct / 100) + 0.65 * (gpuUtilPct / 100);
  const idleFraction = 0.28;
  const loadFraction = Math.min(1.0, idleFraction + (1 - idleFraction) * weightedUtil);
  return Math.round(facility.maxItCapacityKw * loadFraction * 10) / 10;
}

export function evaluateCoolingStrategy(
  strategyId: CoolingStrategyId,
  facility: FacilityProfile,
  conditions: OperatingConditions,
  itLoadKw: number
): CoolingStrategyEvaluation {
  const meta = STRATEGY_META[strategyId];
  const wetBulbC = estimateWetBulbC(conditions.ambientTempC, conditions.humidityPct);
  const avgRackKw = itLoadKw / facility.rackCount;
  const heatLoadKw = itLoadKw * 1.03; // IT + minor internal rack distribution losses
  const availableCoolingKw =
    facility.maxCoolingCapacityKw * Math.max(0.4, conditions.coolingCapacityPct / 100);

  // Ambient reference at 22 °C dry-bulb
  const ambientDelta = conditions.ambientTempC - 22;

  // Humidity penalty mainly affects evaporative & adiabatic heat rejection
  const humidityFactor =
    strategyId === 'evaporative'
      ? Math.max(0.72, 1 - (conditions.humidityPct - 35) * 0.0045)
      : strategyId === 'hybrid'
        ? Math.max(0.84, 1 - (conditions.humidityPct - 45) * 0.0022)
        : 1.0;

  // Effective Coefficient of Performance (COP)
  let rawCop = meta.baseCop - Math.max(-0.9, ambientDelta * meta.ambientPenaltyPerC);
  if (strategyId === 'evaporative' || strategyId === 'hybrid') {
    rawCop *= humidityFactor;
  }
  // Free-cooling bonus in cool maritime conditions
  if (strategyId === 'dry' && conditions.ambientTempC < 16) {
    rawCop += (16 - conditions.ambientTempC) * 0.14;
  }
  if (strategyId === 'air' && conditions.ambientTempC < 15) {
    rawCop += (15 - conditions.ambientTempC) * 0.08;
  }
  const cop = Math.max(1.65, Math.min(7.2, Math.round(rawCop * 100) / 100));

  // Cooling electricity (kW) including fan/pump parasitic ratio
  const pumpFanOverhead = strategyId === 'air' ? 1.12 : strategyId === 'dry' ? 1.08 : 1.04;
  const coolingPowerKw = Math.round((heatLoadKw / cop) * pumpFanOverhead * 10) / 10;

  // Water consumption (L/hr) with realistic stress modulation for hybrid & evaporative
  let waterMultiplier = 1.0;
  if (strategyId === 'evaporative') {
    // Higher dry-bulb & lower RH drives more evaporation per kW rejected
    const evapDrive = 0.78 + Math.max(0, (conditions.ambientTempC - 18) * 0.018) + Math.max(0, (60 - conditions.humidityPct) * 0.005);
    waterMultiplier = evapDrive;
  } else if (strategyId === 'hybrid') {
    // Hybrid throttles adiabatic trim based on water stress + ambient heat
    const trimDemand = Math.max(0.15, Math.min(1.0, (conditions.ambientTempC - 19) / 18));
    const stressTrim =
      conditions.waterStress === 'severe'
        ? 0.28
        : conditions.waterStress === 'moderate'
          ? 0.62
          : 1.0;
    waterMultiplier = trimDemand * stressTrim;
  } else if (strategyId === 'liquid') {
    waterMultiplier = Math.max(0.55, 0.75 + Math.max(0, (conditions.ambientTempC - 26) * 0.025));
  } else if (strategyId === 'dry') {
    waterMultiplier = conditions.ambientTempC > 34 ? 1.2 : 0.85;
  }

  // Hybrid uses extra dry-fan energy when reducing adiabatic water under severe stress
  const hybridDryPenaltyKw =
    strategyId === 'hybrid' && conditions.waterStress === 'severe'
      ? Math.round(heatLoadKw * 0.045 * 10) / 10
      : strategyId === 'hybrid' && conditions.waterStress === 'moderate'
        ? Math.round(heatLoadKw * 0.018 * 10) / 10
        : 0;

  const adjustedCoolingKw = Math.round((coolingPowerKw + hybridDryPenaltyKw) * 10) / 10;
  const overheadKw = Math.round(itLoadKw * facility.powerOverheadFactor * 10) / 10;
  const totalPowerKw = Math.round((itLoadKw + adjustedCoolingKw + overheadKw) * 10) / 10;
  const pue = Math.round((totalPowerKw / Math.max(1, itLoadKw)) * 100) / 100;

  const waterConsumptionLph =
    Math.round(heatLoadKw * meta.waterLitresPerKwhHeat * waterMultiplier * 10) / 10;
  const wue = Math.round((waterConsumptionLph / Math.max(1, itLoadKw)) * 100) / 100;

  // Estimated server inlet temperature (°C)
  const loadRatio = heatLoadKw / Math.max(1, availableCoolingKw);
  const densityPenaltyC = Math.max(0, avgRackKw - meta.maxRackKwDensity * 0.72) * 0.34;
  const ambientInletOffset =
    strategyId === 'dry'
      ? Math.max(0, conditions.ambientTempC - 28) * 0.48
      : strategyId === 'air'
        ? Math.max(0, conditions.ambientTempC - 26) * 0.34
        : strategyId === 'evaporative'
          ? Math.max(0, wetBulbC - 21) * 0.38
          : strategyId === 'hybrid'
            ? Math.max(0, conditions.ambientTempC - 30) * 0.22 +
              (conditions.waterStress === 'severe' ? 1.4 : 0)
            : Math.max(0, conditions.ambientTempC - 32) * 0.12;

  const capacityStressC = Math.max(0, loadRatio - 0.78) * 14.5;
  const inletTempC =
    Math.round((19.8 + meta.approachTempC + ambientInletOffset + densityPenaltyC + capacityStressC) * 10) /
    10;

  // ASHRAE A1 recommended max inlet 27°C, allowable operating warning 32°C, hard cutoff 35°C
  const thermalHeadroomC = Math.round((32.0 - inletTempC) * 10) / 10;

  // Performance factor (100% if inlet <= 28.5°C; light thermal throttling above 28.5°C)
  const performanceFactorPct =
    inletTempC <= 28.5
      ? 100
      : Math.max(76, Math.round((100 - (inletTempC - 28.5) * 3.1) * 10) / 10);

  // Emissions & costs
  const carbonKgPerHr =
    Math.round(((totalPowerKw * conditions.carbonIntensity) / 1000) * 10) / 10;
  const electricityCostPerHr =
    Math.round(totalPowerKw * facility.electricityTariffUsdPerKwh * 100) / 100;
  const waterCostPerHr =
    Math.round((waterConsumptionLph / 1000) * facility.waterTariffUsdPerKL * 100) / 100;
  const maintenanceCostPerHr = meta.maintenanceUsdPerHr;
  const totalCostPerHr =
    Math.round((electricityCostPerHr + waterCostPerHr + maintenanceCostPerHr) * 100) / 100;

  // Safety & engineering constraint validation
  const waterCap = facility.waterCapLph[conditions.waterStress];
  const constraints: ConstraintCheck[] = [
    {
      id: 'thermal-inlet',
      label: 'Server Inlet Thermal Envelope',
      limitText: '≤ 32.0 °C (hard cap)',
      actualText: `${inletTempC.toFixed(1)} °C`,
      status: inletTempC <= 27.0 ? 'pass' : inletTempC <= 32.0 ? 'warning' : 'fail',
      explanation:
        inletTempC <= 27.0
          ? 'Within ASHRAE recommended operating zone (18–27 °C).'
          : inletTempC <= 32.0
            ? 'Above recommended 27 °C zone; allowable envelope with reduced thermal margin.'
            : 'Exceeds safe equipment inlet limit (32 °C). Risk of thermal throttling or hardware trips.',
    },
    {
      id: 'cooling-cap',
      label: 'Thermal Heat Rejection Capacity',
      limitText: `≤ ${availableCoolingKw.toFixed(0)} kWth`,
      actualText: `${heatLoadKw.toFixed(0)} kWth (${Math.round(loadRatio * 100)}%)`,
      status: loadRatio <= 0.88 ? 'pass' : loadRatio <= 1.0 ? 'warning' : 'fail',
      explanation:
        loadRatio <= 0.88
          ? 'Healthy redundancy margin for heat rejection plant.'
          : loadRatio <= 1.0
            ? 'Near plant ceiling; minimal headroom for sudden GPU workload bursts.'
            : 'Heat load exceeds available cooling capacity. Requires workload deferral.',
    },
    {
      id: 'water-cap',
      label: `Water Allocation (${conditions.waterStress.toUpperCase()} stress)`,
      limitText: `≤ ${waterCap.toFixed(0)} L/hr`,
      actualText: `${waterConsumptionLph.toFixed(0)} L/hr`,
      status:
        waterConsumptionLph <= waterCap * 0.85
          ? 'pass'
          : waterConsumptionLph <= waterCap
            ? 'warning'
            : 'fail',
      explanation:
        waterConsumptionLph <= waterCap * 0.85
          ? 'Comfortably within local water availability cap.'
          : waterConsumptionLph <= waterCap
            ? 'Approaching water allocation ceiling for current stress scenario.'
            : `Exceeds ${conditions.waterStress} water-stress allowance by ${(waterConsumptionLph - waterCap).toFixed(0)} L/hr.`,
    },
    {
      id: 'rack-density',
      label: 'Rack Power Density Suitability',
      limitText: `≤ ${meta.maxRackKwDensity} kW/rack`,
      actualText: `${avgRackKw.toFixed(1)} kW/rack avg`,
      status:
        avgRackKw <= meta.maxRackKwDensity * 0.85
          ? 'pass'
          : avgRackKw <= meta.maxRackKwDensity
            ? 'warning'
            : 'fail',
      explanation:
        avgRackKw <= meta.maxRackKwDensity * 0.85
          ? 'Well within conceptual heat-flux rating for this cooling architecture.'
          : avgRackKw <= meta.maxRackKwDensity
            ? 'Operating close to practical density ceiling for uniform air/fluid flow.'
            : 'Average rack heat flux exceeds conceptual architecture limit.',
    },
    {
      id: 'throttle-margin',
      label: 'GPU/CPU Thermal Throttle Margin',
      limitText: '≥ 92% compute throughput',
      actualText: `${performanceFactorPct.toFixed(1)}%`,
      status:
        performanceFactorPct >= 97
          ? 'pass'
          : performanceFactorPct >= 92
            ? 'warning'
            : 'fail',
      explanation:
        performanceFactorPct >= 97
          ? 'Full rated compute throughput preserved.'
          : performanceFactorPct >= 92
            ? 'Mild clock-scaling anticipated during peak ambient hours.'
            : 'Significant thermal throttling risk breaches compute SLA target.',
    },
  ];

  const blockingReasons = constraints
    .filter((c) => c.status === 'fail')
    .map((c) => `${c.label}: ${c.actualText} (limit ${c.limitText})`);

  return {
    id: strategyId,
    name: meta.name,
    shortName: meta.shortName,
    architecture: meta.architecture,
    image: meta.image,
    imageCaption: meta.imageCaption,
    coolingPowerKw: adjustedCoolingKw,
    totalPowerKw,
    pue,
    waterConsumptionLph,
    wue,
    inletTempC,
    thermalHeadroomC,
    cop,
    carbonKgPerHr,
    electricityCostPerHr,
    waterCostPerHr,
    maintenanceCostPerHr,
    totalCostPerHr,
    performanceFactorPct,
    feasible: blockingReasons.length === 0,
    blockingReasons,
    constraints,
    pros: meta.pros,
    cons: meta.cons,
    applicabilityNote: meta.applicabilityNote,
  };
}
