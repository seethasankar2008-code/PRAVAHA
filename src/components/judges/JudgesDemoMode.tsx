import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Info,
  Layers,
  Maximize2,
  Minimize2,
  PanelRightOpen,
  Pause,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import type { NavPageId } from '../../engine/types';
import { useSimulation } from '../../store/SimulationContext';
import { AssetInspectorCard } from './AssetInspectorCard';
import { DataCentre3DScene } from './DataCentre3DScene';
import { ExplorationPanel } from './ExplorationPanel';
import {
  JUDGES_AREAS,
  type JudgesAreaId,
  type SelectedAsset,
  type TwinLayerId,
} from './types';

const LAYERS: { id: TwinLayerId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'thermal', label: 'Thermal' },
  { id: 'airflow', label: 'Airflow' },
  { id: 'power', label: 'Power' },
  { id: 'water', label: 'Water' },
  { id: 'sensors', label: 'Sensors' },
];

export const JudgesDemoMode: React.FC = () => {
  const {
    judgesDemoOpen,
    setJudgesDemoOpen,
    setActivePage,
    facility,
    facilities,
    setFacilityId,
    racks,
    optimisation,
    conditions,
    backendStatus,
    backendHealth,
    borgSummary,
  } = useSimulation();

  const rootRef = useRef<HTMLDivElement | null>(null);
  const [activeArea, setActiveArea] = useState<JudgesAreaId>('infrastructure');
  const [panelOpen, setPanelOpen] = useState<boolean>(true);
  const [layer, setLayer] = useState<TwinLayerId>('overview');
  const [selectedAsset, setSelectedAsset] = useState<SelectedAsset>(null);
  const [highlightMode, setHighlightMode] = useState<boolean>(false);
  const [guidedPlaying, setGuidedPlaying] = useState<boolean>(false);
  const [guidedActive, setGuidedActive] = useState<boolean>(false);
  const [infoOpen, setInfoOpen] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const areaIndex = useMemo(
    () => Math.max(0, JUDGES_AREAS.findIndex((a) => a.id === activeArea)),
    [activeArea]
  );
  const currentArea = JUDGES_AREAS[areaIndex] ?? JUDGES_AREAS[0];

  const selectArea = (id: JudgesAreaId) => {
    const def = JUDGES_AREAS.find((a) => a.id === id);
    setActiveArea(id);
    setPanelOpen(true);
    if (def) setLayer(def.layer);
  };

  // Optional auto-advance when guided tour is playing
  useEffect(() => {
    if (!judgesDemoOpen || !guidedPlaying) return;
    const timer = window.setInterval(() => {
      setActiveArea((prev) => {
        const idx = JUDGES_AREAS.findIndex((a) => a.id === prev);
        const nextIdx = (idx + 1) % JUDGES_AREAS.length;
        setLayer(JUDGES_AREAS[nextIdx].layer);
        setPanelOpen(true);
        return JUDGES_AREAS[nextIdx].id;
      });
    }, 8500);
    return () => window.clearInterval(timer);
  }, [judgesDemoOpen, guidedPlaying]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!judgesDemoOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (infoOpen) setInfoOpen(false);
        else if (selectedAsset) setSelectedAsset(null);
        else setJudgesDemoOpen(false);
      } else if (e.key === 'ArrowRight') {
        const next = JUDGES_AREAS[(areaIndex + 1) % JUDGES_AREAS.length];
        selectArea(next.id);
      } else if (e.key === 'ArrowLeft') {
        const prev = JUDGES_AREAS[(areaIndex - 1 + JUDGES_AREAS.length) % JUDGES_AREAS.length];
        selectArea(prev.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [judgesDemoOpen, infoOpen, selectedAsset, areaIndex, setJudgesDemoOpen]);

  // Fullscreen listener
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && rootRef.current) {
        await rootRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if browser blocks fullscreen in embedded iframe
    }
  };

  if (!judgesDemoOpen) return null;

  const handleOpenFullPage = (page: NavPageId) => {
    setActivePage(page);
    setJudgesDemoOpen(false);
  };

  const handleSelect3DAsset = (asset: SelectedAsset) => {
    setSelectedAsset(asset);
    setGuidedPlaying(false); // Free exploration takes priority on click
  };

  const handleGuidedToggle = () => {
    if (!guidedActive) {
      setGuidedActive(true);
      setGuidedPlaying(true);
      setPanelOpen(true);
    } else {
      setGuidedPlaying((p) => !p);
    }
  };

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="PRAVAHA Interactive 3D Experience"
      className="fixed inset-0 z-[100] overflow-hidden bg-[#0B1220] text-white"
    >
      {/* FULL-VIEWPORT 3D DATA-CENTRE DIGITAL TWIN */}
      <div className="absolute inset-0">
        <DataCentre3DScene
          racks={racks}
          layer={layer}
          cameraPreset={currentArea.camera}
          selectedAsset={selectedAsset}
          onSelectAsset={handleSelect3DAsset}
          waterFlowLph={optimisation.baseline.waterConsumptionLph}
          ambientTempC={conditions.ambientTempC}
          highlightMode={highlightMode}
          gpuUtilPct={conditions.gpuUtilPct}
        />
      </div>

      {/* Subtle top/bottom vignette gradients for crisp HUD legibility */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-24 bg-gradient-to-b from-[#08101C]/85 to-transparent" />
      <div className="pointer-events-none fixed inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#08101C]/90 to-transparent" />

      {/* MINIMAL REDESIGNED PRESENTATION HEADER */}
      <header className="relative z-40 flex h-13 items-center justify-between gap-3 px-4 lg:px-6">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded border border-[#4E95E6]/50 bg-[#142334]/90">
              <Activity className="h-3.5 w-3.5 text-[#7FD3D2]" strokeWidth={2.2} />
            </div>
            <span className="text-sm font-bold tracking-[0.12em] text-white">PRAVAHA</span>
          </div>

          <span className="h-4 w-px bg-white/15" />

          {/* Subtle facility selector */}
          <label htmlFor="judges-fac-select" className="sr-only">
            Select conceptual facility profile
          </label>
          <select
            id="judges-fac-select"
            value={facility.id}
            onChange={(e) => setFacilityId(e.target.value)}
            className="h-7 rounded border border-white/15 bg-[#0F1A2B]/80 px-2 text-[11px] font-medium text-[#DCE4EE] backdrop-blur-md focus:border-[#4E95E6] focus:outline-none"
          >
            {facilities.map((f) => (
              <option key={f.id} value={f.id} className="bg-[#0F1A2B] text-white">
                {f.shortName} · Conceptual
              </option>
            ))}
          </select>

          {/* Compact technical metadata info popover */}
          <div className="relative">
            <button
              type="button"
              aria-label="Technical metadata and data integrity details"
              onClick={() => setInfoOpen((v) => !v)}
              className="flex h-7 w-7 items-center justify-center rounded border border-white/15 bg-[#0F1A2B]/75 text-[#9BB0C7] backdrop-blur-md hover:border-white/30 hover:text-white"
            >
              <Info className="h-3.5 w-3.5" />
            </button>
            {infoOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setInfoOpen(false)} />
                <div className="absolute left-0 z-40 mt-2 w-80 rounded-xl border border-white/15 bg-[#0D1727]/95 p-4 text-[11px] leading-relaxed text-[#CBD5E1] shadow-2xl backdrop-blur-md">
                  <div className="font-bold uppercase tracking-wider text-[#7FD3D2]">
                    Technical Metadata &amp; Integrity
                  </div>
                  <ul className="mt-2 space-y-1.5">
                    <li>
                      • <strong className="text-white">3D Scene:</strong> Illustrative conceptual
                      digital twin driven by live simulation state.
                    </li>
                    <li>
                      • <strong className="text-white">Facilities:</strong> BLR-01, PHX-02, and
                      DUB-03 are conceptual profiles, not physical deployments.
                    </li>
                    <li>
                      • <strong className="text-white">Backend:</strong>{' '}
                      {backendStatus === 'connected'
                        ? `FastAPI connected (${backendHealth?.databaseDialect.toUpperCase()})`
                        : 'Offline local simulation fallback'}
                    </li>
                    <li>
                      • <strong className="text-white">Dataset:</strong> Google Borg 2011-2 (
                      {borgSummary
                        ? `${borgSummary.counts.taskUsageRows + borgSummary.counts.jobEventRows} rows`
                        : 'CC BY 4.0'}
                      ).
                    </li>
                    <li>
                      • <strong className="text-white">Hardware:</strong> ESP32 sensor integration
                      is planned / in preparation.
                    </li>
                  </ul>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Minimal right controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleGuidedToggle}
            className={`inline-flex h-7 items-center gap-1.5 rounded border px-2.5 text-[11px] font-semibold backdrop-blur-md transition-colors ${
              guidedPlaying
                ? 'border-[#6E63B8] bg-[#6E63B8] text-white'
                : 'border-white/15 bg-[#0F1A2B]/75 text-[#DCE4EE] hover:bg-white/10'
            }`}
          >
            {guidedPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            <span className="hidden sm:inline">
              {guidedPlaying ? 'Pause Tour' : guidedActive ? 'Resume Tour' : 'Guided Tour'}
            </span>
          </button>

          <button
            type="button"
            aria-pressed={highlightMode}
            onClick={() => setHighlightMode((v) => !v)}
            title="Toggle component highlight focus"
            className={`inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] font-medium backdrop-blur-md transition-colors ${
              highlightMode
                ? 'border-[#7FD3D2] bg-[#329A99]/35 text-[#E4F8F7]'
                : 'border-white/15 bg-[#0F1A2B]/75 text-[#CBD5E1] hover:bg-white/10'
            }`}
          >
            <Sparkles className="h-3 w-3" />
            <span className="hidden md:inline">Highlight</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="flex h-7 w-7 items-center justify-center rounded border border-white/15 bg-[#0F1A2B]/75 text-[#CBD5E1] backdrop-blur-md hover:bg-white/10 hover:text-white"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setJudgesDemoOpen(false)}
            className="inline-flex h-7 items-center gap-1 rounded border border-white/25 bg-white px-2.5 text-[11px] font-bold text-[#0F1A2B] hover:bg-[#EBF2FA]"
          >
            <X className="h-3.5 w-3.5" />
            Exit
          </button>
        </div>
      </header>

      {/* Top-Left Minimal Live KPI Strip (Unobtrusive & Crisp for 1920x1080) */}
      <div className="pointer-events-none fixed left-4 top-16 z-10 flex flex-wrap gap-2 lg:left-6">
        {[
          ['PUE', optimisation.baseline.pue.toFixed(2), '#8FC0F5'],
          ['WUE', `${optimisation.baseline.wue.toFixed(2)} L/kWh`, '#7FD3D2'],
          ['Inlet', `${optimisation.baseline.inletTempC.toFixed(1)} °C`, optimisation.baseline.inletTempC > 32 ? '#E06C6C' : optimisation.baseline.inletTempC > 27.5 ? '#E5B25D' : '#FFFFFF'],
          ['GPU', `${conditions.gpuUtilPct}%`, '#C4BFF2'],
        ].map(([k, v, color]) => (
          <div
            key={k}
            className="rounded-lg border border-white/12 bg-[#0D1727]/72 px-2.5 py-1.5 backdrop-blur-md"
          >
            <div className="text-[9px] font-semibold uppercase tracking-widest text-[#94A8BF]">
              {k}
            </div>
            <div className="tabular-nums text-xs font-bold" style={{ color }}>
              {v}
            </div>
          </div>
        ))}
      </div>

      {/* Left Contextual 3D Asset Inspector */}
      {selectedAsset && (
        <div className="fixed left-4 top-32 z-20 lg:left-6">
          <AssetInspectorCard asset={selectedAsset} onClose={() => setSelectedAsset(null)} />
        </div>
      )}

      {/* Right Interactive Exploration Panel (Collapsible for full 3D view) */}
      <div className="fixed right-4 top-16 z-20 lg:right-6">
        {panelOpen ? (
          <ExplorationPanel
            area={activeArea}
            onClose={() => setPanelOpen(false)}
            onOpenFullPage={handleOpenFullPage}
          />
        ) : (
          <button
            type="button"
            onClick={() => setPanelOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#0D1727]/85 px-3 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-md hover:bg-[#192A42]"
          >
            <PanelRightOpen className="h-4 w-4 text-[#7FD3D2]" />
            Open {currentArea.shortLabel} Panel
          </button>
        )}
      </div>

      {/* Guided Tour Optional Floating Cue */}
      {guidedActive && (
        <div className="fixed bottom-19 left-1/2 z-20 flex w-[min(92vw,680px)] -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-[#6E63B8]/50 bg-[#0D1727]/90 px-4 py-2.5 text-xs shadow-2xl backdrop-blur-md">
          <button
            type="button"
            aria-label="Previous exploration area"
            onClick={() => {
              const prev = JUDGES_AREAS[(areaIndex - 1 + JUDGES_AREAS.length) % JUDGES_AREAS.length];
              selectArea(prev.id);
              setGuidedPlaying(false);
            }}
            className="rounded p-1 text-[#CBD5E1] hover:bg-white/10"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#C4BFF2]">
              {areaIndex + 1}/{JUDGES_AREAS.length} · {currentArea.label}
            </div>
            <p className="truncate text-[11px] text-[#DCE4EE]">{currentArea.cue}</p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Next exploration area"
              onClick={() => {
                const next = JUDGES_AREAS[(areaIndex + 1) % JUDGES_AREAS.length];
                selectArea(next.id);
                setGuidedPlaying(false);
              }}
              className="rounded p-1 text-[#CBD5E1] hover:bg-white/10"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Close guided cue"
              onClick={() => {
                setGuidedActive(false);
                setGuidedPlaying(false);
              }}
              className="rounded p-1 text-[#94A8BF] hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Bottom Floating HUD: 3D Layers (left) + 10 Exploration Areas Dock (center) */}
      <div className="fixed inset-x-4 bottom-4 z-20 flex flex-wrap items-center justify-between gap-2 lg:inset-x-6">
        {/* Layer Switcher */}
        <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-[#0D1727]/85 p-1 backdrop-blur-md">
          <Layers className="mx-1.5 h-3.5 w-3.5 text-[#7FD3D2]" />
          {LAYERS.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setLayer(l.id)}
              className={`rounded-lg px-2 py-1 text-[10px] font-semibold transition-colors ${
                layer === l.id
                  ? 'bg-[#2868B2] text-white'
                  : 'text-[#9BB0C7] hover:bg-white/10 hover:text-white'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>

        {/* 10 Interactive Exploration Areas */}
        <nav
          aria-label="Interactive exploration areas"
          className="flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-white/15 bg-[#0D1727]/85 p-1 backdrop-blur-md"
        >
          {JUDGES_AREAS.map((area) => {
            const active = area.id === activeArea;
            return (
              <button
                key={area.id}
                type="button"
                onClick={() => {
                  selectArea(area.id);
                  setGuidedPlaying(false);
                }}
                className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#6E63B8] text-white'
                    : 'text-[#CBD5E1] hover:bg-white/10 hover:text-white'
                }`}
              >
                {area.shortLabel}
              </button>
            );
          })}
        </nav>

        {/* Subtle honesty label */}
        <div className="hidden rounded-lg border border-white/10 bg-[#0D1727]/70 px-2.5 py-1 text-[10px] text-[#94A8BF] backdrop-blur-md 2xl:block">
          Illustrative 3D Model · Drag to Orbit · Click Assets
        </div>
      </div>
    </div>
  );
};
