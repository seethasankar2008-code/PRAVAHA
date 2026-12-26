import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Scale,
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
import { SliderControl } from '../components/SliderControl';
import { StatusBadge } from '../components/StatusBadge';
import { STRATEGY_META } from '../engine/coolingEngine';
import { DEFAULT_WEIGHTS } from '../engine/optimisationEngine';
import { useSimulation } from '../store/SimulationContext';

export const ResourceIntelligencePage: React.FC = () => {
  const {
    weights,
    setWeights,
    optimisation,
    activeStrategyId,
    conditions,
    setWaterStress,
    commitOptimisationDecision,
  } = useSimulation();

  const [justCommitted, setJustCommitted] = useState(false);

  const nw = optimisation.normalizedWeights;
  const chartData = optimisation.ranked.map((r) => ({
    name: r.evaluation.shortName + (r.evaluation.feasible ? '' : ' *'),
    Energy: r.weightedContributions.energy,
    Water: r.weightedContributions.water,
    Carbon: r.weightedContributions.carbon,
    Performance: r.weightedContributions.performance,
    Cost: r.weightedContributions.cost,
    total: r.totalScore,
  }));

  const presets = [
    { label: 'Balanced', w: DEFAULT_WEIGHTS },
    { label: 'Water Crisis', w: { energy: 15, water: 45, carbon: 15, performance: 15, cost: 10 } },
    { label: 'Low Carbon', w: { energy: 20, water: 15, carbon: 45, performance: 10, cost: 10 } },
    { label: 'Max Perf', w: { energy: 15, water: 10, carbon: 10, performance: 50, cost: 15 } },
    { label: 'Cost Focus', w: { energy: 20, water: 10, carbon: 10, performance: 15, cost: 45 } },
  ];

  const handleApplyDecision = () => {
    commitOptimisationDecision('manual', true);
    setJustCommitted(true);
    window.setTimeout(() => setJustCommitted(false), 2600);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-md border border-[#DFE4EA] bg-white p-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge variant="info">
              <Scale className="h-3 w-3" /> TRANSPARENT WEIGHTED ENGINE
            </StatusBadge>
            <StatusBadge variant="neutral">RULE-BASED · NO BLACK-BOX ML</StatusBadge>
          </div>
          <h1 className="mt-2 text-lg font-semibold text-[#202C3A]">
            Multi-Objective Resource Intelligence Engine
          </h1>
          <p className="mt-0.5 text-xs text-[#687789]">
            Adjust objective priorities to re-rank feasible cooling strategies in real time. Every
            score is decomposed into weighted energy, water, carbon, performance, and cost
            contributions subject to hard thermal &amp; water-stress constraints.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded border border-[#DFE4EA] bg-[#F8FAFC] p-1">
            {(['normal', 'moderate', 'severe'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setWaterStress(lvl)}
                className={`rounded px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors ${
                  conditions.waterStress === lvl
                    ? 'bg-[#142334] text-white'
                    : 'text-[#495B6E] hover:bg-[#E9EEF3]'
                }`}
              >
                {lvl} water
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleApplyDecision}
            className="inline-flex items-center gap-1.5 rounded bg-[#2868B2] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1F5390]"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {justCommitted ? 'Decision Recorded' : 'Apply & Log Decision'}
          </button>
        </div>
      </div>

      {/* Priority Weights + Weighted Score Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-md border border-[#DFE4EA] bg-white p-4 lg:col-span-4">
          <h2 className="text-sm font-semibold text-[#202C3A]">Objective Priority Weights</h2>
          <p className="mb-3 text-[11px] text-[#687789]">
            Automatically normalized to 100% in the weighted utility calculation.
          </p>

          <div className="mb-3 flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setWeights(p.w)}
                className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-1 text-[11px] font-medium text-[#202C3A] hover:border-[#2868B2] hover:bg-[#EBF2FA]"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            <SliderControl
              id="w-energy"
              label={`Energy Efficiency (${Math.round(nw.energy * 100)}%)`}
              value={weights.energy}
              min={0}
              max={60}
              onChange={(v) => setWeights({ ...weights, energy: v })}
            />
            <SliderControl
              id="w-water"
              label={`Water Conservation (${Math.round(nw.water * 100)}%)`}
              value={weights.water}
              min={0}
              max={60}
              tone="teal"
              onChange={(v) => setWeights({ ...weights, water: v })}
            />
            <SliderControl
              id="w-carbon"
              label={`Carbon Reduction (${Math.round(nw.carbon * 100)}%)`}
              value={weights.carbon}
              min={0}
              max={60}
              tone="amber"
              onChange={(v) => setWeights({ ...weights, carbon: v })}
            />
            <SliderControl
              id="w-perf"
              label={`Compute Performance (${Math.round(nw.performance * 100)}%)`}
              value={weights.performance}
              min={0}
              max={60}
              onChange={(v) => setWeights({ ...weights, performance: v })}
            />
            <SliderControl
              id="w-cost"
              label={`Operational Cost (${Math.round(nw.cost * 100)}%)`}
              value={weights.cost}
              min={0}
              max={60}
              tone="teal"
              onChange={(v) => setWeights({ ...weights, cost: v })}
            />
          </div>
        </div>

        <div className="rounded-md border border-[#DFE4EA] bg-white p-4 lg:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#202C3A]">
                Weighted Multi-Objective Score Decomposition (0–100)
              </h2>
              <p className="text-[11px] text-[#687789]">
                Stacked contribution per objective · Strategies marked with * violate a hard safety or water constraint
              </p>
            </div>
            <StatusBadge variant="ok">
              {optimisation.allFeasibleCount} / 5 Feasible
            </StatusBadge>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 16, left: -8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#202C3A' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#687789' }} />
                <Tooltip contentStyle={{ fontSize: '12px', borderColor: '#CBD5E1' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Energy" stackId="a" fill="#2868B2" />
                <Bar dataKey="Water" stackId="a" fill="#329A99" />
                <Bar dataKey="Carbon" stackId="a" fill="#B87314" />
                <Bar dataKey="Performance" stackId="a" fill="#2D7D5B" />
                <Bar dataKey="Cost" stackId="a" fill="#687789" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Explainable Decision Engine Panel */}
      <div className="rounded-md border border-[#C5D9F0] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EDF1F5] pb-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#2868B2]">
              Explainable Decision Summary
            </div>
            <h2 className="mt-0.5 text-base font-semibold text-[#142334]">
              {optimisation.recommendedAction}
            </h2>
          </div>
          <StatusBadge variant={optimisation.anyFallbackForced ? 'crit' : 'ok'}>
            {optimisation.anyFallbackForced
              ? 'FALLBACK REQUIRED'
              : `RECOMMENDED: ${STRATEGY_META[optimisation.recommendedStrategyId].shortName.toUpperCase()}`}
          </StatusBadge>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Condition & Why */}
          <div className="space-y-3 rounded border border-[#DFE4EA] bg-[#F8FAFC] p-3.5">
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-[#687789]">
                1. Condition Detected
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#202C3A]">
                {optimisation.conditionSummary}
              </p>
            </div>
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-[#687789]">
                2. Rationale &amp; Score Drivers
              </h3>
              <ul className="mt-1 space-y-1.5 text-xs leading-relaxed text-[#202C3A]">
                {optimisation.whyRecommended.map((line, i) => (
                  <li key={i} className="flex gap-1.5">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#2868B2]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Resource Trade-Offs (Honest Improved vs Worsened) */}
          <div className="space-y-3 rounded border border-[#DFE4EA] bg-[#F8FAFC] p-3.5">
            <div>
              <h3 className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[#2D7D5B]">
                <ArrowDownRight className="h-3.5 w-3.5" /> Resources Improved vs{' '}
                {STRATEGY_META[activeStrategyId].shortName}
              </h3>
              {optimisation.improvedResources.length === 0 ? (
                <p className="mt-1 text-xs text-[#687789]">
                  No change — active baseline already matches the recommended strategy.
                </p>
              ) : (
                <ul className="mt-1.5 space-y-1 text-xs">
                  {optimisation.improvedResources.map((d) => (
                    <li key={d.metric} className="flex items-center justify-between gap-2">
                      <span className="text-[#202C3A]">{d.metric}</span>
                      <span className="tabular-nums font-semibold text-[#2D7D5B]">
                        {d.delta > 0 ? '+' : ''}
                        {d.delta} {d.unit === 'ratio' ? '' : d.unit} ({d.deltaPct > 0 ? '+' : ''}
                        {d.deltaPct}%)
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="border-t border-[#E5E9F0] pt-2.5">
              <h3 className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[#B87314]">
                <ArrowUpRight className="h-3.5 w-3.5" /> Trade-Offs / Resources Worsened
              </h3>
              {optimisation.worsenedResources.length === 0 ? (
                <p className="mt-1 text-xs text-[#687789]">
                  Zero negative trade-offs relative to current baseline strategy.
                </p>
              ) : (
                <ul className="mt-1.5 space-y-1 text-xs">
                  {optimisation.worsenedResources.map((d) => (
                    <li key={d.metric} className="flex items-center justify-between gap-2">
                      <span className="text-[#202C3A]">{d.metric}</span>
                      <span className="tabular-nums font-semibold text-[#B87314]">
                        {d.delta > 0 ? '+' : ''}
                        {d.delta} {d.unit === 'ratio' ? '' : d.unit} ({d.deltaPct > 0 ? '+' : ''}
                        {d.deltaPct}%)
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Safety Constraint Checks */}
          <div className="rounded border border-[#DFE4EA] bg-[#F8FAFC] p-3.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-[#687789]">
              3. Safety Constraints Checked
            </h3>
            <div className="mt-2 space-y-2">
              {optimisation.safetyChecks.map((c) => (
                <div key={c.id} className="flex items-start gap-2 text-xs">
                  {c.status === 'pass' ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2D7D5B]" />
                  ) : c.status === 'warning' ? (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B87314]" />
                  ) : (
                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B43C3C]" />
                  )}
                  <div className="min-w-0">
                    <div className="font-medium text-[#202C3A]">
                      {c.label}{' '}
                      <span className="tabular-nums font-semibold">({c.actualText})</span>
                    </div>
                    <div className="text-[11px] text-[#687789]">{c.limitText}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Assumptions */}
        <div className="mt-4 rounded border border-[#DFE4EA] bg-[#FAFBFD] px-3.5 py-2.5 text-[11px] text-[#495B6E]">
          <strong className="text-[#202C3A]">Model Assumptions &amp; Transparency:</strong>{' '}
          {optimisation.assumptions.join(' · ')}
        </div>
      </div>

      {/* Ranking Matrix Table */}
      <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-[#202C3A]">
          Candidate Strategy Evaluation Matrix
        </h2>
        <div tabIndex={0} role="region" aria-label="Candidate strategy evaluation matrix" className="table-wrapper rounded border border-[#DFE4EA]">
          <table className="pravaha-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Strategy</th>
                <th>Status</th>
                <th>Score</th>
                <th>Cooling kW</th>
                <th>PUE</th>
                <th>Water (L/hr)</th>
                <th>WUE</th>
                <th>Inlet (°C)</th>
                <th>Carbon (kg/hr)</th>
                <th>OpEx ($/hr)</th>
              </tr>
            </thead>
            <tbody>
              {optimisation.ranked.map((r) => {
                const ev = r.evaluation;
                const isRec = ev.id === optimisation.recommendedStrategyId;
                return (
                  <tr key={ev.id} className={isRec ? 'bg-[#F0F6FC]' : ''}>
                    <td className="tabular-nums font-semibold">
                      {r.rank ? `#${r.rank}` : '—'}
                    </td>
                    <td>
                      <div className="font-semibold text-[#202C3A]">{ev.name}</div>
                      {!ev.feasible && (
                        <div className="text-[11px] text-[#B43C3C]">
                          Blocked: {ev.blockingReasons[0]}
                        </div>
                      )}
                    </td>
                    <td>
                      {ev.feasible ? (
                        <StatusBadge variant={isRec ? 'ok' : 'neutral'}>
                          {isRec ? 'RECOMMENDED' : 'FEASIBLE'}
                        </StatusBadge>
                      ) : (
                        <StatusBadge variant="crit">INFEASIBLE</StatusBadge>
                      )}
                    </td>
                    <td className="tabular-nums font-bold text-[#2868B2]">
                      {r.totalScore.toFixed(1)}
                    </td>
                    <td className="tabular-nums">{ev.coolingPowerKw.toFixed(1)}</td>
                    <td className="tabular-nums">{ev.pue.toFixed(2)}</td>
                    <td className="tabular-nums">{ev.waterConsumptionLph.toFixed(0)}</td>
                    <td className="tabular-nums">{ev.wue.toFixed(2)}</td>
                    <td className="tabular-nums">{ev.inletTempC.toFixed(1)}</td>
                    <td className="tabular-nums">{ev.carbonKgPerHr.toFixed(1)}</td>
                    <td className="tabular-nums">${ev.totalCostPerHr.toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
