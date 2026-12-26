import React, { useMemo } from 'react';
import { ExternalLink, FileText, Printer } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { ASSET_CREDITS } from '../data/assetCredits';
import { STRATEGY_META } from '../engine/coolingEngine';
import { simulateWorkloadSchedule } from '../engine/workloadEngine';
import { useSimulation } from '../store/SimulationContext';

export const ReportsPage: React.FC = () => {
  const { facility, conditions, optimisation, activeStrategyId, scenarios, decisionHistory } =
    useSimulation();

  const schedule = useMemo(
    () => simulateWorkloadSchedule(facility, conditions, activeStrategyId),
    [facility, conditions, activeStrategyId]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="no-print flex flex-wrap items-start justify-between gap-4 rounded-md border border-[#DFE4EA] bg-white p-4">
        <div>
          <div className="flex items-center gap-2">
            <StatusBadge variant="info">
              <FileText className="h-3 w-3" /> EXECUTIVE SUMMARY REPORT
            </StatusBadge>
            <StatusBadge variant="neutral">SIMULATION SNAPSHOT</StatusBadge>
          </div>
          <h1 className="mt-2 text-lg font-semibold text-[#202C3A]">
            PRAVAHA Operational Sustainability Report
          </h1>
          <p className="mt-0.5 text-xs text-[#687789]">
            Print-ready engineering briefing documenting assumptions, multi-objective trade-offs,
            safety validation, and verified Wikimedia Commons photographic citations.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded bg-[#142334] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1D3148]"
        >
          <Printer className="h-3.5 w-3.5" />
          Print / Save PDF
        </button>
      </div>

      {/* Printable Report Surface */}
      <div className="space-y-6 rounded-md border border-[#DFE4EA] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DFE4EA] pb-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#2868B2]">
              PRAVAHA · Sustainable AI Infrastructure Intelligence
            </div>
            <h2 className="mt-1 text-xl font-bold text-[#142334]">
              {facility.name} ({facility.id})
            </h2>
            <p className="mt-0.5 text-xs text-[#687789]">
              {facility.region} · {facility.climateClass}
            </p>
          </div>
          <div className="text-right text-[11px] text-[#687789]">
            <div>Generated: {new Date().toLocaleString()}</div>
            <div>Data Classification: SYNTHETIC / SIMULATED</div>
            <div>Decisions Logged: {decisionHistory.length}</div>
          </div>
        </div>

        {/* 1. Core Decision */}
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-[#142334]">
            1. Multi-Objective Optimisation Summary
          </h3>
          <p className="text-xs leading-relaxed text-[#202C3A]">
            <strong>Condition:</strong> {optimisation.conditionSummary}
          </p>
          <p className="text-xs leading-relaxed text-[#202C3A]">
            <strong>Recommended Action:</strong> {optimisation.recommendedAction}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded border border-[#DFE4EA] bg-[#F8FAFC] p-3">
              <div className="text-[10px] font-semibold uppercase text-[#687789]">Baseline PUE → Rec</div>
              <div className="tabular-nums mt-1 text-sm font-bold text-[#202C3A]">
                {optimisation.baseline.pue.toFixed(2)} → {optimisation.recommended.pue.toFixed(2)}
              </div>
            </div>
            <div className="rounded border border-[#DFE4EA] bg-[#F8FAFC] p-3">
              <div className="text-[10px] font-semibold uppercase text-[#687789]">Baseline WUE → Rec</div>
              <div className="tabular-nums mt-1 text-sm font-bold text-[#237473]">
                {optimisation.baseline.wue.toFixed(2)} → {optimisation.recommended.wue.toFixed(2)}
              </div>
            </div>
            <div className="rounded border border-[#DFE4EA] bg-[#F8FAFC] p-3">
              <div className="text-[10px] font-semibold uppercase text-[#687789]">Carbon kgCO₂e/hr</div>
              <div className="tabular-nums mt-1 text-sm font-bold text-[#B87314]">
                {optimisation.baseline.carbonKgPerHr.toFixed(1)} →{' '}
                {optimisation.recommended.carbonKgPerHr.toFixed(1)}
              </div>
            </div>
            <div className="rounded border border-[#DFE4EA] bg-[#F8FAFC] p-3">
              <div className="text-[10px] font-semibold uppercase text-[#687789]">Inlet Temp (°C)</div>
              <div className="tabular-nums mt-1 text-sm font-bold text-[#202C3A]">
                {optimisation.baseline.inletTempC.toFixed(1)} →{' '}
                {optimisation.recommended.inletTempC.toFixed(1)} °C
              </div>
            </div>
          </div>
        </section>

        {/* 2. Workload Orchestration */}
        <section className="space-y-2 border-t border-[#EDF1F5] pt-4">
          <h3 className="text-sm font-semibold text-[#142334]">
            2. Workload-Aware Scheduling Snapshot (24h Horizon)
          </h3>
          <p className="text-xs leading-relaxed text-[#495B6E]">
            Active strategy: <strong>{STRATEGY_META[activeStrategyId].name}</strong>. Out of 5
            flexible batch workloads, <strong>{schedule.flexibleJobsShifted}</strong> were shifted
            toward lower-carbon and cooler ambient hours while preserving{' '}
            <strong>100% of strict SLA deadlines</strong>. Simulated 24-hour emissions change:{' '}
            <strong>
              {schedule.carbonDeltaPct > 0 ? '+' : ''}
              {schedule.carbonDeltaPct}%
            </strong>{' '}
            ({schedule.baselineTotalCarbonKg.toFixed(0)} → {schedule.proposedTotalCarbonKg.toFixed(0)}{' '}
            kgCO₂e).
          </p>
        </section>

        {/* 3. Saved Scenarios */}
        <section className="space-y-2 border-t border-[#EDF1F5] pt-4">
          <h3 className="text-sm font-semibold text-[#142334]">
            3. Recorded Scenarios ({scenarios.length})
          </h3>
          <div className="table-wrapper rounded border border-[#DFE4EA]">
            <table className="pravaha-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Water Stress</th>
                  <th>Base → Rec.</th>
                  <th>PUE</th>
                  <th>WUE</th>
                  <th>Score</th>
                </tr>
              </thead>
              <tbody>
                {scenarios.map((s) => (
                  <tr key={s.id}>
                    <td className="font-medium">{s.name}</td>
                    <td className="capitalize">{s.conditions.waterStress}</td>
                    <td>
                      {STRATEGY_META[s.baselineStrategyId].shortName} →{' '}
                      {STRATEGY_META[s.recommendedStrategyId].shortName}
                    </td>
                    <td className="tabular-nums">
                      {s.baselinePue.toFixed(2)} → {s.recommendedPue.toFixed(2)}
                    </td>
                    <td className="tabular-nums">
                      {s.baselineWue.toFixed(2)} → {s.recommendedWue.toFixed(2)}
                    </td>
                    <td className="tabular-nums font-semibold">{s.score.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 4. Data Integrity & Assumptions */}
        <section className="space-y-2 border-t border-[#EDF1F5] pt-4">
          <h3 className="text-sm font-semibold text-[#142334]">
            4. Data Integrity Statement &amp; Model Assumptions
          </h3>
          <ul className="list-disc space-y-1 pl-5 text-xs text-[#495B6E]">
            {optimisation.assumptions.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </section>

        {/* 5. Authentic Photographic Credits */}
        <section className="space-y-2 border-t border-[#EDF1F5] pt-4">
          <h3 className="text-sm font-semibold text-[#142334]">
            5. Verified Reference Photography Attribution (Wikimedia Commons)
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ASSET_CREDITS.map((c) => (
              <div
                key={c.file}
                className="flex items-start justify-between gap-2 rounded border border-[#EDF1F5] bg-[#FAFCFE] p-2 text-[11px]"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-[#202C3A]">{c.title}</div>
                  <div className="truncate text-[#687789]">
                    {c.artist} · {c.license}
                  </div>
                </div>
                <a
                  href={c.sourcePage}
                  target="_blank"
                  rel="noreferrer"
                  className="no-print inline-flex shrink-0 items-center gap-0.5 text-[#2868B2] hover:underline"
                >
                  Source <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
