import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  Droplets,
  FlaskConical,
  Leaf,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { API_BASE_URL } from '../api/pravahaApi';
import { useSimulation } from '../store/SimulationContext';
import { StatusBadge } from './StatusBadge';

interface EnergyResp {
  safetyVerified: boolean;
  baseline: { itPowerKw: number; totalFacilityKw: number; activeNodes: number; standbyNodes: number };
  consolidated: {
    itPowerKw: number;
    totalFacilityKw: number;
    activeNodes: number;
    lowPowerIdleNodes: number;
    standbyNodes: number;
    standbyNodeIds: string[];
    migrationOverheadKwh?: number;
  };
  comparison: { itPowerDeltaKw: number; itPowerDeltaPct: number; netFirstHourSavedKwh?: number };
  assumptions: string[];
}

interface WaterResp {
  inputs: { wetBulbC: number; waterCapLph: number; cyclesOfConcentration: number; blowdownMultiplier: number };
  strategies: {
    id: string;
    name: string;
    coolingElecKw: number;
    pue: number;
    evaporationLph?: number;
    blowdownLph?: number;
    waterLph: number;
    wue: number;
    inletTempC: number;
    feasible: boolean;
    engineeringNote: string;
  }[];
  crossoverCurve: { ambientTempC: number; airKw?: number; evapKw: number; dryKw: number; liquidKw: number }[];
  recommendationExplanation?: string;
}

interface CarbonResp {
  workloadSource: string;
  allDeadlinesMet: boolean;
  urgentJobsLocked: number;
  flexibleJobsShifted: number;
  baselineTotalCarbonKg: number;
  proposedTotalCarbonKg: number;
  carbonDeltaKg: number;
  carbonDeltaPct: number;
  cleanExecutionWindows: string[];
  accounting?: {
    baselineGridKwh: number;
    baselineRenewableKwh: number;
    proposedGridKwh: number;
    proposedRenewableKwh: number;
    noDoubleCountingVerified: boolean;
  };
  hourlyProfile: { label: string; carbonIntensity: number; renewablePct: number }[];
}

interface CandidateRow {
  id: string;
  coolingStrategy: string;
  schedulingPolicy: string;
  totalEnergyKwh: number;
  coolingEnergyKwh?: number;
  totalWaterL: number;
  totalCarbonKg: number;
  totalCostUsd: number;
  avgPue?: number;
  slaViolations?: number;
  feasible: boolean;
  anchoredScore: number;
  isParetoOptimal: boolean;
}

interface AblationResp {
  dataSource: string;
  inputs?: { totalCombinationsEvaluated?: number };
  paretoFrontierIds: string[];
  candidates?: CandidateRow[];
  ablation: (CandidateRow & {
    policyCode?: string;
    policyName: string;
    energyDeltaPct: number;
    waterDeltaPct: number;
    carbonDeltaPct: number;
    costDeltaPct: number;
  })[];
  integrityNote: string;
}

export const ResearchBenchmarkPanel: React.FC = () => {
  const { facility, conditions, backendStatus } = useSimulation();
  const [coc, setCoc] = useState(4.0);
  const [solarPeak, setSolarPeak] = useState(48);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [energy, setEnergy] = useState<EnergyResp | null>(null);
  const [water, setWater] = useState<WaterResp | null>(null);
  const [carbon, setCarbon] = useState<CarbonResp | null>(null);
  const [ablation, setAblation] = useState<AblationResp | null>(null);

  const runExperiments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const post = async <T,>(path: string, body: unknown): Promise<T> => {
        const resp = await fetch(`${API_BASE_URL}${path}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status} on ${path}`);
        return (await resp.json()) as T;
      };
      const [en, wt, cb, ab] = await Promise.all([
        post<EnergyResp>('/api/research/energy', {
          cpuUtilPct: Math.min(100, conditions.cpuUtilPct * 0.72),
          gpuUtilPct: Math.min(100, conditions.gpuUtilPct * 0.78),
          activeNonMigratableGpuNodes: 2,
          activeNonMigratableCpuNodes: 2,
        }),
        post<WaterResp>('/api/research/water', {
          facilityId: facility.id,
          itLoadKw: Math.round(facility.maxItCapacityKw * 0.72),
          ambientTempC: conditions.ambientTempC,
          humidityPct: conditions.humidityPct,
          waterStress: conditions.waterStress,
          cyclesOfConcentration: coc,
        }),
        post<CarbonResp>('/api/research/carbon', {
          facilityId: facility.id,
          baseCarbonIntensity: conditions.carbonIntensity,
          solarPeakPct: solarPeak,
          windBasePct: 18,
          useBorgProfile: true,
        }),
        post<AblationResp>('/api/research/ablation', {
          facilityId: facility.id,
          ambientTempC: conditions.ambientTempC,
          humidityPct: conditions.humidityPct,
          waterStress: conditions.waterStress,
          baseCarbonIntensity: conditions.carbonIntensity,
          solarPeakPct: solarPeak,
          windBasePct: 18,
          cyclesOfConcentration: coc,
          useBorgProfile: true,
        }),
      ]);
      setEnergy(en);
      setWater(wt);
      setCarbon(cb);
      setAblation(ab);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Research API unreachable');
    } finally {
      setLoading(false);
    }
  }, [facility.id, facility.maxItCapacityKw, conditions, coc, solarPeak]);

  useEffect(() => {
    if (backendStatus === 'connected') {
      void runExperiments();
    }
  }, [backendStatus, runExperiments]);

  const exportJson = () => {
    const payload = { facilityId: facility.id, conditions, coc, solarPeak, energy, water, carbon, ablation };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pravaha-research-experiment-${facility.shortName.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCsv = () => {
    if (!ablation) return;
    const header = [
      'PolicyCode',
      'PolicyName',
      'Cooling',
      'Scheduling',
      'TotalEnergy_kWh',
      'CoolingEnergy_kWh',
      'Water_L',
      'Carbon_kgCO2e',
      'Cost_USD',
      'AvgPUE',
      'SLAViolations',
      'AnchoredScore',
      'ParetoOptimal',
    ];
    const rows = ablation.ablation.map((r) =>
      [
        r.policyCode ?? '',
        `"${r.policyName}"`,
        r.coolingStrategy,
        r.schedulingPolicy,
        r.totalEnergyKwh,
        r.coolingEnergyKwh ?? '',
        r.totalWaterL,
        r.totalCarbonKg,
        r.totalCostUsd,
        r.avgPue ?? '',
        r.slaViolations ?? 0,
        r.anchoredScore,
        r.isParetoOptimal,
      ].join(',')
    );
    const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pravaha-ablation-${facility.shortName.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (backendStatus !== 'connected') {
    return (
      <div className="rounded-md border border-[#EED3A3] bg-[#FFFBF2] p-5 text-xs text-[#7A4B0A]">
        <strong>Research &amp; Optimisation Lab requires the FastAPI backend.</strong> Start the
        local backend (`uvicorn app.main:app --port 8000`) to run reproducible P0–P4 Pareto ablation,
        energy consolidation, CoC water mass balance, and double-counting-free carbon experiments.
      </div>
    );
  }

  const allCandidates = ablation?.candidates ?? [];
  const paretoPts = allCandidates.filter((c) => c.isParetoOptimal);
  const dominatedPts = allCandidates.filter((c) => c.feasible && !c.isParetoOptimal);
  const blockedPts = allCandidates.filter((c) => !c.feasible);

  return (
    <div className="space-y-5">
      {/* Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#C5D9F0] bg-[#F5F9FD] p-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge variant="info">
              <FlaskConical className="h-3 w-3" /> RESEARCH &amp; OPTIMISATION LAB
            </StatusBadge>
            <StatusBadge variant="teal">
              DATA: {ablation?.dataSource === 'google_borg_2011_2' ? 'GOOGLE BORG 2011-2' : 'MODELED'}
            </StatusBadge>
            <StatusBadge variant="neutral">
              {ablation?.inputs?.totalCombinationsEvaluated ?? 16} CONFIGS EVALUATED
            </StatusBadge>
          </div>
          <p className="mt-1 text-xs text-[#495B6E]">
            Reproducible P0–P4 ablation over 4 cooling × 2 scheduling × 2 consolidation configs — zero fabricated savings.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1 font-medium text-[#202C3A]">
            CoC:
            <input
              type="number"
              min={2}
              max={8}
              step={0.5}
              value={coc}
              onChange={(e) => setCoc(Number(e.target.value))}
              className="h-8 w-14 rounded border border-[#CBD5E1] bg-white px-2 text-xs tabular-nums"
            />
          </label>
          <label className="flex items-center gap-1 font-medium text-[#202C3A]">
            Solar%:
            <input
              type="number"
              min={0}
              max={80}
              step={4}
              value={solarPeak}
              onChange={(e) => setSolarPeak(Number(e.target.value))}
              className="h-8 w-14 rounded border border-[#CBD5E1] bg-white px-2 text-xs tabular-nums"
            />
          </label>
          <button
            type="button"
            onClick={() => void runExperiments()}
            disabled={loading}
            className="inline-flex h-8 items-center gap-1.5 rounded bg-[#2868B2] px-3 text-xs font-semibold text-white hover:bg-[#1F5390] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Re-Run
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={!ablation}
            className="inline-flex h-8 items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 text-xs font-semibold text-[#202C3A] hover:bg-[#F4F6F8] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={exportJson}
            disabled={!ablation}
            className="inline-flex h-8 items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 text-xs font-semibold text-[#202C3A] hover:bg-[#F4F6F8] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> JSON
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded border border-[#ECC4C4] bg-[#FBECEC] px-3.5 py-2 text-xs text-[#B43C3C]">
          {error}
        </div>
      )}

      {/* P0-P4 Ablation Table */}
      {ablation && (
        <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#202C3A]">
                P0–P4 Joint Multi-Objective Ablation Study (24h Horizon)
              </h2>
              <p className="text-[11px] text-[#687789]">{ablation.integrityNote}</p>
            </div>
            <StatusBadge variant="ok">
              {ablation.paretoFrontierIds.length} Pareto-Optimal Solution(s)
            </StatusBadge>
          </div>
          <div tabIndex={0} role="region" aria-label="P0-P4 ablation benchmark table" className="table-wrapper rounded border border-[#DFE4EA]">
            <table className="pravaha-table">
              <thead>
                <tr>
                  <th>Policy</th>
                  <th>Cooling + Schedule</th>
                  <th>Total kWh</th>
                  <th>Cool kWh</th>
                  <th>Water (L)</th>
                  <th>Carbon (kg)</th>
                  <th>Cost ($)</th>
                  <th>SLA Viol.</th>
                  <th>Score</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {ablation.ablation.map((row) => (
                  <tr key={row.policyName} className={row.policyCode === 'P4' ? 'bg-[#F0F6FC]' : ''}>
                    <td className="font-semibold text-[#202C3A]">
                      {row.policyCode && (
                        <span className="mr-1.5 rounded bg-[#142334] px-1.5 py-0.5 font-mono text-[10px] text-white">
                          {row.policyCode}
                        </span>
                      )}
                      {row.policyName}
                    </td>
                    <td className="text-xs capitalize text-[#495B6E]">
                      {row.coolingStrategy} · {row.schedulingPolicy.replace('_', ' ')}
                    </td>
                    <td className="tabular-nums text-xs">
                      {row.totalEnergyKwh.toFixed(0)}{' '}
                      <span className={row.energyDeltaPct < 0 ? 'text-[#2D7D5B]' : 'text-[#687789]'}>
                        ({row.energyDeltaPct > 0 ? '+' : ''}{row.energyDeltaPct}%)
                      </span>
                    </td>
                    <td className="tabular-nums text-xs">{row.coolingEnergyKwh?.toFixed(0) ?? '—'}</td>
                    <td className="tabular-nums text-xs">
                      {row.totalWaterL.toFixed(0)}{' '}
                      <span className={row.waterDeltaPct < 0 ? 'text-[#2D7D5B]' : 'text-[#687789]'}>
                        ({row.waterDeltaPct > 0 ? '+' : ''}{row.waterDeltaPct}%)
                      </span>
                    </td>
                    <td className="tabular-nums text-xs">
                      {row.totalCarbonKg.toFixed(0)}{' '}
                      <span className={row.carbonDeltaPct < 0 ? 'text-[#2D7D5B]' : 'text-[#687789]'}>
                        ({row.carbonDeltaPct > 0 ? '+' : ''}{row.carbonDeltaPct}%)
                      </span>
                    </td>
                    <td className="tabular-nums text-xs">${row.totalCostUsd.toFixed(0)}</td>
                    <td className="tabular-nums text-xs font-semibold text-[#2D7D5B]">
                      {row.slaViolations ?? 0}
                    </td>
                    <td className="tabular-nums font-bold text-[#2868B2]">{row.anchoredScore.toFixed(1)}</td>
                    <td>
                      {row.isParetoOptimal ? (
                        <StatusBadge variant="teal">PARETO</StatusBadge>
                      ) : row.feasible ? (
                        <StatusBadge variant="neutral">FEASIBLE</StatusBadge>
                      ) : (
                        <StatusBadge variant="crit">BLOCKED</StatusBadge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Energy Consolidation + Water Check + Carbon Shift */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {energy && (
          <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#202C3A]">
                <Cpu className="h-4 w-4 text-[#2868B2]" /> Energy Consolidation
              </h3>
              <StatusBadge variant={energy.safetyVerified ? 'ok' : 'crit'}>
                <ShieldCheck className="h-3 w-3" /> SLA PINNED
              </StatusBadge>
            </div>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#687789]">Spread Baseline</span>
                <span className="tabular-nums font-semibold">{energy.baseline.itPowerKw} kW ({energy.baseline.activeNodes} active)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#687789]">Consolidated</span>
                <span className="tabular-nums font-semibold text-[#2868B2]">
                  {energy.consolidated.itPowerKw} kW ({energy.consolidated.standbyNodes} standby)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#687789]">Migration Overhead</span>
                <span className="tabular-nums">{energy.consolidated.migrationOverheadKwh ?? 0} kWh</span>
              </div>
              <div className="flex justify-between border-t border-[#EDF1F5] pt-2">
                <span className="font-medium">Net IT Power Δ</span>
                <span className="tabular-nums font-bold text-[#2D7D5B]">
                  {energy.comparison.itPowerDeltaKw} kW ({energy.comparison.itPowerDeltaPct}%)
                </span>
              </div>
            </div>
          </div>
        )}

        {water && (
          <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#202C3A]">
                <Droplets className="h-4 w-4 text-[#237473]" /> Water Mass Balance
              </h3>
              <StatusBadge variant="teal">CoC {water.inputs.cyclesOfConcentration}</StatusBadge>
            </div>
            <div className="mt-3 space-y-2">
              {water.strategies.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded border border-[#EDF1F5] bg-[#FAFCFE] px-2.5 py-1.5 text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-[#202C3A]">
                    {s.feasible ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#2D7D5B]" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 text-[#B43C3C]" />
                    )}
                    {s.name}
                  </span>
                  <span className="tabular-nums text-[11px] text-[#495B6E]">
                    {s.coolingElecKw} kW · <strong>{s.waterLph} L/hr</strong>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {carbon && (
          <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#202C3A]">
                <Leaf className="h-4 w-4 text-[#2D7D5B]" /> Carbon + Renewable Shift
              </h3>
              <StatusBadge variant={carbon.allDeadlinesMet ? 'ok' : 'crit'}>
                {carbon.urgentJobsLocked} SLA LOCKED
              </StatusBadge>
            </div>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#687789]">Grid vs Renewable (24h)</span>
                <span className="tabular-nums font-semibold">
                  {carbon.accounting?.proposedGridKwh ?? '—'} / {carbon.accounting?.proposedRenewableKwh ?? '—'} kWh
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#687789]">Double-Counting Check</span>
                <span className="font-semibold text-[#2D7D5B]">
                  {carbon.accounting?.noDoubleCountingVerified ? 'Verified OK' : '—'}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#EDF1F5] pt-2">
                <span className="font-medium">24h Carbon Δ</span>
                <span className="tabular-nums font-bold text-[#2D7D5B]">
                  {carbon.carbonDeltaKg} kg ({carbon.carbonDeltaPct}%)
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Pareto Frontier Scatter + Crossover Line + Carbon/Renewable Bar */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {ablation && (
          <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
            <h3 className="mb-1 text-sm font-semibold text-[#202C3A]">
              Pareto Frontier (Water L vs Carbon kgCO₂e)
            </h3>
            <p className="mb-3 text-[11px] text-[#687789]">
              Non-dominated feasible configs (teal) vs dominated (slate) vs constraint-blocked (red).
            </p>
            <div className="h-[225px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 12, left: -8, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
                  <XAxis type="number" dataKey="totalWaterL" name="Water" unit=" L" tick={{ fontSize: 10, fill: '#687789' }} />
                  <YAxis type="number" dataKey="totalCarbonKg" name="Carbon" unit=" kg" tick={{ fontSize: 10, fill: '#687789' }} />
                  <ZAxis type="number" dataKey="totalEnergyKwh" range={[60, 140]} name="Energy (kWh)" />
                  <Tooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={{ fontSize: '11px', borderColor: '#CBD5E1' }} />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  <Scatter isAnimationActive={false} name="Pareto-Optimal" data={paretoPts} fill="#329A99" />
                  <Scatter isAnimationActive={false} name="Dominated Feasible" data={dominatedPts} fill="#687789" />
                  <Scatter isAnimationActive={false} name="Constraint Blocked" data={blockedPts} fill="#B43C3C" />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {water && (
          <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
            <h3 className="mb-1 text-sm font-semibold text-[#202C3A]">
              Cooling Electricity Crossover (12–42 °C)
            </h3>
            <p className="mb-3 text-[11px] text-[#687789]">
              Dry cooling rises steeply in heat; Liquid &amp; Evaporative diverge with RH.
            </p>
            <div className="h-[225px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={water.crossoverCurve} margin={{ top: 6, right: 12, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
                  <XAxis dataKey="ambientTempC" tick={{ fontSize: 10, fill: '#202C3A' }} unit="°C" />
                  <YAxis tick={{ fontSize: 10, fill: '#687789' }} unit=" kW" />
                  <Tooltip contentStyle={{ fontSize: '11px', borderColor: '#CBD5E1' }} />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  <Line isAnimationActive={false} type="monotone" dataKey="evapKw" name="Evaporative" stroke="#329A99" strokeWidth={2} />
                  <Line isAnimationActive={false} type="monotone" dataKey="dryKw" name="Dry" stroke="#B87314" strokeWidth={2} />
                  <Line isAnimationActive={false} type="monotone" dataKey="liquidKw" name="Liquid" stroke="#2868B2" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {carbon && (
          <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
            <h3 className="mb-1 text-sm font-semibold text-[#202C3A]">
              24h Carbon Intensity vs Renewable Share
            </h3>
            <p className="mb-3 text-[11px] text-[#687789]">
              Modeled diurnal solar/wind profile highlighting clean windows.
            </p>
            <div className="h-[225px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={carbon.hourlyProfile} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 9, fill: '#687789' }} />
                  <YAxis yAxisId="ci" tick={{ fontSize: 9, fill: '#687789' }} />
                  <YAxis yAxisId="r" orientation="right" domain={[0, 100]} tick={{ fontSize: 9, fill: '#2D7D5B' }} unit="%" />
                  <Tooltip contentStyle={{ fontSize: '11px', borderColor: '#CBD5E1' }} />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  <Bar isAnimationActive={false} yAxisId="ci" dataKey="carbonIntensity" name="Carbon (g/kWh)" fill="#6E63B8" />
                  <Bar isAnimationActive={false} yAxisId="r" dataKey="renewablePct" name="Renewable (%)" fill="#2D7D5B" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
