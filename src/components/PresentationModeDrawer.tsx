import React, { useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Presentation,
  RotateCcw,
  X,
} from 'lucide-react';
import { useSimulation } from '../store/SimulationContext';

interface DemoStep {
  title: string;
  caption: string;
  apply: (ctx: ReturnType<typeof useSimulation>) => void;
}

const DEMO_STEPS: DemoStep[] = [
  {
    title: '1. Data-Centre Facility Overview',
    caption:
      'Start at the Command Centre showing all 9 resource indicators, live simulated power/water/carbon trends, and the active Bengaluru conceptual campus.',
    apply: (ctx) => {
      ctx.resetSimulation();
      ctx.setActivePage('command');
    },
  },
  {
    title: '2. Virtual Sensor Network',
    caption:
      'Open Sensor Intelligence to inspect the 12 virtual IoT sensor nodes (clearly labeled SIMULATED IoT DATA — no physical hardware claimed).',
    apply: (ctx) => {
      ctx.setActivePage('sensors');
    },
  },
  {
    title: '3. Increase GPU Workload (68% → 92%)',
    caption:
      'Inject a realistic AI training surge pushing GPU cluster utilisation to 92%, immediately raising heat rejection load and power draw.',
    apply: (ctx) => {
      ctx.updateConditions({ gpuUtilPct: 92, cpuUtilPct: 76 });
      ctx.setActivePage('sensors');
    },
  },
  {
    title: '4. Inspect Thermal & Power Response in Twin',
    caption:
      'Navigate to the interactive 2D Infrastructure Twin to see Zone A GPU racks heat up while Zone B remains comparatively cool.',
    apply: (ctx) => {
      ctx.setSelectedRackId('R-A2');
      ctx.setActivePage('twin');
    },
  },
  {
    title: '5. Trigger Severe Water-Stress Scenario',
    caption:
      'Switch municipal water availability to SEVERE stress (≤ 160 L/hr cap), disqualifying water-intensive evaporative cooling towers.',
    apply: (ctx) => {
      ctx.updateConditions({ waterStress: 'severe', ambientTempC: 35.0 });
      ctx.setActivePage('cooling');
    },
  },
  {
    title: '6. Run Multi-Objective Optimisation Engine',
    caption:
      'Evaluate all 5 conceptual cooling strategies with weighted priorities (Energy, Water, Carbon, Performance, Cost) and hard safety checks.',
    apply: (ctx) => {
      ctx.setWeights({ energy: 20, water: 35, carbon: 20, performance: 15, cost: 10 });
      ctx.setActivePage('resource');
    },
  },
  {
    title: '7. Compare Baseline vs Recommended Cooling',
    caption:
      'Inspect how Evaporative cooling is blocked by the severe water cap, while Direct-to-Chip Liquid stays inside water and thermal safety limits.',
    apply: (ctx) => {
      ctx.setActivePage('cooling');
    },
  },
  {
    title: '8. Demonstrate Workload-Aware Scheduling',
    caption:
      'Inspect the 24-hour scheduler shifting flexible AI batch jobs away from high-carbon/hot hours while keeping 100% of SLA deadlines intact.',
    apply: (ctx) => {
      ctx.setActivePage('workloads');
    },
  },
  {
    title: '9. Explain Resource Trade-Offs Honestly',
    caption:
      'Return to the Explainable Decision panel to highlight both improved resources and worsened trade-offs (e.g., maintenance/OpEx vs water saved).',
    apply: (ctx) => {
      ctx.setActivePage('resource');
    },
  },
  {
    title: '10. Commit Final Decision & Audit Record',
    caption:
      'Commit the recommended strategy to Decision History so evaluators can inspect and export the complete reproducible audit record.',
    apply: (ctx) => {
      ctx.commitOptimisationDecision('presentation', true);
      ctx.setActivePage('history');
    },
  },
];

export const PresentationModeDrawer: React.FC = () => {
  const ctx = useSimulation();
  const { presentationOpen, setPresentationOpen, presentationStep, setPresentationStep } = ctx;

  useEffect(() => {
    if (!presentationOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPresentationOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [presentationOpen, setPresentationOpen]);

  if (!presentationOpen) return null;

  const step = DEMO_STEPS[presentationStep] ?? DEMO_STEPS[0];

  const goTo = (index: number) => {
    const clamped = Math.max(0, Math.min(DEMO_STEPS.length - 1, index));
    setPresentationStep(clamped);
    DEMO_STEPS[clamped].apply(ctx);
  };

  return (
    <div
      role="region"
      aria-label="Presentation Mode controller"
      className="no-print fixed bottom-4 left-1/2 z-50 w-[min(92vw,760px)] -translate-x-1/2 rounded-md border border-[#329A99] bg-[#142334] p-3.5 text-white shadow-2xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-[#7FD3D2]">
            <Presentation className="h-3.5 w-3.5" />
            Presentation Mode · Step {presentationStep + 1} of {DEMO_STEPS.length}
          </div>
          <h3 className="mt-0.5 text-sm font-semibold text-white">{step.title}</h3>
          <p className="mt-0.5 text-xs leading-relaxed text-[#CBD5E1]">{step.caption}</p>
        </div>
        <button
          type="button"
          aria-label="Close presentation mode"
          onClick={() => setPresentationOpen(false)}
          className="rounded p-1 text-[#9FB2C7] hover:bg-[#243C57] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Step progress dots */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#263C55] pt-2.5">
        <div className="flex items-center gap-1">
          {DEMO_STEPS.map((s, idx) => (
            <button
              key={s.title}
              type="button"
              aria-label={`Jump to ${s.title}`}
              onClick={() => goTo(idx)}
              className={`h-2 rounded-full transition-all ${
                idx === presentationStep
                  ? 'w-6 bg-[#329A99]'
                  : idx < presentationStep
                    ? 'w-2.5 bg-[#7FD3D2]/60'
                    : 'w-2 bg-[#3A516B] hover:bg-[#527092]'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => goTo(0)}
            className="inline-flex items-center gap-1 rounded border border-[#3A516B] px-2 py-1 text-[11px] font-medium text-[#CBD5E1] hover:bg-[#1D3148]"
          >
            <RotateCcw className="h-3 w-3" /> Restart
          </button>
          <button
            type="button"
            disabled={presentationStep === 0}
            onClick={() => goTo(presentationStep - 1)}
            className="inline-flex items-center gap-1 rounded border border-[#3A516B] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1D3148] disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Prev
          </button>
          <button
            type="button"
            disabled={presentationStep === DEMO_STEPS.length - 1}
            onClick={() => goTo(presentationStep + 1)}
            className="inline-flex items-center gap-1 rounded bg-[#329A99] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#2A8483] disabled:opacity-40"
          >
            Next <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
