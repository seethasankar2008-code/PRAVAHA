import React from 'react';
import {
  Activity,
  ArrowRight,
  Cpu,
  Database,
  Droplets,
  Flame,
  Gauge,
  Layers,
  Leaf,
  Scale,
  Server,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useSimulation } from '../../store/SimulationContext';

export const Section1Problem: React.FC = () => {
  const { facility } = useSimulation();
  const pressures = [
    {
      icon: Zap,
      title: 'Electricity Surge',
      desc: 'Dense GPU clusters drive rapid IT and chiller power escalation.',
      accent: 'text-[#2868B2] bg-[#EBF2FA] border-[#C5D9F0]',
    },
    {
      icon: Droplets,
      title: 'Water Scarcity',
      desc: 'Evaporative towers cut power but consume heavy municipal water.',
      accent: 'text-[#237473] bg-[#E9F5F5] border-[#BDE0DF]',
    },
    {
      icon: Flame,
      title: 'Thermal Risk',
      desc: 'Aggressive energy cuts risk inlet temperatures breaching safe limits.',
      accent: 'text-[#B43C3C] bg-[#FBECEC] border-[#ECC4C4]',
    },
    {
      icon: Leaf,
      title: 'Carbon Volatility',
      desc: 'Grid carbon intensity fluctuates sharply between solar and peak hours.',
      accent: 'text-[#6E63B8] bg-[#F1EFFA] border-[#D5D0EE]',
    },
  ];

  return (
    <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
      <div className="space-y-6 lg:col-span-7">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#D5D0EE] bg-[#F1EFFA] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5B50A3]">
          Section 01 · Problem Statement
        </div>
        <h1 className="text-3xl font-bold leading-tight tracking-tight text-[#0F1A2B] xl:text-4xl">
          Optimising cooling energy alone shifts the burden onto{' '}
          <span className="text-[#2868B2]">water, carbon,</span> and{' '}
          <span className="text-[#6E63B8]">compute safety</span>.
        </h1>
        <p className="max-w-2xl text-base leading-relaxed text-[#4E6075]">
          Modern AI data centres face tightly coupled resource trade-offs. Reducing electricity with
          evaporative cooling stresses local water basins; switching to dry cooling preserves water
          but spikes electricity and carbon during heatwaves. PRAVAHA treats energy, water,
          cooling, carbon, and workload deadlines as a single constrained decision problem.
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {pressures.map((p) => {
            const Icon = p.icon;
            return (
              <div
                key={p.title}
                className="flex items-start gap-3 rounded-lg border border-[#DCE4EE] bg-white p-4 shadow-[0_1px_2px_rgba(15,26,43,0.04)]"
              >
                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border ${p.accent}`}>
                  <Icon className="h-4.5 w-4.5" strokeWidth={1.85} />
                </div>
                <div>
                  <div className="text-sm font-semibold text-[#142334]">{p.title}</div>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#687789]">{p.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="space-y-4 lg:col-span-5">
        <div className="overflow-hidden rounded-xl border border-[#DCE4EE] bg-white shadow-sm">
          <img
            src={facility.heroImage}
            alt="Reference hyperscale data centre facility"
            className="h-64 w-full object-cover xl:h-72"
          />
          <div className="border-t border-[#E6ECF2] px-4 py-3">
            <div className="text-xs font-semibold text-[#142334]">
              PRAVAHA · Sustainable AI Infrastructure Intelligence
            </div>
            <div className="mt-0.5 text-[11px] text-[#687789]">
              Reference facility photography (Wikimedia Commons) · Conceptual model active:{' '}
              <strong>{facility.name}</strong>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-[#C5D9F0] bg-[#F5F9FD] px-4 py-3 text-xs leading-relaxed text-[#294462]">
          <strong className="text-[#142334]">Core Thesis:</strong> Sustainability requires
          evaluating <em>all resources together</em> before issuing an operating recommendation —
          never optimising one KPI in isolation.
        </div>
      </div>
    </div>
  );
};

export const Section2Solution: React.FC = () => {
  const { optimisation, facility } = useSimulation();
  const pillars = [
    {
      num: '01',
      title: 'Water-Aware Cooling Selection',
      desc: 'Compares 5 conceptual cooling architectures (Air, Evaporative, Direct-to-Chip Liquid, Dry, Hybrid) across Normal, Moderate, and Severe water-stress caps.',
      icon: Droplets,
    },
    {
      num: '02',
      title: 'Workload-Aware Orchestration',
      desc: 'Shifts flexible batch jobs toward cooler, lower-carbon hours while strictly locking SLA-bound workloads inside their deadlines.',
      icon: Cpu,
    },
    {
      num: '03',
      title: 'Multi-Objective Optimisation',
      desc: 'Replaces single-KPI tuning with transparent min-max weighted scoring across Energy, Water, Carbon, Performance, and Cost.',
      icon: Scale,
    },
    {
      num: '04',
      title: 'Safety-Constrained Decisions',
      desc: 'Enforces hard thermal (≤ 32 °C), cooling-plant capacity, rack density, throttle margin, and drought-allocation boundaries before ranking.',
      icon: ShieldCheck,
    },
    {
      num: '05',
      title: 'Explainable Trade-Off Reporting',
      desc: 'Shows both resources that improve and resources that worsen — with formulas, assumptions, and auditable decision history.',
      icon: Activity,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="max-w-3xl space-y-2.5">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#C5D9F0] bg-[#EBF2FA] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#2868B2]">
          Section 02 · Proposed Solution
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-[#0F1A2B]">
          A transparent decision-support layer connecting compute, cooling &amp; sustainability.
        </h1>
        <p className="text-sm leading-relaxed text-[#4E6075]">
          Existing tools already provide cooling control or isolated dashboards. PRAVAHA differentiates
          itself by integrating workload flexibility, water scarcity, and safety constraints inside
          one explainable multi-objective engine.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {pillars.map((p) => {
          const Icon = p.icon;
          return (
            <div
              key={p.num}
              className="flex flex-col rounded-lg border border-[#DCE4EE] bg-white p-5 transition-colors hover:border-[#2868B2]/50"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[#6E63B8]">{p.num}</span>
                <Icon className="h-5 w-5 text-[#2868B2]" strokeWidth={1.75} />
              </div>
              <h2 className="mt-3 text-base font-semibold text-[#142334]">{p.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#687789]">{p.desc}</p>
            </div>
          );
        })}

        {/* Live snapshot card */}
        <div className="flex flex-col justify-between rounded-lg border border-[#142334] bg-[#0F1A2B] p-5 text-white">
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-widest text-[#9FC5EF]">
              Live Engine Snapshot
            </span>
            <h2 className="mt-2 text-lg font-semibold">{facility.name}</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">
              {optimisation.recommendedAction}
            </p>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#263B57] pt-3 text-center">
            <div>
              <div className="text-[10px] text-[#94A8BF]">PUE</div>
              <div className="tabular-nums text-sm font-bold text-white">
                {optimisation.recommended.pue.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#94A8BF]">WUE</div>
              <div className="tabular-nums text-sm font-bold text-[#7FD3D2]">
                {optimisation.recommended.wue.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#94A8BF]">Inlet</div>
              <div className="tabular-nums text-sm font-bold text-white">
                {optimisation.recommended.inletTempC.toFixed(1)}°C
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const Section3Architecture: React.FC = () => {
  const { backendStatus, backendHealth } = useSimulation();
  const stages = [
    {
      step: '1. Data Sources',
      status: 'MIXED',
      statusClass: 'bg-[#E9F5F5] text-[#237473] border-[#BDE0DF]',
      icon: Database,
      items: [
        'Google Borg 2011-2 trace (real, CC BY 4.0)',
        'Physics-modeled telemetry (synthetic)',
        'HTTP ingest endpoint ready (/api/sensors/ingest)',
        'Physical ESP32 sensors (Planned)',
      ],
    },
    {
      step: '2. Data Processing',
      status: 'IMPLEMENTED',
      statusClass: 'bg-[#EAF4EF] text-[#2D7D5B] border-[#C6E2D5]',
      icon: Layers,
      items: [
        'Python reproducible CSV extractor',
        'SHA-256 manifest & unit preservation (µs)',
        'Pydantic v2 strict request validation',
        'SQLAlchemy 2.x + Alembic 0001 migrations',
      ],
    },
    {
      step: '3. Storage Layer',
      status: backendStatus === 'connected' ? `ACTIVE: ${(backendHealth?.databaseDialect ?? 'DB').toUpperCase()}` : 'FALLBACK READY',
      statusClass: 'bg-[#EBF2FA] text-[#2868B2] border-[#C5D9F0]',
      icon: Server,
      items: [
        'SQLite zero-setup local DB (active dev)',
        'PostgreSQL 16 via docker-compose.yml',
        'Render Blueprint (render.yaml) ready',
        'Optional TimescaleDB hypertable DDL',
      ],
    },
    {
      step: '4. Resource Intelligence',
      status: 'IMPLEMENTED',
      statusClass: 'bg-[#F1EFFA] text-[#5B50A3] border-[#D5D0EE]',
      icon: Gauge,
      items: [
        'Stull (2011) wet-bulb & COP physics',
        '5-strategy cooling evaluation & caps',
        '24h SLA-safe workload scheduler',
        'Weighted multi-objective scoring engine',
      ],
    },
    {
      step: '5. Decision Support',
      status: 'IMPLEMENTED',
      statusClass: 'bg-[#EAF4EF] text-[#2D7D5B] border-[#C6E2D5]',
      icon: Activity,
      items: [
        'React 19 + TypeScript + Vite 8 UI',
        'Recharts analytics & 2D interactive twin',
        'Explainable trade-offs & audit exports',
        'Vercel SPA ready + offline fallback',
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <div className="max-w-3xl space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#D5D0EE] bg-[#F1EFFA] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5B50A3]">
          Section 03 · Actual System Architecture
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-[#0F1A2B]">
          Verified end-to-end data flow from trace ingestion to explainable decisions.
        </h1>
        <p className="text-sm text-[#4E6075]">
          Only components present in the PRAVAHA repository are shown as implemented. Planned
          physical hardware and cloud/ML extensions are explicitly marked.
        </p>
      </div>

      {/* Horizontal 5-stage architecture diagram */}
      <div className="grid grid-cols-1 items-stretch gap-3 lg:grid-cols-5">
        {stages.map((s, idx) => {
          const Icon = s.icon;
          return (
            <div key={s.step} className="relative flex">
              <div className="flex w-full flex-col rounded-xl border border-[#DCE4EE] bg-white p-4 shadow-[0_1px_3px_rgba(15,26,43,0.04)]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0F1A2B] text-white">
                    <Icon className="h-4 w-4" strokeWidth={1.8} />
                  </div>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${s.statusClass}`}
                  >
                    {s.status}
                  </span>
                </div>
                <h2 className="mt-3 text-sm font-bold text-[#142334]">{s.step}</h2>
                <ul className="mt-2.5 flex-1 space-y-2 text-[11px] leading-snug text-[#4E6075]">
                  {s.items.map((item) => (
                    <li key={item} className="flex items-start gap-1.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2868B2]/70" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {idx < stages.length - 1 && (
                <div className="hidden items-center justify-center lg:flex">
                  <ArrowRight className="-mx-2.5 z-10 h-5 w-5 rounded-full border border-[#DCE4EE] bg-white p-0.5 text-[#2868B2]" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Live API Route Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ['GET /api/health', 'DB dialect & row counts'],
          ['GET /api/metrics/history', 'Persisted telemetry series'],
          ['POST /api/optimise', 'Multi-objective ranking'],
          ['POST /api/workloads/schedule', 'Borg 24h scheduling'],
          ['POST /api/scenarios & /decisions', 'Audit trail persistence'],
        ].map(([route, desc]) => (
          <div key={route} className="rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] p-3">
            <div className="truncate font-mono text-[10px] font-semibold text-[#2868B2]">
              {route}
            </div>
            <div className="mt-1 text-[11px] text-[#687789]">{desc}</div>
          </div>
        ))}
      </div>
    </div>
  );
};
