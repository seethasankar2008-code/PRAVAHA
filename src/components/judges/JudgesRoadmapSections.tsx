import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Cloud,
  Cpu,
  Database,
  Globe,
  HardDrive,
  Radio,
  Server,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { useSimulation } from '../../store/SimulationContext';

export const Section7Hardware: React.FC = () => {
  const pipeline = [
    {
      title: 'Physical Sensors',
      status: 'PREPARATION IN PROGRESS',
      variant: 'warn' as const,
      icon: Radio,
      detail: 'Temp/RH (SHT31 / DHT22), rack probe (DS18B20), current/flow sensors under selection.',
    },
    {
      title: 'Microcontroller Node',
      status: 'PLANNED',
      variant: 'neutral' as const,
      icon: Cpu,
      detail: 'ESP32 edge node for sampling, buffering & TLS HTTP/MQTT telemetry upload.',
    },
    {
      title: 'Ingest Gateway API',
      status: 'IMPLEMENTED',
      variant: 'ok' as const,
      icon: Server,
      detail: 'FastAPI POST /api/sensors/ingest with Pydantic validation & pytest verified.',
    },
    {
      title: 'Time-Series Storage',
      status: 'IMPLEMENTED',
      variant: 'ok' as const,
      icon: Database,
      detail: 'SQLAlchemy sensor_samples table (SQLite local / PostgreSQL + TimescaleDB DDL).',
    },
    {
      title: 'PRAVAHA Validation',
      status: 'PLANNED POST-HW',
      variant: 'info' as const,
      icon: ShieldCheck,
      detail: 'Compare physical readings against physics-modeled thermal & water estimates.',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="max-w-3xl space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#EED3A3] bg-[#FDF4E6] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#9A5E0C]">
          <Wrench className="h-3 w-3" /> Section 07 · Hardware Development &amp; Integration
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-[#0F1A2B]">
          Software platform built &amp; ingest-ready; physical hardware preparation in progress.
        </h1>
        <p className="text-sm leading-relaxed text-[#4E6075]">
          Physical sensors are <strong>not yet assembled or connected</strong>. We built the backend
          ingestion contract first so future bench-top sensor readings stream straight into the live
          database and validate our thermal model transparently.
        </p>
      </div>

      {/* Hardware Architecture Pipeline */}
      <div className="grid grid-cols-1 items-stretch gap-3 lg:grid-cols-5">
        {pipeline.map((p, idx) => {
          const Icon = p.icon;
          return (
            <div key={p.title} className="flex">
              <div className="flex w-full flex-col rounded-xl border border-[#DCE4EE] bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#F3F6FA] text-[#142334]">
                    <Icon className="h-4.5 w-4.5" strokeWidth={1.8} />
                  </div>
                </div>
                <div className="mt-3">
                  <StatusBadge variant={p.variant}>{p.status}</StatusBadge>
                </div>
                <h2 className="mt-2.5 text-sm font-bold text-[#142334]">{p.title}</h2>
                <p className="mt-1 flex-1 text-[11px] leading-relaxed text-[#687789]">{p.detail}</p>
              </div>
              {idx < pipeline.length - 1 && (
                <div className="hidden items-center lg:flex">
                  <ArrowRight className="-mx-2.5 z-10 h-5 w-5 rounded-full border border-[#DCE4EE] bg-white p-0.5 text-[#687789]" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="overflow-hidden rounded-xl border border-[#DCE4EE] bg-white">
          <img
            src="/assets/sensor-logger.jpg"
            alt="Reference industrial thermocouple data logger setup"
            className="h-40 w-full object-cover"
          />
          <div className="p-3.5 text-xs text-[#4E6075]">
            <strong className="text-[#142334]">Reference Photo:</strong> Industrial thermocouple
            wiring into a data logger (Wikimedia Commons). Illustrates target instrumentation role.
          </div>
        </div>
        <div className="flex flex-col justify-center rounded-xl border border-[#C5D9F0] bg-[#F5F9FD] p-5 text-xs leading-relaxed text-[#294462]">
          <div className="text-xs font-bold uppercase tracking-wide text-[#2868B2]">
            Why This Sequencing Matters
          </div>
          <ul className="mt-2.5 space-y-2">
            <li>• Zero fabricated claims: hardware nodes remain clearly marked <em>Planned</em>.</li>
            <li>• Schema &amp; validation endpoint (<code>/api/sensors/ingest</code>) are already tested.</li>
            <li>• When physical readings arrive, they carry <code>data_source="http_ingest"</code> distinct from synthetic rows.</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export const Section8Status: React.FC = () => {
  const columns = [
    {
      title: 'Implemented',
      variant: 'ok' as const,
      items: [
        '10-module React + TS + Vite dashboard',
        'FastAPI backend with 5 REST route groups',
        'Weighted multi-objective cooling engine',
        'Google Borg 2011-2 reproducible preprocessor',
        '24h SLA-safe workload scheduler',
        'Interactive 2D floor twin & Reports export',
      ],
    },
    {
      title: 'Tested & Verified',
      variant: 'info' as const,
      items: [
        'pytest suite: 4/4 passing',
        'Alembic migration 0001 verified',
        'Browser full-page reload persistence verified',
        'Pydantic 422 validation verified',
        'tsc -b & Vite production build passing',
        '10/10 local Wikimedia assets HTTP 200',
      ],
    },
    {
      title: 'Partially Completed',
      variant: 'warn' as const,
      items: [
        'PostgreSQL 16 Docker Compose ready (local dev uses SQLite fallback)',
        'Render Blueprint authored (awaiting cloud provisioning)',
        'Vercel frontend live (API URL env ready once Render runs)',
      ],
    },
    {
      title: 'Hardware Preparation',
      variant: 'teal' as const,
      items: [
        'Sensor selection & BOM planning',
        'ESP32 node wiring & calibration plan',
        'Bench-top thermal test rig pending',
      ],
    },
    {
      title: 'Future Development',
      variant: 'neutral' as const,
      items: [
        'ML forecasting & anomaly detection',
        'Live weather & grid carbon API feeds',
        'MILP / Pareto-frontier global solver',
        'Multi-site authentication & RBAC',
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <div className="max-w-3xl space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#C6E2D5] bg-[#EAF4EF] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#2D7D5B]">
          <CheckCircle2 className="h-3 w-3" /> Section 08 · Achievements &amp; Status
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-[#0F1A2B]">
          Clear, evidence-backed engineering status.
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-5">
        {columns.map((col) => (
          <div key={col.title} className="flex flex-col rounded-xl border border-[#DCE4EE] bg-white p-4">
            <StatusBadge variant={col.variant}>{col.title}</StatusBadge>
            <ul className="mt-3 space-y-2 text-[11px] leading-snug text-[#4E6075]">
              {col.items.map((item) => (
                <li key={item} className="flex items-start gap-1.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2868B2]/60" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
};

export const Section9Future: React.FC = () => {
  const phases = [
    {
      phase: 'Phase 2 · Hardware',
      icon: HardDrive,
      title: 'Physical IoT Integration',
      desc: 'Deploy ESP32 sensor bench rig streaming live temperature, humidity, power, and flow readings into PostgreSQL/TimescaleDB.',
    },
    {
      phase: 'Phase 3 · Intelligence',
      icon: Sparkles,
      title: 'Forecasting & Optimisation',
      desc: 'Add time-series forecasting, anomaly detection, and continuous MILP / Pareto-frontier setpoint optimisation.',
    },
    {
      phase: 'Phase 4 · Cloud Scale',
      icon: Cloud,
      title: 'Live Feeds & Multi-Site Ops',
      desc: 'Deploy FastAPI + Postgres on Render/cloud, integrate real weather & regional grid carbon APIs across multiple halls.',
    },
    {
      phase: 'Phase 5 · Validation',
      icon: Globe,
      title: 'Measured Pilot Impact',
      desc: 'Quantify actual PUE, WUE, and emissions reductions against baseline metering in controlled testbed or partner facilities.',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="max-w-3xl space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#D5D0EE] bg-[#F1EFFA] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5B50A3]">
          Section 09 · Future Scope &amp; Deployment
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-[#0F1A2B]">
          From verified prototype to multi-facility sustainable AI operations.
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {phases.map((p) => {
          const Icon = p.icon;
          return (
            <div key={p.phase} className="rounded-xl border border-[#DCE4EE] bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#6E63B8]">
                  {p.phase}
                </span>
                <Icon className="h-5 w-5 text-[#2868B2]" strokeWidth={1.75} />
              </div>
              <h2 className="mt-3 text-base font-bold text-[#142334]">{p.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#687789]">{p.desc}</p>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-[#DCE4EE] bg-white p-5 text-xs leading-relaxed text-[#4E6075]">
        <strong className="text-[#142334]">Deployment Readiness Today:</strong> Frontend deploys on
        Vercel (<code>vercel.json</code>) with automatic offline fallback; backend Blueprint is
        authored for Render (<code>render.yaml</code>) and Docker Compose (<code>docker-compose.yml</code>).
      </div>
    </div>
  );
};

export const Section10Conclusion: React.FC<{
  onExit: () => void;
  onRestart: () => void;
}> = ({ onExit, onRestart }) => {
  const { optimisation, borgSummary } = useSimulation();
  return (
    <div className="mx-auto flex max-w-4xl flex-col items-center space-y-6 py-4 text-center">
      <div className="inline-flex items-center gap-2 rounded-full border border-[#C5D9F0] bg-[#EBF2FA] px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#2868B2]">
        Section 10 · Final Impact &amp; Conclusion
      </div>
      <h1 className="text-4xl font-bold leading-tight tracking-tight text-[#0F1A2B] xl:text-5xl">
        Sustainable AI requires balancing{' '}
        <span className="text-[#2868B2]">every resource</span> — not just one metric.
      </h1>
      <p className="max-w-2xl text-base leading-relaxed text-[#4E6075]">
        PRAVAHA demonstrates a transparent, safety-constrained, and data-backed foundation for
        environmentally responsible AI data centres — uniting cooling strategy, water scarcity,
        carbon-aware scheduling, and explainable engineering decisions in one working platform.
      </p>

      <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[#DCE4EE] bg-white p-4">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#687789]">
            Real Trace Rows Verified
          </div>
          <div className="tabular-nums mt-1 text-2xl font-bold text-[#237473]">
            {borgSummary ? (borgSummary.counts.taskUsageRows + borgSummary.counts.jobEventRows).toLocaleString() : '3,500'}
          </div>
          <div className="text-[11px] text-[#687789]">Google Borg 2011-2 (CC BY 4.0)</div>
        </div>
        <div className="rounded-xl border border-[#DCE4EE] bg-white p-4">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#687789]">
            Feasible Engine Output
          </div>
          <div className="tabular-nums mt-1 text-2xl font-bold text-[#2868B2]">
            {optimisation.recommended.pue.toFixed(2)} PUE
          </div>
          <div className="text-[11px] text-[#687789]">
            {optimisation.recommended.wue.toFixed(2)} WUE · {optimisation.recommended.shortName}
          </div>
        </div>
        <div className="rounded-xl border border-[#DCE4EE] bg-white p-4">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#687789]">
            Working Platform Modules
          </div>
          <div className="tabular-nums mt-1 text-2xl font-bold text-[#6E63B8]">10 Views</div>
          <div className="text-[11px] text-[#687789]">Full-stack FastAPI + React + DB</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={onExit}
          className="rounded-md bg-[#0F1A2B] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1C2E4A]"
        >
          Return to Full Dashboard
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="rounded-md border border-[#CBD5E1] bg-white px-5 py-2.5 text-sm font-semibold text-[#142334] transition-colors hover:bg-[#F3F6FA]"
        >
          Restart Judges Demo
        </button>
      </div>

      <p className="max-w-xl text-[11px] leading-relaxed text-[#7A8A9C]">
        Integrity note: Historical workload provenance comes from Google Borg 2011-2; all PUE,
        WUE, cooling, carbon, and sensor telemetry values are modeled/simulated pending Phase 2
        physical hardware integration.
      </p>
    </div>
  );
};
