import React, { useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  Play,
  Save,
  Trash2,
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
import { SliderControl } from '../components/SliderControl';
import { StatusBadge } from '../components/StatusBadge';
import { STRATEGY_META } from '../engine/coolingEngine';
import { runOptimisation } from '../engine/optimisationEngine';
import type { OperatingConditions, WaterStressLevel } from '../engine/types';
import { useSimulation } from '../store/SimulationContext';

export const ScenarioLaboratoryPage: React.FC = () => {
  const {
    facility,
    conditions,
    updateConditions,
    weights,
    activeStrategyId,
    scenarios,
    saveCurrentScenario,
    deleteScenario,
    commitOptimisationDecision,
  } = useSimulation();

  const [draft, setDraft] = useState<OperatingConditions>({ ...conditions });
  const [scenarioName, setScenarioName] = useState<string>('Heatwave + High GPU Surge');
  const [lastRunMsg, setLastRunMsg] = useState<string | null>(null);

  const previewResult = runOptimisation(facility, draft, weights, activeStrategyId);

  const handleRunScenario = () => {
    updateConditions(draft);
    const res = commitOptimisationDecision('scenario', false);
    setLastRunMsg(
      `Executed scenario: Recommended ${STRATEGY_META[res.recommendedStrategyId].name} (score ${res.ranked[0].totalScore.toFixed(1)}/100) vs baseline ${STRATEGY_META[res.baselineStrategyId].name}.`
    );
  };

  const handleSaveSnapshot = () => {
    updateConditions(draft);
    saveCurrentScenario(scenarioName);
    setLastRunMsg(`Saved scenario "${scenarioName || 'Untitled'}" to comparison table.`);
  };

  const compareChartData = [
    {
      metric: 'PUE × 100',
      Baseline: Math.round(previewResult.baseline.pue * 100),
      Optimised: Math.round(previewResult.recommended.pue * 100),
    },
    {
      metric: 'Cooling kW',
      Baseline: Math.round(previewResult.baseline.coolingPowerKw),
      Optimised: Math.round(previewResult.recommended.coolingPowerKw),
    },
    {
      metric: 'Water (÷10 L/hr)',
      Baseline: Math.round(previewResult.baseline.waterConsumptionLph / 10),
      Optimised: Math.round(previewResult.recommended.waterConsumptionLph / 10),
    },
    {
      metric: 'Carbon kg/hr',
      Baseline: Math.round(previewResult.baseline.carbonKgPerHr),
      Optimised: Math.round(previewResult.recommended.carbonKgPerHr),
    },
    {
      metric: 'Inlet °C',
      Baseline: Math.round(previewResult.baseline.inletTempC * 10) / 10,
      Optimised: Math.round(previewResult.recommended.inletTempC * 10) / 10,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-md border border-[#DFE4EA] bg-white p-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge variant="teal">
              <FlaskConical className="h-3 w-3" /> INTERACTIVE WHAT-IF LAB
            </StatusBadge>
            <StatusBadge variant="neutral">SIMULATED PROJECTIONS</StatusBadge>
          </div>
          <h1 className="mt-2 text-lg font-semibold text-[#202C3A]">
            Scenario Laboratory
          </h1>
          <p className="mt-0.5 text-xs text-[#687789]">
            Modify compute demand, weather, water scarcity, grid carbon, cooling plant capacity,
            and SLA deadline tightness. Every control updates the thermodynamic model immediately.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={scenarioName}
            onChange={(e) => setScenarioName(e.target.value)}
            aria-label="Scenario name"
            placeholder="Scenario label..."
            className="h-8 w-56 rounded border border-[#CBD5E1] bg-white px-2.5 text-xs text-[#202C3A] focus:border-[#2868B2] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleRunScenario}
            className="inline-flex items-center gap-1.5 rounded bg-[#2868B2] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1F5390]"
          >
            <Play className="h-3.5 w-3.5" />
            Run Scenario
          </button>
          <button
            type="button"
            onClick={handleSaveSnapshot}
            className="inline-flex items-center gap-1.5 rounded border border-[#329A99] bg-[#E9F5F5] px-3 py-1.5 text-xs font-semibold text-[#237473] hover:bg-[#D7ECEC]"
          >
            <Save className="h-3.5 w-3.5" />
            Save Snapshot
          </button>
        </div>
      </div>

      {lastRunMsg && (
        <div className="rounded border border-[#C6E2D5] bg-[#EAF4EF] px-3.5 py-2 text-xs font-medium text-[#2D7D5B]">
          {lastRunMsg}
        </div>
      )}

      {/* Controls + Live Output */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-md border border-[#DFE4EA] bg-white p-4 lg:col-span-5">
          <h2 className="mb-3 border-b border-[#EDF1F5] pb-2 text-sm font-semibold text-[#202C3A]">
            Scenario Input Parameters
          </h2>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <SliderControl
              id="sc-cpu"
              label="CPU Utilisation"
              value={draft.cpuUtilPct}
              min={10}
              max={100}
              unit="%"
              onChange={(v) => setDraft({ ...draft, cpuUtilPct: v })}
            />
            <SliderControl
              id="sc-gpu"
              label="GPU Utilisation"
              value={draft.gpuUtilPct}
              min={10}
              max={100}
              unit="%"
              onChange={(v) => setDraft({ ...draft, gpuUtilPct: v })}
            />
            <SliderControl
              id="sc-temp"
              label="Outside Temp"
              value={draft.ambientTempC}
              min={5}
              max={44}
              step={0.5}
              unit=" °C"
              tone="amber"
              onChange={(v) => setDraft({ ...draft, ambientTempC: v })}
            />
            <SliderControl
              id="sc-rh"
              label="Relative Humidity"
              value={draft.humidityPct}
              min={15}
              max={90}
              unit="%"
              tone="teal"
              onChange={(v) => setDraft({ ...draft, humidityPct: v })}
            />
            <SliderControl
              id="sc-ci"
              label="Grid Carbon"
              value={draft.carbonIntensity}
              min={80}
              max={850}
              step={10}
              unit=" g/kWh"
              tone="amber"
              onChange={(v) => setDraft({ ...draft, carbonIntensity: v })}
            />
            <SliderControl
              id="sc-coolcap"
              label="Cooling Capacity"
              value={draft.coolingCapacityPct}
              min={50}
              max={120}
              unit="%"
              tone="teal"
              onChange={(v) => setDraft({ ...draft, coolingCapacityPct: v })}
            />
          </div>

          <div className="mt-4 space-y-3 border-t border-[#EDF1F5] pt-3">
            <div>
              <span className="text-xs font-medium text-[#202C3A]">Water Availability</span>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {(['normal', 'moderate', 'severe'] as WaterStressLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setDraft({ ...draft, waterStress: lvl })}
                    className={`rounded border py-1.5 text-xs font-semibold capitalize ${
                      draft.waterStress === lvl
                        ? 'border-[#142334] bg-[#142334] text-white'
                        : 'border-[#CBD5E1] bg-white text-[#495B6E] hover:bg-[#F4F6F8]'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
            <SliderControl
              id="sc-deadline"
              label="Workload Deadline Tightness"
              value={draft.deadlineTightness}
              min={0}
              max={100}
              unit="%"
              tone="amber"
              onChange={(v) => setDraft({ ...draft, deadlineTightness: v })}
            />
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-7">
          {/* Side-by-Side Comparison Chart */}
          <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#202C3A]">
                  Baseline ({previewResult.baseline.shortName}) vs Proposed Optimised (
                  {previewResult.recommended.shortName})
                </h2>
                <p className="text-[11px] text-[#687789]">
                  Preview updates live as sliders move · Click Run Scenario to sync facility telemetry
                </p>
              </div>
              <StatusBadge variant={previewResult.anyFallbackForced ? 'crit' : 'ok'}>
                Score {previewResult.ranked[0].totalScore.toFixed(1)}/100
              </StatusBadge>
            </div>
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={compareChartData} margin={{ top: 8, right: 10, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
                  <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#202C3A' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#687789' }} />
                  <Tooltip contentStyle={{ fontSize: '12px', borderColor: '#CBD5E1' }} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="Baseline" fill="#8FA0B2" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Optimised" fill="#2868B2" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Safety Validation & Trade-Off Explanation */}
          <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#687789]">
              Scenario Safety Validation &amp; Trade-Off Summary
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#202C3A]">
              {previewResult.recommendedAction}
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {previewResult.safetyChecks.slice(0, 4).map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded border border-[#EDF1F5] bg-[#F8FAFC] px-2.5 py-1.5 text-[11px]"
                >
                  <span className="flex items-center gap-1.5 text-[#495B6E]">
                    {c.status === 'fail' ? (
                      <XCircle className="h-3.5 w-3.5 text-[#B43C3C]" />
                    ) : (
                      <CheckCircle2
                        className={`h-3.5 w-3.5 ${
                          c.status === 'warning' ? 'text-[#B87314]' : 'text-[#2D7D5B]'
                        }`}
                      />
                    )}
                    {c.label.split(' (')[0]}
                  </span>
                  <span className="tabular-nums font-semibold text-[#202C3A]">
                    {c.actualText.split(' (')[0]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Saved Scenarios Comparison Table */}
      <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#202C3A]">
            Saved Scenario Comparisons ({scenarios.length})
          </h2>
          <span className="text-[11px] text-[#687789]">All values are simulated steady-state estimates</span>
        </div>
        <div tabIndex={0} role="region" aria-label="Saved scenarios comparison table" className="table-wrapper rounded border border-[#DFE4EA]">
          <table className="pravaha-table">
            <thead>
              <tr>
                <th>Scenario</th>
                <th>Inputs</th>
                <th>Base → Rec.</th>
                <th>PUE Δ</th>
                <th>WUE Δ</th>
                <th>Carbon Δ</th>
                <th>Cost Δ</th>
                <th>Score</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {scenarios.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div className="font-semibold text-[#202C3A]">{s.name}</div>
                    <div className="tabular-nums text-[10px] text-[#687789]">
                      {s.id} · {s.createdAt}
                    </div>
                  </td>
                  <td className="tabular-nums text-[11px] text-[#495B6E]">
                    GPU {s.conditions.gpuUtilPct}% · {s.conditions.ambientTempC}°C ·{' '}
                    <span className="capitalize">{s.conditions.waterStress}</span>
                  </td>
                  <td className="text-xs font-medium">
                    {STRATEGY_META[s.baselineStrategyId].shortName} →{' '}
                    <span className="text-[#2868B2]">
                      {STRATEGY_META[s.recommendedStrategyId].shortName}
                    </span>
                  </td>
                  <td className="tabular-nums text-xs">
                    {s.baselinePue.toFixed(2)} → <strong>{s.recommendedPue.toFixed(2)}</strong>
                  </td>
                  <td className="tabular-nums text-xs">
                    {s.baselineWue.toFixed(2)} → <strong>{s.recommendedWue.toFixed(2)}</strong>
                  </td>
                  <td className="tabular-nums text-xs">
                    {s.baselineCarbonKgHr.toFixed(0)} →{' '}
                    <strong>{s.recommendedCarbonKgHr.toFixed(0)}</strong> kg/hr
                  </td>
                  <td className="tabular-nums text-xs">
                    ${s.baselineCostHr.toFixed(1)} → <strong>${s.recommendedCostHr.toFixed(1)}</strong>
                  </td>
                  <td className="tabular-nums font-bold text-[#2868B2]">{s.score.toFixed(1)}</td>
                  <td>
                    <button
                      type="button"
                      aria-label={`Delete ${s.name}`}
                      onClick={() => deleteScenario(s.id)}
                      className="rounded p-1 text-[#687789] hover:bg-[#FBECEC] hover:text-[#B43C3C]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
