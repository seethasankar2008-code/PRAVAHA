import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Droplets,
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
import { StatusBadge } from '../components/StatusBadge';
import {
  computeItLoadKw,
  evaluateCoolingStrategy,
  STRATEGY_ORDER,
} from '../engine/coolingEngine';
import type { WaterStressLevel } from '../engine/types';
import { useSimulation } from '../store/SimulationContext';

export const CoolingStrategiesPage: React.FC = () => {
  const {
    facility,
    conditions,
    setWaterStress,
    activeStrategyId,
    setActiveStrategyId,
    optimisation,
  } = useSimulation();

  const itLoadKw = computeItLoadKw(facility, conditions.cpuUtilPct, conditions.gpuUtilPct);
  const waterCap = facility.waterCapLph[conditions.waterStress];

  const evals = STRATEGY_ORDER.map((id) =>
    evaluateCoolingStrategy(id, facility, conditions, itLoadKw)
  );

  // Also compute how the recommendation shifts across all three water-stress levels
  const stressShift = (['normal', 'moderate', 'severe'] as WaterStressLevel[]).map((lvl) => {
    const cap = facility.waterCapLph[lvl];
    const items = STRATEGY_ORDER.map((id) =>
      evaluateCoolingStrategy(id, facility, { ...conditions, waterStress: lvl }, itLoadKw)
    );
    const viable = items.filter((i) => i.feasible);
    const evap = items.find((i) => i.id === 'evaporative')!;
    const dry = items.find((i) => i.id === 'dry')!;
    const hybrid = items.find((i) => i.id === 'hybrid')!;
    return {
      level: lvl,
      cap,
      viableCount: viable.length,
      evapFeasible: evap.feasible,
      dryInlet: dry.inletTempC,
      hybridWater: hybrid.waterConsumptionLph,
    };
  });

  const comparisonData = evals.map((e) => ({
    name: e.shortName,
    'Cooling kW': e.coolingPowerKw,
    'Water (L/hr)': e.waterConsumptionLph,
    'Carbon (kg/hr)': e.carbonKgPerHr,
    'Cost ($/hr)': e.totalCostPerHr,
  }));

  return (
    <div className="space-y-5">
      {/* Header & Water-Stress Switcher */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-md border border-[#DFE4EA] bg-white p-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge variant="teal">
              <Droplets className="h-3 w-3" /> WATER-AWARE DIFFERENTIATOR
            </StatusBadge>
            <StatusBadge variant="neutral">CONCEPTUAL ARCHITECTURE OPTIONS</StatusBadge>
          </div>
          <h1 className="mt-2 text-lg font-semibold text-[#202C3A]">
            Water-Aware Cooling Strategy Comparison
          </h1>
          <p className="mt-0.5 text-xs text-[#687789]">
            Compares five conceptual cooling architectures under identical IT load ({itLoadKw.toFixed(0)}{' '}
            kW), ambient weather ({conditions.ambientTempC.toFixed(1)} °C, {conditions.humidityPct}% RH),
            and local water availability. Physical facilities cannot switch between these instantaneously.
          </p>
        </div>

        <div className="flex flex-col items-end gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-[#687789]">
            Water-Stress Scenario
          </span>
          <div className="flex rounded border border-[#CBD5E1] bg-[#F8FAFC] p-0.5">
            {(['normal', 'moderate', 'severe'] as WaterStressLevel[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setWaterStress(lvl)}
                className={`rounded px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  conditions.waterStress === lvl
                    ? lvl === 'severe'
                      ? 'bg-[#B43C3C] text-white'
                      : lvl === 'moderate'
                        ? 'bg-[#B87314] text-white'
                        : 'bg-[#2D7D5B] text-white'
                    : 'text-[#495B6E] hover:bg-[#E7ECF2]'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
          <span className="tabular-nums text-[11px] text-[#687789]">
            Active Cap: <strong>{waterCap} L/hr</strong>
          </span>
        </div>
      </div>

      {/* Water-Stress Regime Explanation Strip */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {stressShift.map((s) => (
          <button
            key={s.level}
            type="button"
            onClick={() => setWaterStress(s.level)}
            className={`rounded-md border p-3 text-left transition-colors ${
              conditions.waterStress === s.level
                ? 'border-[#2868B2] bg-[#F4F8FD]'
                : 'border-[#DFE4EA] bg-white hover:border-[#CBD5E1]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#202C3A]">
                {s.level} Water Availability
              </span>
              <StatusBadge
                variant={s.level === 'severe' ? 'crit' : s.level === 'moderate' ? 'warn' : 'ok'}
              >
                ≤ {s.cap} L/hr
              </StatusBadge>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#495B6E]">
              {s.viableCount}/5 strategies pass constraints. Evaporative tower is{' '}
              <strong>{s.evapFeasible ? 'feasible' : 'disqualified'}</strong>; Hybrid trim uses{' '}
              <span className="tabular-nums font-medium">{s.hybridWater.toFixed(0)} L/hr</span>; Dry
              loop inlet sits at{' '}
              <span className="tabular-nums font-medium">{s.dryInlet.toFixed(1)} °C</span>.
            </p>
          </button>
        ))}
      </div>

      {/* Trade-Off Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
          <h2 className="text-sm font-semibold text-[#202C3A]">
            Energy vs Water Trade-Off Across Strategies
          </h2>
          <p className="mb-3 text-[11px] text-[#687789]">
            Notice how water-saving strategies (Dry) can raise cooling electricity, while Evaporative
            lowers kW at the cost of site water draw.
          </p>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonData} margin={{ top: 8, right: 8, left: -4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#202C3A' }} />
                <YAxis yAxisId="kw" tick={{ fontSize: 10, fill: '#2868B2' }} />
                <YAxis yAxisId="w" orientation="right" tick={{ fontSize: 10, fill: '#329A99' }} />
                <Tooltip contentStyle={{ fontSize: '12px', borderColor: '#CBD5E1' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar yAxisId="kw" dataKey="Cooling kW" fill="#2868B2" radius={[3, 3, 0, 0]} />
                <Bar yAxisId="w" dataKey="Water (L/hr)" fill="#329A99" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
          <h2 className="text-sm font-semibold text-[#202C3A]">
            Carbon Emissions &amp; Operational Cost Comparison
          </h2>
          <p className="mb-3 text-[11px] text-[#687789]">
            Grid carbon: {conditions.carbonIntensity} gCO₂e/kWh · Tariff: $
            {facility.electricityTariffUsdPerKwh.toFixed(3)}/kWh &amp; $
            {facility.waterTariffUsdPerKL.toFixed(2)}/kL
          </p>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonData} margin={{ top: 8, right: 8, left: -4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#202C3A' }} />
                <YAxis yAxisId="c" tick={{ fontSize: 10, fill: '#B87314' }} />
                <YAxis yAxisId="d" orientation="right" tick={{ fontSize: 10, fill: '#687789' }} />
                <Tooltip contentStyle={{ fontSize: '12px', borderColor: '#CBD5E1' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar yAxisId="c" dataKey="Carbon (kg/hr)" fill="#B87314" radius={[3, 3, 0, 0]} />
                <Bar yAxisId="d" dataKey="Cost ($/hr)" fill="#687789" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 5 Strategy Cards with Authentic Local Photography */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {evals.map((ev) => {
          const isActive = ev.id === activeStrategyId;
          const isRec = ev.id === optimisation.recommendedStrategyId;
          return (
            <div
              key={ev.id}
              className={`flex flex-col overflow-hidden rounded-md border bg-white ${
                isActive
                  ? 'border-[#2868B2] ring-1 ring-[#2868B2]'
                  : !ev.feasible
                    ? 'border-[#ECC4C4]'
                    : 'border-[#DFE4EA]'
              }`}
            >
              <div className="relative h-36 overflow-hidden border-b border-[#DFE4EA]">
                <img
                  src={ev.image}
                  alt={ev.imageCaption}
                  className="h-full w-full object-cover"
                />
                <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
                  {isRec && <StatusBadge variant="ok">ENGINE TOP PICK</StatusBadge>}
                  {isActive && <StatusBadge variant="info">ACTIVE BASELINE</StatusBadge>}
                  {!ev.feasible && <StatusBadge variant="crit">CONSTRAINT BLOCKED</StatusBadge>}
                </div>
              </div>

              <div className="flex flex-1 flex-col p-4">
                <h3 className="text-sm font-semibold text-[#142334]">{ev.name}</h3>
                <p className="mt-0.5 text-[11px] text-[#687789]">{ev.architecture}</p>

                <div className="mt-3 grid grid-cols-3 gap-2 rounded border border-[#EDF1F5] bg-[#F8FAFC] p-2 text-center">
                  <div>
                    <div className="text-[10px] uppercase text-[#687789]">PUE</div>
                    <div className="tabular-nums text-sm font-semibold text-[#202C3A]">
                      {ev.pue.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-[#687789]">WUE</div>
                    <div className="tabular-nums text-sm font-semibold text-[#237473]">
                      {ev.wue.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-[#687789]">Inlet</div>
                    <div
                      className={`tabular-nums text-sm font-semibold ${
                        ev.inletTempC > 32
                          ? 'text-[#B43C3C]'
                          : ev.inletTempC > 27
                            ? 'text-[#B87314]'
                            : 'text-[#202C3A]'
                      }`}
                    >
                      {ev.inletTempC.toFixed(1)}°C
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#495B6E]">
                  <span className="tabular-nums">
                    Power: <strong>{ev.coolingPowerKw.toFixed(1)} kW</strong>
                  </span>
                  <span className="tabular-nums">
                    Water: <strong>{ev.waterConsumptionLph.toFixed(0)} L/hr</strong>
                  </span>
                  <span className="tabular-nums">
                    OpEx: <strong>${ev.totalCostPerHr.toFixed(2)}/hr</strong>
                  </span>
                </div>

                {/* Constraints compact list */}
                <div className="mt-3 space-y-1 border-t border-[#EDF1F5] pt-2.5">
                  {ev.constraints.slice(0, 3).map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="flex items-center gap-1 text-[#495B6E]">
                        {c.status === 'pass' ? (
                          <CheckCircle2 className="h-3 w-3 text-[#2D7D5B]" />
                        ) : c.status === 'warning' ? (
                          <AlertTriangle className="h-3 w-3 text-[#B87314]" />
                        ) : (
                          <XCircle className="h-3 w-3 text-[#B43C3C]" />
                        )}
                        {c.label.split(' (')[0]}
                      </span>
                      <span className="tabular-nums font-medium text-[#202C3A]">
                        {c.actualText.split(' (')[0]}
                      </span>
                    </div>
                  ))}
                </div>

                <p className="mt-2.5 flex-1 text-[11px] leading-relaxed text-[#687789]">
                  {ev.applicabilityNote}
                </p>

                <button
                  type="button"
                  onClick={() => setActiveStrategyId(ev.id)}
                  className={`mt-3 w-full rounded border py-1.5 text-xs font-semibold transition-colors ${
                    isActive
                      ? 'border-[#2868B2] bg-[#EBF2FA] text-[#2868B2]'
                      : 'border-[#CBD5E1] bg-white text-[#202C3A] hover:bg-[#F4F6F8]'
                  }`}
                >
                  {isActive ? 'Selected as Simulation Baseline' : 'Simulate as Active Strategy'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
