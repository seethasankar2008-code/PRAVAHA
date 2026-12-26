import React, { useState } from 'react';
import { Pause, Play, Radio, RotateCcw, Sliders } from 'lucide-react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { SliderControl } from '../components/SliderControl';
import { StatusBadge } from '../components/StatusBadge';
import type { SensorReading } from '../engine/types';
import { useSimulation } from '../store/SimulationContext';

const CATEGORIES: ('All' | SensorReading['category'])[] = [
  'All',
  'Temperature',
  'Humidity',
  'Power',
  'Compute',
  'Cooling',
  'Water',
  'Ambient',
];

export const SensorIntelligencePage: React.FC = () => {
  const {
    sensors,
    running,
    setRunning,
    resetSimulation,
    conditions,
    updateConditions,
    tickCount,
  } = useSimulation();

  const [categoryFilter, setCategoryFilter] = useState<'All' | SensorReading['category']>('All');
  const [selectedSensorId, setSelectedSensorId] = useState<string>('IOT-T01');

  const filtered =
    categoryFilter === 'All'
      ? sensors
      : sensors.filter((s) => s.category === categoryFilter);

  const selectedSensor = sensors.find((s) => s.id === selectedSensorId) ?? sensors[0];

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-md border border-[#DFE4EA] bg-white p-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge variant="info">
              <Radio className="h-3 w-3" /> SIMULATED IoT DATA
            </StatusBadge>
            <StatusBadge variant={running ? 'ok' : 'warn'}>
              {running ? 'STREAMING (3s INTERVAL)' : 'STREAM PAUSED'}
            </StatusBadge>
            <StatusBadge variant="neutral">Tick #{tickCount}</StatusBadge>
          </div>
          <h1 className="mt-2 text-lg font-semibold text-[#202C3A]">
            Virtual IoT Sensor Network
          </h1>
          <p className="mt-0.5 text-xs text-[#687789]">
            Software-simulated sensor nodes modeling temperature, humidity, power, GPU/CPU load,
            cooling output, water flow, and ambient conditions. No ESP32 or physical sensors attached.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRunning(!running)}
            className={`inline-flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-semibold transition-colors ${
              running
                ? 'border-[#EED3A3] bg-[#FDF4E6] text-[#B87314] hover:bg-[#F9E7C8]'
                : 'border-[#C6E2D5] bg-[#EAF4EF] text-[#2D7D5B] hover:bg-[#D8EDE2]'
            }`}
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {running ? 'Pause Simulation' : 'Start Simulation'}
          </button>
          <button
            type="button"
            onClick={resetSimulation}
            className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#495B6E] hover:bg-[#F4F6F8]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Live Disturbance Controls + Sensor Detail Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-md border border-[#DFE4EA] bg-white p-4 lg:col-span-4">
          <div className="mb-3 flex items-center gap-2 border-b border-[#EDF1F5] pb-2">
            <Sliders className="h-4 w-4 text-[#2868B2]" />
            <h2 className="text-sm font-semibold text-[#202C3A]">Inject Simulated Load / Weather</h2>
          </div>
          <div className="space-y-3">
            <SliderControl
              id="sensor-gpu"
              label="GPU Workload"
              value={conditions.gpuUtilPct}
              min={10}
              max={100}
              unit="%"
              onChange={(v) => updateConditions({ gpuUtilPct: v })}
              helper="Drives power, thermal heat flux, and water demand immediately."
            />
            <SliderControl
              id="sensor-cpu"
              label="CPU Workload"
              value={conditions.cpuUtilPct}
              min={10}
              max={100}
              unit="%"
              tone="teal"
              onChange={(v) => updateConditions({ cpuUtilPct: v })}
            />
            <SliderControl
              id="sensor-ambient"
              label="Ambient Dry-Bulb Temp"
              value={conditions.ambientTempC}
              min={5}
              max={44}
              step={0.5}
              unit=" °C"
              tone="amber"
              onChange={(v) => updateConditions({ ambientTempC: v })}
            />
            <SliderControl
              id="sensor-rh"
              label="Relative Humidity"
              value={conditions.humidityPct}
              min={15}
              max={90}
              unit="%"
              tone="teal"
              onChange={(v) => updateConditions({ humidityPct: v })}
            />
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-8">
          <div className="flex-1 rounded-md border border-[#DFE4EA] bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#687789]">
                  {selectedSensor.id} · {selectedSensor.location}
                </div>
                <h2 className="text-base font-semibold text-[#202C3A]">
                  {selectedSensor.name}{' '}
                  <span className="tabular-nums ml-2 text-[#2868B2]">
                    {selectedSensor.value} {selectedSensor.unit}
                  </span>
                </h2>
              </div>
              <StatusBadge
                variant={
                  selectedSensor.status === 'critical'
                    ? 'crit'
                    : selectedSensor.status === 'warning'
                      ? 'warn'
                      : 'ok'
                }
              >
                {selectedSensor.status.toUpperCase()} · Max {selectedSensor.maxSafe} {selectedSensor.unit}
              </StatusBadge>
            </div>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={selectedSensor.history} margin={{ top: 8, right: 12, left: -4, bottom: 0 }}>
                  <XAxis dataKey="t" tick={{ fontSize: 10, fill: '#687789' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#687789' }} domain={['auto', 'auto']} />
                  <Tooltip
                    formatter={(v: unknown) => [`${v} ${selectedSensor.unit}`, selectedSensor.name]}
                    contentStyle={{ fontSize: '12px', borderColor: '#CBD5E1' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="v"
                    stroke="#2868B2"
                    strokeWidth={2}
                    dot={{ r: 2.5 }}
                    activeDot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-1 items-center gap-3 rounded-md border border-[#DFE4EA] bg-white p-3 sm:grid-cols-12">
            <img
              src="/assets/sensor-logger.jpg"
              alt="Industrial thermocouple sensor wires connected to a data logger"
              className="h-20 w-full rounded border border-[#DFE4EA] object-cover sm:col-span-4"
            />
            <div className="sm:col-span-8">
              <div className="text-xs font-semibold text-[#202C3A]">
                Physical Instrumentation Reference
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[#687789]">
                Reference photograph of industrial thermocouple probes entering a data logger.
                In this prototype, sensor outputs are generated by a deterministic physics engine
                so evaluators can reproduce thermal spikes and water-stress events reliably.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Category Filters & Sensor Table */}
      <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#202C3A]">
            Active Virtual Sensor Nodes ({filtered.length})
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  categoryFilter === cat
                    ? 'border-[#142334] bg-[#142334] text-white'
                    : 'border-[#CBD5E1] bg-white text-[#495B6E] hover:bg-[#F4F6F8]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div tabIndex={0} role="region" aria-label="Virtual sensor readings table" className="table-wrapper rounded border border-[#DFE4EA]">
          <table className="pravaha-table">
            <thead>
              <tr>
                <th>Node ID</th>
                <th>Sensor Name</th>
                <th>Category</th>
                <th>Location</th>
                <th>Live Value</th>
                <th>Δ Tick</th>
                <th>Threshold Envelope</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr
                  key={s.id}
                  onClick={() => setSelectedSensorId(s.id)}
                  className={`cursor-pointer ${
                    selectedSensor.id === s.id ? 'bg-[#EBF2FA]/60' : ''
                  }`}
                >
                  <td className="tabular-nums whitespace-nowrap font-mono text-xs font-semibold text-[#2868B2]">
                    {s.id}
                  </td>
                  <td className="font-medium text-[#202C3A]">{s.name}</td>
                  <td>{s.category}</td>
                  <td className="text-[#687789]">{s.location}</td>
                  <td className="tabular-nums font-semibold">
                    {s.value} <span className="font-normal text-[#687789]">{s.unit}</span>
                  </td>
                  <td
                    className={`tabular-nums text-xs ${
                      s.deltaPerTick > 0
                        ? 'text-[#B87314]'
                        : s.deltaPerTick < 0
                          ? 'text-[#2D7D5B]'
                          : 'text-[#687789]'
                    }`}
                  >
                    {s.deltaPerTick > 0 ? '+' : ''}
                    {s.deltaPerTick}
                  </td>
                  <td className="tabular-nums text-xs text-[#687789]">
                    {s.minSafe}–{s.maxSafe} {s.unit} (warn &gt;{s.warnHigh})
                  </td>
                  <td>
                    <StatusBadge
                      variant={
                        s.status === 'critical'
                          ? 'crit'
                          : s.status === 'warning'
                            ? 'warn'
                            : 'ok'
                      }
                    >
                      {s.status.toUpperCase()}
                    </StatusBadge>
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
