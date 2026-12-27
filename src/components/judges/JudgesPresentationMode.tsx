import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cpu,
  Database,
  Droplets,
  Flame,
  Gauge,
  Network,
  Play,
  Server,
  ShieldCheck,
  Thermometer,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { pravahaApi, type BackendScheduleResponse } from '../../api/pravahaApi';
import { STRATEGY_META } from '../../engine/coolingEngine';
import type {
  RackUnit,
  WaterStressLevel,
  WorkloadScheduleSummary,
} from '../../engine/types';
import { simulateWorkloadSchedule } from '../../engine/workloadEngine';
import { useSimulation } from '../../store/SimulationContext';

const SECTIONS = [
  { id: 0, code: '01', label: 'Infrastructure' },
  { id: 1, code: '02', label: 'Resources' },
  { id: 2, code: '03', label: 'Intelligence' },
  { id: 3, code: '04', label: 'Optimisation' },
  { id: 4, code: '05', label: 'Verdict' },
] as const;

const CHART_TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: '#11161F',
  borderColor: '#2B394D',
  color: '#ECF1F7',
  fontSize: '12px',
  borderRadius: '6px',
};

export const JudgesPresentationMode: React.FC = () => {
  const {
    judgesDemoOpen,
    setJudgesDemoOpen,
    facility,
    racks,
    history,
    alerts,
    conditions,
    updateConditions,
    setWaterStress,
    optimisation,
    activeStrategyId,
    commitOptimisationDecision,
    decisionHistory,
    borgSummary,
    backendStatus,
  } = useSimulation();

  const [step, setStep] = useState<number>(0);
  const mainRef = useRef<HTMLElement | null>(null);
  const [selectedRackId, setSelectedRackId] = useState<string>('R-A2');

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [step]);
  const [executedInfo, setExecutedInfo] = useState<{
    strategyName: string;
    timestamp: string;
    decisionCount: number;
  } | null>(null);
  const [backendSchedule, setBackendSchedule] = useState<BackendScheduleResponse | null>(null);
  const [scheduleSource, setScheduleSource] = useState<'backend-borg' | 'local-sim'>('local-sim');

  // Keyboard navigation strictly scoped to the 5 sections
  useEffect(() => {
    if (!judgesDemoOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setJudgesDemoOpen(false);
      else if (e.key === 'ArrowRight') setStep((s) => Math.min(SECTIONS.length - 1, s + 1));
      else if (e.key === 'ArrowLeft') setStep((s) => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [judgesDemoOpen, setJudgesDemoOpen]);

  // Load real Borg-trace-backed workload schedule when available (preserving backend logic)
  useEffect(() => {
    if (!judgesDemoOpen) return;
    if (backendStatus !== 'connected') {
      setBackendSchedule(null);
      setScheduleSource('local-sim');
      return;
    }
    let cancelled = false;
    pravahaApi
      .scheduleWorkloads(facility.id, conditions, activeStrategyId, true)
      .then((res) => {
        if (!cancelled) {
          setBackendSchedule(res);
          setScheduleSource(res.profileSource.toLowerCase().includes('borg') ? 'backend-borg' : 'local-sim');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBackendSchedule(null);
          setScheduleSource('local-sim');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    judgesDemoOpen,
    backendStatus,
    facility.id,
    activeStrategyId,
    conditions.ambientTempC,
    conditions.humidityPct,
    conditions.waterStress,
    conditions.carbonIntensity,
    conditions.cpuUtilPct,
    conditions.gpuUtilPct,
    conditions.deadlineTightness,
    conditions.coolingCapacityPct,
  ]);

  const schedule: WorkloadScheduleSummary = useMemo(() => {
    if (backendSchedule) return backendSchedule;
    return simulateWorkloadSchedule(facility, conditions, activeStrategyId);
  }, [backendSchedule, facility, conditions, activeStrategyId]);

  const latestTelemetry = history[history.length - 1];
  const waterCap = facility.waterCapLph[conditions.waterStress];
  const zoneA = racks.filter((r) => r.zone === 'A');
  const zoneB = racks.filter((r) => r.zone === 'B');
  const selectedRack: RackUnit = racks.find((r) => r.id === selectedRackId) ?? racks[0];

  const zoneAPowerKw = useMemo(
    () => Math.round(zoneA.reduce((acc, r) => acc + r.powerKw, 0) * 10) / 10,
    [zoneA]
  );
  const zoneBPowerKw = useMemo(
    () => Math.round(zoneB.reduce((acc, r) => acc + r.powerKw, 0) * 10) / 10,
    [zoneB]
  );

  // Derived diagnostic detections anchored directly to live system data
  const diagnostics = useMemo(() => {
    const items: {
      id: string;
      severity: 'critical' | 'warning' | 'info';
      title: string;
      evidence: string;
      whyItMatters: string;
      origin: 'Active Model Detection' | 'Simulated Telemetry Alert' | 'Illustrative Example';
    }[] = [];

    const infeasible = optimisation.ranked.filter((r) => !r.evaluation.feasible);
    if (infeasible.length > 0) {
      items.push({
        id: 'diag-water-block',
        severity: 'critical',
        title: `${infeasible.length} Cooling ${infeasible.length === 1 ? 'Strategy' : 'Strategies'} Blocked by Active Constraints`,
        evidence: infeasible
          .map((r) => `${r.evaluation.shortName}: ${r.evaluation.blockingReasons[0] ?? 'Constraint violation'}`)
          .join(' · '),
        whyItMatters:
          'Operating outside facility water-allocation or thermal headroom limits risks curtailment, chiller trips, or SLA throttling.',
        origin: 'Active Model Detection',
      });
    }

    const hotRacks = racks.filter((r) => r.inletTempC > 26.5);
    if (hotRacks.length > 0) {
      items.push({
        id: 'diag-thermal',
        severity: hotRacks.some((r) => r.inletTempC > 30) ? 'critical' : 'warning',
        title: `${hotRacks.length} Racks Above Optimal ASHRAE A1 Band (>26.5 °C)`,
        evidence: `Peak inlet ${Math.max(...hotRacks.map((r) => r.inletTempC)).toFixed(1)} °C on ${
          hotRacks.sort((a, b) => b.inletTempC - a.inletTempC)[0].label
        } (ASHRAE recommended max 27 °C).`,
        whyItMatters:
          'Elevated inlet temperatures raise server fan power, reduce thermal headroom for GPU bursts, and shorten component life.',
        origin: 'Simulated Telemetry Alert',
      });
    }

    if (conditions.gpuUtilPct >= 80 || conditions.coolingCapacityPct <= 85) {
      items.push({
        id: 'diag-bottleneck',
        severity: conditions.gpuUtilPct >= 90 ? 'critical' : 'warning',
        title: 'Compute / Cooling Capacity Bottleneck Detected',
        evidence: `GPU utilisation at ${conditions.gpuUtilPct}% with ${conditions.coolingCapacityPct}% rated cooling capacity available (peak 24h IT schedule: ${schedule.baselinePeakKw} kW / ${facility.maxItCapacityKw} kW cap).`,
        whyItMatters:
          'High concurrent GPU demand narrows thermal margin and increases risk of power-bus contention during peak daytime ambient conditions.',
        origin: 'Active Model Detection',
      });
    }

    if (conditions.carbonIntensity >= 480) {
      items.push({
        id: 'diag-carbon',
        severity: 'warning',
        title: 'Elevated Grid Carbon Window During Active Daytime Load',
        evidence: `Current intensity ${conditions.carbonIntensity} gCO₂e/kWh with ${schedule.flexibleJobsShifted} flexible batch ${
          schedule.flexibleJobsShifted === 1 ? 'job' : 'jobs'
        } eligible for shifting within SLA deadlines.`,
        whyItMatters:
          'Running deferrable GPU/CPU jobs during peak coal/gas dispatch amplifies emissions without accelerating critical SLA deadlines.',
        origin: 'Active Model Detection',
      });
    }

    const activeWarnings = alerts.filter((a) => a.severity === 'critical' || a.severity === 'warning');
    if (items.length === 0 && activeWarnings.length > 0) {
      activeWarnings.slice(0, 2).forEach((a) => {
        items.push({
          id: `diag-alert-${a.id}`,
          severity: a.severity === 'critical' ? 'critical' : 'warning',
          title: a.title,
          evidence: a.detail,
          whyItMatters: 'Flagged by continuous operational threshold monitoring.',
          origin: 'Simulated Telemetry Alert',
        });
      });
    }

    if (items.length === 0) {
      items.push({
        id: 'diag-nominal',
        severity: 'info',
        title: 'No Hard Constraint Violations Under Current Operating Point',
        evidence: `Active PUE ${optimisation.baseline.pue.toFixed(2)}, Water ${optimisation.baseline.waterConsumptionLph.toFixed(
          0
        )} / ${waterCap} L/hr, Inlet ${optimisation.baseline.inletTempC.toFixed(1)} °C.`,
        whyItMatters:
          'System still evaluates alternative cooling and scheduling profiles to identify lower-energy or lower-water operating points.',
        origin: 'Active Model Detection',
      });
    }

    // Add one explicitly labelled illustrative hardware-monitoring example if ESP32 is not yet attached
    items.push({
      id: 'diag-example-sensor',
      severity: 'info',
      title: 'Physical Differential-Pressure Sensor Check (Pending Hardware)',
      evidence: 'Illustrative example: live ESP32 differential-pressure & flow telemetry not yet connected.',
      whyItMatters:
        'Once assembled, physical sensors will validate modelled cooling-coil pressure drop and actual rack inlet distributions.',
      origin: 'Illustrative Example',
    });

    return items;
  }, [
    optimisation,
    racks,
    conditions.carbonIntensity,
    conditions.gpuUtilPct,
    conditions.coolingCapacityPct,
    schedule.flexibleJobsShifted,
    schedule.baselinePeakKw,
    facility.maxItCapacityKw,
    alerts,
    waterCap,
  ]);

  if (!judgesDemoOpen) return null;

  const isAlreadyActive = activeStrategyId === optimisation.recommendedStrategyId;
  const baselineMatchesExecuted =
    executedInfo !== null && activeStrategyId === optimisation.recommendedStrategyId;

  const handleExecuteRecommendation = () => {
    const res = commitOptimisationDecision('presentation', true);
    setExecutedInfo({
      strategyName: res.recommended.name,
      timestamp: new Date().toLocaleTimeString([], { hour12: false }),
      decisionCount: decisionHistory.length + 1,
    });
  };

  const rackHeatStyle = (tempC: number) => {
    if (tempC > 30) return 'border-[#C24E4E] bg-[#C24E4E]/15 text-[#F4C2C2]';
    if (tempC > 26.5) return 'border-[#C98A2E] bg-[#C98A2E]/15 text-[#F3D8AC]';
    return 'border-[#2D3C50] bg-[#141C27] text-[#C8D4E3]';
  };

  const waterConstraintChart = optimisation.ranked.map((r) => ({
    name: r.evaluation.shortName,
    waterLph: Math.round(r.evaluation.waterConsumptionLph),
    feasible: r.evaluation.feasible,
    inletTempC: r.evaluation.inletTempC,
  }));

  const verdictComparison = [
    {
      metric: 'Cooling (kW)',
      Baseline: optimisation.baseline.coolingPowerKw,
      Recommended: optimisation.recommended.coolingPowerKw,
    },
    {
      metric: 'Water (÷10 L/h)',
      Baseline: Math.round(optimisation.baseline.waterConsumptionLph / 10),
      Recommended: Math.round(optimisation.recommended.waterConsumptionLph / 10),
    },
    {
      metric: 'Carbon (kg/h)',
      Baseline: optimisation.baseline.carbonKgPerHr,
      Recommended: optimisation.recommended.carbonKgPerHr,
    },
    {
      metric: 'OpEx ($/h)',
      Baseline: optimisation.baseline.totalCostPerHr,
      Recommended: optimisation.recommended.totalCostPerHr,
    },
  ];

  const renderSection = () => {
    /* ═══════════════════════════════════════════════════════════════
       01 — INFRASTRUCTURE
    ═══════════════════════════════════════════════════════════════ */
    if (step === 0) {
      return (
        <div className="space-y-5">
          {/* Concise focal caption */}
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1E2734] pb-3.5">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5B9BF0]">
                01 · Infrastructure Architecture
              </div>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#ECF1F7] xl:text-[28px]">
                {facility.name}{' '}
                <span className="text-base font-normal text-[#7E8FA6]">
                  ({facility.id} · Conceptual Facility Profile)
                </span>
              </h1>
            </div>
            <div className="text-right text-xs text-[#8C9BAE]">
              <div>16 Racks · {facility.maxItCapacityKw} kW IT Cap · {facility.maxCoolingCapacityKw} kW Cooling Cap</div>
              <div className="text-[11px] text-[#6B7C93]">
                Physical ESP32 sensor rig: In Preparation (not yet connected)
              </div>
            </div>
          </div>

          {/* Primary Visual Focal Point: 3 Authentic Facility Photos */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              {
                img: '/assets/datacenter-interior.jpg',
                tag: 'COMPUTE HALL',
                title: 'Server Rack Aisles (Zones A & B)',
                meta: `8 GPU pods · 8 CPU/storage racks · ${(zoneAPowerKw + zoneBPowerKw).toFixed(1)} kW active`,
                credit: 'Wikimedia Commons · CC BY 2.0',
              },
              {
                img: '/assets/electrical-switchgear.jpg',
                tag: 'POWER DISTRIBUTION',
                title: 'UPS & PDU Electrical Train',
                meta: `UPS/PDU overhead ${(facility.powerOverheadFactor * 100).toFixed(0)}% · Total bus ${optimisation.baseline.totalPowerKw.toFixed(1)} kW`,
                credit: 'Wikimedia Commons · CC BY-SA 3.0',
              },
              {
                img: '/assets/chiller-plant.jpg',
                tag: 'COOLING INFRASTRUCTURE',
                title: `Heat Rejection (${STRATEGY_META[activeStrategyId].shortName})`,
                meta: `Cooling plant COP ${optimisation.baseline.cop.toFixed(2)} · Water cap ${waterCap} L/hr`,
                credit: 'Wikimedia Commons · CC BY-SA 4.0',
              },
            ].map((card) => (
              <figure
                key={card.title}
                className="overflow-hidden rounded-lg border border-[#243041] bg-[#121821]"
              >
                <div className="relative h-40 w-full overflow-hidden bg-[#0A0E14]">
                  <img
                    src={card.img}
                    alt={card.title}
                    className="h-full w-full object-cover object-center opacity-90"
                  />
                  <span className="absolute left-2.5 top-2.5 rounded bg-[#0B0F16]/85 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[#C6D4E6] backdrop-blur-[2px]">
                    {card.tag}
                  </span>
                </div>
                <figcaption className="p-3">
                  <div className="text-sm font-semibold text-[#ECF1F7]">{card.title}</div>
                  <div className="tabular-nums mt-0.5 text-xs text-[#95A6BA]">{card.meta}</div>
                  <div className="mt-1 text-[10px] text-[#64758C]">Reference photo · {card.credit}</div>
                </figcaption>
              </figure>
            ))}
          </div>

          {/* Technical Architecture Flow + Interactive Rack Mapping */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Clean Physical-to-System Engineering Flow */}
            <div className="rounded-lg border border-[#243041] bg-[#121821] p-4 lg:col-span-7">
              <div className="mb-3 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#95A6BA]">
                <span className="flex items-center gap-1.5">
                  <Network className="h-3.5 w-3.5 text-[#5B9BF0]" />
                  Physical Infrastructure → PRAVAHA System Architecture
                </span>
                <span className="text-[10px] font-normal normal-case text-[#6B7C93]">
                  End-to-end signal &amp; energy path
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  {
                    icon: Zap,
                    stage: '1. Power & Grid',
                    detail: `Utility feed → UPS/PDU · ${conditions.carbonIntensity} gCO₂e/kWh`,
                  },
                  {
                    icon: Server,
                    stage: '2. Compute Hall',
                    detail: `GPU-A/B & CPU pools · ${conditions.cpuUtilPct}% CPU / ${conditions.gpuUtilPct}% GPU`,
                  },
                  {
                    icon: Droplets,
                    stage: '3. Thermal Loop',
                    detail: `Chiller / cooling water · ${optimisation.baseline.waterConsumptionLph.toFixed(0)} L/hr`,
                  },
                  {
                    icon: Database,
                    stage: '4. Intelligence',
                    detail: `API (${backendStatus === 'connected' ? 'SQLite' : 'Local'}) + Borg trace + physics`,
                  },
                ].map((node, i) => {
                  const Icon = node.icon;
                  return (
                    <div
                      key={node.stage}
                      className="relative flex flex-col rounded border border-[#293649] bg-[#0F141C] p-3"
                    >
                      <div className="flex items-center justify-between">
                        <Icon className="h-4 w-4 text-[#5B9BF0]" strokeWidth={1.75} />
                        {i < 3 && (
                          <ArrowRight className="hidden h-3.5 w-3.5 text-[#495B73] sm:block" />
                        )}
                      </div>
                      <div className="mt-2 text-xs font-semibold text-[#E6EDF5]">{node.stage}</div>
                      <div className="mt-1 text-[11px] leading-snug text-[#8C9BAE]">{node.detail}</div>
                    </div>
                  );
                })}
              </div>

              {/* Compact Rack Cluster Selector */}
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded border border-[#222E3E] bg-[#0D1219] p-2.5">
                  <div className="mb-1.5 flex justify-between text-[10px] font-semibold uppercase tracking-wider text-[#8C9BAE]">
                    <span>Zone A · GPU Training / Inference</span>
                    <span className="tabular-nums">{zoneAPowerKw} kW</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {zoneA.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedRackId(r.id)}
                        className={`rounded border px-1.5 py-1 text-left text-[10px] transition-colors ${rackHeatStyle(
                          r.inletTempC
                        )} ${selectedRack.id === r.id ? 'ring-1 ring-[#ECF1F7]' : 'hover:border-[#5B9BF0]'}`}
                      >
                        <div className="font-semibold">{r.label}</div>
                        <div className="tabular-nums opacity-85">{r.inletTempC.toFixed(1)}°</div>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rounded border border-[#222E3E] bg-[#0D1219] p-2.5">
                  <div className="mb-1.5 flex justify-between text-[10px] font-semibold uppercase tracking-wider text-[#8C9BAE]">
                    <span>Zone B · CPU Compute / Storage</span>
                    <span className="tabular-nums">{zoneBPowerKw} kW</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {zoneB.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedRackId(r.id)}
                        className={`rounded border px-1.5 py-1 text-left text-[10px] transition-colors ${rackHeatStyle(
                          r.inletTempC
                        )} ${selectedRack.id === r.id ? 'ring-1 ring-[#ECF1F7]' : 'hover:border-[#5B9BF0]'}`}
                      >
                        <div className="font-semibold">{r.label}</div>
                        <div className="tabular-nums opacity-85">{r.inletTempC.toFixed(1)}°</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Selected Rack Telemetry Spec Sheet */}
            <div className="flex flex-col justify-between rounded-lg border border-[#243041] bg-[#121821] p-4 lg:col-span-5">
              <div>
                <div className="flex items-center justify-between border-b border-[#202A38] pb-2.5">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-widest text-[#7E8FA6]">
                      Annotated Asset · Click Rack to Switch
                    </div>
                    <div className="mt-0.5 text-base font-semibold text-[#ECF1F7]">
                      Rack {selectedRack.label}{' '}
                      <span className="text-xs font-normal text-[#8C9BAE]">
                        · Zone {selectedRack.zone} · {selectedRack.type.replace('-', ' ')}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      selectedRack.sensorStatus === 'fault'
                        ? 'bg-[#C24E4E]/20 text-[#F4C2C2]'
                        : selectedRack.sensorStatus === 'warning'
                          ? 'bg-[#C98A2E]/20 text-[#F3D8AC]'
                          : 'bg-[#1F2C3D] text-[#B8C7D9]'
                    }`}
                  >
                    {selectedRack.sensorStatus}
                  </span>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded border border-[#1E2836] bg-[#0E131B] p-2.5">
                    <dt className="text-[10px] uppercase text-[#7E8FA6]">Power Draw / Rated</dt>
                    <dd className="tabular-nums mt-0.5 text-sm font-semibold text-[#ECF1F7]">
                      {selectedRack.powerKw.toFixed(1)} / {selectedRack.ratedKw} kW
                    </dd>
                  </div>
                  <div className="rounded border border-[#1E2836] bg-[#0E131B] p-2.5">
                    <dt className="text-[10px] uppercase text-[#7E8FA6]">Cooling Demand</dt>
                    <dd className="tabular-nums mt-0.5 text-sm font-semibold text-[#ECF1F7]">
                      {selectedRack.coolingDemandKw.toFixed(1)} kWth ({selectedRack.coolingSharePct.toFixed(1)}%)
                    </dd>
                  </div>
                  <div className="rounded border border-[#1E2836] bg-[#0E131B] p-2.5">
                    <dt className="text-[10px] uppercase text-[#7E8FA6]">Inlet / Outlet Temp</dt>
                    <dd className="tabular-nums mt-0.5 text-sm font-semibold text-[#ECF1F7]">
                      {selectedRack.inletTempC.toFixed(1)} °C / {selectedRack.outletTempC.toFixed(1)} °C
                    </dd>
                  </div>
                  <div className="rounded border border-[#1E2836] bg-[#0E131B] p-2.5">
                    <dt className="text-[10px] uppercase text-[#7E8FA6]">Compute Utilisation</dt>
                    <dd className="tabular-nums mt-0.5 text-sm font-semibold text-[#ECF1F7]">
                      CPU {selectedRack.cpuUtilPct}% · GPU {selectedRack.gpuUtilPct}%
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-3 flex items-center gap-2 rounded border border-[#222E3E] bg-[#0E131B] px-3 py-2 text-[11px] text-[#8C9BAE]">
                <Clock className="h-3.5 w-3.5 shrink-0 text-[#5B9BF0]" />
                <span>
                  Last simulated sample: <strong className="tabular-nums text-[#DCE5EF]">{selectedRack.lastSampleAt}</strong> · Telemetry is physics-simulated, not hardware-measured.
                </span>
              </div>
            </div>
          </div>
        </div>
      );
    }

    /* ═══════════════════════════════════════════════════════════════
       02 — RESOURCES
    ═══════════════════════════════════════════════════════════════ */
    if (step === 1) {
      return (
        <div className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1E2734] pb-3.5">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5B9BF0]">
                02 · Resource Monitoring
              </div>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#ECF1F7] xl:text-[28px]">
                Time-series coupling across compute, power, cooling water and temperature.
              </h1>
            </div>
            <span className="rounded border border-[#2A3749] bg-[#141B25] px-2.5 py-1 text-[11px] text-[#9EB0C5]">
              Source: Simulated telemetry ({history.length} pts) · Workload ref: Google Borg 2011-2
            </span>
          </div>

          {/* Industrial KPI Strip with exact units */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {[
              {
                icon: Cpu,
                label: 'CPU / GPU Utilisation',
                value: `${conditions.cpuUtilPct}% / ${conditions.gpuUtilPct}%`,
                sub: `Active IT: ${(latestTelemetry?.itPowerKw ?? optimisation.baseline.totalPowerKw - optimisation.baseline.coolingPowerKw).toFixed(1)} kW`,
              },
              {
                icon: Zap,
                label: 'Total Facility Power',
                value: `${(latestTelemetry?.totalPowerKw ?? optimisation.baseline.totalPowerKw).toFixed(1)} kW`,
                sub: `Cooling: ${(latestTelemetry?.coolingPowerKw ?? optimisation.baseline.coolingPowerKw).toFixed(1)} kW · PUE ${(latestTelemetry?.pue ?? optimisation.baseline.pue).toFixed(2)}`,
              },
              {
                icon: Droplets,
                label: 'Water Consumption',
                value: `${(latestTelemetry?.waterFlowLph ?? optimisation.baseline.waterConsumptionLph).toFixed(0)} L/hr`,
                sub: `Cap ${waterCap} L/hr · WUE ${(latestTelemetry?.wue ?? optimisation.baseline.wue).toFixed(2)} L/kWh`,
              },
              {
                icon: Thermometer,
                label: 'Inlet / Ambient Temp',
                value: `${(latestTelemetry?.inletTempC ?? optimisation.baseline.inletTempC).toFixed(1)} °C`,
                sub: `Ambient ${conditions.ambientTempC.toFixed(1)} °C · RH ${conditions.humidityPct}%`,
              },
              {
                icon: Gauge,
                label: 'Grid Carbon Intensity',
                value: `${conditions.carbonIntensity} gCO₂e/kWh`,
                sub: `Rate: ${optimisation.baseline.carbonKgPerHr.toFixed(1)} kgCO₂e/hr`,
              },
            ].map((k) => {
              const Icon = k.icon;
              return (
                <div key={k.label} className="rounded-lg border border-[#243041] bg-[#121821] p-3.5">
                  <div className="flex items-center justify-between text-[11px] text-[#8C9BAE]">
                    <span className="truncate">{k.label}</span>
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[#5B9BF0]" strokeWidth={1.75} />
                  </div>
                  <div className="tabular-nums mt-1.5 text-lg font-semibold text-[#ECF1F7]">
                    {k.value}
                  </div>
                  <div className="tabular-nums mt-0.5 text-[11px] text-[#7E8FA6]">{k.sub}</div>
                </div>
              );
            })}
          </div>

          {/* Primary Focal Time-Series Chart: Power & Workload */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="rounded-lg border border-[#243041] bg-[#121821] p-4 lg:col-span-7">
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-[#ECF1F7]">
                    Electrical Power Trend — IT vs Cooling vs Total (kW)
                  </h2>
                  <p className="text-[11px] text-[#7E8FA6]">
                    Live timestamped telemetry demonstrating cooling demand scaling directly with IT load.
                  </p>
                </div>
              </div>
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={history} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#202A38" />
                    <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#8C9BAE' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#8C9BAE' }} unit=" kW" width={58} />
                    <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Area
                      isAnimationActive={false}
                      type="monotone"
                      dataKey="totalPowerKw"
                      name="Total Facility (kW)"
                      stroke="#5B9BF0"
                      fill="#5B9BF0"
                      fillOpacity={0.14}
                      strokeWidth={2}
                    />
                    <Area
                      isAnimationActive={false}
                      type="monotone"
                      dataKey="itPowerKw"
                      name="IT Load (kW)"
                      stroke="#8FA8C8"
                      fill="#8FA8C8"
                      fillOpacity={0.08}
                      strokeWidth={1.75}
                    />
                    <Area
                      isAnimationActive={false}
                      type="monotone"
                      dataKey="coolingPowerKw"
                      name="Cooling (kW)"
                      stroke="#C98A2E"
                      fill="#C98A2E"
                      fillOpacity={0.12}
                      strokeWidth={1.75}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Paired Water & Thermal Response Charts */}
            <div className="flex flex-col gap-4 lg:col-span-5">
              <div className="rounded-lg border border-[#243041] bg-[#121821] p-4">
                <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-[#CBD5E1]">
                  Cooling Water Flow vs Facility Cap (L/hr)
                </h2>
                <div className="h-[115px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={history} margin={{ top: 6, right: 10, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#202A38" />
                      <XAxis dataKey="time" tick={{ fontSize: 9, fill: '#7E8FA6' }} hide />
                      <YAxis tick={{ fontSize: 10, fill: '#8C9BAE' }} width={48} />
                      <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                      <ReferenceLine
                        y={waterCap}
                        stroke="#C24E4E"
                        strokeDasharray="4 4"
                        label={{ value: `Cap ${waterCap}`, fill: '#E59A9A', fontSize: 10, position: 'insideTopRight' }}
                      />
                      <Line
                        isAnimationActive={false}
                        type="monotone"
                        dataKey="waterFlowLph"
                        name="Water Flow (L/hr)"
                        stroke="#5B9BF0"
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-lg border border-[#243041] bg-[#121821] p-4">
                <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-[#CBD5E1]">
                  Server Inlet Temp (°C) &amp; Workload Utilisation (%)
                </h2>
                <div className="h-[115px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={history} margin={{ top: 6, right: 10, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#202A38" />
                      <XAxis dataKey="time" tick={{ fontSize: 9, fill: '#7E8FA6' }} />
                      <YAxis yAxisId="t" tick={{ fontSize: 10, fill: '#8C9BAE' }} domain={[16, 38]} width={34} />
                      <YAxis yAxisId="u" orientation="right" tick={{ fontSize: 10, fill: '#7E8FA6' }} domain={[0, 100]} width={34} />
                      <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                      <Line
                        isAnimationActive={false}
                        yAxisId="t"
                        type="monotone"
                        dataKey="inletTempC"
                        name="Inlet (°C)"
                        stroke="#C98A2E"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        isAnimationActive={false}
                        yAxisId="u"
                        type="monotone"
                        dataKey="workloadUtilPct"
                        name="Workload (%)"
                        stroke="#7E97B8"
                        strokeWidth={1.5}
                        dot={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>

          {/* Workload Distribution Footer Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#243041] bg-[#121821] px-4 py-2.5 text-xs text-[#9EB0C5]">
            <div className="flex flex-wrap items-center gap-4">
              <span>
                <strong className="text-[#ECF1F7]">Zone A (GPU Pods):</strong>{' '}
                <span className="tabular-nums">{zoneAPowerKw} kW</span>
              </span>
              <span>
                <strong className="text-[#ECF1F7]">Zone B (CPU/Storage):</strong>{' '}
                <span className="tabular-nums">{zoneBPowerKw} kW</span>
              </span>
              <span>
                <strong className="text-[#ECF1F7]">Water Stress Regime:</strong>{' '}
                <span className="capitalize text-[#DCE5EF]">{conditions.waterStress}</span>
              </span>
            </div>
            <span className="text-[11px] text-[#7E8FA6]">
              Google Borg 2011-2 trace loaded:{' '}
              {borgSummary
                ? `${borgSummary.counts.taskUsageRows.toLocaleString()} task rows · ${borgSummary.counts.jobEventRows.toLocaleString()} job events`
                : 'Offline local sample'}
            </span>
          </div>
        </div>
      );
    }

    /* ═══════════════════════════════════════════════════════════════
       03 — INTELLIGENCE
    ═══════════════════════════════════════════════════════════════ */
    if (step === 2) {
      return (
        <div className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1E2734] pb-3.5">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5B9BF0]">
                03 · Diagnostic Intelligence Layer
              </div>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#ECF1F7] xl:text-[28px]">
                Automated detection of resource inefficiencies, thermal risks and cooling limits.
              </h1>
            </div>
            <span className="text-xs text-[#8C9BAE]">
              Active baseline: <strong className="text-[#ECF1F7]">{STRATEGY_META[activeStrategyId].name}</strong>
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left Focal Visual: Constraint Violation Bar Chart */}
            <div className="space-y-4 lg:col-span-6">
              <div className="rounded-lg border border-[#243041] bg-[#121821] p-4">
                <div className="mb-2 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-[#ECF1F7]">
                      Water Constraint Screening Across Cooling Options (L/hr)
                    </h2>
                    <p className="text-[11px] text-[#7E8FA6]">
                      Crimson bars exceed the active {conditions.waterStress}-stress cap ({waterCap} L/hr) and are blocked by the safety filter.
                    </p>
                  </div>
                </div>
                <div className="h-[235px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={waterConstraintChart} margin={{ top: 10, right: 14, left: -6, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#202A38" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#CBD5E1' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#8C9BAE' }} unit=" L" width={54} />
                      <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                      <ReferenceLine
                        y={waterCap}
                        stroke="#C24E4E"
                        strokeDasharray="4 4"
                        label={{ value: `Cap ${waterCap} L/hr`, fill: '#E59A9A', fontSize: 10, position: 'top' }}
                      />
                      <Bar isAnimationActive={false} dataKey="waterLph" name="Water Demand (L/hr)" radius={[3, 3, 0, 0]}>
                        {waterConstraintChart.map((entry) => (
                          <Cell
                            key={entry.name}
                            fill={entry.feasible ? '#3A7BD5' : '#C24E4E'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Highlighted Thermal Rack Map */}
              <div className="rounded-lg border border-[#243041] bg-[#121821] p-4">
                <div className="mb-2 flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[#CBD5E1]">
                    <Flame className="h-3.5 w-3.5 text-[#C98A2E]" />
                    Thermal Hotspot Overlay (Inlet °C)
                  </span>
                  <div className="flex items-center gap-3 text-[10px] text-[#8C9BAE]">
                    <span className="flex items-center gap-1">
                      <span className="h-2 w-2 rounded-sm bg-[#2D3C50]" /> Nominal ≤26.5°
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="h-2 w-2 rounded-sm bg-[#C98A2E]" /> Warm &gt;26.5°
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="h-2 w-2 rounded-sm bg-[#C24E4E]" /> Critical &gt;30°
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-8 gap-1.5">
                  {racks.map((r) => (
                    <div
                      key={r.id}
                      className={`rounded border px-1.5 py-2 text-center text-[10px] ${rackHeatStyle(r.inletTempC)}`}
                    >
                      <div className="font-semibold">{r.label}</div>
                      <div className="tabular-nums mt-0.5">{r.inletTempC.toFixed(1)}°</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Panel: Structured Diagnostic Ledger */}
            <div className="rounded-lg border border-[#243041] bg-[#121821] p-4 lg:col-span-6">
              <div className="mb-3 flex items-center justify-between border-b border-[#202A38] pb-2">
                <h2 className="text-sm font-semibold text-[#ECF1F7]">
                  Identified Conditions &amp; Root-Cause Context
                </h2>
                <span className="text-[11px] text-[#7E8FA6]">
                  Rule-based &amp; physics checks (not an opaque ML black box)
                </span>
              </div>

              <div className="space-y-3">
                {diagnostics.map((d) => (
                  <div
                    key={d.id}
                    className={`rounded-md border p-3.5 ${
                      d.severity === 'critical'
                        ? 'border-[#C24E4E]/50 bg-[#1B1316]'
                        : d.severity === 'warning'
                          ? 'border-[#C98A2E]/45 bg-[#191610]'
                          : 'border-[#263244] bg-[#0F151E]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {d.severity === 'critical' ? (
                          <XCircle className="h-4 w-4 shrink-0 text-[#C24E4E]" />
                        ) : d.severity === 'warning' ? (
                          <AlertTriangle className="h-4 w-4 shrink-0 text-[#C98A2E]" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#5B9BF0]" />
                        )}
                        <span className="text-xs font-semibold text-[#ECF1F7]">{d.title}</span>
                      </div>
                      <span className="rounded border border-[#2C3A4E] bg-[#0B0F16] px-2 py-0.5 text-[10px] font-medium text-[#A9B9CE]">
                        {d.origin}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-[#CBD5E1]">
                      <span className="font-medium text-[#8C9BAE]">Evidence:</span> {d.evidence}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#8C9BAE]">
                      <span className="font-medium text-[#A9B9CE]">Why it requires attention:</span>{' '}
                      {d.whyItMatters}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }

    /* ═══════════════════════════════════════════════════════════════
       04 — OPTIMISATION
    ═══════════════════════════════════════════════════════════════ */
    if (step === 3) {
      return (
        <div className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1E2734] pb-3.5">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5B9BF0]">
                04 · Optimisation Engine
              </div>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#ECF1F7] xl:text-[28px]">
                Joint cooling selection and deadline-safe workload scheduling.
              </h1>
            </div>
            <span className="rounded border border-[#2A3749] bg-[#141B25] px-2.5 py-1 text-[11px] text-[#9EB0C5]">
              Schedule source:{' '}
              {scheduleSource === 'backend-borg'
                ? 'Backend Google Borg 2011-2 Trace'
                : 'Local Simulation Engine'}
            </span>
          </div>

          {/* Interactive Scenario Controls Strip */}
          <div className="grid grid-cols-1 gap-4 rounded-lg border border-[#243041] bg-[#121821] p-4 md:grid-cols-12">
            <div className="md:col-span-4">
              <div className="flex justify-between text-xs">
                <label htmlFor="wk-gpu" className="text-[#CBD5E1]">
                  GPU Workload Demand
                </label>
                <span className="tabular-nums font-semibold text-[#ECF1F7]">{conditions.gpuUtilPct}%</span>
              </div>
              <input
                id="wk-gpu"
                type="range"
                min={20}
                max={100}
                value={conditions.gpuUtilPct}
                onChange={(e) => updateConditions({ gpuUtilPct: Number(e.target.value) })}
                className="mt-2 w-full accent-[#3A7BD5]"
              />
            </div>
            <div className="md:col-span-4">
              <div className="flex justify-between text-xs">
                <label htmlFor="wk-temp" className="text-[#CBD5E1]">
                  Ambient Dry-Bulb Temp
                </label>
                <span className="tabular-nums font-semibold text-[#ECF1F7]">
                  {conditions.ambientTempC.toFixed(1)} °C
                </span>
              </div>
              <input
                id="wk-temp"
                type="range"
                min={12}
                max={42}
                step={0.5}
                value={conditions.ambientTempC}
                onChange={(e) => updateConditions({ ambientTempC: Number(e.target.value) })}
                className="mt-2 w-full accent-[#3A7BD5]"
              />
            </div>
            <div className="md:col-span-4">
              <div className="text-xs text-[#CBD5E1]">Water Availability Constraint</div>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {(['normal', 'moderate', 'severe'] as WaterStressLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setWaterStress(lvl)}
                    className={`rounded border py-1 text-xs font-medium capitalize transition-colors ${
                      conditions.waterStress === lvl
                        ? 'border-[#3A7BD5] bg-[#3A7BD5] text-white'
                        : 'border-[#2D3A4D] bg-[#0D1219] text-[#9EB0C5] hover:text-white'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Primary Focal Visual: 24-Hour Workload Schedule Before vs After */}
            <div className="rounded-lg border border-[#243041] bg-[#121821] p-4 lg:col-span-7">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#ECF1F7]">
                    24-Hour Workload Scheduling: Baseline vs Carbon-Aware Proposal
                  </h2>
                  <p className="text-[11px] text-[#7E8FA6]">
                    {schedule.flexibleJobsShifted} flexible job{schedule.flexibleJobsShifted === 1 ? '' : 's'} shifted to lower-carbon/cooler windows ·{' '}
                    {schedule.allDeadlinesMet ? 'All SLA deadlines preserved.' : 'Check deadline warning.'}
                  </p>
                </div>
                <span className="tabular-nums text-[11px] font-medium text-[#8C9BAE]">
                  24h Carbon: {schedule.carbonDeltaPct > 0 ? '+' : ''}
                  {schedule.carbonDeltaPct}% · Peak: {schedule.peakKwDeltaPct > 0 ? '+' : ''}
                  {schedule.peakKwDeltaPct}%
                </span>
              </div>
              <div className="h-[245px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={schedule.hourly} margin={{ top: 8, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#202A38" />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#8C9BAE' }} interval={2} />
                    <YAxis yAxisId="kw" tick={{ fontSize: 10, fill: '#8C9BAE' }} unit=" kW" width={66} />
                    <YAxis yAxisId="c" orientation="right" tick={{ fontSize: 10, fill: '#7E8FA6' }} unit=" g" width={46} />
                    <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      isAnimationActive={false}
                      yAxisId="kw"
                      dataKey="baselineKw"
                      name="Baseline Load (kW)"
                      fill="#4A5A70"
                      radius={[2, 2, 0, 0]}
                    />
                    <Bar
                      isAnimationActive={false}
                      yAxisId="kw"
                      dataKey="proposedKw"
                      name="Proposed Load (kW)"
                      fill="#3A7BD5"
                      radius={[2, 2, 0, 0]}
                    />
                    <Line
                      isAnimationActive={false}
                      yAxisId="c"
                      type="monotone"
                      dataKey="carbonIntensity"
                      name="Grid Carbon (g/kWh)"
                      stroke="#C98A2E"
                      strokeWidth={1.75}
                      dot={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Recommendation vs Execution Card */}
            <div className="flex flex-col justify-between gap-3 rounded-lg border border-[#243041] bg-[#121821] p-4 lg:col-span-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-[#5B9BF0]">
                    Cooling Strategy Selection
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                      baselineMatchesExecuted || isAlreadyActive
                        ? 'bg-[#4F9D7E]/20 text-[#9AD3BC]'
                        : 'bg-[#C98A2E]/20 text-[#F3D8AC]'
                    }`}
                  >
                    {baselineMatchesExecuted
                      ? 'Executed (Simulation)'
                      : isAlreadyActive
                        ? 'Active Baseline'
                        : 'Recommended · Not Executed'}
                  </span>
                </div>

                <h3 className="mt-2 text-lg font-semibold text-[#ECF1F7]">
                  {optimisation.recommended.name}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#9EB0C5]">
                  {optimisation.whyRecommended[0] ?? optimisation.recommendedAction}
                </p>

                <div className="mt-3 divide-y divide-[#1E2734] rounded border border-[#202A38] bg-[#0E131B] px-3 text-xs">
                  {optimisation.ranked.slice(0, 5).map((r) => (
                    <div key={r.evaluation.id} className="flex items-center justify-between py-2">
                      <span
                        className={
                          r.evaluation.id === optimisation.recommendedStrategyId
                            ? 'font-semibold text-[#ECF1F7]'
                            : 'text-[#9EB0C5]'
                        }
                      >
                        {r.evaluation.shortName}
                      </span>
                      <div className="tabular-nums flex items-center gap-3 text-[11px]">
                        <span className="text-[#7E8FA6]">{r.evaluation.waterConsumptionLph.toFixed(0)} L/h</span>
                        <span className="text-[#7E8FA6]">{r.evaluation.inletTempC.toFixed(1)} °C</span>
                        <span
                          className={`w-16 text-right font-medium ${
                            r.evaluation.feasible ? 'text-[#DCE5EF]' : 'text-[#E59A9A]'
                          }`}
                        >
                          {r.evaluation.feasible ? `PUE ${r.evaluation.pue.toFixed(2)}` : 'Blocked'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleExecuteRecommendation}
                  disabled={isAlreadyActive && !executedInfo}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#3A7BD5] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2E6AC0] disabled:bg-[#243246] disabled:text-[#8C9BAE]"
                >
                  <Play className="h-3.5 w-3.5" />
                  {baselineMatchesExecuted
                    ? `Applied to Active Simulation (${executedInfo?.timestamp})`
                    : isAlreadyActive
                      ? 'Active Strategy Already Matches Recommendation'
                      : `Execute Recommendation in Simulation`}
                </button>
                <p className="text-[10px] leading-snug text-[#74869D]">
                  Executing applies the strategy to PRAVAHA&apos;s software simulation and persists an audit row to Decision History
                  {backendStatus === 'connected' ? ' (SQLite)' : ' (local session)'}. No physical equipment is switched.
                </p>
              </div>
            </div>
          </div>
        </div>
      );
    }

    /* ═══════════════════════════════════════════════════════════════
       05 — VERDICT
    ═══════════════════════════════════════════════════════════════ */
    const safetyPassCount = optimisation.safetyChecks.filter((c) => c.status === 'pass').length;

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1E2734] pb-3.5">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5B9BF0]">
              05 · Operational Verdict &amp; Governance
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#ECF1F7] xl:text-[28px]">
              Verified resource impact, constraint status and honest data provenance.
            </h1>
          </div>
          <div className="flex items-center gap-2 rounded border border-[#2A3749] bg-[#141B25] px-3 py-1.5 text-xs text-[#DCE5EF]">
            <ShieldCheck className="h-4 w-4 text-[#5B9BF0]" />
            <span>
              Constraints: <strong>{safetyPassCount}/{optimisation.safetyChecks.length} Passed</strong>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Primary Focal Visual: Baseline vs Recommended Comparison */}
          <div className="rounded-lg border border-[#243041] bg-[#121821] p-4 lg:col-span-7">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#ECF1F7]">
                  Baseline ({optimisation.baseline.shortName}) vs Recommended ({optimisation.recommended.shortName})
                </h2>
                <p className="text-[11px] text-[#7E8FA6]">
                  Calculated hourly snapshot under active conditions ({conditions.gpuUtilPct}% GPU · {conditions.ambientTempC.toFixed(1)} °C · {conditions.waterStress} water).
                </p>
              </div>
              <div className="tabular-nums text-[11px] text-[#9EB0C5]">
                PUE <strong className="text-[#ECF1F7]">{optimisation.baseline.pue.toFixed(2)} → {optimisation.recommended.pue.toFixed(2)}</strong>
                {' · '}
                WUE <strong className="text-[#ECF1F7]">{optimisation.baseline.wue.toFixed(2)} → {optimisation.recommended.wue.toFixed(2)}</strong>
              </div>
            </div>
            <div className="h-[225px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={verdictComparison} margin={{ top: 8, right: 16, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#202A38" />
                  <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#CBD5E1' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#8C9BAE' }} width={46} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar isAnimationActive={false} dataKey="Baseline" fill="#53647B" radius={[3, 3, 0, 0]} />
                  <Bar isAnimationActive={false} dataKey="Recommended" fill="#3A7BD5" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Constraint Satisfaction Strip */}
            <div className="mt-4 border-t border-[#1E2734] pt-3">
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-[#8C9BAE]">
                Operational Constraint Satisfaction Matrix
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {optimisation.safetyChecks.map((chk) => (
                  <div
                    key={chk.id}
                    className="flex items-center justify-between gap-2 rounded border border-[#202A38] bg-[#0E131B] px-2.5 py-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-[#DCE5EF]">{chk.label}</div>
                      <div className="tabular-nums truncate text-[10px] text-[#7E8FA6]">
                        {chk.actualText} (limit {chk.limitText})
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                        chk.status === 'pass'
                          ? 'bg-[#4F9D7E]/20 text-[#9AD3BC]'
                          : chk.status === 'warning'
                            ? 'bg-[#C98A2E]/20 text-[#F3D8AC]'
                            : 'bg-[#C24E4E]/20 text-[#F4C2C2]'
                      }`}
                    >
                      {chk.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Panel: Trade-Offs + 4-Tier Provenance */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-lg border border-[#243041] bg-[#121821] p-4">
              <div className="text-[10px] font-semibold uppercase tracking-widest text-[#5B9BF0]">
                Resources Improved (Calculated)
              </div>
              {optimisation.improvedResources.length === 0 ? (
                <p className="mt-1.5 text-xs text-[#8C9BAE]">
                  Active baseline already matches the top feasible strategy.
                </p>
              ) : (
                <div className="mt-2 space-y-1.5 text-xs">
                  {optimisation.improvedResources.slice(0, 5).map((d) => (
                    <div key={d.metric} className="flex justify-between gap-2">
                      <span className="text-[#CBD5E1]">{d.metric}</span>
                      <span className="tabular-nums font-semibold text-[#ECF1F7]">
                        {d.delta > 0 ? '+' : ''}
                        {d.delta} {d.unit === 'ratio' ? '' : d.unit} ({d.deltaPct > 0 ? '+' : ''}
                        {d.deltaPct}%)
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-3.5 border-t border-[#202A38] pt-3 text-[10px] font-semibold uppercase tracking-widest text-[#C98A2E]">
                Trade-Offs / Worsened
              </div>
              {optimisation.worsenedResources.length === 0 ? (
                <p className="mt-1.5 text-xs text-[#8C9BAE]">
                  No negative resource trade-offs relative to current baseline.
                </p>
              ) : (
                <div className="mt-2 space-y-1.5 text-xs">
                  {optimisation.worsenedResources.map((d) => (
                    <div key={d.metric} className="flex justify-between gap-2">
                      <span className="text-[#CBD5E1]">{d.metric}</span>
                      <span className="tabular-nums font-semibold text-[#F3D8AC]">
                        {d.delta > 0 ? '+' : ''}
                        {d.delta} {d.unit === 'ratio' ? '' : d.unit} ({d.deltaPct > 0 ? '+' : ''}
                        {d.deltaPct}%)
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-3.5 border-t border-[#202A38] pt-3 text-[11px] text-[#9EB0C5]">
                <strong className="text-[#ECF1F7]">Workload SLA Verdict:</strong>{' '}
                {schedule.allDeadlinesMet ? 'All deadlines met' : 'Deadline risk detected'} ·{' '}
                {schedule.flexibleJobsShifted} flexible jobs shifted · 24h carbon{' '}
                <span className="tabular-nums font-medium text-[#ECF1F7]">
                  {schedule.carbonDeltaPct > 0 ? '+' : ''}
                  {schedule.carbonDeltaPct}%
                </span>
                .
              </div>
            </div>

            <div className="rounded-lg border border-[#243041] bg-[#121821] p-4 text-[11px]">
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-[#8C9BAE]">
                Data Provenance &amp; Integrity Ledger
              </div>
              <div className="space-y-1.5 text-[#9EB0C5]">
                <div className="flex justify-between gap-2">
                  <span>Google Borg 2011-2 trace</span>
                  <span className="font-medium text-[#ECF1F7]">Measured / Historical</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>PUE, WUE, Carbon, OpEx &amp; Optimiser</span>
                  <span className="font-medium text-[#5B9BF0]">Calculated Model</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Rack telemetry &amp; diurnal curves</span>
                  <span className="font-medium text-[#C8D4E3]">Simulated Data</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>ESP32 physical sensor rig</span>
                  <span className="font-medium text-[#C98A2E]">Planned Hardware</span>
                </div>
                <div className="flex justify-between gap-2 border-t border-[#202A38] pt-1.5 text-[10px]">
                  <span>Backend persistence</span>
                  <span>
                    {backendStatus === 'connected'
                      ? `Connected · ${decisionHistory.length} decisions logged`
                      : 'Local session fallback'}
                  </span>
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
      aria-label="PRAVAHA Data Centre Intelligence Walkthrough"
      className="fixed inset-0 z-[100] flex flex-col bg-[#0C1016] text-[#ECF1F7]"
    >
      {/* Minimal Industrial Header — Exactly 5 Sections */}
      <header className="relative flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#1E2734] bg-[#090D12] px-5 lg:px-8">
        <div className="flex items-center gap-2.5">
          <Activity className="h-4 w-4 text-[#5B9BF0]" strokeWidth={2} />
          <span className="text-sm font-semibold tracking-[0.14em] text-[#ECF1F7]">PRAVAHA</span>
          <span className="hidden text-xs text-[#6B7C93] xl:inline">
            · Data Centre Intelligence
          </span>
        </div>

        <nav aria-label="Walkthrough sections" className="flex items-center gap-1">
          {SECTIONS.map((sec) => {
            const active = sec.id === step;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setStep(sec.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors lg:px-3 ${
                  active
                    ? 'bg-[#182334] text-[#ECF1F7] ring-1 ring-[#3A7BD5]/70'
                    : 'text-[#8C9BAE] hover:bg-[#131A24] hover:text-[#DCE5EF]'
                }`}
              >
                <span className="mr-1.5 font-mono text-[10px] text-[#5B9BF0]">{sec.code}</span>
                <span className="hidden md:inline">{sec.label}</span>
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => setJudgesDemoOpen(false)}
          aria-label="Exit Judges Presentation Mode"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#2B3749] bg-[#121821] px-3 text-xs font-medium text-[#DCE5EF] transition-colors hover:border-[#5B9BF0] hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
          <span>Exit</span>
        </button>

        {/* Subtle progress rail */}
        <div className="absolute inset-x-0 bottom-0 h-[2px] bg-[#18202C]">
          <div
            className="h-full bg-[#3A7BD5] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Main Focal Stage */}
      <main ref={mainRef} className="flex-1 overflow-y-auto px-5 py-6 lg:px-10 lg:py-7">
        <div key={step} className="mx-auto w-full max-w-[1380px]">
          {renderSection()}
        </div>
      </main>

      {/* Bottom Step Controller */}
      <footer className="flex h-13 shrink-0 items-center justify-between border-t border-[#1E2734] bg-[#090D12] px-5 lg:px-8">
        <button
          type="button"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#2B3749] bg-[#121821] px-3 text-xs font-medium text-[#DCE5EF] hover:border-[#5B9BF0] disabled:opacity-35"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Previous
        </button>

        <div className="tabular-nums text-xs text-[#7E8FA6]">
          {SECTIONS[step].code} / 05 · {SECTIONS[step].label}
        </div>

        <button
          type="button"
          disabled={step === SECTIONS.length - 1}
          onClick={() => setStep((s) => Math.min(SECTIONS.length - 1, s + 1))}
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#3A7BD5] px-4 text-xs font-medium text-white hover:bg-[#2E6AC0] disabled:opacity-35"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </footer>
    </div>
  );
};
