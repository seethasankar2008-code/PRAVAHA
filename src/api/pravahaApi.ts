import type {
  CoolingStrategyId,
  DecisionRecord,
  FacilityProfile,
  ObjectiveWeights,
  OperatingConditions,
  SavedScenario,
  TelemetryPoint,
  WorkloadScheduleSummary,
} from '../engine/types';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL?.trim() || 'http://127.0.0.1:8000'
).replace(/\/+$/, '');

export interface BackendHealth {
  status: string;
  service: string;
  version: string;
  environment: string;
  databaseDialect: string;
  usingSqliteFallback: boolean;
  facilitiesCount: number;
  telemetryCount: number;
  scenariosCount: number;
  decisionsCount: number;
  borgUsageRows: number;
  borgJobEventRows: number;
  dataIntegrityNote: string;
}

export interface BorgTraceSummary {
  hasDataset: boolean;
  dataSource: string;
  license: string;
  documentationUrl: string;
  timestampUnit: string;
  resourceUnit: string;
  limitations: string[];
  counts: {
    taskUsageRows: number;
    jobEventRows: number;
    distinctJobsInUsage: number;
    distinctMachinesInUsage: number;
  };
  stats: {
    avgMeanCpuRate: number | null;
    maxObservedCpu: number | null;
    avgCanonicalMemory: number | null;
  };
  schedulingClasses: { schedulingClass: number; count: number }[];
  topJobs: {
    jobId: string;
    taskSamples: number;
    totalNormCpu: number;
    avgNormMem: number;
    minStartTimeUs: number;
    maxEndTimeUs: number;
  }[];
  imports: {
    id: number;
    fileName: string;
    version: string;
    rowCount: number;
    sha256: string;
    minTimeUs: number | null;
    maxTimeUs: number | null;
    importedAt: string;
  }[];
}

export interface BackendScheduleResponse extends WorkloadScheduleSummary {
  profileSource: string;
  simulationNote: string;
}

async function apiFetch<T>(path: string, init?: RequestInit, timeoutMs = 4500): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      signal: controller.signal,
    });
    if (!resp.ok) {
      const detail = await resp.text().catch(() => '');
      throw new Error(`HTTP ${resp.status}${detail ? `: ${detail.slice(0, 140)}` : ''}`);
    }
    return (await resp.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export const pravahaApi = {
  getHealth: () => apiFetch<BackendHealth>('/api/health'),

  getFacilities: () => apiFetch<FacilityProfile[]>('/api/facilities'),

  getMetricsHistory: (facilityId: string, limit = 24) =>
    apiFetch<{ facilityId: string; dataSource: string; count: number; points: TelemetryPoint[] }>(
      `/api/metrics/history?facilityId=${encodeURIComponent(facilityId)}&limit=${limit}`
    ),

  evaluateAndPersist: (
    facilityId: string,
    conditions: OperatingConditions,
    weights: ObjectiveWeights,
    baselineStrategyId: CoolingStrategyId,
    persistTelemetry = false
  ) =>
    apiFetch<{ itPowerKw: number; persistedTelemetryId: number | null }>('/api/metrics/evaluate', {
      method: 'POST',
      body: JSON.stringify({
        facilityId,
        conditions,
        weights,
        baselineStrategyId,
        persistTelemetry,
      }),
    }),

  getBorgTraceSummary: () => apiFetch<BorgTraceSummary>('/api/workloads/traces/summary'),

  triggerBorgImport: () =>
    apiFetch<{ status: string; imported: Record<string, number> }>('/api/workloads/traces/import', {
      method: 'POST',
    }),

  scheduleWorkloads: (
    facilityId: string,
    conditions: OperatingConditions,
    strategyId: CoolingStrategyId,
    useBorgProfile: boolean
  ) =>
    apiFetch<BackendScheduleResponse>('/api/workloads/schedule', {
      method: 'POST',
      body: JSON.stringify({ facilityId, conditions, strategyId, useBorgProfile }),
    }),

  getScenarios: () => apiFetch<SavedScenario[]>('/api/scenarios'),

  createScenario: (
    name: string,
    facilityId: string,
    conditions: OperatingConditions,
    weights: ObjectiveWeights,
    baselineStrategyId: CoolingStrategyId
  ) =>
    apiFetch<SavedScenario>('/api/scenarios', {
      method: 'POST',
      body: JSON.stringify({ name, facilityId, conditions, weights, baselineStrategyId }),
    }),

  deleteScenario: (id: string) =>
    apiFetch<{ deleted: string }>(`/api/scenarios/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getDecisions: () => apiFetch<DecisionRecord[]>('/api/decisions'),

  createDecision: (
    facilityId: string,
    conditions: OperatingConditions,
    weights: ObjectiveWeights,
    baselineStrategyId: CoolingStrategyId,
    origin: DecisionRecord['origin']
  ) =>
    apiFetch<DecisionRecord>('/api/decisions', {
      method: 'POST',
      body: JSON.stringify({ facilityId, conditions, weights, baselineStrategyId, origin }),
    }),
};
