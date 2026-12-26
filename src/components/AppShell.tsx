import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  ChevronRight,
  Droplets,
  FileText,
  FlaskConical,
  History,
  LayoutDashboard,
  Menu,
  Play,
  Presentation,
  Radio,
  Scale,
  User,
  X,
} from 'lucide-react';
import type { NavPageId } from '../engine/types';
import { useSimulation } from '../store/SimulationContext';

interface NavItem {
  id: NavPageId;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  group: 'Operations' | 'Intelligence' | 'Governance';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'command', label: 'Command Centre', icon: LayoutDashboard, group: 'Operations' },
  { id: 'twin', label: 'Infrastructure Twin', icon: Building2, group: 'Operations' },
  { id: 'sensors', label: 'Sensor Intelligence', icon: Radio, group: 'Operations' },
  { id: 'resource', label: 'Resource Intelligence', icon: Scale, group: 'Intelligence' },
  { id: 'cooling', label: 'Cooling Strategies', icon: Droplets, group: 'Intelligence' },
  { id: 'workloads', label: 'Workload Orchestration', icon: CalendarClock, group: 'Intelligence' },
  { id: 'scenarios', label: 'Scenario Laboratory', icon: FlaskConical, group: 'Intelligence' },
  { id: 'analytics', label: 'Sustainability Analytics', icon: BarChart3, group: 'Governance' },
  { id: 'history', label: 'Decision History', icon: History, group: 'Governance' },
  { id: 'reports', label: 'Reports', icon: FileText, group: 'Governance' },
];

const NAV_GROUPS: NavItem['group'][] = ['Operations', 'Intelligence', 'Governance'];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activePage,
    setActivePage,
    facility,
    facilities,
    setFacilityId,
    running,
    currentTimeLabel,
    alerts,
    setPresentationOpen,
    setPresentationStep,
  } = useSimulation();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const criticalCount = alerts.filter((a) => a.severity === 'critical').length;
  const warnCount = alerts.filter((a) => a.severity === 'warning').length;
  const activeAlertBadge = criticalCount + warnCount;
  const currentNav = NAV_ITEMS.find((n) => n.id === activePage) ?? NAV_ITEMS[0];

  const handleNav = (id: NavPageId) => {
    setActivePage(id);
    setMobileNavOpen(false);
  };

  return (
    <div className="flex min-h-screen w-full bg-[#F4F6F8] text-[#202C3A]">
      {/* Mobile overlay */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0F1B29]/50 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[248px] shrink-0 flex-col border-r border-[#1F3145] bg-[#142334] text-[#CBD5E1] transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand mark */}
        <div className="flex h-[60px] items-center justify-between border-b border-[#22344A] px-4">
          <button
            type="button"
            onClick={() => handleNav('command')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded border border-[#3E6A99] bg-[#1D3550]">
              <Activity className="h-4.5 w-4.5 text-[#7FD3D2]" strokeWidth={2} />
            </div>
            <div className="leading-tight">
              <div className="text-[15px] font-bold tracking-[0.06em] text-white">PRAVAHA</div>
              <div className="text-[10px] font-medium text-[#8FA4BA]">
                Resource Intelligence
              </div>
            </div>
          </button>
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileNavOpen(false)}
            className="rounded p-1 text-[#9FB2C7] hover:bg-[#1D3148] hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation list */}
        <nav className="flex-1 overflow-y-auto px-3 py-3" aria-label="Main navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group} className="mb-4 last:mb-0">
              <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#7D93AA]">
                {group}
              </div>
              <div className="space-y-0.5">
                {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                  const Icon = item.icon;
                  const active = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNav(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`flex w-full items-center gap-2.5 rounded px-2.5 py-2 text-left text-[13px] font-medium transition-colors ${
                        active
                          ? 'bg-[#243C57] text-white shadow-[inset_3px_0_0_#329A99]'
                          : 'text-[#B8C7D6] hover:bg-[#1D3148] hover:text-white'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${active ? 'text-[#7FD3D2]' : 'text-[#849BB3]'}`}
                        strokeWidth={1.75}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Presentation mode launch */}
        <div className="border-t border-[#22344A] p-3">
          <button
            type="button"
            onClick={() => {
              setPresentationStep(0);
              setPresentationOpen(true);
            }}
            className="flex w-full items-center justify-center gap-2 rounded border border-[#3B7978] bg-[#1F4A4D] px-3 py-2 text-xs font-semibold text-[#E5F7F7] transition-colors hover:bg-[#275C60]"
          >
            <Presentation className="h-3.5 w-3.5" strokeWidth={1.85} />
            Presentation Mode
            <Play className="h-3 w-3" />
          </button>
          <p className="mt-2.5 text-center text-[10px] leading-relaxed text-[#7D93AA]">
            SIMULATED IoT &amp; OPTIMISATION MODEL
            <br />
            No physical hardware connected
          </p>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-[60px] items-center justify-between gap-3 border-b border-[#DFE4EA] bg-white px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="rounded border border-[#DFE4EA] p-1.5 text-[#202C3A] hover:bg-[#F4F6F8] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#202C3A]">
                <span className="hidden text-[#142334] sm:inline">PRAVAHA</span>
                <span className="hidden text-[#B6C2CF] sm:inline">|</span>
                <span className="truncate text-[#495B6E]">Infrastructure Intelligence</span>
                <ChevronRight className="hidden h-3.5 w-3.5 text-[#9AA7B5] md:inline" />
                <span className="hidden truncate font-semibold text-[#2868B2] md:inline">
                  {currentNav.label}
                </span>
              </div>
              <p className="hidden truncate text-[11px] text-[#687789] sm:block">
                Intelligence That Balances Every Resource
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Facility Selector */}
            <label htmlFor="facility-select" className="sr-only">
              Select facility
            </label>
            <select
              id="facility-select"
              value={facility.id}
              onChange={(e) => setFacilityId(e.target.value)}
              className="h-8 rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2 text-xs font-medium text-[#202C3A] focus:border-[#2868B2] focus:outline-none"
            >
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.shortName} · {f.name}
                </option>
              ))}
            </select>

            {/* Simulation status indicator */}
            <div
              className={`hidden items-center gap-1.5 rounded border px-2 py-1 text-[11px] font-semibold md:flex ${
                running
                  ? 'border-[#C6E2D5] bg-[#EAF4EF] text-[#2D7D5B]'
                  : 'border-[#EED3A3] bg-[#FDF4E6] text-[#B87314]'
              }`}
              title="All telemetry values in this prototype are generated by a local thermodynamic simulation engine."
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  running ? 'bg-[#2D7D5B] animate-pulse' : 'bg-[#B87314]'
                }`}
              />
              {running ? 'SIMULATED LIVE' : 'SIM PAUSED'}
            </div>

            {/* Clock */}
            <div className="tabular-nums hidden rounded border border-[#DFE4EA] bg-[#F8FAFC] px-2 py-1 text-[11px] font-medium text-[#495B6E] xl:block">
              {currentTimeLabel}
            </div>

            {/* Alerts dropdown */}
            <div className="relative">
              <button
                type="button"
                aria-label={`Operational alerts (${activeAlertBadge} active)`}
                onClick={() => setAlertsOpen((o) => !o)}
                className="relative flex h-8 w-8 items-center justify-center rounded border border-[#DFE4EA] bg-white text-[#495B6E] transition-colors hover:bg-[#F4F6F8]"
              >
                <Bell className="h-4 w-4" strokeWidth={1.75} />
                {activeAlertBadge > 0 && (
                  <span
                    className={`absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white ${
                      criticalCount > 0 ? 'bg-[#B43C3C]' : 'bg-[#B87314]'
                    }`}
                  >
                    {activeAlertBadge}
                  </span>
                )}
              </button>
              {alertsOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setAlertsOpen(false)}
                  />
                  <div className="absolute right-0 z-40 mt-2 w-80 rounded-md border border-[#CBD5E1] bg-white shadow-lg">
                    <div className="flex items-center justify-between border-b border-[#DFE4EA] px-3 py-2">
                      <span className="text-xs font-semibold text-[#202C3A]">
                        Operational Alerts ({alerts.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setAlertsOpen(false)}
                        className="text-[#687789] hover:text-[#202C3A]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="max-h-72 divide-y divide-[#EDF1F5] overflow-y-auto">
                      {alerts.map((a) => (
                        <div key={a.id} className="px-3 py-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`font-semibold ${
                                a.severity === 'critical'
                                  ? 'text-[#B43C3C]'
                                  : a.severity === 'warning'
                                    ? 'text-[#B87314]'
                                    : 'text-[#2D7D5B]'
                              }`}
                            >
                              {a.category} · {a.severity.toUpperCase()}
                            </span>
                            <span className="tabular-nums text-[10px] text-[#687789]">
                              {a.timestamp}
                            </span>
                          </div>
                          <p className="mt-0.5 font-medium text-[#202C3A]">{a.title}</p>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-[#687789]">
                            {a.detail}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Profile */}
            <div className="hidden items-center gap-2 border-l border-[#DFE4EA] pl-2.5 sm:flex">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#142334] text-white">
                <User className="h-3.5 w-3.5" strokeWidth={1.8} />
              </div>
              <div className="hidden leading-tight lg:block">
                <div className="text-[11px] font-semibold text-[#202C3A]">Ops Architect</div>
                <div className="text-[10px] text-[#687789]">Reviewer Mode</div>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-6">
          {children}
        </main>
      </div>
    </div>
  );
};
