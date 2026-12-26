import React, { useState } from 'react';
import {
  Cpu,
  Droplets,
  Layers,
  Power,
  Radio,
  Thermometer,
  Wind,
  Zap,
} from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { STRATEGY_META } from '../engine/coolingEngine';
import type { RackUnit } from '../engine/types';
import { useSimulation } from '../store/SimulationContext';

function tempColor(inletTempC: number): { fill: string; border: string; label: string } {
  if (inletTempC > 32) return { fill: '#FBECEC', border: '#B43C3C', label: 'Critical (>32°C)' };
  if (inletTempC > 27.5) return { fill: '#FDF4E6', border: '#B87314', label: 'Elevated (27.5–32°C)' };
  if (inletTempC > 24.5) return { fill: '#EEF6F6', border: '#329A99', label: 'Warm Nominal (24.5–27.5°C)' };
  return { fill: '#EBF3FA', border: '#2868B2', label: 'Optimal (≤24.5°C)' };
}

export const InfrastructureTwinPage: React.FC = () => {
  const {
    facility,
    racks,
    activeStrategyId,
    conditions,
    selectedRackId,
    setSelectedRackId,
    optimisation,
  } = useSimulation();

  const [showPowerLayer, setShowPowerLayer] = useState(true);
  const [showSensorLayer, setShowSensorLayer] = useState(true);
  const [showThermalLayer, setShowThermalLayer] = useState(true);

  const selectedRack: RackUnit =
    racks.find((r) => r.id === selectedRackId) ?? racks[0];
  const stratMeta = STRATEGY_META[activeStrategyId];

  const zoneARow1 = racks.filter((r) => r.zone === 'A' && r.row === 1);
  const zoneARow2 = racks.filter((r) => r.zone === 'A' && r.row === 2);
  const zoneBRow1 = racks.filter((r) => r.zone === 'B' && r.row === 1);
  const zoneBRow2 = racks.filter((r) => r.zone === 'B' && r.row === 2);

  const renderRackBlock = (rack: RackUnit) => {
    const isSelected = selectedRack.id === rack.id;
    const tc = tempColor(rack.inletTempC);
    const loadPct = Math.round((rack.powerKw / rack.ratedKw) * 100);
    return (
      <button
        key={rack.id}
        type="button"
        onClick={() => setSelectedRackId(rack.id)}
        style={{
          backgroundColor: showThermalLayer ? tc.fill : '#FFFFFF',
          borderColor: isSelected ? '#142334' : tc.border,
        }}
        className={`relative flex flex-col justify-between rounded border p-2.5 text-left transition-all hover:shadow-sm ${
          isSelected ? 'ring-2 ring-[#2868B2] ring-offset-1' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-bold text-[#142334]">{rack.label}</span>
          <span
            className={`h-2 w-2 rounded-full ${
              rack.sensorStatus === 'fault'
                ? 'bg-[#B43C3C]'
                : rack.sensorStatus === 'warning'
                  ? 'bg-[#B87314]'
                  : 'bg-[#2D7D5B]'
            }`}
            title={`Sensor status: ${rack.sensorStatus}`}
          />
        </div>
        <div className="mt-1.5 text-[10px] font-medium uppercase tracking-tight text-[#495B6E]">
          {rack.type === 'gpu-training'
            ? 'GPU Train'
            : rack.type === 'gpu-inference'
              ? 'GPU Infer'
              : rack.type === 'cpu-compute'
                ? 'CPU Pool'
                : 'Storage'}
        </div>
        <div className="tabular-nums mt-2 flex items-baseline justify-between gap-1 text-[11px]">
          <span className="font-semibold text-[#202C3A]">{rack.inletTempC.toFixed(1)}°C</span>
          <span className="text-[#495B6E]">{rack.powerKw.toFixed(1)} kW</span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#DCE3EB]">
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${Math.min(100, loadPct)}%`,
              backgroundColor:
                rack.inletTempC > 32
                  ? '#B43C3C'
                  : rack.inletTempC > 27.5
                    ? '#B87314'
                    : '#2868B2',
            }}
          />
        </div>
        {showSensorLayer && (
          <span
            className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-[#142334] text-white"
            title="Virtual IoT sensor node"
          >
            <Radio className="h-2.5 w-2.5" />
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-[#DFE4EA] bg-white p-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge variant="info">VIRTUAL 2D ENGINEERING TWIN</StatusBadge>
            <StatusBadge variant="warn">NOT PHYSICAL INFRASTRUCTURE</StatusBadge>
            <StatusBadge variant="teal">{stratMeta.name.toUpperCase()}</StatusBadge>
          </div>
          <h1 className="mt-2 text-lg font-semibold text-[#202C3A]">
            {facility.name} — Data Hall Floor Layout
          </h1>
          <p className="mt-0.5 text-xs text-[#687789]">
            Click any server rack to inspect simulated thermal load, power draw, cooling demand,
            and virtual IoT sensor status.
          </p>
        </div>

        {/* Overlay toggles */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[#687789]">
            <Layers className="h-3.5 w-3.5" /> Layers:
          </span>
          <button
            type="button"
            onClick={() => setShowThermalLayer((v) => !v)}
            className={`rounded border px-2.5 py-1 text-xs font-medium ${
              showThermalLayer
                ? 'border-[#2868B2] bg-[#EBF2FA] text-[#2868B2]'
                : 'border-[#CBD5E1] bg-white text-[#495B6E]'
            }`}
          >
            Thermal Map
          </button>
          <button
            type="button"
            onClick={() => setShowPowerLayer((v) => !v)}
            className={`rounded border px-2.5 py-1 text-xs font-medium ${
              showPowerLayer
                ? 'border-[#2868B2] bg-[#EBF2FA] text-[#2868B2]'
                : 'border-[#CBD5E1] bg-white text-[#495B6E]'
            }`}
          >
            Power Bus
          </button>
          <button
            type="button"
            onClick={() => setShowSensorLayer((v) => !v)}
            className={`rounded border px-2.5 py-1 text-xs font-medium ${
              showSensorLayer
                ? 'border-[#329A99] bg-[#E9F5F5] text-[#237473]'
                : 'border-[#CBD5E1] bg-white text-[#495B6E]'
            }`}
          >
            IoT Sensors
          </button>
        </div>
      </div>

      {/* Interactive Twin Layout + Rack Inspector */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Floor Plan */}
        <div className="rounded-md border border-[#DFE4EA] bg-white p-4 xl:col-span-8">
          {/* Mechanical / Cooling Header Strip */}
          <div className="mb-4 grid grid-cols-1 gap-2.5 rounded border border-[#CBD5E1] bg-[#F8FAFC] p-3 sm:grid-cols-3">
            <div className="flex items-center gap-2.5 rounded border border-[#BDE0DF] bg-[#E9F5F5] px-3 py-2">
              <Wind className="h-5 w-5 shrink-0 text-[#237473]" />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#142334]">
                  {activeStrategyId === 'liquid' ? 'CDU-01 / Warm Loop' : 'CRAH-01 / Supply'}
                </div>
                <div className="tabular-nums text-[10px] text-[#237473]">
                  {optimisation.baseline.coolingPowerKw.toFixed(1)} kW elec · COP {optimisation.baseline.cop.toFixed(2)}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2.5 rounded border border-[#C5D9F0] bg-[#EBF2FA] px-3 py-2">
              <Droplets className="h-5 w-5 shrink-0 text-[#2868B2]" />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#142334]">
                  Water / Chiller Header
                </div>
                <div className="tabular-nums text-[10px] text-[#2868B2]">
                  {optimisation.baseline.waterConsumptionLph.toFixed(0)} L/hr ({conditions.waterStress})
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2.5 rounded border border-[#EED3A3] bg-[#FDF4E6] px-3 py-2">
              <Power className="h-5 w-5 shrink-0 text-[#B87314]" />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#142334]">
                  Main UPS / PDU-A &amp; B
                </div>
                <div className="tabular-nums text-[10px] text-[#B87314]">
                  {optimisation.baseline.totalPowerKw.toFixed(1)} kW total · PUE {optimisation.baseline.pue.toFixed(2)}
                </div>
              </div>
            </div>
          </div>

          {showPowerLayer && (
            <div className="mb-3 flex items-center justify-between rounded border border-dashed border-[#B87314]/60 bg-[#FFFDF8] px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#B87314]">
              <span>Overhead Busway Feed A (Redundant 415V 3-Phase)</span>
              <span>Simulated Load Path</span>
            </div>
          )}

          {/* Zone A: High-Density GPU Hall */}
          <div className="mb-5 rounded border border-[#DFE4EA] bg-[#FAFCFE] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#142334]">
                Zone A — High-Density AI Compute (GPU Training &amp; Inference)
              </span>
              <span className="tabular-nums text-[11px] text-[#687789]">
                Avg GPU Util: {conditions.gpuUtilPct}%
              </span>
            </div>

            {/* Cold Aisle Row 1 */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {zoneARow1.map(renderRackBlock)}
            </div>

            {/* Cold Aisle Containment Band */}
            <div className="my-2 flex items-center justify-between rounded border border-[#B5D2EE] bg-[#E8F1FA] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#2868B2]">
              <span>◄ Cold Aisle Containment (Supply Intake) ►</span>
              <span className="tabular-nums">
                Est. Supply: {optimisation.baseline.inletTempC.toFixed(1)} °C
              </span>
            </div>

            {/* Row 2 */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {zoneARow2.map(renderRackBlock)}
            </div>

            {/* Hot Aisle Exhaust Band */}
            <div className="mt-2 flex items-center justify-between rounded border border-[#EBC7C7] bg-[#FBECEC] px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#B43C3C]">
              <span>▲ Hot Aisle Exhaust Return Duct ▲</span>
              <span className="tabular-nums">
                Est. Return: {(optimisation.baseline.inletTempC + 11.4).toFixed(1)} °C
              </span>
            </div>
          </div>

          {/* Zone B: CPU & Storage */}
          <div className="rounded border border-[#DFE4EA] bg-[#FAFCFE] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#142334]">
                Zone B — General CPU Compute, Batch Queues &amp; Storage
              </span>
              <span className="tabular-nums text-[11px] text-[#687789]">
                Avg CPU Util: {conditions.cpuUtilPct}%
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {zoneBRow1.map(renderRackBlock)}
            </div>

            <div className="my-2 flex items-center justify-between rounded border border-[#B5D2EE] bg-[#E8F1FA] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#2868B2]">
              <span>◄ Cold Aisle Containment (Supply Intake) ►</span>
              <span>Ambient: {conditions.ambientTempC.toFixed(1)} °C · RH {conditions.humidityPct}%</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {zoneBRow2.map(renderRackBlock)}
            </div>
          </div>

          {/* Legend */}
          <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-[#EDF1F5] pt-3 text-[11px] text-[#687789]">
            <span className="font-semibold text-[#202C3A]">Thermal Overlay:</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-[#2868B2] bg-[#EBF3FA]" /> ≤ 24.5 °C
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-[#329A99] bg-[#EEF6F6]" /> 24.5–27.5 °C
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-[#B87314] bg-[#FDF4E6]" /> 27.5–32.0 °C
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-[#B43C3C] bg-[#FBECEC]" /> &gt; 32.0 °C (Limit)
            </span>
          </div>
        </div>

        {/* Selected Rack Inspector */}
        <div className="flex flex-col gap-4 xl:col-span-4">
          <div className="rounded-md border border-[#DFE4EA] bg-white p-4">
            <div className="flex items-start justify-between gap-2 border-b border-[#EDF1F5] pb-3">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-[#687789]">
                  Selected Rack Inspector
                </span>
                <h2 className="text-lg font-semibold text-[#142334]">
                  Rack {selectedRack.label} ({selectedRack.id})
                </h2>
                <p className="text-xs capitalize text-[#687789]">
                  Zone {selectedRack.zone} · {selectedRack.type.replace('-', ' ')}
                </p>
              </div>
              <StatusBadge
                variant={
                  selectedRack.sensorStatus === 'fault'
                    ? 'crit'
                    : selectedRack.sensorStatus === 'warning'
                      ? 'warn'
                      : 'ok'
                }
              >
                {selectedRack.sensorStatus.toUpperCase()}
              </StatusBadge>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <div className="rounded border border-[#EDF1F5] bg-[#F8FAFC] p-2.5">
                <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-[#687789]">
                  <Thermometer className="h-3 w-3" /> Inlet Temp
                </div>
                <div className="tabular-nums mt-1 text-lg font-semibold text-[#202C3A]">
                  {selectedRack.inletTempC.toFixed(1)} °C
                </div>
                <div className="tabular-nums text-[10px] text-[#687789]">
                  Outlet: {selectedRack.outletTempC.toFixed(1)} °C
                </div>
              </div>
              <div className="rounded border border-[#EDF1F5] bg-[#F8FAFC] p-2.5">
                <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-[#687789]">
                  <Zap className="h-3 w-3" /> Power Demand
                </div>
                <div className="tabular-nums mt-1 text-lg font-semibold text-[#202C3A]">
                  {selectedRack.powerKw.toFixed(1)} kW
                </div>
                <div className="tabular-nums text-[10px] text-[#687789]">
                  Rated max: {selectedRack.ratedKw} kW
                </div>
              </div>
              <div className="rounded border border-[#EDF1F5] bg-[#F8FAFC] p-2.5">
                <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-[#687789]">
                  <Cpu className="h-3 w-3" /> Workload Intensity
                </div>
                <div className="tabular-nums mt-1 text-lg font-semibold text-[#202C3A]">
                  {selectedRack.type === 'storage' || selectedRack.type === 'cpu-compute'
                    ? `${selectedRack.cpuUtilPct}%`
                    : `${selectedRack.gpuUtilPct}%`}
                </div>
                <div className="tabular-nums text-[10px] text-[#687789]">
                  CPU {selectedRack.cpuUtilPct}% · GPU {selectedRack.gpuUtilPct}%
                </div>
              </div>
              <div className="rounded border border-[#EDF1F5] bg-[#F8FAFC] p-2.5">
                <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-[#687789]">
                  <Wind className="h-3 w-3" /> Cooling Demand
                </div>
                <div className="tabular-nums mt-1 text-lg font-semibold text-[#202C3A]">
                  {selectedRack.coolingDemandKw.toFixed(1)} kWth
                </div>
                <div className="tabular-nums text-[10px] text-[#687789]">
                  {selectedRack.coolingSharePct}% of hall heat
                </div>
              </div>
            </div>

            <div className="mt-3 rounded border border-[#DFE4EA] bg-[#FAFCFE] p-2.5 text-[11px] leading-relaxed text-[#495B6E]">
              <strong className="text-[#202C3A]">Virtual Sensor Node:</strong> Last synthetic
              sample at <span className="tabular-nums font-medium">{selectedRack.lastSampleAt}</span>.
              Delta-T across chassis is{' '}
              <span className="tabular-nums font-semibold">
                {(selectedRack.outletTempC - selectedRack.inletTempC).toFixed(1)} °C
              </span>
              .
            </div>
          </div>

          <div className="overflow-hidden rounded-md border border-[#DFE4EA] bg-white">
            <img
              src="/assets/immersion-cooling.jpg"
              alt="High-density modular liquid cooling enclosure reference"
              className="h-36 w-full object-cover"
            />
            <div className="p-3">
              <div className="text-xs font-semibold text-[#202C3A]">
                Virtual Twin vs Physical Plant
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[#687789]">
                This layout is a conceptual digital twin driven by deterministic thermal equations,
                not a live BIM/DCIM link to physical hardware. Reference photograph shows real
                modular liquid cooling equipment for context.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
