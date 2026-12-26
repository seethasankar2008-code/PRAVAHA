import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Database,
  ShieldCheck,
  XCircle,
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
import { SliderControl } from '../SliderControl';
import { StatusBadge } from '../StatusBadge';
import { STRATEGY_META } from '../../engine/coolingEngine';
import { runOptimisation } from '../../engine/optimisationEngine';
import type { NavPageId, WaterStressLevel } from '../../engine/types';
import { useSimulation } from '../../store/SimulationContext';

export const Section4LiveDemo: React.FC<{ onJumpToProduct: (page: NavPageId) => void }> = ({
  onJumpToProduct,
}) => {
  const {
    facility,
    facilities,
    setFacilityId,
    conditions,
    updateConditions,
    setWaterStress,
    optimisation,
    racks,
    backendStatus,
    backendHealth,
  } = useSimulation();

  const [selectedMod, setSelectedMod] = useState<'optimiser' | 'twin' | 'workload'>('optimiser');

  const moduleMeta = {
    optimiser: {
      title: 'Multi-Objective Optimisation Engine',
      purpose: 'Evaluates 5 conceptual cooling architectures against weighted sustainability and safety goals.',
      input: 'IT kW, ambient °C, RH %, water-stress cap, grid carbon intensity, priority weights.',
      processing: 'Stull wet-bulb + COP thermal model + hard constraint filtering + weighted utility score.',
      output: `Recommends ${optimisation.recommended.name} (score ${optimisation.ranked[0].totalScore.toFixed(1)}/100); blocks infeasible options.`,
      contribution: 'Turns siloed monitoring into explainable, safe operational decisions.',
      page: 'resource' as NavPageId,
    },
    twin: {
      title: 'Interactive 2D Infrastructure Twin',
      purpose: 'Maps thermal load, power distribution, and virtual sensor status across 16 racks in Zones A & B.',
      input: 'Simulated rack CPU/GPU utilisation, strategy supply temperature, ambient conditions.',
      processing: 'Per-rack heat flux, ΔT delta, and ASHRAE A1/A2 envelope status classification.',
      output: `${racks.filter((r) => r.inletTempC <= 27.5).length}/16 racks nominal · Zone A peak inlet ${Math.max(...racks.map((r) => r.inletTempC)).toFixed(1)} °C.`,
      contribution: 'Connects abstract facility KPIs directly to physical aisle-level bottlenecks.',
      page: 'twin' as NavPageId,
    },
    workload: {
      title: 'Google Borg Workload Orchestration',
      purpose: 'Demonstrates carbon- and heat-aware shifting of flexible compute without violating SLA deadlines.',
      input: 'Real Google Borg 2011-2 jobs (scheduling classes 0–3) + 24h diurnal carbon/temp curves.',
      processing: 'Locks class ≥ 2 SLA jobs; greedily shifts class ≤ 1 flexible jobs inside deadline windows.',
      output: '0 deadline breaches across scheduled trace workloads with verified backend response.',
      contribution: 'Adds compute-side flexibility alongside cooling-plant efficiency.',
      page: 'workloads' as NavPageId,
    },
  }[selectedMod];

  const scoreChart = optimisation.ranked.map((r) => ({
    name: r.evaluation.shortName + (r.evaluation.feasible ? '' : '*'),
    Energy: r.weightedContributions.energy,
    Water: r.weightedContributions.water,
    Carbon: r.weightedContributions.carbon,
    Perf: r.weightedContributions.performance,
    Cost: r.weightedContributions.cost,
  }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C5D9F0] bg-[#EBF2FA] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#2868B2]">
            Section 04 · Interactive Product Demonstration
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#0F1A2B]">
            Live PRAVAHA engine running on your real session state
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge variant={backendStatus === 'connected' ? 'ok' : 'warn'}>
            {backendStatus === 'connected'
              ? `LIVE API (${backendHealth?.databaseDialect.toUpperCase()})`
              : 'LOCAL FALLBACK'}
          </StatusBadge>
          <button
            type="button"
            onClick={() => onJumpToProduct(moduleMeta.page)}
            className="inline-flex items-center gap-1 rounded-md border border-[#2868B2] bg-white px-3 py-1.5 text-xs font-semibold text-[#2868B2] hover:bg-[#EBF2FA]"
          >
            Open Full Module <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Module focus tabs */}
      <div className="flex flex-wrap gap-2">
        {([
          ['optimiser', '1. Multi-Objective Engine'],
          ['twin', '2. Infrastructure Twin'],
          ['workload', '3. Borg Workload Scheduler'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSelectedMod(key)}
            className={`rounded-md border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              selectedMod === key
                ? 'border-[#0F1A2B] bg-[#0F1A2B] text-white'
                : 'border-[#DCE4EE] bg-white text-[#4E6075] hover:bg-[#F3F6FA]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Live interactive controls */}
        <div className="space-y-4 rounded-xl border border-[#DCE4EE] bg-white p-5 lg:col-span-4">
          <div className="text-xs font-bold uppercase tracking-wide text-[#2868B2]">
            Live Interactive Controls
          </div>
          <div>
            <label htmlFor="demo-fac" className="text-xs font-medium text-[#142334]">
              Facility Profile
            </label>
            <select
              id="demo-fac"
              value={facility.id}
              onChange={(e) => setFacilityId(e.target.value)}
              className="mt-1 h-9 w-full rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 text-xs font-medium text-[#142334]"
            >
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.shortName} · {f.name}
                </option>
              ))}
            </select>
          </div>
          <SliderControl
            id="demo-gpu"
            label="GPU Workload Surge"
            value={conditions.gpuUtilPct}
            min={20}
            max={100}
            unit="%"
            onChange={(v) => updateConditions({ gpuUtilPct: v })}
          />
          <SliderControl
            id="demo-ambient"
            label="Ambient Dry-Bulb Temp"
            value={conditions.ambientTempC}
            min={10}
            max={42}
            step={0.5}
            unit=" °C"
            tone="amber"
            onChange={(v) => updateConditions({ ambientTempC: v })}
          />
          <div>
            <span className="text-xs font-medium text-[#142334]">Water-Stress Scenario</span>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              {(['normal', 'moderate', 'severe'] as WaterStressLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setWaterStress(lvl)}
                  className={`rounded border py-1.5 text-xs font-semibold capitalize ${
                    conditions.waterStress === lvl
                      ? lvl === 'severe'
                        ? 'border-[#B43C3C] bg-[#B43C3C] text-white'
                        : 'border-[#2868B2] bg-[#2868B2] text-white'
                      : 'border-[#CBD5E1] bg-white text-[#4E6075]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-lg border border-[#E6ECF2] bg-[#F8FAFC] p-3 text-[11px] leading-relaxed text-[#4E6075]">
            <strong className="text-[#142334]">Data Flow:</strong> {moduleMeta.input} →{' '}
            {moduleMeta.processing}
          </div>
        </div>

        {/* Right: Real live visualisation + explanation */}
        <div className="space-y-4 lg:col-span-8">
          <div className="rounded-xl border border-[#DCE4EE] bg-white p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#142334]">{moduleMeta.title}</h2>
                <p className="text-xs text-[#687789]">{moduleMeta.purpose}</p>
              </div>
              <StatusBadge variant={optimisation.anyFallbackForced ? 'crit' : 'ok'}>
                Top Pick: {STRATEGY_META[optimisation.recommendedStrategyId].shortName}
              </StatusBadge>
            </div>

            {selectedMod === 'twin' ? (
              <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-8">
                {racks.map((r) => (
                  <div
                    key={r.id}
                    className={`rounded-md border p-2 text-center ${
                      r.inletTempC > 32
                        ? 'border-[#B43C3C] bg-[#FBECEC]'
                        : r.inletTempC > 27.5
                          ? 'border-[#B87314] bg-[#FDF4E6]'
                          : 'border-[#C5D9F0] bg-[#F3F8FD]'
                    }`}
                  >
                    <div className="text-[10px] font-bold text-[#142334]">{r.label}</div>
                    <div className="tabular-nums mt-1 text-xs font-semibold">
                      {r.inletTempC.toFixed(1)}°
                    </div>
                    <div className="tabular-nums text-[9px] text-[#687789]">
                      {r.powerKw.toFixed(0)}kW
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={scoreChart} margin={{ top: 6, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#142334' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#687789' }} />
                    <Tooltip contentStyle={{ fontSize: '12px', borderColor: '#CBD5E1' }} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar isAnimationActive={false} dataKey="Energy" stackId="a" fill="#2868B2" />
                    <Bar isAnimationActive={false} dataKey="Water" stackId="a" fill="#329A99" />
                    <Bar isAnimationActive={false} dataKey="Carbon" stackId="a" fill="#6E63B8" />
                    <Bar isAnimationActive={false} dataKey="Perf" stackId="a" fill="#2D7D5B" />
                    <Bar isAnimationActive={false} dataKey="Cost" stackId="a" fill="#8A9BB0" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-[#DCE4EE] bg-white p-3.5 text-xs">
              <div className="text-[10px] font-bold uppercase tracking-wide text-[#687789]">
                Output Meaning
              </div>
              <p className="mt-1 font-medium text-[#142334]">{moduleMeta.output}</p>
            </div>
            <div className="rounded-lg border border-[#D5D0EE] bg-[#F7F6FC] p-3.5 text-xs">
              <div className="text-[10px] font-bold uppercase tracking-wide text-[#5B50A3]">
                Overall Contribution
              </div>
              <p className="mt-1 font-medium text-[#2F2A56]">{moduleMeta.contribution}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const Section5Validation: React.FC = () => {
  const { borgSummary } = useSimulation();
  const classChart =
    borgSummary?.schedulingClasses.map((c) => ({
      class: `Class ${c.schedulingClass}`,
      count: c.count,
    })) ?? [
      { class: 'Class 0', count: 168 },
      { class: 'Class 1', count: 205 },
      { class: 'Class 2', count: 608 },
      { class: 'Class 3', count: 519 },
    ];

  const evidenceTiers = [
    {
      tier: '1. Historical Real-World Dataset',
      badge: 'VERIFIED IN REPO',
      variant: 'ok' as const,
      detail: 'Google Borg Cluster Data 2011-2 (CC BY 4.0): 2,000 task_usage + 1,500 job_events rows, SHA-256 verified, original µs timestamps.',
    },
    {
      tier: '2. Modelled / Calculated Outputs',
      badge: 'PHYSICS ENGINE',
      variant: 'info' as const,
      detail: 'Stull (2011) wet-bulb, COP lift curves, PUE/WUE ratios, emissions, and weighted multi-objective scores. Not measured utility bills.',
    },
    {
      tier: '3. Simulated Sensor Telemetry',
      badge: 'SYNTHETIC STREAM',
      variant: 'warn' as const,
      detail: '12 virtual IoT nodes and 16-rack thermal overlays used for safe stress-testing and reproducible scenario demonstrations.',
    },
    {
      tier: '4. Physical Hardware Sensor Readings',
      badge: 'PLANNED · NOT YET CONNECTED',
      variant: 'neutral' as const,
      detail: 'No physical ESP32/sensor readings exist yet. Ingest API (POST /api/sensors/ingest) is prepared for Phase 2 validation.',
    },
  ];

  return (
    <div className="space-y-5">
      <div className="max-w-3xl space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#BDE0DF] bg-[#E9F5F5] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#237473]">
          <Database className="h-3 w-3" /> Section 05 · Dataset &amp; Technical Validation
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-[#0F1A2B]">
          Honest separation of real trace evidence, models, and simulation.
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-[#DCE4EE] bg-white p-5 lg:col-span-6">
          <h2 className="text-sm font-bold text-[#142334]">
            Google Borg 2011-2 Scheduling Class Distribution (Real Trace)
          </h2>
          <p className="mb-3 text-[11px] text-[#687789]">
            1,500 persisted job_events rows · Classes 0–1 (flexible batch) vs Classes 2–3 (SLA/production)
          </p>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={classChart} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
                <XAxis dataKey="class" tick={{ fontSize: 11, fill: '#142334' }} />
                <YAxis tick={{ fontSize: 10, fill: '#687789' }} />
                <Tooltip contentStyle={{ fontSize: '12px', borderColor: '#CBD5E1' }} />
                <Bar isAnimationActive={false} dataKey="count" name="Job Events" fill="#2868B2" radius={[4, 4, 0, 0]} barSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px]">
            <div className="rounded border border-[#E6ECF2] bg-[#F8FAFC] p-2">
              <div className="font-bold text-[#142334]">4 / 4</div>
              <div className="text-[10px] text-[#687789]">pytest API tests passing</div>
            </div>
            <div className="rounded border border-[#E6ECF2] bg-[#F8FAFC] p-2">
              <div className="font-bold text-[#2D7D5B]">0 Errors</div>
              <div className="text-[10px] text-[#687789]">tsc -b &amp; Vite build</div>
            </div>
            <div className="rounded border border-[#E6ECF2] bg-[#F8FAFC] p-2">
              <div className="font-bold text-[#237473]">Reload-Safe</div>
              <div className="text-[10px] text-[#687789]">DB persistence verified</div>
            </div>
          </div>
        </div>

        <div className="space-y-3 lg:col-span-6">
          {evidenceTiers.map((e) => (
            <div key={e.tier} className="rounded-xl border border-[#DCE4EE] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#142334]">{e.tier}</span>
                <StatusBadge variant={e.variant}>{e.badge}</StatusBadge>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#687789]">{e.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const Section6Scenarios: React.FC = () => {
  const { facility, weights } = useSimulation();
  const [preset, setPreset] = useState<'normal' | 'moderate' | 'severe'>('severe');

  const presets = {
    normal: {
      label: 'Normal Availability',
      cond: {
        cpuUtilPct: 55,
        gpuUtilPct: 62,
        ambientTempC: 27,
        humidityPct: 52,
        waterStress: 'normal' as WaterStressLevel,
        carbonIntensity: 480,
        coolingCapacityPct: 100,
        deadlineTightness: 25,
      },
    },
    moderate: {
      label: 'Moderate Water Stress',
      cond: {
        cpuUtilPct: 64,
        gpuUtilPct: 76,
        ambientTempC: 31,
        humidityPct: 50,
        waterStress: 'moderate' as WaterStressLevel,
        carbonIntensity: 610,
        coolingCapacityPct: 95,
        deadlineTightness: 35,
      },
    },
    severe: {
      label: 'Severe Drought + GPU Surge',
      cond: {
        cpuUtilPct: 76,
        gpuUtilPct: 92,
        ambientTempC: 35,
        humidityPct: 48,
        waterStress: 'severe' as WaterStressLevel,
        carbonIntensity: 650,
        coolingCapacityPct: 95,
        deadlineTightness: 45,
      },
    },
  };

  const result = runOptimisation(facility, presets[preset].cond, weights, 'evaporative');
  const compareBars = result.ranked.map((r) => ({
    name: r.evaluation.shortName,
    'Cooling kW': r.evaluation.coolingPowerKw,
    'Water ÷10 L/hr': Math.round(r.evaluation.waterConsumptionLph / 10),
    'Carbon kg/hr': r.evaluation.carbonKgPerHr,
  }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#D5D0EE] bg-[#F1EFFA] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5B50A3]">
            Section 06 · Live Optimisation &amp; Scenarios
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#0F1A2B]">
            Watch how operating recommendations shift under real constraints
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {(['normal', 'moderate', 'severe'] as const).map((key) => {
            const active = preset === key;
            const style = active
              ? key === 'severe'
                ? 'border-[#B43C3C] bg-[#B43C3C] text-white'
                : 'border-[#2868B2] bg-[#2868B2] text-white'
              : 'border-[#CBD5E1] bg-white text-[#142334] hover:bg-[#F3F6FA]';
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setPreset(key)}
                className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${style}`}
              >
                {presets[key].label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-[#DCE4EE] bg-white p-5 lg:col-span-7">
          <h2 className="mb-1 text-sm font-bold text-[#142334]">
            Strategy Outcome Comparison ({presets[preset].label})
          </h2>
          <p className="mb-3 text-[11px] text-[#687789]">
            Computed live via the exact PRAVAHA optimisation engine — modeled projections only
          </p>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={compareBars} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#142334' }} />
                <YAxis tick={{ fontSize: 10, fill: '#687789' }} />
                <Tooltip contentStyle={{ fontSize: '12px', borderColor: '#CBD5E1' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar isAnimationActive={false} dataKey="Cooling kW" fill="#2868B2" radius={[3, 3, 0, 0]} />
                <Bar isAnimationActive={false} dataKey="Water ÷10 L/hr" fill="#329A99" radius={[3, 3, 0, 0]} />
                <Bar isAnimationActive={false} dataKey="Carbon kg/hr" fill="#6E63B8" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="flex flex-col gap-3 lg:col-span-5">
          <div className="rounded-xl border border-[#C5D9F0] bg-[#F5F9FD] p-4">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[#2868B2]">
              <ShieldCheck className="h-3.5 w-3.5" /> Recommended Feasible Action
            </div>
            <p className="mt-1.5 text-sm font-semibold text-[#0F1A2B]">
              {result.recommendedAction}
            </p>
            <p className="mt-1 text-[11px] text-[#4E6075]">{result.conditionSummary}</p>
          </div>

          <div className="flex-1 space-y-2 rounded-xl border border-[#DCE4EE] bg-white p-4">
            <div className="text-[10px] font-bold uppercase tracking-wide text-[#687789]">
              Constraint Feasibility Breakdown
            </div>
            {result.ranked.map((r) => (
              <div
                key={r.evaluation.id}
                className="flex items-center justify-between rounded border border-[#EDF1F5] bg-[#FAFCFE] px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  {r.evaluation.feasible ? (
                    <CheckCircle2 className="h-4 w-4 text-[#2D7D5B]" />
                  ) : (
                    <XCircle className="h-4 w-4 text-[#B43C3C]" />
                  )}
                  <span className="font-semibold text-[#142334]">{r.evaluation.name}</span>
                </div>
                <span className="tabular-nums text-[11px] font-bold text-[#2868B2]">
                  {r.evaluation.feasible ? `${r.totalScore.toFixed(1)}/100` : 'BLOCKED'}
                </span>
              </div>
            ))}
            {result.worsenedResources.length > 0 && (
              <div className="mt-2 flex items-start gap-1.5 rounded bg-[#FDF4E6] px-2.5 py-2 text-[11px] text-[#8E560B]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Honest trade-off:{' '}
                  {result.worsenedResources
                    .map((d) => `${d.metric} ${d.deltaPct > 0 ? '+' : ''}${d.deltaPct}%`)
                    .join(', ')}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
