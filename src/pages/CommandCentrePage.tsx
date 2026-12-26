import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CloudFog,
  Cpu,
  Droplets,
  Gauge,
  Thermometer,
  Wind,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { METRIC_DEFINITIONS } from '../engine/accountingEngine';
import { STRATEGY_META } from '../engine/coolingEngine';
import { useSimulation } from '../store/SimulationContext';

export const CommandCentrePage: React.FC = () => {
  const {
    facility,
    history,
    alerts,
    conditions,
    activeStrategyId,
    optimisation,
    setActivePage,
    setWaterStress,
    backendStatus,
    backendHealth,
    backendError,
    refreshBackend,
    presentationOpen,
  } = useSimulation();

  const latest = history[history.length - 1];
  const waterCap = facility.waterCapLph[conditions.waterStress];
  const activeStrategy = STRATEGY_META[activeStrategyId];
  const recommendedMeta = STRATEGY_META[optimisation.recommendedStrategyId];
  const strategyDiffers = optimisation.recommendedStrategyId !== activeStrategyId;

  const powerBreakdown = [
    {
      name: 'IT Compute',
      kw: latest.itPowerKw,
    },
    {
      name: 'Cooling',
      kw: latest.coolingPowerKw,
    },
    {
      name: 'UPS / Aux',
      kw: Math.max(0, Math.round((latest.totalPowerKw - latest.itPowerKw - latest.coolingPowerKw) * 10) / 10),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Backend Connection & Provenance Strip (compact in Presentation View) */}
      {presentationOpen ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-[#DFE4EA] bg-white px-3.5 py-2 text-[11px] text-[#495B6E]">
          <StatusBadge variant={backendStatus === 'connected' ? 'ok' : 'warn'}>
            {backendStatus === 'connected' ? 'LIVE DATA BACKEND' : 'SIMULATION FALLBACK'}
          </StatusBadge>
          <StatusBadge variant="info">PHYSICS TELEMETRY SIMULATION</StatusBadge>
          {backendHealth && backendHealth.borgUsageRows > 0 && (
            <StatusBadge variant="teal">
              GOOGLE BORG 2011-2 TRACE ({backendHealth.borgUsageRows.toLocaleString()} rows)
            </StatusBadge>
          )}
        </div>
      ) : (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3.5 py-2 text-[11px] ${
            backendStatus === 'connected'
              ? 'border-[#BDE0DF] bg-[#F2FAF9] text-[#204E4E]'
              : backendStatus === 'connecting'
                ? 'border-[#DFE4EA] bg-[#F8FAFC] text-[#495B6E]'
                : 'border-[#EED3A3] bg-[#FFFBF2] text-[#7A4B0A]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              variant={
                backendStatus === 'connected'
                  ? 'ok'
                  : backendStatus === 'connecting'
                    ? 'neutral'
                    : 'warn'
              }
            >
              {backendStatus === 'connected'
                ? `LIVE API (${backendHealth?.databaseDialect.toUpperCase() ?? 'DB'})`
                : backendStatus === 'connecting'
                  ? 'CONNECTING BACKEND…'
                  : 'OFFLINE · LOCAL SIMULATION'}
            </StatusBadge>
            <StatusBadge variant="info">SIMULATION: PHYSICS TELEMETRY</StatusBadge>
            {backendHealth && backendHealth.borgUsageRows > 0 && (
              <StatusBadge variant="teal">
                DATASET: BORG 2011-2 ({backendHealth.borgUsageRows.toLocaleString()} rows)
              </StatusBadge>
            )}
            <span className="text-[11px]">
              {backendStatus === 'connected'
                ? `Persisted in ${backendHealth?.usingSqliteFallback ? 'local SQLite fallback' : backendHealth?.databaseDialect} · ${backendHealth?.telemetryCount ?? 0} telemetry pts, ${backendHealth?.decisionsCount ?? 0} decisions, ${backendHealth?.scenariosCount ?? 0} scenarios.`
                : backendStatus === 'offline'
                  ? `Backend unreachable (${backendError ?? 'network error'}). Showing transparent client-side simulation fallback.`
                  : 'Querying FastAPI health, DB telemetry, and Google Borg dataset provenance…'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void refreshBackend()}
            className="rounded border border-current/25 bg-white/70 px-2 py-0.5 font-semibold hover:bg-white"
          >
            Retry Sync
          </button>
        </div>
      )}

      {/* Context Banner */}
      <div className="grid grid-cols-1 gap-4 rounded-md border border-[#DFE4EA] bg-white p-4 lg:grid-cols-12">
        <div className="flex flex-col justify-between lg:col-span-8">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge variant="info">SIMULATED DATA</StatusBadge>
              <StatusBadge variant="teal">ACTIVE: {activeStrategy.shortName.toUpperCase()} COOLING</StatusBadge>
              <StatusBadge
                variant={
                  conditions.waterStress === 'severe'
                    ? 'crit'
                    : conditions.waterStress === 'moderate'
                      ? 'warn'
                      : 'ok'
                }
              >
                WATER STRESS: {conditions.waterStress.toUpperCase()}
              </StatusBadge>
            </div>
            <h1 className="mt-2.5 text-lg font-semibold tracking-tight text-[#202C3A]">
              {facility.name} ({facility.id})
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#687789]">
              {facility.description} PRAVAHA evaluates energy, cooling, water, carbon, thermal
              safety, and compute deadlines together rather than optimising cooling electricity alone.
            </p>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#687789]">
              Water Scenario:
            </span>
            {(['normal', 'moderate', 'severe'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setWaterStress(lvl)}
                className={`rounded border px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                  conditions.waterStress === lvl
                    ? 'border-[#2868B2] bg-[#2868B2] text-white'
                    : 'border-[#CBD5E1] bg-white text-[#495B6E] hover:bg-[#F4F6F8]'
                }`}
              >
                {lvl}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setActivePage('resource')}
              className="ml-auto inline-flex items-center gap-1.5 rounded border border-[#2868B2] bg-[#EBF2FA] px-3 py-1 text-xs font-semibold text-[#2868B2] hover:bg-[#DCE8F6]"
            >
              Open Decision Engine
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="relative overflow-hidden rounded border border-[#DFE4EA] lg:col-span-4">
          <img
            src={facility.heroImage}
            alt={`Authentic reference photo for ${facility.name}`}
            className="h-36 w-full object-cover lg:h-full"
          />
          <div className="absolute inset-x-0 bottom-0 bg-[#142334]/85 px-2.5 py-1.5 text-[10px] text-[#E2E8F0]">
            Reference Photo · {facility.region}
          </div>
        </div>
      </div>

      {/* 9 Mandatory Operational KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <KpiCard
          label="IT Energy"
          value={latest.itPowerKw.toFixed(1)}
          unit="kW"
          sublabel={`${Math.round((latest.itPowerKw / facility.maxItCapacityKw) * 100)}% of ${facility.maxItCapacityKw} kW max`}
          status={latest.itPowerKw > facility.maxItCapacityKw * 0.88 ? 'warning' : 'normal'}
          tooltipDesc={METRIC_DEFINITIONS.itEnergy.description}
          tooltipFormula={METRIC_DEFINITIONS.itEnergy.formula}
          icon={<Zap className="h-4 w-4" strokeWidth={1.75} />}
        />
        <KpiCard
          label="Cooling Energy"
          value={latest.coolingPowerKw.toFixed(1)}
          unit="kW"
          sublabel={`Plant COP ${optimisation.baseline.cop.toFixed(2)} (${activeStrategy.shortName})`}
          status={latest.coolingPowerKw > facility.maxCoolingCapacityKw * 0.82 ? 'warning' : 'teal'}
          tooltipDesc={METRIC_DEFINITIONS.coolingEnergy.description}
          tooltipFormula={METRIC_DEFINITIONS.coolingEnergy.formula}
          icon={<Wind className="h-4 w-4" strokeWidth={1.75} />}
        />
        <KpiCard
          label="PUE"
          value={latest.pue.toFixed(2)}
          unit="ratio"
          sublabel="Ideal theoretical minimum: 1.00"
          status={latest.pue > 1.55 ? 'warning' : 'normal'}
          tooltipDesc={METRIC_DEFINITIONS.pue.description}
          tooltipFormula={METRIC_DEFINITIONS.pue.formula}
          icon={<Gauge className="h-4 w-4" strokeWidth={1.75} />}
        />
        <KpiCard
          label="WUE"
          value={latest.wue.toFixed(2)}
          unit="L/kWh"
          sublabel={`Cap: ${waterCap} L/hr (${conditions.waterStress})`}
          status={latest.waterFlowLph > waterCap ? 'critical' : latest.wue > 1.1 ? 'warning' : 'teal'}
          tooltipDesc={METRIC_DEFINITIONS.wue.description}
          tooltipFormula={METRIC_DEFINITIONS.wue.formula}
          icon={<Droplets className="h-4 w-4" strokeWidth={1.75} />}
        />
        <KpiCard
          label="Inlet Temp"
          value={latest.inletTempC.toFixed(1)}
          unit="°C"
          sublabel="ASHRAE rec. 18–27 °C · Limit 32 °C"
          status={latest.inletTempC > 32 ? 'critical' : latest.inletTempC > 27 ? 'warning' : 'normal'}
          tooltipDesc={METRIC_DEFINITIONS.inletTemp.description}
          tooltipFormula={METRIC_DEFINITIONS.inletTemp.formula}
          icon={<Thermometer className="h-4 w-4" strokeWidth={1.75} />}
        />
        <KpiCard
          label="Humidity"
          value={latest.humidityPct.toFixed(0)}
          unit="%"
          sublabel={`Ambient dry-bulb: ${latest.ambientTempC.toFixed(1)} °C`}
          status={latest.humidityPct > 72 || latest.humidityPct < 20 ? 'warning' : 'normal'}
          tooltipDesc={METRIC_DEFINITIONS.humidity.description}
          tooltipFormula={METRIC_DEFINITIONS.humidity.formula}
          icon={<CloudFog className="h-4 w-4" strokeWidth={1.75} />}
        />
        <KpiCard
          label="Water Demand"
          value={latest.waterFlowLph.toFixed(0)}
          unit="L/hr"
          sublabel={`${Math.round((latest.waterFlowLph / waterCap) * 100)}% of ${conditions.waterStress} limit`}
          status={
            latest.waterFlowLph > waterCap
              ? 'critical'
              : latest.waterFlowLph > waterCap * 0.85
                ? 'warning'
                : 'teal'
          }
          tooltipDesc={METRIC_DEFINITIONS.waterConsumption.description}
          tooltipFormula={METRIC_DEFINITIONS.waterConsumption.formula}
          icon={<Droplets className="h-4 w-4" strokeWidth={1.75} />}
        />
        <KpiCard
          label="Carbon Intensity"
          value={latest.carbonIntensity.toFixed(0)}
          unit="gCO₂e/kWh"
          sublabel={`Est. ${optimisation.baseline.carbonKgPerHr.toFixed(1)} kgCO₂e/hr`}
          status={latest.carbonIntensity >= 550 ? 'warning' : 'normal'}
          tooltipDesc={METRIC_DEFINITIONS.carbonIntensity.description}
          tooltipFormula={METRIC_DEFINITIONS.carbonIntensity.formula}
          icon={<Activity className="h-4 w-4" strokeWidth={1.75} />}
        />
        <KpiCard
          label="Workload Util."
          value={latest.workloadUtilPct.toFixed(1)}
          unit="%"
          sublabel={`CPU ${conditions.cpuUtilPct}% · GPU ${conditions.gpuUtilPct}%`}
          status={latest.workloadUtilPct > 88 ? 'warning' : 'normal'}
          tooltipDesc={METRIC_DEFINITIONS.workloadUtil.description}
          tooltipFormula={METRIC_DEFINITIONS.workloadUtil.formula}
          icon={<Cpu className="h-4 w-4" strokeWidth={1.75} />}
        />
        {/* Summary Action Card */}
        <div className="flex flex-col justify-between rounded-md border border-[#C5D9F0] bg-[#F5F9FD] p-3.5">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#2868B2]">
              Engine Recommendation
            </span>
            <p className="mt-1.5 text-sm font-semibold text-[#202C3A]">
              {strategyDiffers ? recommendedMeta.name : 'Current Strategy Optimal'}
            </p>
            <p className="mt-1 text-[11px] text-[#495B6E]">
              {strategyDiffers
                ? `Feasible score ${optimisation.ranked[0].totalScore.toFixed(1)}/100 under active weights.`
                : `Active ${activeStrategy.shortName} strategy leads feasible set.`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActivePage('cooling')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#2868B2] hover:underline"
          >
            Compare Cooling Trade-Offs <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* IT & Cooling Energy Trends */}
        <div className="rounded-md border border-[#DFE4EA] bg-white p-4 lg:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#202C3A]">
                IT Compute &amp; Cooling Energy Trend (Simulated)
              </h2>
              <p className="text-[11px] text-[#687789]">
                Live stacked demand in kW · PUE tracks Total Power / IT Power
              </p>
            </div>
            <StatusBadge variant="neutral">Unit: kW</StatusBadge>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#687789' }} />
                <YAxis tick={{ fontSize: 11, fill: '#687789' }} unit=" kW" width={62} />
                <Tooltip
                  contentStyle={{
                    fontSize: '12px',
                    borderColor: '#CBD5E1',
                    borderRadius: '6px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="itPowerKw"
                  stackId="1"
                  name="IT Power (kW)"
                  stroke="#2868B2"
                  fill="#2868B2"
                  fillOpacity={0.2}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="coolingPowerKw"
                  stackId="1"
                  name="Cooling Power (kW)"
                  stroke="#329A99"
                  fill="#329A99"
                  fillOpacity={0.25}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Power Distribution */}
        <div className="rounded-md border border-[#DFE4EA] bg-white p-4 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#202C3A]">Current Power Distribution</h2>
              <p className="text-[11px] text-[#687789]">
                Total Facility: {latest.totalPowerKw.toFixed(1)} kW
              </p>
            </div>
            <StatusBadge variant="neutral">kW</StatusBadge>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={powerBreakdown}
                layout="vertical"
                margin={{ top: 12, right: 20, left: 10, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#687789' }} unit=" kW" />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#202C3A' }}
                  width={92}
                />
                <Tooltip
                  formatter={(v: unknown) => [`${Number(v).toFixed(1)} kW`, 'Power']}
                  contentStyle={{ fontSize: '12px', borderColor: '#CBD5E1', borderRadius: '6px' }}
                />
                <Bar dataKey="kw" fill="#2868B2" radius={[0, 4, 4, 0]} barSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Secondary Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Temperature History */}
        <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#202C3A]">Temperature History</h2>
              <p className="text-[11px] text-[#687789]">Server inlet vs ambient dry-bulb (°C)</p>
            </div>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#687789' }} />
                <YAxis tick={{ fontSize: 10, fill: '#687789' }} domain={['auto', 'auto']} />
                <Tooltip contentStyle={{ fontSize: '12px', borderColor: '#CBD5E1' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <ReferenceLine y={27} stroke="#B87314" strokeDasharray="4 4" label={{ value: 'Rec 27°C', fontSize: 10, fill: '#B87314' }} />
                <ReferenceLine y={32} stroke="#B43C3C" strokeDasharray="4 4" label={{ value: 'Cap 32°C', fontSize: 10, fill: '#B43C3C' }} />
                <Line type="monotone" dataKey="inletTempC" name="Inlet (°C)" stroke="#2868B2" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="ambientTempC" name="Ambient (°C)" stroke="#687789" strokeWidth={1.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Water Demand */}
        <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#202C3A]">Water Demand vs Cap</h2>
              <p className="text-[11px] text-[#687789]">
                Site makeup flow (L/hr) · {conditions.waterStress} cap: {waterCap} L/hr
              </p>
            </div>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history} margin={{ top: 8, right: 10, left: -4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#687789' }} />
                <YAxis tick={{ fontSize: 10, fill: '#687789' }} />
                <Tooltip contentStyle={{ fontSize: '12px', borderColor: '#CBD5E1' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <ReferenceLine y={waterCap} stroke="#B43C3C" strokeDasharray="4 4" label={{ value: `Cap ${waterCap}`, fontSize: 10, fill: '#B43C3C' }} />
                <Area
                  type="monotone"
                  dataKey="waterFlowLph"
                  name="Water (L/hr)"
                  stroke="#329A99"
                  fill="#329A99"
                  fillOpacity={0.22}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Carbon Intensity & Workload Utilisation */}
        <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#202C3A]">Carbon &amp; Workload Trend</h2>
              <p className="text-[11px] text-[#687789]">
                Grid gCO₂e/kWh (left) &amp; compute util % (right)
              </p>
            </div>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#687789' }} />
                <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#687789' }} />
                <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fontSize: 10, fill: '#687789' }} />
                <Tooltip contentStyle={{ fontSize: '12px', borderColor: '#CBD5E1' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="carbonIntensity"
                  name="Carbon (g/kWh)"
                  stroke="#B87314"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="workloadUtilPct"
                  name="Workload (%)"
                  stroke="#2868B2"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Operational Alerts & Facility Quick Visuals */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-md border border-[#DFE4EA] bg-white p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#202C3A]">Operational Alerts &amp; Constraint Status</h2>
            <span className="text-[11px] text-[#687789]">Auto-evaluated every tick</span>
          </div>
          <div className="space-y-2">
            {alerts.map((a) => (
              <div
                key={a.id}
                className={`flex items-start gap-3 rounded border p-3 ${
                  a.severity === 'critical'
                    ? 'border-[#ECC4C4] bg-[#FBECEC]'
                    : a.severity === 'warning'
                      ? 'border-[#EED3A3] bg-[#FDF4E6]'
                      : 'border-[#C6E2D5] bg-[#EAF4EF]'
                }`}
              >
                {a.severity === 'info' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2D7D5B]" />
                ) : (
                  <AlertTriangle
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      a.severity === 'critical' ? 'text-[#B43C3C]' : 'text-[#B87314]'
                    }`}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#202C3A]">{a.title}</span>
                    <span className="tabular-nums text-[10px] font-medium text-[#687789]">
                      {a.source} · {a.timestamp}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#495B6E]">{a.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-md border border-[#DFE4EA] bg-white p-4 lg:col-span-5">
          <h2 className="mb-3 text-sm font-semibold text-[#202C3A]">Reference Physical Subsystems</h2>
          <div className="grid grid-cols-2 gap-2.5">
            <figure className="overflow-hidden rounded border border-[#DFE4EA]">
              <img
                src="/assets/electrical-switchgear.jpg"
                alt="Data centre UPS and power distribution unit"
                className="h-24 w-full object-cover"
              />
              <figcaption className="bg-[#F8FAFC] px-2 py-1 text-[10px] font-medium text-[#495B6E]">
                UPS / Power Distribution
              </figcaption>
            </figure>
            <figure className="overflow-hidden rounded border border-[#DFE4EA]">
              <img
                src="/assets/technician.jpg"
                alt="Engineer checking server rack diagnostics"
                className="h-24 w-full object-cover"
              />
              <figcaption className="bg-[#F8FAFC] px-2 py-1 text-[10px] font-medium text-[#495B6E]">
                Rack Operations Inspection
              </figcaption>
            </figure>
          </div>
          <p className="mt-2.5 text-[11px] leading-relaxed text-[#687789]">
            Photographs depict real-world reference infrastructure from Wikimedia Commons.
            All telemetry shown in PRAVAHA is simulated locally.
          </p>
        </div>
      </div>
    </div>
  );
};
