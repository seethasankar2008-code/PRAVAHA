import React, { useMemo, useState } from 'react';
import { BarChart3, Droplets, FlaskConical, Gauge, Leaf, ShieldCheck } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ResearchBenchmarkPanel } from '../components/ResearchBenchmarkPanel';
import { StatusBadge } from '../components/StatusBadge';
import { FORMULA_CARDS } from '../engine/accountingEngine';
import {
  computeItLoadKw,
  evaluateCoolingStrategy,
  STRATEGY_ORDER,
} from '../engine/coolingEngine';
import { simulateWorkloadSchedule } from '../engine/workloadEngine';
import { useSimulation } from '../store/SimulationContext';

export const SustainabilityAnalyticsPage: React.FC = () => {
  const { facility, conditions, activeStrategyId, history, optimisation } = useSimulation();
  const [activeTab, setActiveTab] = useState<'overview' | 'research'>('overview');
  const latest = history[history.length - 1];
  const itLoadKw = computeItLoadKw(facility, conditions.cpuUtilPct, conditions.gpuUtilPct);

  const strategyComparison = useMemo(
    () =>
      STRATEGY_ORDER.map((id) => {
        const ev = evaluateCoolingStrategy(id, facility, conditions, itLoadKw);
        return {
          name: ev.shortName,
          PUE: ev.pue,
          WUE: ev.wue,
          'Carbon kg/hr': ev.carbonKgPerHr,
        };
      }),
    [facility, conditions, itLoadKw]
  );

  const schedule = useMemo(
    () => simulateWorkloadSchedule(facility, conditions, activeStrategyId),
    [facility, conditions, activeStrategyId]
  );

  const thermalPassPct = Math.round(
    (history.filter((p) => p.inletTempC <= 32.0).length / Math.max(1, history.length)) * 100
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-[#DFE4EA] bg-white p-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge variant="info">
              <BarChart3 className="h-3 w-3" /> SIMULATED PROJECTIONS ONLY
            </StatusBadge>
            <StatusBadge variant="warn">ZERO MEASURED CLAIMS FABRICATED</StatusBadge>
          </div>
          <h1 className="mt-2 text-lg font-semibold text-[#202C3A]">
            Sustainability Analytics &amp; Accounting Methodology
          </h1>
          <p className="mt-0.5 text-xs text-[#687789]">
            Unified accounting across Energy (PUE), Water (WUE), Carbon (gCO₂e/kWh &amp; kgCO₂e/hr),
            and Compute Thermal Compliance. Every metric below displays its exact simulated formula
            and avoids mixing projected estimates with measured utility metering.
          </p>
        </div>
        <div className="flex rounded border border-[#CBD5E1] bg-[#F8FAFC] p-0.5">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'overview'
                ? 'bg-[#142334] text-white'
                : 'text-[#495B6E] hover:bg-[#E7ECF2]'
            }`}
          >
            Analytics Overview
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('research')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'research'
                ? 'bg-[#2868B2] text-white'
                : 'text-[#495B6E] hover:bg-[#E7ECF2]'
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            Research &amp; Ablation
          </button>
        </div>
      </div>

      {activeTab === 'research' ? (
        <ResearchBenchmarkPanel />
      ) : (
        <>

      {/* 4 Sustainability Pillars */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#2868B2]">
            <Gauge className="h-4 w-4" /> Energy Pillar
          </div>
          <div className="mt-3 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[#687789]">IT Compute Energy</span>
              <span className="tabular-nums font-semibold">{latest.itPowerKw.toFixed(1)} kW</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#687789]">Cooling Plant Energy</span>
              <span className="tabular-nums font-semibold">{latest.coolingPowerKw.toFixed(1)} kW</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#687789]">Total Facility Energy</span>
              <span className="tabular-nums font-semibold">{latest.totalPowerKw.toFixed(1)} kW</span>
            </div>
            <div className="flex justify-between border-t border-[#EDF1F5] pt-2">
              <span className="font-medium text-[#202C3A]">Instantaneous PUE</span>
              <span className="tabular-nums text-sm font-bold text-[#2868B2]">
                {latest.pue.toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#237473]">
            <Droplets className="h-4 w-4" /> Water Pillar
          </div>
          <div className="mt-3 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[#687789]">Site Cooling Water</span>
              <span className="tabular-nums font-semibold">{latest.waterFlowLph.toFixed(0)} L/hr</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#687789]">Stress Scenario</span>
              <span className="font-semibold capitalize">{conditions.waterStress}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#687789]">Allocation Cap</span>
              <span className="tabular-nums font-semibold">
                {facility.waterCapLph[conditions.waterStress]} L/hr
              </span>
            </div>
            <div className="flex justify-between border-t border-[#EDF1F5] pt-2">
              <span className="font-medium text-[#202C3A]">Instantaneous WUE</span>
              <span className="tabular-nums text-sm font-bold text-[#237473]">
                {latest.wue.toFixed(2)} L/kWh
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#B87314]">
            <Leaf className="h-4 w-4" /> Carbon Pillar
          </div>
          <div className="mt-3 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[#687789]">Grid Carbon Intensity</span>
              <span className="tabular-nums font-semibold">
                {conditions.carbonIntensity} gCO₂e/kWh
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#687789]">Hourly Run Rate</span>
              <span className="tabular-nums font-semibold">
                {optimisation.baseline.carbonKgPerHr.toFixed(1)} kgCO₂e/hr
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#687789]">24h Unshifted Baseline</span>
              <span className="tabular-nums font-semibold">
                {schedule.baselineTotalCarbonKg.toFixed(0)} kgCO₂e
              </span>
            </div>
            <div className="flex justify-between border-t border-[#EDF1F5] pt-2">
              <span className="font-medium text-[#202C3A]">Scheduling Carbon Δ</span>
              <span
                className={`tabular-nums text-sm font-bold ${
                  schedule.carbonDeltaPct <= 0 ? 'text-[#2D7D5B]' : 'text-[#B87314]'
                }`}
              >
                {schedule.carbonDeltaPct > 0 ? '+' : ''}
                {schedule.carbonDeltaPct}%
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#2D7D5B]">
            <ShieldCheck className="h-4 w-4" /> Performance Pillar
          </div>
          <div className="mt-3 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[#687789]">SLA Deadlines Met</span>
              <span className="tabular-nums font-semibold">
                {schedule.allDeadlinesMet ? '100% (3/3)' : 'Conflict'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#687789]">Cluster Utilisation</span>
              <span className="tabular-nums font-semibold">
                {latest.workloadUtilPct.toFixed(1)}%
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#687789]">Thermal Margin</span>
              <span className="tabular-nums font-semibold">
                {optimisation.baseline.thermalHeadroomC.toFixed(1)} °C
              </span>
            </div>
            <div className="flex justify-between border-t border-[#EDF1F5] pt-2">
              <span className="font-medium text-[#202C3A]">Thermal Compliance</span>
              <span className="tabular-nums text-sm font-bold text-[#2D7D5B]">
                {thermalPassPct}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Comparative PUE/WUE & Carbon Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
          <h2 className="text-sm font-semibold text-[#202C3A]">
            PUE vs WUE by Conceptual Cooling Strategy
          </h2>
          <p className="mb-3 text-[11px] text-[#687789]">
            Demonstrates inverse coupling between electrical overhead (PUE) and evaporative water (WUE).
          </p>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={strategyComparison} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#202C3A' }} />
                <YAxis tick={{ fontSize: 10, fill: '#687789' }} />
                <Tooltip contentStyle={{ fontSize: '12px', borderColor: '#CBD5E1' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="PUE" name="PUE (ratio)" fill="#2868B2" radius={[3, 3, 0, 0]} />
                <Bar dataKey="WUE" name="WUE (L/kWh)" fill="#329A99" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
          <h2 className="text-sm font-semibold text-[#202C3A]">
            Estimated Carbon Emission Rate by Strategy
          </h2>
          <p className="mb-3 text-[11px] text-[#687789]">
            kgCO₂e/hr modeled from Total Facility kW × current grid carbon intensity ({conditions.carbonIntensity} gCO₂e/kWh).
          </p>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={strategyComparison} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#202C3A' }} />
                <YAxis tick={{ fontSize: 10, fill: '#687789' }} unit=" kg" />
                <Tooltip contentStyle={{ fontSize: '12px', borderColor: '#CBD5E1' }} />
                <Bar dataKey="Carbon kg/hr" fill="#B87314" radius={[3, 3, 0, 0]} barSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Explicit Metric Formula Reference */}
      <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-[#202C3A]">
          Engineering Metric Definitions &amp; Formulas
        </h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {FORMULA_CARDS.map((card) => (
            <div
              key={card.key}
              className="rounded border border-[#DFE4EA] bg-[#FAFCFE] p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#142334]">{card.label}</span>
                <span className="rounded bg-[#EBF2FA] px-1.5 py-0.5 text-[10px] font-semibold text-[#2868B2]">
                  {card.unit}
                </span>
              </div>
              <div className="mt-2 rounded bg-[#142334] px-2 py-1.5 font-mono text-[10px] text-[#7FD3D2]">
                {card.formula}
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-[#687789]">
                {card.description}
              </p>
            </div>
          ))}
        </div>
      </div>
        </>
      )}
    </div>
  );
};
