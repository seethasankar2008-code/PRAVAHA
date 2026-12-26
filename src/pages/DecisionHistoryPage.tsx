import React, { useState } from 'react';
import { Download, History, PlusCircle } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { STRATEGY_META } from '../engine/coolingEngine';
import type { WaterStressLevel } from '../engine/types';
import { useSimulation } from '../store/SimulationContext';

export const DecisionHistoryPage: React.FC = () => {
  const { decisionHistory, commitOptimisationDecision } = useSimulation();
  const [stressFilter, setStressFilter] = useState<'all' | WaterStressLevel>('all');
  const [safetyFilter, setSafetyFilter] = useState<'all' | 'PASS' | 'WARNING' | 'FAIL'>('all');

  const filtered = decisionHistory.filter((rec) => {
    if (stressFilter !== 'all' && rec.waterStress !== stressFilter) return false;
    if (safetyFilter !== 'all' && rec.safetyStatus !== safetyFilter) return false;
    return true;
  });

  const exportCsv = () => {
    const header = [
      'ID',
      'Timestamp',
      'Facility',
      'WaterStress',
      'AmbientC',
      'GPUUtilPct',
      'InitialStrategy',
      'SelectedStrategy',
      'Score',
      'PUE_Before',
      'PUE_After',
      'WUE_Before',
      'WUE_After',
      'CarbonBefore_kgHr',
      'CarbonAfter_kgHr',
      'SafetyStatus',
      'Explanation',
    ];
    const rows = filtered.map((d) =>
      [
        d.id,
        d.timestamp,
        d.facilityId,
        d.waterStress,
        d.ambientTempC,
        d.gpuUtilPct,
        d.initialStrategy,
        d.selectedStrategy,
        d.score,
        d.pueBefore,
        d.pueAfter,
        d.wueBefore,
        d.wueAfter,
        d.carbonBeforeKgHr,
        d.carbonAfterKgHr,
        d.safetyStatus,
        `"${d.explanation.replace(/"/g, '""')}"`,
      ].join(',')
    );
    const blob = new Blob([[header.join(','), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pravaha-decision-history.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pravaha-decision-history.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-md border border-[#DFE4EA] bg-white p-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge variant="info">
              <History className="h-3 w-3" /> AUDIT TRAIL (SIMULATED)
            </StatusBadge>
            <StatusBadge variant="neutral">{decisionHistory.length} Records</StatusBadge>
          </div>
          <h1 className="mt-2 text-lg font-semibold text-[#202C3A]">
            Decision History &amp; Trade-Off Log
          </h1>
          <p className="mt-0.5 text-xs text-[#687789]">
            Auditable log of simulated optimisation decisions, initial operating conditions,
            alternative strategies evaluated, safety status, and explicit trade-offs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => commitOptimisationDecision('manual', false)}
            className="inline-flex items-center gap-1.5 rounded bg-[#2868B2] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1F5390]"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Record Current State
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#202C3A] hover:bg-[#F4F6F8]"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#202C3A] hover:bg-[#F4F6F8]"
          >
            <Download className="h-3.5 w-3.5" />
            JSON
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-4 rounded-md border border-[#DFE4EA] bg-white px-4 py-3 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-[#687789]">Water Stress:</span>
          {(['all', 'normal', 'moderate', 'severe'] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setStressFilter(lvl)}
              className={`rounded border px-2 py-0.5 font-medium capitalize ${
                stressFilter === lvl
                  ? 'border-[#142334] bg-[#142334] text-white'
                  : 'border-[#CBD5E1] text-[#495B6E] hover:bg-[#F4F6F8]'
              }`}
            >
              {lvl === 'all' ? 'All' : lvl}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-[#687789]">Safety:</span>
          {(['all', 'PASS', 'WARNING', 'FAIL'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setSafetyFilter(st)}
              className={`rounded border px-2 py-0.5 font-medium ${
                safetyFilter === st
                  ? 'border-[#2868B2] bg-[#2868B2] text-white'
                  : 'border-[#CBD5E1] text-[#495B6E] hover:bg-[#F4F6F8]'
              }`}
            >
              {st === 'all' ? 'All' : st}
            </button>
          ))}
        </div>
      </div>

      {/* Records Table */}
      <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
        <div tabIndex={0} role="region" aria-label="Decision history table" className="table-wrapper rounded border border-[#DFE4EA]">
          <table className="pravaha-table">
            <thead>
              <tr>
                <th>Time / ID</th>
                <th>Operating Condition</th>
                <th>Strategy Shift</th>
                <th>Alternatives Scored</th>
                <th>PUE / WUE</th>
                <th>Safety</th>
                <th>Explanation &amp; Trade-Offs</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-[#687789]">
                    No simulated decision records match the selected filters.
                  </td>
                </tr>
              ) : (
                filtered.map((rec) => (
                  <tr key={rec.id}>
                    <td>
                      <div className="tabular-nums font-semibold text-[#202C3A]">
                        {rec.timestamp}
                      </div>
                      <div className="font-mono text-[10px] text-[#687789]">
                        {rec.id} · {rec.origin}
                      </div>
                    </td>
                    <td className="text-[11px] leading-relaxed">
                      <div>
                        <strong>{rec.facilityName}</strong> ·{' '}
                        <span className="capitalize">{rec.waterStress}</span> water
                      </div>
                      <div className="tabular-nums text-[#687789]">
                        GPU {rec.gpuUtilPct}% · {rec.ambientTempC}°C · {rec.carbonIntensity} g/kWh
                      </div>
                    </td>
                    <td className="text-xs">
                      <div className="font-medium text-[#495B6E]">
                        {STRATEGY_META[rec.initialStrategy].shortName} →{' '}
                        <span className="font-bold text-[#2868B2]">
                          {STRATEGY_META[rec.selectedStrategy].shortName}
                        </span>
                      </div>
                      <div className="tabular-nums text-[10px] text-[#687789]">
                        Score: {rec.score.toFixed(1)}/100
                      </div>
                    </td>
                    <td className="max-w-[200px] text-[10px] text-[#495B6E]">
                      {rec.alternativeStrategies
                        .map(
                          (alt) =>
                            `${STRATEGY_META[alt.id].shortName} ${alt.score.toFixed(0)}${alt.feasible ? '' : '*'}`
                        )
                        .join(' · ')}
                    </td>
                    <td className="tabular-nums text-[11px]">
                      <div>
                        PUE: {rec.pueBefore.toFixed(2)} → <strong>{rec.pueAfter.toFixed(2)}</strong>
                      </div>
                      <div>
                        WUE: {rec.wueBefore.toFixed(2)} → <strong>{rec.wueAfter.toFixed(2)}</strong>
                      </div>
                    </td>
                    <td>
                      <StatusBadge
                        variant={
                          rec.safetyStatus === 'PASS'
                            ? 'ok'
                            : rec.safetyStatus === 'WARNING'
                              ? 'warn'
                              : 'crit'
                        }
                      >
                        {rec.safetyStatus}
                      </StatusBadge>
                    </td>
                    <td className="max-w-sm text-[11px] leading-relaxed">
                      <div className="text-[#202C3A]">{rec.explanation}</div>
                      <div className="mt-0.5 text-[#687789]">{rec.tradeOffSummary}</div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
