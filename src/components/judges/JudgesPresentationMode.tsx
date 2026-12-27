import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Gauge,
  Layers,
  ShieldCheck,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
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
import { STRATEGY_META } from '../../engine/coolingEngine';
import type { RackUnit, WaterStressLevel } from '../../engine/types';
import { useSimulation } from '../../store/SimulationContext';

const SECTIONS = [
  { id: 0, code: '01', label: 'Infrastructure' },
  { id: 1, code: '02', label: 'Resources' },
  { id: 2, code: '03', label: 'Optimisation' },
  { id: 3, code: '04', label: 'Verdict' },
] as const;

export const JudgesPresentationMode: React.FC = () => {
  const {
    judgesDemoOpen,
    setJudgesDemoOpen,
    facility,
    racks,
    conditions,
    updateConditions,
    setWaterStress,
    optimisation,
    activeStrategyId,
    borgSummary,
    backendStatus,
  } = useSimulation();

  const [step, setStep] = useState<number>(0);
  const [selectedRackId, setSelectedRackId] = useState<string>('R-A2');

  useEffect(() => {
    if (!judgesDemoOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setJudgesDemoOpen(false);
      else if (e.key === 'ArrowRight') setStep((s) => Math.min(3, s + 1));
      else if (e.key === 'ArrowLeft') setStep((s) => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [judgesDemoOpen, setJudgesDemoOpen]);

  if (!judgesDemoOpen) return null;

  const selectedRack: RackUnit =
    racks.find((r) => r.id === selectedRackId) ?? racks[0];
  const waterCap = facility.waterCapLph[conditions.waterStress];
  const zoneA = racks.filter((r) => r.zone === 'A');
  const zoneB = racks.filter((r) => r.zone === 'B');

  const resourceChart = optimisation.ranked.map((r) => ({
    name: r.evaluation.shortName,
    'Cooling (kW)': r.evaluation.coolingPowerKw,
    'Water (÷10 L/hr)': Math.round(r.evaluation.waterConsumptionLph / 10),
    'Carbon (kg/hr)': r.evaluation.carbonKgPerHr,
  }));

  const verdictChart = [
    {
      metric: 'Cooling kW',
      Baseline: optimisation.baseline.coolingPowerKw,
      Recommended: optimisation.recommended.coolingPowerKw,
    },
    {
      metric: 'Water (÷10 L/hr)',
      Baseline: Math.round(optimisation.baseline.waterConsumptionLph / 10),
      Recommended: Math.round(optimisation.recommended.waterConsumptionLph / 10),
    },
    {
      metric: 'Carbon (kg/hr)',
      Baseline: optimisation.baseline.carbonKgPerHr,
      Recommended: optimisation.recommended.carbonKgPerHr,
    },
    {
      metric: 'OpEx ($/hr)',
      Baseline: optimisation.baseline.totalCostPerHr,
      Recommended: optimisation.recommended.totalCostPerHr,
    },
  ];

  const rackTileColor = (t: number) => {
    if (t > 32) return 'border-[#C95C5C]/70 bg-[#C95C5C]/15 text-[#F2B8B8]';
    if (t > 27.5) return 'border-[#D19A45]/70 bg-[#D19A45]/15 text-[#F2D5A5]';
    return 'border-[#3B82F6]/45 bg-[#3B82F6]/10 text-[#C8DDFB]';
  };

  const renderSection = () => {
    /* ─── SECTION 01: INFRASTRUCTURE OVERVIEW ─── */
    if (step === 0) {
      return (
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5BA4F5]">
              Section 01 · Infrastructure Overview
            </div>
            <h1 className="text-3xl font-semibold leading-tight tracking-tight text-[#F0F4F8] xl:text-[34px]">
              One facility model connecting compute, heat rejection, power and water.
            </h1>
            <p className="text-sm leading-relaxed text-[#9AA8BA]">
              PRAVAHA monitors the operational relationship inside{' '}
              <strong className="font-medium text-[#DCE5EF]">{facility.name}</strong> ({facility.id},
              conceptual profile): 16 racks split across high-density GPU training/inference pods
              and general CPU/storage pools, coupled to mechanical cooling and water supply.
            </p>

            {/* Selected rack concise inspection */}
            <div className="rounded-lg border border-[#263040] bg-[#141B26] p-4">
              <div className="flex items-center justify-between border-b border-[#222C3A] pb-2.5">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-widest text-[#7E8FA6]">
                    Selected Rack
                  </div>
                  <div className="text-sm font-semibold text-[#F0F4F8]">
                    {selectedRack.label}{' '}
                    <span className="font-normal text-[#7E8FA6]">
                      · Zone {selectedRack.zone} · {selectedRack.type.replace('-', ' ')}
                    </span>
                  </div>
                </div>
                <span className="tabular-nums text-xs font-medium text-[#5BA4F5]">
                  {selectedRack.inletTempC.toFixed(1)} °C
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-3 text-xs">
                <div>
                  <div className="text-[10px] text-[#7E8FA6]">Power Draw</div>
                  <div className="tabular-nums mt-0.5 font-semibold text-[#E6EDF5]">
                    {selectedRack.powerKw.toFixed(1)} kW
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#7E8FA6]">Cooling Load</div>
                  <div className="tabular-nums mt-0.5 font-semibold text-[#E6EDF5]">
                    {selectedRack.coolingDemandKw.toFixed(1)} kWth
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#7E8FA6]">Utilisation</div>
                  <div className="tabular-nums mt-0.5 font-semibold text-[#E6EDF5]">
                    {selectedRack.type.startsWith('gpu')
                      ? `${selectedRack.gpuUtilPct}% GPU`
                      : `${selectedRack.cpuUtilPct}% CPU`}
                  </div>
                </div>
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-[#728297]">
              Physical ESP32 sensor integration is currently in preparation. Rack telemetry below is
              generated by the live physics simulation engine.
            </p>
          </div>

          {/* Clean Purposeful 2D Engineering Floorplan */}
          <div className="rounded-xl border border-[#263040] bg-[#121822] p-5 lg:col-span-7">
            <div className="mb-4 flex items-center justify-between text-[11px] text-[#8B9BB0]">
              <span className="flex items-center gap-1.5 font-medium uppercase tracking-wider text-[#C6D2E0]">
                <Layers className="h-3.5 w-3.5 text-[#5BA4F5]" />
                2D Thermal Hall Schematic
              </span>
              <span>Click any rack to inspect</span>
            </div>

            {/* Mechanical header strip */}
            <div className="mb-4 grid grid-cols-3 gap-2.5 text-[11px]">
              <div className="rounded border border-[#2A3749] bg-[#18202D] px-3 py-2">
                <div className="text-[10px] uppercase tracking-wide text-[#7E8FA6]">Cooling Plant</div>
                <div className="tabular-nums mt-0.5 font-medium text-[#E6EDF5]">
                  {STRATEGY_META[activeStrategyId].shortName} · COP {optimisation.baseline.cop.toFixed(2)}
                </div>
              </div>
              <div className="rounded border border-[#2A3749] bg-[#18202D] px-3 py-2">
                <div className="text-[10px] uppercase tracking-wide text-[#7E8FA6]">Power Bus</div>
                <div className="tabular-nums mt-0.5 font-medium text-[#E6EDF5]">
                  {optimisation.baseline.totalPowerKw.toFixed(1)} kW total
                </div>
              </div>
              <div className="rounded border border-[#2A3749] bg-[#18202D] px-3 py-2">
                <div className="text-[10px] uppercase tracking-wide text-[#7E8FA6]">Water Supply</div>
                <div className="tabular-nums mt-0.5 font-medium text-[#E6EDF5]">
                  {optimisation.baseline.waterConsumptionLph.toFixed(0)} L/hr ({conditions.waterStress})
                </div>
              </div>
            </div>

            {/* Zone A */}
            <div className="mb-4 rounded-lg border border-[#232E3E] bg-[#0F141C] p-3.5">
              <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#8B9BB0]">
                <span>Zone A · High-Density GPU Pods</span>
                <span className="tabular-nums">Cold Aisle Supply: {optimisation.baseline.inletTempC.toFixed(1)} °C</span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {zoneA.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedRackId(r.id)}
                    className={`rounded border px-2.5 py-2 text-left transition-colors ${rackTileColor(r.inletTempC)} ${
                      selectedRack.id === r.id ? 'ring-1 ring-[#F0F4F8]' : 'hover:border-[#5BA4F5]'
                    }`}
                  >
                    <div className="text-[11px] font-semibold">{r.label}</div>
                    <div className="tabular-nums mt-1 text-[10px] opacity-90">
                      {r.inletTempC.toFixed(1)}° · {r.powerKw.toFixed(0)} kW
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Cold aisle divider */}
            <div className="my-2.5 flex items-center gap-3 text-[10px] uppercase tracking-widest text-[#5BA4F5]">
              <span className="h-px flex-1 bg-[#26364C]" />
              <span>Cold Aisle Containment</span>
              <span className="h-px flex-1 bg-[#26364C]" />
            </div>

            {/* Zone B */}
            <div className="rounded-lg border border-[#232E3E] bg-[#0F141C] p-3.5">
              <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#8B9BB0]">
                <span>Zone B · CPU Compute &amp; Storage</span>
                <span className="tabular-nums">Ambient: {conditions.ambientTempC.toFixed(1)} °C</span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {zoneB.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedRackId(r.id)}
                    className={`rounded border px-2.5 py-2 text-left transition-colors ${rackTileColor(r.inletTempC)} ${
                      selectedRack.id === r.id ? 'ring-1 ring-[#F0F4F8]' : 'hover:border-[#5BA4F5]'
                    }`}
                  >
                    <div className="text-[11px] font-semibold">{r.label}</div>
                    <div className="tabular-nums mt-1 text-[10px] opacity-90">
                      {r.inletTempC.toFixed(1)}° · {r.powerKw.toFixed(0)} kW
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }

    /* ─── SECTION 02: RESOURCE INTELLIGENCE ─── */
    if (step === 1) {
      return (
        <div className="space-y-6">
          <div className="max-w-3xl space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5BA4F5]">
              Section 02 · Resource Intelligence
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-[#F0F4F8]">
              Energy, water, carbon and workload cannot be optimised in isolation.
            </h1>
            <p className="text-sm text-[#9AA8BA]">
              Lowering cooling electricity through evaporative towers increases site water withdrawal;
              shifting to dry cooling preserves water but increases electricity and carbon in warm
              climates.
            </p>
          </div>

          {/* Clean resource coupling flow strip */}
          <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-4">
            {[
              { icon: Zap, label: 'IT Load', value: `${(optimisation.baseline.totalPowerKw - optimisation.baseline.coolingPowerKw).toFixed(0)} kW`, sub: `CPU ${conditions.cpuUtilPct}% · GPU ${conditions.gpuUtilPct}%` },
              { icon: Gauge, label: 'Cooling Demand', value: `${optimisation.baseline.coolingPowerKw.toFixed(1)} kW`, sub: `PUE ${optimisation.baseline.pue.toFixed(2)}` },
              { icon: Droplets, label: 'Water Draw', value: `${optimisation.baseline.waterConsumptionLph.toFixed(0)} L/hr`, sub: `Cap ${waterCap} L/hr (${conditions.waterStress})` },
              { icon: Activity, label: 'Carbon Rate', value: `${optimisation.baseline.carbonKgPerHr.toFixed(1)} kg/hr`, sub: `Grid ${conditions.carbonIntensity} gCO₂e/kWh` },
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="relative flex items-center">
                  <div className="w-full rounded-lg border border-[#263040] bg-[#141B26] p-4">
                    <div className="flex items-center justify-between text-[11px] text-[#8B9BB0]">
                      <span>{item.label}</span>
                      <Icon className="h-4 w-4 text-[#5BA4F5]" strokeWidth={1.75} />
                    </div>
                    <div className="tabular-nums mt-2 text-2xl font-semibold text-[#F0F4F8]">
                      {item.value}
                    </div>
                    <div className="mt-1 text-[11px] text-[#7E8FA6]">{item.sub}</div>
                  </div>
                  {idx < 3 && (
                    <ArrowRight className="mx-1 hidden h-4 w-4 shrink-0 text-[#4B5E78] md:block" />
                  )}
                </div>
              );
            })}
          </div>

          {/* Comparative trade-off chart */}
          <div className="rounded-xl border border-[#263040] bg-[#121822] p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#E6EDF5]">
                  Cross-Strategy Resource Trade-Offs (Live Calculated Values)
                </h2>
                <p className="text-xs text-[#7E8FA6]">
                  Historical workload trace provenance: Google Borg 2011-2 (
                  {borgSummary ? `${borgSummary.counts.taskUsageRows + borgSummary.counts.jobEventRows} rows` : 'CC BY 4.0'}
                  ) · Resource figures below are physics-model calculations.
                </p>
              </div>
            </div>
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={resourceChart} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#222D3D" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#CBD5E1' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#8B9BB0' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#141B26',
                      borderColor: '#2E3B4E',
                      color: '#F0F4F8',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', color: '#CBD5E1' }} />
                  <Bar isAnimationActive={false} dataKey="Cooling (kW)" fill="#3B82F6" radius={[3, 3, 0, 0]} />
                  <Bar isAnimationActive={false} dataKey="Water (÷10 L/hr)" fill="#6FA8DC" radius={[3, 3, 0, 0]} />
                  <Bar isAnimationActive={false} dataKey="Carbon (kg/hr)" fill="#8B9BB0" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      );
    }

    /* ─── SECTION 03: OPTIMISATION INTELLIGENCE ─── */
    if (step === 2) {
      return (
        <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-12">
          {/* Focused presenter controls */}
          <div className="space-y-5 lg:col-span-5">
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5BA4F5]">
                Section 03 · Optimisation Intelligence
              </div>
              <h1 className="text-3xl font-semibold tracking-tight text-[#F0F4F8]">
                Test operating conditions and see the recommendation adapt live.
              </h1>
              <p className="text-sm text-[#9AA8BA]">
                Every change runs through hard thermal, capacity, and water-allocation constraints
                before selecting the best feasible operating strategy.
              </p>
            </div>

            <div className="space-y-5 rounded-xl border border-[#263040] bg-[#141B26] p-5">
              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <label htmlFor="pm-gpu" className="text-[#CBD5E1]">
                    GPU Workload Demand
                  </label>
                  <span className="tabular-nums font-semibold text-[#F0F4F8]">
                    {conditions.gpuUtilPct}%
                  </span>
                </div>
                <input
                  id="pm-gpu"
                  type="range"
                  min={20}
                  max={100}
                  value={conditions.gpuUtilPct}
                  onChange={(e) => updateConditions({ gpuUtilPct: Number(e.target.value) })}
                  className="w-full accent-[#3B82F6]"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <label htmlFor="pm-temp" className="text-[#CBD5E1]">
                    Ambient Dry-Bulb Temperature
                  </label>
                  <span className="tabular-nums font-semibold text-[#F0F4F8]">
                    {conditions.ambientTempC.toFixed(1)} °C
                  </span>
                </div>
                <input
                  id="pm-temp"
                  type="range"
                  min={12}
                  max={42}
                  step={0.5}
                  value={conditions.ambientTempC}
                  onChange={(e) => updateConditions({ ambientTempC: Number(e.target.value) })}
                  className="w-full accent-[#3B82F6]"
                />
              </div>

              <div className="space-y-2">
                <div className="text-xs text-[#CBD5E1]">Water Availability</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['normal', 'moderate', 'severe'] as WaterStressLevel[]).map((lvl) => {
                    const active = conditions.waterStress === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setWaterStress(lvl)}
                        className={`rounded-md border py-2 text-xs font-medium capitalize transition-colors ${
                          active
                            ? 'border-[#3B82F6] bg-[#3B82F6] text-white'
                            : 'border-[#2E3A4D] bg-[#0F141C] text-[#9AA8BA] hover:text-white'
                        }`}
                      >
                        {lvl}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Live recommendation & feasibility */}
          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-xl border border-[#3B82F6]/40 bg-[#141E2E] p-6">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-[#5BA4F5]">
                <ShieldCheck className="h-4 w-4" />
                Live Recommendation
              </div>
              <h2 className="mt-2 text-xl font-semibold text-[#F0F4F8]">
                {optimisation.recommended.name}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#B6C3D4]">
                {optimisation.recommendedAction}
              </p>
              <p className="mt-2 text-xs text-[#7E8FA6]">{optimisation.conditionSummary}</p>
            </div>

            <div className="rounded-xl border border-[#263040] bg-[#121822] p-5">
              <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#8B9BB0]">
                Strategy Feasibility Under Active Constraints
              </div>
              <div className="divide-y divide-[#1E2735]">
                {optimisation.ranked.map((r) => (
                  <div
                    key={r.evaluation.id}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <div className="flex items-center gap-2.5">
                      {r.evaluation.feasible ? (
                        <CheckCircle2 className="h-4 w-4 text-[#5BA4F5]" />
                      ) : (
                        <XCircle className="h-4 w-4 text-[#C95C5C]" />
                      )}
                      <span
                        className={
                          r.evaluation.id === optimisation.recommendedStrategyId
                            ? 'font-semibold text-[#F0F4F8]'
                            : 'text-[#B6C3D4]'
                        }
                      >
                        {r.evaluation.name}
                      </span>
                    </div>
                    <div className="tabular-nums flex items-center gap-4 text-xs">
                      <span className="text-[#8B9BB0]">
                        {r.evaluation.waterConsumptionLph.toFixed(0)} L/hr
                      </span>
                      <span className="text-[#8B9BB0]">
                        {r.evaluation.inletTempC.toFixed(1)} °C
                      </span>
                      <span
                        className={`w-16 text-right font-semibold ${
                          r.evaluation.feasible ? 'text-[#E6EDF5]' : 'text-[#C95C5C]'
                        }`}
                      >
                        {r.evaluation.feasible ? `PUE ${r.evaluation.pue.toFixed(2)}` : 'Blocked'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }

    /* ─── SECTION 04: EXPLAINABLE VERDICT ─── */
    return (
      <div className="space-y-6">
        <div className="max-w-3xl space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5BA4F5]">
            Section 04 · Explainable Verdict
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-[#F0F4F8]">
            Transparent outcomes, honest trade-offs and clear data provenance.
          </h1>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Baseline vs Recommended Chart */}
          <div className="rounded-xl border border-[#263040] bg-[#121822] p-5 lg:col-span-7">
            <h2 className="mb-1 text-sm font-semibold text-[#E6EDF5]">
              Baseline ({optimisation.baseline.shortName}) vs Recommended (
              {optimisation.recommended.shortName})
            </h2>
            <p className="mb-4 text-xs text-[#7E8FA6]">
              Modelled hourly snapshot calculated from the live active operating conditions.
            </p>
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={verdictChart} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#222D3D" />
                  <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#CBD5E1' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#8B9BB0' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#141B26',
                      borderColor: '#2E3B4E',
                      color: '#F0F4F8',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar isAnimationActive={false} dataKey="Baseline" fill="#5D6E85" radius={[3, 3, 0, 0]} />
                  <Bar isAnimationActive={false} dataKey="Recommended" fill="#3B82F6" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Honest Improved vs Trade-Offs + Provenance */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-xl border border-[#263040] bg-[#141B26] p-4">
              <div className="text-[10px] font-semibold uppercase tracking-widest text-[#5BA4F5]">
                Resources Improved
              </div>
              {optimisation.improvedResources.length === 0 ? (
                <p className="mt-2 text-xs text-[#8B9BB0]">
                  Active baseline already matches the top feasible strategy.
                </p>
              ) : (
                <div className="mt-2 space-y-1.5 text-xs">
                  {optimisation.improvedResources.map((d) => (
                    <div key={d.metric} className="flex justify-between">
                      <span className="text-[#CBD5E1]">{d.metric}</span>
                      <span className="tabular-nums font-semibold text-[#E6EDF5]">
                        {d.delta > 0 ? '+' : ''}
                        {d.delta} {d.unit === 'ratio' ? '' : d.unit} ({d.deltaPct > 0 ? '+' : ''}
                        {d.deltaPct}%)
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-4 border-t border-[#222C3A] pt-3 text-[10px] font-semibold uppercase tracking-widest text-[#D19A45]">
                Trade-Offs / Worsened
              </div>
              {optimisation.worsenedResources.length === 0 ? (
                <p className="mt-2 text-xs text-[#8B9BB0]">
                  No negative resource trade-offs relative to current baseline.
                </p>
              ) : (
                <div className="mt-2 space-y-1.5 text-xs">
                  {optimisation.worsenedResources.map((d) => (
                    <div key={d.metric} className="flex justify-between">
                      <span className="text-[#CBD5E1]">{d.metric}</span>
                      <span className="tabular-nums font-semibold text-[#F2D5A5]">
                        {d.delta > 0 ? '+' : ''}
                        {d.delta} {d.unit === 'ratio' ? '' : d.unit} ({d.deltaPct > 0 ? '+' : ''}
                        {d.deltaPct}%)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 4-tier Data Provenance Distinction */}
            <div className="rounded-xl border border-[#263040] bg-[#121822] p-4 text-[11px]">
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-[#8B9BB0]">
                Data Provenance
              </div>
              <div className="space-y-1.5 text-[#9AA8BA]">
                <div className="flex justify-between gap-2">
                  <span>Google Borg 2011-2 trace</span>
                  <span className="font-medium text-[#E6EDF5]">Historical Dataset</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>PUE / WUE / Carbon / Cost</span>
                  <span className="font-medium text-[#5BA4F5]">Calculated Model</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Rack telemetry &amp; scenarios</span>
                  <span className="font-medium text-[#C6D2E0]">Illustrative Simulation</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>ESP32 physical sensor rig</span>
                  <span className="font-medium text-[#D19A45]">In Preparation</span>
                </div>
                <div className="flex justify-between gap-2 border-t border-[#1E2735] pt-1.5 text-[10px]">
                  <span>Backend API status</span>
                  <span>{backendStatus === 'connected' ? 'Connected' : 'Local Fallback'}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const progressPct = ((step + 1) / SECTIONS.length) * 100;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="PRAVAHA Judges Presentation Mode"
      className="fixed inset-0 z-[100] flex flex-col bg-[#0D1117] text-[#E6EDF5]"
    >
      {/* Minimal Graphite Presentation Header */}
      <header className="relative flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#1E2633] bg-[#0B0F15] px-5 lg:px-10">
        <div className="flex items-center gap-2.5">
          <Activity className="h-4 w-4 text-[#5BA4F5]" strokeWidth={2} />
          <span className="text-sm font-semibold tracking-[0.14em] text-[#F0F4F8]">
            PRAVAHA
          </span>
          <span className="hidden text-xs text-[#6B7A90] sm:inline">
            · Presentation Mode
          </span>
        </div>

        {/* 4-section Navigator */}
        <nav aria-label="Presentation sections" className="flex items-center gap-1">
          {SECTIONS.map((sec) => {
            const active = sec.id === step;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setStep(sec.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#1B2638] text-[#F0F4F8] ring-1 ring-[#3B82F6]/60'
                    : 'text-[#8B9BB0] hover:bg-[#141B26] hover:text-[#DCE5EF]'
                }`}
              >
                <span className="mr-1.5 font-mono text-[10px] text-[#5BA4F5]">{sec.code}</span>
                <span className="hidden md:inline">{sec.label}</span>
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => setJudgesDemoOpen(false)}
          aria-label="Exit Judges Presentation Mode"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#2B3749] bg-[#141B26] px-3 text-xs font-medium text-[#DCE5EF] transition-colors hover:border-[#5BA4F5] hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
          <span>Exit</span>
        </button>

        {/* Subtle electric-blue progress indicator */}
        <div className="absolute inset-x-0 bottom-0 h-[2px] bg-[#1A222E]">
          <div
            className="h-full bg-[#3B82F6] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Main Stage */}
      <main className="flex-1 overflow-y-auto px-5 py-8 lg:px-12 lg:py-10">
        <div key={step} className="mx-auto w-full max-w-[1360px]">
          {renderSection()}
        </div>
      </main>

      {/* Minimal Bottom Navigation */}
      <footer className="flex h-14 shrink-0 items-center justify-between border-t border-[#1E2633] bg-[#0B0F15] px-5 lg:px-10">
        <button
          type="button"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#2B3749] bg-[#141B26] px-3 text-xs font-medium text-[#DCE5EF] hover:border-[#5BA4F5] disabled:opacity-35"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Previous
        </button>

        <div className="tabular-nums text-xs text-[#7E8FA6]">
          {SECTIONS[step].code} / 04 · {SECTIONS[step].label}
        </div>

        <button
          type="button"
          disabled={step === 3}
          onClick={() => setStep((s) => Math.min(3, s + 1))}
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#3B82F6] px-4 text-xs font-medium text-white hover:bg-[#2F70DA] disabled:opacity-35"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </footer>
    </div>
  );
};
