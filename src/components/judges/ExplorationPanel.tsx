import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Cpu,
  Database,
  Droplets,
  Gauge,
  Radio,
  Server,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SliderControl } from '../SliderControl';
import { STRATEGY_META } from '../../engine/coolingEngine';
import type { NavPageId, WaterStressLevel } from '../../engine/types';
import { useSimulation } from '../../store/SimulationContext';
import type { JudgesAreaId } from './types';

interface ExplorationPanelProps {
  area: JudgesAreaId;
  onClose: () => void;
  onOpenFullPage: (page: NavPageId) => void;
}

export const ExplorationPanel: React.FC<ExplorationPanelProps> = ({
  area,
  onClose,
  onOpenFullPage,
}) => {
  const {
    facility,
    conditions,
    updateConditions,
    setWaterStress,
    optimisation,
    activeStrategyId,
    setActiveStrategyId,
    borgSummary,
    racks,
    backendStatus,
    backendHealth,
  } = useSimulation();

  const waterCap = facility.waterCapLph[conditions.waterStress];
  const scoreData = optimisation.ranked.map((r) => ({
    name: r.evaluation.shortName,
    Score: r.totalScore,
    Energy: r.weightedContributions.energy,
    Water: r.weightedContributions.water,
    Carbon: r.weightedContributions.carbon,
  }));

  const strategyData = optimisation.ranked.map((r) => ({
    name: r.evaluation.shortName,
    kW: r.evaluation.coolingPowerKw,
    Lph: Math.round(r.evaluation.waterConsumptionLph / 10),
    CO2: r.evaluation.carbonKgPerHr,
  }));

  const borgClassData =
    borgSummary?.schedulingClasses.map((c) => ({
      name: `C${c.schedulingClass}`,
      count: c.count,
    })) ?? [
      { name: 'C0', count: 168 },
      { name: 'C1', count: 205 },
      { name: 'C2', count: 608 },
      { name: 'C3', count: 519 },
    ];

  const renderArea = () => {
    switch (area) {
      case 'infrastructure': {
        const hotRacks = racks.filter((r) => r.inletTempC > 27.5).length;
        return (
          <div className="space-y-3.5">
            <p className="text-xs leading-relaxed text-[#B9C7D8]">
              Interactive 3D digital twin showing 16 racks across GPU Zone A and CPU/Storage Zone B,
              flanked by cooling units, overhead power busways, chilled-water headers, and virtual
              sensor beacons.
            </p>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
                <div className="text-[10px] text-[#94A8BF]">Racks</div>
                <div className="tabular-nums text-base font-bold text-white">16</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
                <div className="text-[10px] text-[#94A8BF]">Elevated &gt;27.5°</div>
                <div className="tabular-nums text-base font-bold text-[#E5B25D]">{hotRacks}</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
                <div className="text-[10px] text-[#94A8BF]">Peak Inlet</div>
                <div className="tabular-nums text-base font-bold text-[#7FD3D2]">
                  {Math.max(...racks.map((r) => r.inletTempC)).toFixed(1)}°C
                </div>
              </div>
            </div>
            <div className="rounded-lg border border-[#6E63B8]/35 bg-[#6E63B8]/12 p-3 text-[11px] leading-relaxed text-[#DDD8FC]">
              <strong>Try it:</strong> Drag to orbit, scroll to zoom, and click any glowing rack,
              cooling plant, power rail, water pipe, or sensor beacon directly in the 3D scene.
            </div>
            <button
              type="button"
              onClick={() => onOpenFullPage('twin')}
              className="flex w-full items-center justify-between rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              <span>Open 2D Engineering Twin</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      }

      case 'workload':
        return (
          <div className="space-y-3.5">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#7FD3D2]">
              <Database className="h-3.5 w-3.5" /> Google Borg 2011-2 · CC BY 4.0
            </div>
            <p className="text-xs leading-relaxed text-[#B9C7D8]">
              Genuine historical trace rows persisted in backend DB: classes C0–C1 represent flexible
              batch jobs; C2–C3 represent SLA-bound production workloads.
            </p>
            <div className="h-[155px] w-full rounded-lg border border-white/10 bg-[#08101C]/70 p-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={borgClassData} margin={{ top: 8, right: 6, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94A8BF' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#94A8BF' }} />
                  <Tooltip
                    contentStyle={{
                      background: '#0F1A2B',
                      borderColor: '#344A68',
                      fontSize: '11px',
                      color: '#fff',
                    }}
                  />
                  <Bar isAnimationActive={false} dataKey="count" name="Job Events" fill="#4E95E6" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
                <div className="text-[10px] text-[#94A8BF]">task_usage rows</div>
                <div className="tabular-nums font-bold text-white">
                  {borgSummary?.counts.taskUsageRows.toLocaleString() ?? '2,000'}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
                <div className="text-[10px] text-[#94A8BF]">job_events rows</div>
                <div className="tabular-nums font-bold text-white">
                  {borgSummary?.counts.jobEventRows.toLocaleString() ?? '1,500'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenFullPage('workloads')}
              className="flex w-full items-center justify-between rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              <span>Open 24h Workload Scheduler</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        );

      case 'resources':
        return (
          <div className="space-y-3.5">
            <p className="text-xs leading-relaxed text-[#B9C7D8]">
              Weighted multi-objective score combines Energy, Water, Carbon, Compute Throughput, and
              OpEx after hard thermal and drought constraint checks.
            </p>
            <div className="h-[165px] w-full rounded-lg border border-white/10 bg-[#08101C]/70 p-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={scoreData} margin={{ top: 8, right: 6, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94A8BF' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#94A8BF' }} />
                  <Tooltip
                    contentStyle={{
                      background: '#0F1A2B',
                      borderColor: '#344A68',
                      fontSize: '11px',
                      color: '#fff',
                    }}
                  />
                  <Bar isAnimationActive={false} dataKey="Score" fill="#7D73CC" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="rounded-lg border border-[#329A99]/35 bg-[#329A99]/12 p-3 text-xs text-[#DCF5F4]">
              <strong className="text-white">Recommended:</strong>{' '}
              {optimisation.recommended.name} ({optimisation.ranked[0].totalScore.toFixed(1)}/100)
            </div>
            <button
              type="button"
              onClick={() => onOpenFullPage('resource')}
              className="flex w-full items-center justify-between rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              <span>Adjust Objective Weights</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        );

      case 'cooling':
        return (
          <div className="space-y-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#7FD3D2]">
              Water-Stress Scenario
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['normal', 'moderate', 'severe'] as WaterStressLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setWaterStress(lvl)}
                  className={`rounded-md border py-1.5 text-xs font-semibold capitalize ${
                    conditions.waterStress === lvl
                      ? lvl === 'severe'
                        ? 'border-[#B43C3C] bg-[#B43C3C] text-white'
                        : 'border-[#2868B2] bg-[#2868B2] text-white'
                      : 'border-white/15 bg-white/5 text-[#CBD5E1] hover:bg-white/10'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
            <div className="space-y-1.5">
              {optimisation.ranked.map((r) => (
                <button
                  key={r.evaluation.id}
                  type="button"
                  onClick={() => setActiveStrategyId(r.evaluation.id)}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs ${
                    activeStrategyId === r.evaluation.id
                      ? 'border-[#4E95E6] bg-[#2868B2]/25 text-white'
                      : 'border-white/10 bg-white/5 text-[#CBD5E1] hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {r.evaluation.feasible ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#58C295]" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 text-[#E06C6C]" />
                    )}
                    <span className="font-semibold">{r.evaluation.shortName}</span>
                  </div>
                  <span className="tabular-nums text-[11px]">
                    {r.evaluation.waterConsumptionLph.toFixed(0)} L/hr ·{' '}
                    <strong className={r.evaluation.feasible ? 'text-[#7FD3D2]' : 'text-[#E06C6C]'}>
                      {r.evaluation.feasible ? `${r.evaluation.pue.toFixed(2)} PUE` : 'BLOCKED'}
                    </strong>
                  </span>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#94A8BF]">
              Cap: <strong className="text-white">{waterCap} L/hr</strong> ({conditions.waterStress}).
              Clicking a strategy updates the 3D hall cooling response immediately.
            </p>
          </div>
        );

      case 'energy': {
        const total = Math.max(1, optimisation.baseline.totalPowerKw);
        const itKw = Math.round(optimisation.baseline.totalPowerKw - optimisation.baseline.coolingPowerKw - optimisation.baseline.totalPowerKw * facility.powerOverheadFactor / (1 + facility.powerOverheadFactor));
        const coolKw = optimisation.baseline.coolingPowerKw;
        const auxKw = Math.max(0, Math.round((total - itKw - coolKw) * 10) / 10);
        const rows = [
          ['IT Compute', itKw, '#4E95E6'],
          ['Cooling Plant', coolKw, '#329A99'],
          ['UPS / Overhead', auxKw, '#D49A42'],
        ] as const;
        return (
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                <div className="text-[10px] text-[#94A8BF]">Total Facility</div>
                <div className="tabular-nums text-lg font-bold text-white">
                  {optimisation.baseline.totalPowerKw.toFixed(1)} kW
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                <div className="text-[10px] text-[#94A8BF]">Current PUE</div>
                <div className="tabular-nums text-lg font-bold text-[#E5B25D]">
                  {optimisation.baseline.pue.toFixed(2)}
                </div>
              </div>
            </div>
            <div className="space-y-2.5 rounded-lg border border-white/10 bg-white/5 p-3">
              {rows.map(([label, val, color]) => (
                <div key={label} className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#CBD5E1]">{label}</span>
                    <span className="tabular-nums font-semibold text-white">
                      {val.toFixed(1)} kW ({Math.round((val / total) * 100)}%)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.min(100, (val / total) * 100)}%`, backgroundColor: color }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[11px] leading-relaxed text-[#94A8BF]">
              The golden overhead busways highlighted in 3D represent the modeled 415V power feed
              into Zones A &amp; B.
            </p>
          </div>
        );
      }

      case 'water': {
        const usedPct = Math.round((optimisation.baseline.waterConsumptionLph / waterCap) * 100);
        return (
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                <div className="text-[10px] text-[#94A8BF]">Makeup Flow</div>
                <div className="tabular-nums text-lg font-bold text-[#7FD3D2]">
                  {optimisation.baseline.waterConsumptionLph.toFixed(0)} L/hr
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                <div className="text-[10px] text-[#94A8BF]">WUE</div>
                <div className="tabular-nums text-lg font-bold text-white">
                  {optimisation.baseline.wue.toFixed(2)} L/kWh
                </div>
              </div>
            </div>
            <div className="space-y-1.5 rounded-lg border border-white/10 bg-white/5 p-3">
              <div className="flex justify-between text-[11px]">
                <span className="capitalize text-[#CBD5E1]">{conditions.waterStress} Cap Usage</span>
                <span
                  className={`tabular-nums font-bold ${
                    usedPct > 100 ? 'text-[#E06C6C]' : usedPct > 85 ? 'text-[#E5B25D]' : 'text-[#7FD3D2]'
                  }`}
                >
                  {usedPct}% ({waterCap} L/hr cap)
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, usedPct)}%`,
                    backgroundColor: usedPct > 100 ? '#B43C3C' : usedPct > 85 ? '#D48A29' : '#329A99',
                  }}
                />
              </div>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-[#B9C7D8]">
              <Droplets className="h-4 w-4 shrink-0 text-[#7FD3D2]" />
              Animated coolant pulses along the 3D header pipes reflect active modeled water draw.
            </div>
          </div>
        );
      }

      case 'sustainability':
        return (
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                <div className="text-[10px] text-[#94A8BF]">Grid Carbon</div>
                <div className="tabular-nums text-lg font-bold text-[#C4BFF2]">
                  {conditions.carbonIntensity} g/kWh
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                <div className="text-[10px] text-[#94A8BF]">Est. Rate</div>
                <div className="tabular-nums text-lg font-bold text-white">
                  {optimisation.baseline.carbonKgPerHr.toFixed(1)} kg/hr
                </div>
              </div>
            </div>
            <div className="h-[155px] w-full rounded-lg border border-white/10 bg-[#08101C]/70 p-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={strategyData} margin={{ top: 8, right: 6, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94A8BF' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#94A8BF' }} />
                  <Tooltip
                    contentStyle={{
                      background: '#0F1A2B',
                      borderColor: '#344A68',
                      fontSize: '11px',
                      color: '#fff',
                    }}
                  />
                  <Bar isAnimationActive={false} dataKey="CO2" name="kgCO₂e/hr" fill="#7D73CC" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="text-[11px] leading-relaxed text-[#94A8BF]">
              Carbon projections multiply total facility kW by modeled grid intensity; never
              presented as audited utility certificates.
            </p>
          </div>
        );

      case 'scenarios':
        return (
          <div className="space-y-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#9FC5EF]">
              Live Scenario Explorer (Updates 3D Hall!)
            </div>
            <div className="space-y-2.5 rounded-lg border border-white/10 bg-white/95 p-3 text-[#142334]">
              <SliderControl
                id="j3d-gpu"
                label="GPU Workload"
                value={conditions.gpuUtilPct}
                min={15}
                max={100}
                unit="%"
                onChange={(v) => updateConditions({ gpuUtilPct: v })}
              />
              <SliderControl
                id="j3d-temp"
                label="Ambient Temp"
                value={conditions.ambientTempC}
                min={10}
                max={42}
                step={0.5}
                unit=" °C"
                tone="amber"
                onChange={(v) => updateConditions({ ambientTempC: v })}
              />
              <SliderControl
                id="j3d-ci"
                label="Grid Carbon"
                value={conditions.carbonIntensity}
                min={100}
                max={800}
                step={10}
                unit=" g/kWh"
                tone="teal"
                onChange={(v) => updateConditions({ carbonIntensity: v })}
              />
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['normal', 'moderate', 'severe'] as WaterStressLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setWaterStress(lvl)}
                  className={`rounded border py-1.5 text-[11px] font-semibold capitalize ${
                    conditions.waterStress === lvl
                      ? lvl === 'severe'
                        ? 'border-[#B43C3C] bg-[#B43C3C] text-white'
                        : 'border-[#2868B2] bg-[#2868B2] text-white'
                      : 'border-white/15 bg-white/5 text-[#CBD5E1]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
            <div className="rounded-lg border border-[#329A99]/40 bg-[#329A99]/15 p-2.5 text-[11px] text-[#E4F8F7]">
              <strong>Baseline ({STRATEGY_META[activeStrategyId].shortName})</strong> →{' '}
              <strong>Recommended ({STRATEGY_META[optimisation.recommendedStrategyId].shortName})</strong>
              <div className="mt-0.5 text-[10px] opacity-90">{optimisation.recommendedAction}</div>
            </div>
          </div>
        );

      case 'architecture':
        return (
          <div className="space-y-2.5">
            <p className="text-xs text-[#B9C7D8]">
              Actual implemented technology stack in this repository:
            </p>
            {[
              [Database, 'Google Borg 2011-2 CSV', 'CC BY 4.0 · 3,500 verified rows'],
              [Server, 'Python FastAPI + Pydantic v2', 'REST API · 4/4 pytest passing'],
              [Gauge, 'SQLAlchemy 2 + Alembic', backendStatus === 'connected' ? `Active: ${(backendHealth?.databaseDialect ?? 'SQLite').toUpperCase()} / Postgres-ready` : 'SQLite local / Postgres Docker'],
              [Cpu, 'Physics & Optimisation', 'Stull wet-bulb · weighted scorer'],
              [Radio, 'React 19 + Three.js + Recharts', 'Interactive 3D twin & analytics'],
            ].map(([IconComp, title, sub], i, arr) => {
              const Icon = IconComp as React.ComponentType<{ className?: string }>;
              return (
                <div key={title as string} className="space-y-1">
                  <div className="flex items-center gap-2.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2">
                    <Icon className="h-4 w-4 shrink-0 text-[#7FD3D2]" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">{title as string}</div>
                      <div className="text-[10px] text-[#94A8BF]">{sub as string}</div>
                    </div>
                  </div>
                  {i < arr.length - 1 && (
                    <div className="flex justify-center">
                      <ArrowRight className="h-3 w-3 rotate-90 text-[#6E63B8]" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );

      case 'validation':
        return (
          <div className="space-y-3">
            <div className="overflow-hidden rounded-lg border border-white/10">
              <img
                src="/assets/sensor-logger.jpg"
                alt="Reference industrial thermocouple data logger"
                className="h-24 w-full object-cover"
              />
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#E5B25D]">
              <Wrench className="h-3.5 w-3.5" /> Hardware Preparation &amp; Evidence Status
            </div>
            <div className="space-y-1.5 text-[11px]">
              {[
                ['Google Borg 2011-2 Trace', 'VERIFIED', 'text-[#58C295]'],
                ['Physics & Weighted Engine', 'IMPLEMENTED', 'text-[#8FC0F5]'],
                ['API Ingest (/api/sensors/ingest)', 'TESTED', 'text-[#58C295]'],
                ['ESP32 + Temp/RH/Power Rig', 'IN PREPARATION', 'text-[#E5B25D]'],
                ['Physical Sensor Readings', 'PLANNED', 'text-[#94A8BF]'],
              ].map(([label, status, cls]) => (
                <div
                  key={label}
                  className="flex items-center justify-between rounded border border-white/10 bg-white/5 px-2.5 py-1.5"
                >
                  <span className="text-[#DCE4EE]">{label}</span>
                  <span className={`text-[10px] font-bold ${cls}`}>{status}</span>
                </div>
              ))}
            </div>
            <p className="text-[10px] leading-relaxed text-[#94A8BF]">
              Planned physical sensors (SHT31 / DS18B20 / current &amp; flow) will stream via ESP32
              into the already-tested FastAPI endpoint for validation.
            </p>
          </div>
        );
    }
  };

  return (
    <aside className="flex max-h-[calc(100vh-170px)] w-[350px] flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0D1727]/88 text-white shadow-2xl backdrop-blur-md xl:w-[390px]">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="text-xs font-bold uppercase tracking-[0.08em] text-[#DCE4EE]">{area}</div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Collapse panel"
          className="rounded p-1 text-[#94A8BF] hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="overflow-y-auto p-4">{renderArea()}</div>
    </aside>
  );
};
