import { computeItLoadKw, evaluateCoolingStrategy } from './coolingEngine';
import type {
  CoolingStrategyId,
  FacilityProfile,
  OperatingConditions,
  OperationalAlert,
  RackUnit,
  SensorReading,
  TelemetryPoint,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function jitter(scale: number, seed: number): number {
  // Smooth deterministic pseudo-random wave so ticks look physical and repeatable
  return Math.sin(seed * 1.73) * scale * 0.55 + Math.cos(seed * 0.89) * scale * 0.45;
}

export function buildRacks(
  facility: FacilityProfile,
  conditions: OperatingConditions,
  strategyId: CoolingStrategyId,
  tick: number
): RackUnit[] {
  const itLoadKw = computeItLoadKw(facility, conditions.cpuUtilPct, conditions.gpuUtilPct);
  const strat = evaluateCoolingStrategy(strategyId, facility, conditions, itLoadKw);

  const rackTemplates: {
    id: string;
    label: string;
    zone: 'A' | 'B';
    row: 1 | 2;
    col: number;
    type: RackUnit['type'];
    ratedKw: number;
    gpuFactor: number;
    cpuFactor: number;
    tempBias: number;
  }[] = [
    // Zone A — High-Density GPU Training & Inference Pods (Hot/Cold aisle)
    { id: 'R-A1', label: 'A-01', zone: 'A', row: 1, col: 1, type: 'gpu-training', ratedKw: 44, gpuFactor: 1.08, cpuFactor: 0.72, tempBias: 0.9 },
    { id: 'R-A2', label: 'A-02', zone: 'A', row: 1, col: 2, type: 'gpu-training', ratedKw: 44, gpuFactor: 1.12, cpuFactor: 0.78, tempBias: 1.4 },
    { id: 'R-A3', label: 'A-03', zone: 'A', row: 1, col: 3, type: 'gpu-training', ratedKw: 44, gpuFactor: 1.05, cpuFactor: 0.7, tempBias: 1.1 },
    { id: 'R-A4', label: 'A-04', zone: 'A', row: 1, col: 4, type: 'gpu-inference', ratedKw: 38, gpuFactor: 0.96, cpuFactor: 0.85, tempBias: 0.4 },
    { id: 'R-A5', label: 'A-05', zone: 'A', row: 2, col: 1, type: 'gpu-training', ratedKw: 44, gpuFactor: 1.03, cpuFactor: 0.68, tempBias: 0.8 },
    { id: 'R-A6', label: 'A-06', zone: 'A', row: 2, col: 2, type: 'gpu-inference', ratedKw: 38, gpuFactor: 0.98, cpuFactor: 0.82, tempBias: 0.5 },
    { id: 'R-A7', label: 'A-07', zone: 'A', row: 2, col: 3, type: 'gpu-training', ratedKw: 44, gpuFactor: 1.1, cpuFactor: 0.75, tempBias: 1.3 },
    { id: 'R-A8', label: 'A-08', zone: 'A', row: 2, col: 4, type: 'gpu-inference', ratedKw: 38, gpuFactor: 0.9, cpuFactor: 0.8, tempBias: 0.2 },
    // Zone B — General CPU Compute, Batch Queues & Storage
    { id: 'R-B1', label: 'B-01', zone: 'B', row: 1, col: 1, type: 'cpu-compute', ratedKw: 22, gpuFactor: 0.15, cpuFactor: 1.06, tempBias: -0.6 },
    { id: 'R-B2', label: 'B-02', zone: 'B', row: 1, col: 2, type: 'cpu-compute', ratedKw: 22, gpuFactor: 0.18, cpuFactor: 1.1, tempBias: -0.3 },
    { id: 'R-B3', label: 'B-03', zone: 'B', row: 1, col: 3, type: 'cpu-compute', ratedKw: 22, gpuFactor: 0.12, cpuFactor: 0.95, tempBias: -0.8 },
    { id: 'R-B4', label: 'B-04', zone: 'B', row: 1, col: 4, type: 'storage', ratedKw: 18, gpuFactor: 0.0, cpuFactor: 0.65, tempBias: -1.4 },
    { id: 'R-B5', label: 'B-05', zone: 'B', row: 2, col: 1, type: 'cpu-compute', ratedKw: 22, gpuFactor: 0.14, cpuFactor: 1.02, tempBias: -0.7 },
    { id: 'R-B6', label: 'B-06', zone: 'B', row: 2, col: 2, type: 'cpu-compute', ratedKw: 22, gpuFactor: 0.2, cpuFactor: 1.04, tempBias: -0.4 },
    { id: 'R-B7', label: 'B-07', zone: 'B', row: 2, col: 3, type: 'storage', ratedKw: 18, gpuFactor: 0.0, cpuFactor: 0.58, tempBias: -1.6 },
    { id: 'R-B8', label: 'B-08', zone: 'B', row: 2, col: 4, type: 'storage', ratedKw: 18, gpuFactor: 0.0, cpuFactor: 0.62, tempBias: -1.5 },
  ];

  const totalWeight = rackTemplates.reduce((acc, r) => acc + r.ratedKw, 0);
  const nowLabel = new Date().toLocaleTimeString([], { hour12: false });

  return rackTemplates.map((tpl, idx) => {
    const wave = jitter(2.4, tick + idx * 1.1);
    const gpuUtilPct =
      tpl.type === 'storage'
        ? 0
        : Math.round(clamp(conditions.gpuUtilPct * tpl.gpuFactor + wave, 8, 100));
    const cpuUtilPct = Math.round(clamp(conditions.cpuUtilPct * tpl.cpuFactor + wave * 0.7, 10, 100));

    const nominalShare = tpl.ratedKw / totalWeight;
    const utilBoost =
      tpl.type.startsWith('gpu')
        ? 0.6 + 0.55 * (gpuUtilPct / 100)
        : 0.5 + 0.45 * (cpuUtilPct / 100);
    const powerKw = Math.round(clamp(itLoadKw * nominalShare * utilBoost * 1.1, 4.5, tpl.ratedKw) * 10) / 10;

    const heatOffset = (gpuUtilPct / 100) * 1.8 + (cpuUtilPct / 100) * 0.6;
    const inletTempC =
      Math.round((strat.inletTempC + tpl.tempBias + (heatOffset - 1.2) + jitter(0.25, tick + idx)) * 10) / 10;
    const deltaT =
      strategyId === 'liquid'
        ? 5.8 + (powerKw / tpl.ratedKw) * 3.8
        : 8.5 + (powerKw / tpl.ratedKw) * 5.2;
    const outletTempC = Math.round((inletTempC + deltaT) * 10) / 10;

    const coolingDemandKw = Math.round(powerKw * 1.03 * 10) / 10;
    const coolingSharePct = Math.round((coolingDemandKw / Math.max(1, itLoadKw * 1.03)) * 1000) / 10;

    const sensorStatus: RackUnit['sensorStatus'] =
      inletTempC > 32.0 ? 'fault' : inletTempC > 27.5 ? 'warning' : 'online';

    return {
      id: tpl.id,
      label: tpl.label,
      zone: tpl.zone,
      row: tpl.row,
      col: tpl.col,
      type: tpl.type,
      ratedKw: tpl.ratedKw,
      cpuUtilPct,
      gpuUtilPct,
      powerKw,
      inletTempC,
      outletTempC,
      coolingDemandKw,
      coolingSharePct,
      sensorStatus,
      lastSampleAt: nowLabel,
    };
  });
}

export function buildTelemetryPoint(
  facility: FacilityProfile,
  conditions: OperatingConditions,
  strategyId: CoolingStrategyId,
  tick: number,
  timeLabel?: string
): TelemetryPoint {
  const waveTemp = jitter(0.35, tick * 0.8);
  const waveUtil = jitter(2.2, tick * 1.3);
  const effConditions: OperatingConditions = {
    ...conditions,
    cpuUtilPct: Math.round(clamp(conditions.cpuUtilPct + waveUtil * 0.6, 5, 100)),
    gpuUtilPct: Math.round(clamp(conditions.gpuUtilPct + waveUtil, 5, 100)),
    ambientTempC: Math.round((conditions.ambientTempC + waveTemp) * 10) / 10,
    humidityPct: Math.round(clamp(conditions.humidityPct + jitter(1.1, tick), 12, 92)),
  };

  const itLoadKw = computeItLoadKw(facility, effConditions.cpuUtilPct, effConditions.gpuUtilPct);
  const strat = evaluateCoolingStrategy(strategyId, facility, effConditions, itLoadKw);
  const workloadUtilPct = Math.round(
    (0.35 * effConditions.cpuUtilPct + 0.65 * effConditions.gpuUtilPct) * 10
  ) / 10;

  return {
    time: timeLabel ?? new Date().toLocaleTimeString([], { hour12: false }),
    itPowerKw: itLoadKw,
    coolingPowerKw: strat.coolingPowerKw,
    totalPowerKw: strat.totalPowerKw,
    pue: strat.pue,
    wue: strat.wue,
    inletTempC: strat.inletTempC,
    ambientTempC: effConditions.ambientTempC,
    humidityPct: effConditions.humidityPct,
    waterFlowLph: strat.waterConsumptionLph,
    carbonIntensity: effConditions.carbonIntensity,
    workloadUtilPct,
  };
}

export function seedInitialHistory(
  facility: FacilityProfile,
  conditions: OperatingConditions,
  strategyId: CoolingStrategyId,
  points = 18
): TelemetryPoint[] {
  const now = Date.now();
  const out: TelemetryPoint[] = [];
  for (let i = points - 1; i >= 0; i--) {
    const dt = new Date(now - i * 60_000 * 5);
    const label = dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    const pt = buildTelemetryPoint(facility, conditions, strategyId, points - i, label);
    out.push(pt);
  }
  return out;
}

export function buildSensorsFromHistory(
  facility: FacilityProfile,
  history: TelemetryPoint[],
  conditions: OperatingConditions
): SensorReading[] {
  const latest = history[history.length - 1];
  const prev = history[Math.max(0, history.length - 2)];
  const capWater = facility.waterCapLph[conditions.waterStress];

  const round2 = (n: number) => Math.round(n * 100) / 100;
  const makeSensor = (
    id: string,
    name: string,
    category: SensorReading['category'],
    location: string,
    field: keyof TelemetryPoint,
    unit: string,
    minSafe: number,
    warnHigh: number,
    maxSafe: number,
    transform?: (v: number) => number
  ): SensorReading => {
    const tx = transform ?? ((v: number) => v);
    const value = Math.round(tx(Number(latest[field])) * 100) / 100;
    const prevVal = Math.round(tx(Number(prev[field])) * 100) / 100;
    const status: SensorReading['status'] =
      value > maxSafe || value < minSafe
        ? 'critical'
        : value > warnHigh
          ? 'warning'
          : 'normal';
    return {
      id,
      name,
      category,
      location,
      value,
      unit,
      minSafe,
      maxSafe,
      warnHigh,
      status,
      deltaPerTick: Math.round((value - prevVal) * 100) / 100,
      history: history.map((p) => ({
        t: p.time,
        v: Math.round(tx(Number(p[field])) * 100) / 100,
      })),
    };
  };

  return [
    makeSensor('IOT-T01', 'Cold Aisle Inlet Temp', 'Temperature', 'Zone A / Cold Aisle', 'inletTempC', '°C', 16, 27, 32),
    makeSensor('IOT-T02', 'Hot Aisle Exhaust Proxy', 'Temperature', 'Zone A / Hot Aisle', 'inletTempC', '°C', 22, 39, 45, (v) => v + 11.4),
    makeSensor('IOT-H01', 'Supply Relative Humidity', 'Humidity', 'Zone A / Plenum', 'humidityPct', '%', 18, 72, 80),
    makeSensor('IOT-P01', 'IT Rack Total Power', 'Power', 'Main PDU-A/B', 'itPowerKw', 'kW', 40, facility.maxItCapacityKw * 0.85, facility.maxItCapacityKw),
    makeSensor('IOT-P02', 'Cooling Plant Power', 'Power', 'Mechanical Room', 'coolingPowerKw', 'kW', 10, facility.maxCoolingCapacityKw * 0.82, facility.maxCoolingCapacityKw),
    makeSensor('IOT-C01', 'GPU Cluster Utilisation', 'Compute', 'Zone A / Pods 1–8', 'workloadUtilPct', '%', 0, 88, 97, () => conditions.gpuUtilPct),
    makeSensor('IOT-C02', 'CPU Batch Utilisation', 'Compute', 'Zone B / Pool', 'workloadUtilPct', '%', 0, 85, 96, () => conditions.cpuUtilPct),
    makeSensor('IOT-CL1', 'Thermal Heat Rejection', 'Cooling', 'CDU / Header', 'itPowerKw', 'kWth', 20, facility.maxCoolingCapacityKw * 0.88, facility.maxCoolingCapacityKw, (v) => v * 1.03),
    makeSensor('IOT-W01', 'Makeup Water Flow Rate', 'Water', 'Cooling Tower Feed', 'waterFlowLph', 'L/hr', 0, Math.round(capWater * 0.85), capWater),
    makeSensor('IOT-W02', 'Instantaneous Flow Rate', 'Water', 'Supply Manifold', 'waterFlowLph', 'L/min', 0, round2((capWater / 60) * 0.85), round2(capWater / 60), (v) => v / 60),
    makeSensor('IOT-A01', 'Ambient Dry-Bulb Temp', 'Ambient', 'Rooftop Weather Mast', 'ambientTempC', '°C', 0, 35, 42),
    makeSensor('IOT-A02', 'Grid Carbon Intensity', 'Ambient', 'Utility Feed Signal', 'carbonIntensity', 'gCO₂e/kWh', 0, 550, 750),
  ];
}

export function buildAlerts(
  facility: FacilityProfile,
  latest: TelemetryPoint,
  conditions: OperatingConditions,
  strategyId: CoolingStrategyId
): OperationalAlert[] {
  const alerts: OperationalAlert[] = [];
  const capWater = facility.waterCapLph[conditions.waterStress];
  const now = new Date().toLocaleTimeString([], { hour12: false });

  if (latest.inletTempC > 32) {
    alerts.push({
      id: 'alt-temp-crit',
      severity: 'critical',
      category: 'Safety',
      title: 'Server inlet temperature exceeds 32.0 °C limit',
      detail: `Simulated inlet at ${latest.inletTempC.toFixed(1)} °C using ${strategyId.toUpperCase()} strategy. Switch strategy or shift flexible GPU jobs.`,
      timestamp: now,
      source: 'IOT-T01',
    });
  } else if (latest.inletTempC > 27) {
    alerts.push({
      id: 'alt-temp-warn',
      severity: 'warning',
      category: 'Thermal',
      title: 'Inlet temperature above ASHRAE recommended 27 °C',
      detail: `Currently ${latest.inletTempC.toFixed(1)} °C — still within allowable envelope (≤ 32 °C), but thermal headroom is narrowing.`,
      timestamp: now,
      source: 'IOT-T01',
    });
  }

  if (latest.waterFlowLph > capWater) {
    alerts.push({
      id: 'alt-water-crit',
      severity: 'critical',
      category: 'Water',
      title: `Water draw breaches ${conditions.waterStress} stress cap`,
      detail: `${latest.waterFlowLph.toFixed(0)} L/hr exceeds allowed ${capWater} L/hr cap. Evaluate Liquid, Hybrid, or Dry cooling strategies.`,
      timestamp: now,
      source: 'IOT-W01',
    });
  } else if (latest.waterFlowLph > capWater * 0.85) {
    alerts.push({
      id: 'alt-water-warn',
      severity: 'warning',
      category: 'Water',
      title: 'Approaching water allocation ceiling',
      detail: `Makeup flow at ${Math.round((latest.waterFlowLph / capWater) * 100)}% of ${conditions.waterStress} water-stress allowance.`,
      timestamp: now,
      source: 'IOT-W01',
    });
  }

  if (conditions.carbonIntensity >= 550) {
    alerts.push({
      id: 'alt-carbon-warn',
      severity: 'warning',
      category: 'Carbon',
      title: 'Elevated grid carbon intensity window',
      detail: `Grid intensity at ${conditions.carbonIntensity} gCO₂e/kWh. Consider shifting flexible workloads to lower-carbon overnight or midday solar hours.`,
      timestamp: now,
      source: 'IOT-A02',
    });
  }

  if (latest.itPowerKw >= facility.maxItCapacityKw * 0.88) {
    alerts.push({
      id: 'alt-power-warn',
      severity: 'warning',
      category: 'Power',
      title: 'High IT power utilisation',
      detail: `Cluster draw ${latest.itPowerKw.toFixed(0)} kW (${Math.round((latest.itPowerKw / facility.maxItCapacityKw) * 100)}% of rated ${facility.maxItCapacityKw} kW).`,
      timestamp: now,
      source: 'IOT-P01',
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      id: 'alt-ok',
      severity: 'info',
      category: 'Safety',
      title: 'All simulated safety constraints nominal',
      detail: `Thermal, water (${conditions.waterStress}), and power boundaries are within configured thresholds.`,
      timestamp: now,
      source: 'Safety Validator',
    });
  }

  return alerts;
}
