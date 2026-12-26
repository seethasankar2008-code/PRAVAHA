import { evaluateCoolingStrategy } from './coolingEngine';
import type {
  CoolingStrategyId,
  FacilityProfile,
  HourlyGridProfile,
  OperatingConditions,
  ScheduledJobResult,
  WorkloadJob,
  WorkloadScheduleSummary,
} from './types';

export function buildDefaultWorkloads(deadlineTightness = 35): WorkloadJob[] {
  const tightenHrs = Math.round((deadlineTightness / 100) * 4);
  return [
    {
      id: 'JOB-101',
      name: 'Clinical Imaging Inference API',
      cluster: 'GPU-A',
      type: 'deadline-sensitive',
      powerKw: 68,
      durationHrs: 6,
      baselineStartHr: 9,
      earliestStartHr: 9,
      deadlineHr: 15,
      priority: 'critical',
    },
    {
      id: 'JOB-102',
      name: 'Financial Fraud Stream Scoring',
      cluster: 'CPU-Pool',
      type: 'deadline-sensitive',
      powerKw: 42,
      durationHrs: 8,
      baselineStartHr: 10,
      earliestStartHr: 10,
      deadlineHr: 18,
      priority: 'critical',
    },
    {
      id: 'JOB-103',
      name: 'SLA Fine-Tuning Checkpoint #14',
      cluster: 'GPU-A',
      type: 'deadline-sensitive',
      powerKw: 76,
      durationHrs: 4,
      baselineStartHr: 13,
      earliestStartHr: 12,
      deadlineHr: 18,
      priority: 'high',
    },
    {
      id: 'JOB-201',
      name: 'LLM Eval Benchmark Suite',
      cluster: 'GPU-B',
      type: 'flexible',
      powerKw: 72,
      durationHrs: 4,
      baselineStartHr: 14,
      earliestStartHr: 0,
      deadlineHr: Math.max(16, 24 - tightenHrs),
      priority: 'standard',
    },
    {
      id: 'JOB-202',
      name: 'Batch Vector Embedding Index',
      cluster: 'GPU-B',
      type: 'flexible',
      powerKw: 58,
      durationHrs: 3,
      baselineStartHr: 15,
      earliestStartHr: 0,
      deadlineHr: Math.max(19, 23 - tightenHrs),
      priority: 'standard',
    },
    {
      id: 'JOB-203',
      name: 'Synthetic Dataset Preprocessing',
      cluster: 'CPU-Pool',
      type: 'flexible',
      powerKw: 38,
      durationHrs: 3,
      baselineStartHr: 13,
      earliestStartHr: 1,
      deadlineHr: Math.max(18, 22 - tightenHrs),
      priority: 'standard',
    },
    {
      id: 'JOB-204',
      name: 'Nightly Model Distillation Sweep',
      cluster: 'GPU-A',
      type: 'flexible',
      powerKw: 64,
      durationHrs: 3,
      baselineStartHr: 16,
      earliestStartHr: 0,
      deadlineHr: Math.max(19, 24 - tightenHrs),
      priority: 'high',
    },
    {
      id: 'JOB-205',
      name: 'Cold Archive Compression & Parity',
      cluster: 'CPU-Pool',
      type: 'flexible',
      powerKw: 26,
      durationHrs: 2,
      baselineStartHr: 12,
      earliestStartHr: 0,
      deadlineHr: Math.max(16, 24 - tightenHrs),
      priority: 'standard',
    },
  ];
}

export function buildHourlyGridProfile(
  conditions: OperatingConditions
): HourlyGridProfile[] {
  const hours: HourlyGridProfile[] = [];
  for (let h = 0; h < 24; h++) {
    // Diurnal ambient curve: coolest near 04:00, warmest near 15:00
    const diurnalTemp = -4.2 * Math.cos(((h - 3) / 24) * Math.PI * 2);
    const ambientTempC = Math.round((conditions.ambientTempC + diurnalTemp) * 10) / 10;
    const humidityPct = Math.round(
      Math.max(15, Math.min(92, conditions.humidityPct - diurnalTemp * 1.4))
    );

    // Carbon intensity curve: lower overnight & solar dip (10–13h), higher evening peak (17–21h)
    const solarDip = h >= 10 && h <= 14 ? -0.18 * Math.sin(((h - 9.5) / 5) * Math.PI) : 0;
    const eveningPeak = h >= 17 && h <= 21 ? 0.24 * Math.sin(((h - 16.5) / 5) * Math.PI) : 0;
    const nightLow = h <= 5 ? -0.19 : 0;
    const carbonIntensity = Math.max(
      75,
      Math.round(conditions.carbonIntensity * (1 + solarDip + eveningPeak + nightLow))
    );

    const coolingHeadroomFactor =
      Math.round(Math.max(0.65, Math.min(1.12, 1 - (ambientTempC - 26) * 0.018)) * 100) / 100;

    hours.push({
      hour: h,
      label: `${String(h).padStart(2, '0')}:00`,
      carbonIntensity,
      ambientTempC,
      humidityPct,
      coolingHeadroomFactor,
      baselineKw: 0,
      proposedKw: 0,
      baselineCarbonKg: 0,
      proposedCarbonKg: 0,
    });
  }
  return hours;
}

export function simulateWorkloadSchedule(
  facility: FacilityProfile,
  conditions: OperatingConditions,
  strategyId: CoolingStrategyId
): WorkloadScheduleSummary {
  const workloads = buildDefaultWorkloads(conditions.deadlineTightness);
  const hourly = buildHourlyGridProfile(conditions);

  const baseLoadKw = Math.round(facility.maxItCapacityKw * 0.24);
  const baselineLoadByHour = new Array(24).fill(baseLoadKw);
  const proposedLoadByHour = new Array(24).fill(baseLoadKw);

  // Fill baseline load
  for (const job of workloads) {
    for (let h = job.baselineStartHr; h < Math.min(24, job.baselineStartHr + job.durationHrs); h++) {
      baselineLoadByHour[h] += job.powerKw;
    }
  }

  // First lock deadline-sensitive jobs in proposed schedule
  const deadlineJobs = workloads.filter((j) => j.type === 'deadline-sensitive');
  const flexibleJobs = workloads
    .filter((j) => j.type === 'flexible')
    .sort((a, b) => a.deadlineHr - b.deadlineHr || b.powerKw - a.powerKw);

  const scheduledMap = new Map<string, ScheduledJobResult>();

  const evalHourWindow = (job: WorkloadJob, startHr: number, loadArray: number[]) => {
    let carbonKg = 0;
    let waterL = 0;
    let energyKwh = 0;
    let peakTemp = 0;
    for (let h = startHr; h < startHr + job.durationHrs; h++) {
      const hr = hourly[h];
      const condAtHr: OperatingConditions = {
        ...conditions,
        ambientTempC: hr.ambientTempC,
        humidityPct: hr.humidityPct,
        carbonIntensity: hr.carbonIntensity,
      };
      const evalWithJob = evaluateCoolingStrategy(
        strategyId,
        facility,
        condAtHr,
        Math.min(facility.maxItCapacityKw, loadArray[h] + job.powerKw)
      );
      const evalWithout = evaluateCoolingStrategy(
        strategyId,
        facility,
        condAtHr,
        Math.min(facility.maxItCapacityKw, loadArray[h])
      );
      const marginalPower = Math.max(job.powerKw, evalWithJob.totalPowerKw - evalWithout.totalPowerKw);
      const marginalWater = Math.max(0, evalWithJob.waterConsumptionLph - evalWithout.waterConsumptionLph);
      energyKwh += marginalPower;
      carbonKg += (marginalPower * hr.carbonIntensity) / 1000;
      waterL += marginalWater;
      peakTemp = Math.max(peakTemp, evalWithJob.inletTempC);
    }
    return {
      carbonKg: Math.round(carbonKg * 10) / 10,
      waterL: Math.round(waterL * 10) / 10,
      energyKwh: Math.round(energyKwh * 10) / 10,
      peakTemp: Math.round(peakTemp * 10) / 10,
    };
  };

  for (const job of deadlineJobs) {
    const metrics = evalHourWindow(job, job.baselineStartHr, proposedLoadByHour);
    for (let h = job.baselineStartHr; h < Math.min(24, job.baselineStartHr + job.durationHrs); h++) {
      proposedLoadByHour[h] += job.powerKw;
    }
    const baseMetrics = evalHourWindow(
      job,
      job.baselineStartHr,
      baselineLoadByHour.map((v) => Math.max(0, v - job.powerKw))
    );
    scheduledMap.set(job.id, {
      job,
      baselineStartHr: job.baselineStartHr,
      baselineEndHr: job.baselineStartHr + job.durationHrs,
      proposedStartHr: job.baselineStartHr,
      proposedEndHr: job.baselineStartHr + job.durationHrs,
      shiftedByHrs: 0,
      baselineCarbonKg: baseMetrics.carbonKg,
      proposedCarbonKg: metrics.carbonKg,
      baselineWaterL: baseMetrics.waterL,
      proposedWaterL: metrics.waterL,
      baselineEnergyKwh: baseMetrics.energyKwh,
      proposedEnergyKwh: metrics.energyKwh,
      baselinePeakTempC: baseMetrics.peakTemp,
      proposedPeakTempC: metrics.peakTemp,
      deadlineMet: job.baselineStartHr + job.durationHrs <= job.deadlineHr,
      reason: 'Locked to protect strict SLA deadline; never delayed past deadline.',
    });
  }

  // Schedule flexible jobs greedily inside [earliestStartHr, deadlineHr - durationHrs]
  for (const job of flexibleJobs) {
    const maxStart = Math.max(job.earliestStartHr, job.deadlineHr - job.durationHrs);
    let bestStart = job.baselineStartHr;
    let bestCost = Number.POSITIVE_INFINITY;
    let bestMetrics = evalHourWindow(job, bestStart, proposedLoadByHour);

    for (let cand = job.earliestStartHr; cand <= Math.min(maxStart, 24 - job.durationHrs); cand++) {
      // Check capacity cap
      let exceedsCap = false;
      for (let h = cand; h < cand + job.durationHrs; h++) {
        if (proposedLoadByHour[h] + job.powerKw > facility.maxItCapacityKw * 0.98) {
          exceedsCap = true;
          break;
        }
      }
      if (exceedsCap) continue;

      const m = evalHourWindow(job, cand, proposedLoadByHour);
      // Composite scheduling objective: carbon + water stress weighting + thermal headroom penalty
      const waterWeight =
        conditions.waterStress === 'severe' ? 0.08 : conditions.waterStress === 'moderate' ? 0.035 : 0.015;
      const thermalPenalty = m.peakTemp > 27 ? (m.peakTemp - 27) * 28 : 0;
      const score = m.carbonKg + m.waterL * waterWeight + thermalPenalty;
      if (score < bestCost) {
        bestCost = score;
        bestStart = cand;
        bestMetrics = m;
      }
    }

    for (let h = bestStart; h < bestStart + job.durationHrs; h++) {
      proposedLoadByHour[h] += job.powerKw;
    }

    const baseMetrics = evalHourWindow(
      job,
      job.baselineStartHr,
      baselineLoadByHour.map((v) => Math.max(0, v - job.powerKw))
    );
    const shiftedByHrs = bestStart - job.baselineStartHr;
    const deadlineMet = bestStart + job.durationHrs <= job.deadlineHr;

    const avgBaseCarbon =
      hourly
        .slice(job.baselineStartHr, job.baselineStartHr + job.durationHrs)
        .reduce((a, b) => a + b.carbonIntensity, 0) / job.durationHrs;
    const avgPropCarbon =
      hourly
        .slice(bestStart, bestStart + job.durationHrs)
        .reduce((a, b) => a + b.carbonIntensity, 0) / job.durationHrs;

    scheduledMap.set(job.id, {
      job,
      baselineStartHr: job.baselineStartHr,
      baselineEndHr: job.baselineStartHr + job.durationHrs,
      proposedStartHr: bestStart,
      proposedEndHr: bestStart + job.durationHrs,
      shiftedByHrs,
      baselineCarbonKg: baseMetrics.carbonKg,
      proposedCarbonKg: bestMetrics.carbonKg,
      baselineWaterL: baseMetrics.waterL,
      proposedWaterL: bestMetrics.waterL,
      baselineEnergyKwh: baseMetrics.energyKwh,
      proposedEnergyKwh: bestMetrics.energyKwh,
      baselinePeakTempC: baseMetrics.peakTemp,
      proposedPeakTempC: bestMetrics.peakTemp,
      deadlineMet,
      reason:
        shiftedByHrs === 0
          ? 'Already positioned in the optimal feasible window.'
          : `Shifted ${shiftedByHrs > 0 ? '+' : ''}${shiftedByHrs} hr (${String(job.baselineStartHr).padStart(2, '0')}:00 → ${String(bestStart).padStart(2, '0')}:00) to target lower grid carbon (${Math.round(avgBaseCarbon)} → ${Math.round(avgPropCarbon)} gCO₂e/kWh) and cooler ambient rejection.`,
    });
  }

  let baselineTotalCarbonKg = 0;
  let proposedTotalCarbonKg = 0;
  let baselineTotalWaterL = 0;
  let proposedTotalWaterL = 0;
  let baselinePeakKw = 0;
  let proposedPeakKw = 0;

  for (let h = 0; h < 24; h++) {
    const hr = hourly[h];
    const condAtHr: OperatingConditions = {
      ...conditions,
      ambientTempC: hr.ambientTempC,
      humidityPct: hr.humidityPct,
      carbonIntensity: hr.carbonIntensity,
    };
    const bEval = evaluateCoolingStrategy(
      strategyId,
      facility,
      condAtHr,
      Math.min(facility.maxItCapacityKw, baselineLoadByHour[h])
    );
    const pEval = evaluateCoolingStrategy(
      strategyId,
      facility,
      condAtHr,
      Math.min(facility.maxItCapacityKw, proposedLoadByHour[h])
    );
    hr.baselineKw = baselineLoadByHour[h];
    hr.proposedKw = proposedLoadByHour[h];
    hr.baselineCarbonKg = bEval.carbonKgPerHr;
    hr.proposedCarbonKg = pEval.carbonKgPerHr;

    baselineTotalCarbonKg += bEval.carbonKgPerHr;
    proposedTotalCarbonKg += pEval.carbonKgPerHr;
    baselineTotalWaterL += bEval.waterConsumptionLph;
    proposedTotalWaterL += pEval.waterConsumptionLph;
    baselinePeakKw = Math.max(baselinePeakKw, baselineLoadByHour[h]);
    proposedPeakKw = Math.max(proposedPeakKw, proposedLoadByHour[h]);
  }

  const jobs = workloads.map((w) => scheduledMap.get(w.id)!);
  const pct = (b: number, p: number) =>
    Math.abs(b) < 1e-6 ? 0 : Math.round(((p - b) / b) * 1000) / 10;

  return {
    jobs,
    hourly,
    baselineTotalCarbonKg: Math.round(baselineTotalCarbonKg * 10) / 10,
    proposedTotalCarbonKg: Math.round(proposedTotalCarbonKg * 10) / 10,
    baselineTotalWaterL: Math.round(baselineTotalWaterL * 10) / 10,
    proposedTotalWaterL: Math.round(proposedTotalWaterL * 10) / 10,
    baselinePeakKw: Math.round(baselinePeakKw),
    proposedPeakKw: Math.round(proposedPeakKw),
    carbonDeltaPct: pct(baselineTotalCarbonKg, proposedTotalCarbonKg),
    waterDeltaPct: pct(baselineTotalWaterL, proposedTotalWaterL),
    peakKwDeltaPct: pct(baselinePeakKw, proposedPeakKw),
    allDeadlinesMet: jobs.every((j) => j.deadlineMet),
    flexibleJobsShifted: jobs.filter((j) => j.shiftedByHrs !== 0).length,
  };
}
