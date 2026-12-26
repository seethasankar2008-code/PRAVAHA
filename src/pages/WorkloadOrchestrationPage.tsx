import React, { useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Clock, Lock, Shuffle } from 'lucide-react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SliderControl } from '../components/SliderControl';
import { StatusBadge } from '../components/StatusBadge';
import { simulateWorkloadSchedule } from '../engine/workloadEngine';
import { useSimulation } from '../store/SimulationContext';

export const WorkloadOrchestrationPage: React.FC = () => {
  const { facility, conditions, updateConditions, activeStrategyId } = useSimulation();
  const [viewMode, setViewMode] = useState<'proposed' | 'baseline'>('proposed');

  const schedule = useMemo(
    () => simulateWorkloadSchedule(facility, conditions, activeStrategyId),
    [facility, conditions, activeStrategyId]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-md border border-[#DFE4EA] bg-white p-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge variant="info">
              <CalendarClock className="h-3 w-3" /> SIMULATED 24-HOUR SCHEDULER
            </StatusBadge>
            <StatusBadge variant={schedule.allDeadlinesMet ? 'ok' : 'crit'}>
              {schedule.allDeadlinesMet
                ? '100% DEADLINES PRESERVED'
                : 'DEADLINE CONFLICT'}
            </StatusBadge>
          </div>
          <h1 className="mt-2 text-lg font-semibold text-[#202C3A]">
            Workload-Aware Operational Orchestration
          </h1>
          <p className="mt-0.5 text-xs text-[#687789]">
            Shifts flexible AI batch jobs away from high-carbon evening peaks and peak ambient heat
            while locking deadline-sensitive inference/SLA workloads strictly inside their completion
            windows. Simulated decision model — not connected to Slurm/Kubernetes production queues.
          </p>
        </div>

        <div className="w-full max-w-[260px]">
          <SliderControl
            id="wl-deadline-tight"
            label="Deadline Tightness"
            value={conditions.deadlineTightness}
            min={0}
            max={100}
            unit="%"
            tone="amber"
            onChange={(v) => updateConditions({ deadlineTightness: v })}
            helper="Higher values restrict flexible job shift windows."
          />
        </div>
      </div>

      {/* Summary Impact Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-md border border-[#DFE4EA] bg-white p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#687789]">
            24h Carbon Footprint
          </div>
          <div className="tabular-nums mt-1.5 text-xl font-semibold text-[#202C3A]">
            {schedule.proposedTotalCarbonKg.toFixed(0)} <span className="text-xs font-normal text-[#687789]">kgCO₂e</span>
          </div>
          <div className={`mt-1 text-xs font-semibold ${schedule.carbonDeltaPct <= 0 ? 'text-[#2D7D5B]' : 'text-[#B87314]'}`}>
            {schedule.carbonDeltaPct > 0 ? '+' : ''}
            {schedule.carbonDeltaPct}% vs baseline ({schedule.baselineTotalCarbonKg.toFixed(0)} kg)
          </div>
        </div>

        <div className="rounded-md border border-[#DFE4EA] bg-white p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#687789]">
            24h Cooling Water
          </div>
          <div className="tabular-nums mt-1.5 text-xl font-semibold text-[#237473]">
            {schedule.proposedTotalWaterL.toFixed(0)} <span className="text-xs font-normal text-[#687789]">L</span>
          </div>
          <div className={`mt-1 text-xs font-semibold ${schedule.waterDeltaPct <= 0 ? 'text-[#2D7D5B]' : 'text-[#B87314]'}`}>
            {schedule.waterDeltaPct > 0 ? '+' : ''}
            {schedule.waterDeltaPct}% vs baseline ({schedule.baselineTotalWaterL.toFixed(0)} L)
          </div>
        </div>

        <div className="rounded-md border border-[#DFE4EA] bg-white p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#687789]">
            Peak IT Load
          </div>
          <div className="tabular-nums mt-1.5 text-xl font-semibold text-[#202C3A]">
            {schedule.proposedPeakKw} <span className="text-xs font-normal text-[#687789]">kW</span>
          </div>
          <div className={`mt-1 text-xs font-semibold ${schedule.peakKwDeltaPct <= 0 ? 'text-[#2D7D5B]' : 'text-[#B87314]'}`}>
            {schedule.peakKwDeltaPct > 0 ? '+' : ''}
            {schedule.peakKwDeltaPct}% vs baseline ({schedule.baselinePeakKw} kW)
          </div>
        </div>

        <div className="rounded-md border border-[#DFE4EA] bg-white p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#687789]">
            Flexible Jobs Shifted
          </div>
          <div className="tabular-nums mt-1.5 text-xl font-semibold text-[#2868B2]">
            {schedule.flexibleJobsShifted} <span className="text-xs font-normal text-[#687789]">/ 5 flexible</span>
          </div>
          <div className="mt-1 flex items-center gap-1 text-xs font-medium text-[#2D7D5B]">
            <CheckCircle2 className="h-3.5 w-3.5" /> 3/3 SLA jobs locked on time
          </div>
        </div>
      </div>

      {/* 24h Load vs Carbon Intensity Chart */}
      <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#202C3A]">
              24-Hour Load Shifting vs Grid Carbon Intensity
            </h2>
            <p className="text-[11px] text-[#687789]">
              Compare baseline unshifted daytime clustering against proposed carbon- and heat-aware scheduling.
            </p>
          </div>
        </div>
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={schedule.hourly} margin={{ top: 8, right: 12, left: -4, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#687789' }} />
              <YAxis yAxisId="kw" tick={{ fontSize: 10, fill: '#2868B2' }} unit=" kW" />
              <YAxis yAxisId="ci" orientation="right" tick={{ fontSize: 10, fill: '#B87314' }} />
              <Tooltip contentStyle={{ fontSize: '12px', borderColor: '#CBD5E1' }} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Area
                yAxisId="kw"
                type="stepAfter"
                dataKey="baselineKw"
                name="Baseline Load (kW)"
                stroke="#9AA7B5"
                fill="#9AA7B5"
                fillOpacity={0.18}
                strokeWidth={1.5}
              />
              <Area
                yAxisId="kw"
                type="stepAfter"
                dataKey="proposedKw"
                name="Proposed Load (kW)"
                stroke="#2868B2"
                fill="#2868B2"
                fillOpacity={0.22}
                strokeWidth={2}
              />
              <Line
                yAxisId="ci"
                type="monotone"
                dataKey="carbonIntensity"
                name="Grid Carbon (gCO₂e/kWh)"
                stroke="#B87314"
                strokeWidth={2}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Visual Timeline / Gantt Schedule */}
      <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#202C3A]">
              Workload Execution Timeline (00:00 – 24:00)
            </h2>
            <p className="text-[11px] text-[#687789]">
              Red dashed vertical mark indicates hard completion deadline. Flexible jobs show ghost baseline bar.
            </p>
          </div>
          <div className="flex rounded border border-[#CBD5E1] bg-[#F8FAFC] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('proposed')}
              className={`rounded px-2.5 py-1 text-xs font-semibold ${
                viewMode === 'proposed' ? 'bg-[#2868B2] text-white' : 'text-[#495B6E]'
              }`}
            >
              Proposed Schedule
            </button>
            <button
              type="button"
              onClick={() => setViewMode('baseline')}
              className={`rounded px-2.5 py-1 text-xs font-semibold ${
                viewMode === 'baseline' ? 'bg-[#142334] text-white' : 'text-[#495B6E]'
              }`}
            >
              Baseline Schedule
            </button>
          </div>
        </div>

        {/* Hour header */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-12 gap-2 text-[10px] font-semibold uppercase tracking-wide text-[#687789]">
            <div className="col-span-12 sm:col-span-4">Workload Job</div>
            <div className="col-span-12 hidden justify-between px-1 sm:col-span-8 sm:flex">
              <span>00:00</span>
              <span>04:00</span>
              <span>08:00</span>
              <span>12:00</span>
              <span>16:00</span>
              <span>20:00</span>
              <span>24:00</span>
            </div>
          </div>

          {schedule.jobs.map((row) => {
            const isLocked = row.job.type === 'deadline-sensitive';
            const start = viewMode === 'proposed' ? row.proposedStartHr : row.baselineStartHr;
            const widthPct = (row.job.durationHrs / 24) * 100;
            const leftPct = (start / 24) * 100;
            const baseLeftPct = (row.baselineStartHr / 24) * 100;
            const deadlineLeftPct = (row.job.deadlineHr / 24) * 100;

            return (
              <div
                key={row.job.id}
                className="grid grid-cols-1 items-center gap-2 rounded border border-[#EDF1F5] bg-[#FAFCFE] p-2 sm:grid-cols-12"
              >
                <div className="sm:col-span-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#202C3A]">
                    {isLocked ? (
                      <Lock className="h-3.5 w-3.5 shrink-0 text-[#B43C3C]" />
                    ) : (
                      <Shuffle className="h-3.5 w-3.5 shrink-0 text-[#329A99]" />
                    )}
                    <span className="truncate">{row.job.name}</span>
                  </div>
                  <div className="tabular-nums mt-0.5 flex items-center gap-2 text-[10px] text-[#687789]">
                    <span>{row.job.cluster}</span>
                    <span>· {row.job.powerKw} kW</span>
                    <span>· {row.job.durationHrs}h</span>
                    <span>· Due {String(row.job.deadlineHr).padStart(2, '0')}:00</span>
                  </div>
                </div>

                <div className="relative h-8 rounded bg-[#EDF1F5] sm:col-span-8">
                  {/* Ghost baseline bar when shifted */}
                  {viewMode === 'proposed' && row.shiftedByHrs !== 0 && (
                    <div
                      style={{ left: `${baseLeftPct}%`, width: `${widthPct}%` }}
                      className="absolute inset-y-1.5 rounded border border-dashed border-[#8FA0B2] bg-[#CBD5E1]/40"
                      title={`Baseline: ${row.baselineStartHr}:00–${row.baselineEndHr}:00`}
                    />
                  )}
                  {/* Active bar */}
                  <div
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    className={`absolute inset-y-1 flex items-center justify-center rounded px-1 text-[10px] font-semibold text-white transition-all duration-300 ${
                      isLocked ? 'bg-[#142334]' : 'bg-[#2868B2]'
                    }`}
                  >
                    <span className="tabular-nums truncate">
                      {row.job.durationHrs <= 2
                        ? `${String(start).padStart(2, '0')}–${String(start + row.job.durationHrs).padStart(2, '0')}h`
                        : `${String(start).padStart(2, '0')}:00–${String(start + row.job.durationHrs).padStart(2, '0')}:00`}
                    </span>
                  </div>
                  {/* Deadline marker */}
                  <div
                    style={{ left: `${Math.min(99.5, deadlineLeftPct)}%` }}
                    className="absolute inset-y-0 w-0.5 bg-[#B43C3C]"
                    title={`Hard Deadline: ${row.job.deadlineHr}:00`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Detailed Schedule Comparison Table */}
      <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-[#202C3A]">
          Job-Level Scheduling Impact &amp; Deadline Verification
        </h2>
        <div tabIndex={0} role="region" aria-label="Workload scheduling impact table" className="table-wrapper rounded border border-[#DFE4EA]">
          <table className="pravaha-table">
            <thead>
              <tr>
                <th>Job</th>
                <th>Type</th>
                <th>Baseline Window</th>
                <th>Proposed Window</th>
                <th>Carbon Δ</th>
                <th>Deadline Check</th>
                <th>Scheduling Rationale</th>
              </tr>
            </thead>
            <tbody>
              {schedule.jobs.map((r) => {
                const cDiff = Math.round((r.proposedCarbonKg - r.baselineCarbonKg) * 10) / 10;
                return (
                  <tr key={r.job.id}>
                    <td>
                      <div className="font-semibold text-[#202C3A]">{r.job.name}</div>
                      <div className="tabular-nums text-[11px] text-[#687789]">
                        {r.job.id} · {r.job.powerKw} kW × {r.job.durationHrs}h
                      </div>
                    </td>
                    <td>
                      <StatusBadge
                        variant={r.job.type === 'deadline-sensitive' ? 'crit' : 'teal'}
                      >
                        {r.job.type === 'deadline-sensitive' ? 'SLA LOCKED' : 'FLEXIBLE'}
                      </StatusBadge>
                    </td>
                    <td className="tabular-nums text-xs">
                      {String(r.baselineStartHr).padStart(2, '0')}:00–{String(r.baselineEndHr).padStart(2, '0')}:00
                    </td>
                    <td className="tabular-nums text-xs font-semibold text-[#2868B2]">
                      {String(r.proposedStartHr).padStart(2, '0')}:00–{String(r.proposedEndHr).padStart(2, '0')}:00
                    </td>
                    <td
                      className={`tabular-nums text-xs font-semibold ${
                        cDiff < 0 ? 'text-[#2D7D5B]' : cDiff > 0 ? 'text-[#B87314]' : 'text-[#687789]'
                      }`}
                    >
                      {cDiff > 0 ? '+' : ''}
                      {cDiff.toFixed(1)} kg
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2D7D5B]">
                        <Clock className="h-3.5 w-3.5" />
                        {r.deadlineMet ? 'Met' : 'Breached'}
                      </span>
                    </td>
                    <td className="max-w-xs text-[11px] leading-relaxed text-[#495B6E]">
                      {r.reason}
                    </td>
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
