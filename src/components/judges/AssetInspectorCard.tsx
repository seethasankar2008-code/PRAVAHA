import React from 'react';
import {
  Cpu,
  Droplets,
  Power,
  Radio,
  Thermometer,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { STRATEGY_META } from '../../engine/coolingEngine';
import { useSimulation } from '../../store/SimulationContext';
import type { SelectedAsset } from './types';

interface AssetInspectorCardProps {
  asset: SelectedAsset;
  onClose: () => void;
}

export const AssetInspectorCard: React.FC<AssetInspectorCardProps> = ({ asset, onClose }) => {
  const { racks, optimisation, conditions, activeStrategyId, facility } = useSimulation();
  if (!asset) return null;

  const waterCap = facility.waterCapLph[conditions.waterStress];
  const stratName = STRATEGY_META[activeStrategyId].name;

  const renderContent = () => {
    if (asset.kind === 'rack') {
      const rack = racks.find((r) => r.id === asset.id) ?? racks[0];
      const pctLoad = Math.round((rack.powerKw / rack.ratedKw) * 100);
      return (
        <>
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-widest text-[#7FD3D2]">
                3D Server Rack · Simulated
              </div>
              <h3 className="text-base font-bold text-white">
                Rack {rack.label}{' '}
                <span className="font-mono text-xs font-normal text-[#94A8BF]">({rack.id})</span>
              </h3>
              <p className="text-[11px] capitalize text-[#94A8BF]">
                Zone {rack.zone} · {rack.type.replace('-', ' ')}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inspector"
              className="rounded p-1 text-[#94A8BF] hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
              <div className="flex items-center gap-1 text-[10px] text-[#94A8BF]">
                <Thermometer className="h-3 w-3 text-[#7FD3D2]" /> Inlet / Outlet
              </div>
              <div className="tabular-nums mt-1 text-sm font-bold text-white">
                {rack.inletTempC.toFixed(1)}° / {rack.outletTempC.toFixed(1)}°C
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
              <div className="flex items-center gap-1 text-[10px] text-[#94A8BF]">
                <Zap className="h-3 w-3 text-[#E5B25D]" /> Power Draw
              </div>
              <div className="tabular-nums mt-1 text-sm font-bold text-white">
                {rack.powerKw.toFixed(1)}{' '}
                <span className="text-[10px] font-normal text-[#94A8BF]">/ {rack.ratedKw} kW</span>
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
              <div className="flex items-center gap-1 text-[10px] text-[#94A8BF]">
                <Cpu className="h-3 w-3 text-[#8FC0F5]" /> Workload
              </div>
              <div className="tabular-nums mt-1 text-sm font-bold text-white">
                CPU {rack.cpuUtilPct}% · GPU {rack.gpuUtilPct}%
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
              <div className="flex items-center gap-1 text-[10px] text-[#94A8BF]">
                <Wind className="h-3 w-3 text-[#7FD3D2]" /> Cooling Req.
              </div>
              <div className="tabular-nums mt-1 text-sm font-bold text-white">
                {rack.coolingDemandKw.toFixed(1)} kWth
              </div>
            </div>
          </div>

          <div className="mt-3 space-y-1">
            <div className="flex justify-between text-[10px] text-[#94A8BF]">
              <span>Rated Capacity Load</span>
              <span className="tabular-nums font-semibold text-white">{pctLoad}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.min(100, pctLoad)}%`,
                  backgroundColor: rack.inletTempC > 32 ? '#B43C3C' : rack.inletTempC > 27.5 ? '#D48A29' : '#329A99',
                }}
              />
            </div>
          </div>

          <p className="mt-3 rounded-lg border border-[#2868B2]/30 bg-[#2868B2]/15 px-3 py-2 text-[11px] leading-relaxed text-[#CFE2FA]">
            Higher rack workload directly raises thermal rejection load ({rack.coolingSharePct}% of
            hall heat), shifting {stratName} electricity and water demand.
          </p>
        </>
      );
    }

    if (asset.kind === 'cooling') {
      return (
        <>
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-widest text-[#7FD3D2]">
                Cooling Plant · {asset.id}
              </div>
              <h3 className="text-base font-bold text-white">{stratName}</h3>
            </div>
            <button type="button" onClick={onClose} className="rounded p-1 text-[#94A8BF] hover:bg-white/10 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
              <div className="text-[10px] text-[#94A8BF]">Cooling Power</div>
              <div className="tabular-nums text-sm font-bold text-white">
                {optimisation.baseline.coolingPowerKw.toFixed(1)} kW
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
              <div className="text-[10px] text-[#94A8BF]">Effective COP</div>
              <div className="tabular-nums text-sm font-bold text-[#7FD3D2]">
                {optimisation.baseline.cop.toFixed(2)}
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
              <div className="text-[10px] text-[#94A8BF]">Inlet Supply</div>
              <div className="tabular-nums text-sm font-bold text-white">
                {optimisation.baseline.inletTempC.toFixed(1)} °C
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
              <div className="text-[10px] text-[#94A8BF]">Water Draw</div>
              <div className="tabular-nums text-sm font-bold text-[#7FD3D2]">
                {optimisation.baseline.waterConsumptionLph.toFixed(0)} L/hr
              </div>
            </div>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-[#B9C7D8]">
            Fan speed in the 3D scene responds dynamically to GPU heat load. Switch to the{' '}
            <strong>Cooling</strong> area to compare all 5 strategies against water-stress caps.
          </p>
        </>
      );
    }

    if (asset.kind === 'power') {
      return (
        <>
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-widest text-[#E5B25D]">
                Power Distribution · UPS / PDU
              </div>
              <h3 className="flex items-center gap-1.5 text-base font-bold text-white">
                <Power className="h-4 w-4 text-[#E5B25D]" /> Main Busway Feed
              </h3>
            </div>
            <button type="button" onClick={onClose} className="rounded p-1 text-[#94A8BF] hover:bg-white/10 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
              <div className="text-[10px] text-[#94A8BF]">Total Facility</div>
              <div className="tabular-nums text-sm font-bold text-white">
                {optimisation.baseline.totalPowerKw.toFixed(1)} kW
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
              <div className="text-[10px] text-[#94A8BF]">PUE Ratio</div>
              <div className="tabular-nums text-sm font-bold text-[#E5B25D]">
                {optimisation.baseline.pue.toFixed(2)}
              </div>
            </div>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-[#B9C7D8]">
            Modeled electrical draw combines IT compute, cooling plant compression/fans, and UPS
            overhead ({(facility.powerOverheadFactor * 100).toFixed(1)}%).
          </p>
        </>
      );
    }

    if (asset.kind === 'water') {
      return (
        <>
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-widest text-[#7FD3D2]">
                Water Loop · Header Manifold
              </div>
              <h3 className="flex items-center gap-1.5 text-base font-bold text-white">
                <Droplets className="h-4 w-4 text-[#7FD3D2]" /> Coolant &amp; Makeup Feed
              </h3>
            </div>
            <button type="button" onClick={onClose} className="rounded p-1 text-[#94A8BF] hover:bg-white/10 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
              <div className="text-[10px] text-[#94A8BF]">Flow Rate</div>
              <div className="tabular-nums text-sm font-bold text-[#7FD3D2]">
                {optimisation.baseline.waterConsumptionLph.toFixed(0)} L/hr
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
              <div className="text-[10px] text-[#94A8BF]">Active Cap ({conditions.waterStress})</div>
              <div className="tabular-nums text-sm font-bold text-white">{waterCap} L/hr</div>
            </div>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-[#B9C7D8]">
            Pulse speed along the 3D teal pipe tracks modeled makeup water flow. WUE sits at{' '}
            <strong className="text-white">{optimisation.baseline.wue.toFixed(2)} L/kWh</strong>.
          </p>
        </>
      );
    }

    return (
      <>
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-widest text-[#C4BFF2]">
              Virtual Sensor Beacon · {asset.id}
            </div>
            <h3 className="flex items-center gap-1.5 text-base font-bold text-white">
              <Radio className="h-4 w-4 text-[#9B91E6]" /> Planned IoT Node
            </h3>
          </div>
          <button type="button" onClick={onClose} className="rounded p-1 text-[#94A8BF] hover:bg-white/10 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2.5 text-[11px] leading-relaxed text-[#B9C7D8]">
          Currently represented by <strong className="text-white">simulated telemetry</strong>.
          Physical ESP32 + SHT31 / DS18B20 hardware preparation is in progress; backend ingestion
          endpoint (<code>POST /api/sensors/ingest</code>) is already implemented and tested.
        </p>
      </>
    );
  };

  return (
    <div className="w-[308px] rounded-xl border border-white/15 bg-[#0E1828]/88 p-4 text-white shadow-2xl backdrop-blur-md">
      {renderContent()}
    </div>
  );
};
