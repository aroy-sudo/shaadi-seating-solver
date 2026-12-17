"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Cloud,
  Flame,
  LayoutGrid,
  Loader2,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import {
  DemoGuidePopover,
  TelemetryPopover,
  useDismissOnEscapeAndOutside,
} from "@/components/HeaderPopovers";
import { useShaadi } from "@/context/ShaadiProvider";

const NAV_ITEMS = [
  { href: "/", label: "Floorplan", mobileLabel: "Hall", icon: LayoutGrid },
  {
    href: "/simulator",
    label: "Chaos Simulator",
    mobileLabel: "Chaos",
    icon: Zap,
  },
  {
    href: "/strategies",
    label: "Strategy Lab",
    mobileLabel: "Strategies",
    icon: SlidersHorizontal,
  },
  { href: "/guests", label: "Party Roster", mobileLabel: "Roster", icon: Users },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    event,
    activeJob,
    lastJob,
    activePlan,
    isBooting,
    isPolling,
    pollingMessage,
    error,
    mockMode,
    clearError,
    resetDemo,
    runSolve,
  } = useShaadi();

  const [openPopover, setOpenPopover] = useState<
    "TELEMETRY" | "DEMO_GUIDE" | null
  >(null);
  const controlsRef = useRef<HTMLDivElement | null>(null);

  useDismissOnEscapeAndOutside(
    openPopover !== null,
    controlsRef,
    () => setOpenPopover(null)
  );

  const totalGuests =
    event?.parties.reduce((sum, p) => sum + p.size, 0) ?? 400;
  const totalWheelchairs =
    event?.parties.reduce((sum, p) => sum + p.wheelchairs, 0) ?? 8;
  const totalCapacity =
    event?.tables.reduce((sum, t) => sum + t.capacity, 0) ?? 450;

  const metrics = activePlan?.metrics;
  const hardViolations = activePlan?.hardViolations ?? 0;
  const jobForTelemetry = activeJob ?? lastJob;
  const showFailedState = Boolean(error) || lastJob?.status === "FAILED";

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Compact Sticky Command Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-white/95 backdrop-blur-md">
        <div className="mx-auto max-w-[1600px] px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
          {/* Brand */}
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/"
              className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-600 to-rose-700 text-white shadow-sm"
              aria-label="Shaadi Seating Solver Home"
            >
              <Sparkles className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-bold tracking-tight text-sm sm:text-base truncate">
                  Shaadi Seating Solver
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] sm:text-[11px] font-medium border shrink-0 ${
                    mockMode
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : "bg-emerald-50 text-emerald-800 border-emerald-200"
                  }`}
                >
                  <Cloud className="h-3 w-3" />
                  <span className="sm:hidden">
                    {mockMode ? "Mock" : "AWS"}
                  </span>
                  <span className="hidden sm:inline">
                    {mockMode ? "Mock Sandbox" : "Live AWS API"}
                  </span>
                </span>
              </div>
              <p className="text-[11px] text-[var(--ink-secondary)] truncate tabular-nums">
                {event?.name ?? "Rohan & Meera's Winter Wedding"} · {totalGuests}{" "}
                guests · {event?.tables.length ?? 45} tables
              </p>
            </div>
          </div>

          {/* Primary Navigation — fits all 4 tabs visibly even at 390px */}
          <nav
            aria-label="Primary navigation"
            className="order-3 w-full xl:order-2 xl:w-auto grid grid-cols-4 sm:flex sm:items-center gap-1"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`tactile-btn inline-flex items-center justify-center sm:justify-start gap-1.5 rounded-lg px-2 sm:px-3 py-1.5 text-xs sm:text-sm font-medium whitespace-nowrap ${
                    active
                      ? "bg-stone-900 text-white shadow-sm"
                      : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                  <span className="sm:hidden">{item.mobileLabel}</span>
                  <span className="hidden sm:inline">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div
            ref={controlsRef}
            className="order-2 xl:order-3 flex items-center gap-1.5 relative"
          >
            <button
              type="button"
              aria-label="Inspect AWS Step Functions execution telemetry"
              aria-haspopup="dialog"
              aria-expanded={openPopover === "TELEMETRY"}
              onClick={() =>
                setOpenPopover((v) =>
                  v === "TELEMETRY" ? null : "TELEMETRY"
                )
              }
              className={`tactile-btn inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium tabular-nums ${
                isPolling
                  ? "border-amber-300 bg-amber-50 text-amber-900"
                  : jobForTelemetry?.status === "FAILED"
                  ? "border-rose-300 bg-rose-50 text-rose-800"
                  : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
              }`}
              title="Inspect AWS Step Functions execution telemetry"
            >
              {isPolling ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-600" />
              ) : (
                <Activity className="h-3.5 w-3.5 text-emerald-700" />
              )}
              <span className="hidden sm:inline font-mono text-[11px]">
                {isPolling
                  ? "RUNNING"
                  : jobForTelemetry
                  ? `${jobForTelemetry.status} (${(
                      jobForTelemetry.timingsMs.total / 1000
                    ).toFixed(2)}s)`
                  : "NO JOB"}
              </span>
            </button>

            <button
              type="button"
              aria-label="Open Judge Demo Walkthrough"
              aria-haspopup="dialog"
              aria-expanded={openPopover === "DEMO_GUIDE"}
              onClick={() =>
                setOpenPopover((v) =>
                  v === "DEMO_GUIDE" ? null : "DEMO_GUIDE"
                )
              }
              className="tactile-btn inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
              title="Judge Demo Walkthrough"
            >
              <BookOpen className="h-3.5 w-3.5 text-amber-600" />
              <span className="hidden sm:inline">Demo Guide</span>
            </button>

            <button
              type="button"
              aria-label="Reset Demo"
              disabled={isBooting || isPolling}
              onClick={() => void resetDemo()}
              className="tactile-btn inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
              title="Reset event back to unseated 400-guest baseline"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset Demo</span>
            </button>

            {openPopover === "TELEMETRY" && (
              <TelemetryPopover
                job={jobForTelemetry}
                mockMode={mockMode}
                onClose={() => setOpenPopover(null)}
              />
            )}

            {openPopover === "DEMO_GUIDE" && (
              <DemoGuidePopover onClose={() => setOpenPopover(null)} />
            )}
          </div>
        </div>

        {/* Live Polling Progress Strip */}
        {isPolling && (
          <div
            role="status"
            className="border-t border-amber-200 bg-amber-50/90 px-4 py-1 text-xs text-amber-950 flex items-center justify-center gap-2"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-700" />
            <span>{pollingMessage ?? "Running Step Functions solver..."}</span>
          </div>
        )}

        {/* Unified Hairline-Divided KPI Ledger Strip (replaces 5 separate stacked boxes) */}
        <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-muted)]/55">
          <div className="mx-auto max-w-[1600px] px-3 sm:px-6">
            <div className="grid grid-cols-3 md:grid-cols-5 divide-x divide-[var(--border-subtle)] tabular-nums">
              <div className="py-1.5 pr-2 sm:px-3 flex items-center justify-between gap-1">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-[var(--ink-secondary)] truncate">
                    Hard violations
                  </div>
                  <div
                    className={`text-sm font-bold font-mono ${
                      !activePlan
                        ? lastJob?.status === "FAILED"
                          ? "text-rose-700"
                          : "text-stone-400"
                        : hardViolations === 0
                        ? "text-emerald-700"
                        : "text-rose-700"
                    }`}
                  >
                    {activePlan
                      ? hardViolations
                      : lastJob?.status === "FAILED"
                      ? "FAILED"
                      : "—"}
                  </div>
                </div>
                <CheckCircle2
                  aria-hidden="true"
                  className={`hidden sm:block h-4 w-4 shrink-0 ${
                    !activePlan
                      ? "text-stone-300"
                      : hardViolations === 0
                      ? "text-emerald-600"
                      : "text-rose-600"
                  }`}
                />
              </div>

              <div className="py-1.5 px-2 sm:px-3 flex items-center justify-between gap-1">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-[var(--ink-secondary)] truncate">
                    Elders warm
                  </div>
                  <div className="text-sm font-bold font-mono text-amber-700">
                    {metrics ? `${metrics.eldersInWarmZonePct}%` : "—"}
                  </div>
                </div>
                <Flame
                  aria-hidden="true"
                  className="hidden sm:block h-4 w-4 shrink-0 text-amber-500"
                />
              </div>

              <div className="py-1.5 pl-2 sm:px-3">
                <div className="text-[11px] font-medium text-[var(--ink-secondary)] truncate">
                  Wheelchairs
                </div>
                <div className="text-sm font-bold font-mono text-emerald-700">
                  {metrics ? `${metrics.wheelchairCompliancePct}%` : "—"}
                </div>
              </div>

              <div className="col-span-1 md:col-span-1 border-t md:border-t-0 border-[var(--border-subtle)] py-1.5 pr-2 sm:px-3">
                <div className="text-[11px] font-medium text-[var(--ink-secondary)] truncate">
                  Feuds apart
                </div>
                <div className="text-sm font-bold font-mono text-stone-900">
                  {metrics ? `${metrics.feudsSeparatedPct}%` : "—"}
                </div>
              </div>

              <div className="col-span-2 md:col-span-1 border-t md:border-t-0 border-[var(--border-subtle)] py-1.5 pl-2 sm:px-3">
                <div className="text-[11px] font-medium text-[var(--ink-secondary)] truncate">
                  Seat Cost / Capacity
                </div>
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <span className="text-sm font-bold font-mono text-stone-900 whitespace-nowrap">
                    {metrics
                      ? `${metrics.seatsUsed} / ${metrics.totalCapacity}`
                      : `${totalGuests + totalWheelchairs} / ${totalCapacity}`}
                  </span>
                  <span className="text-[11px] text-stone-500 whitespace-nowrap">
                    ({totalGuests}g + {totalWheelchairs} buffers)
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-[1600px] px-3 sm:px-6 py-3 sm:py-4 space-y-3 sm:space-y-4">
        {/* Global Error / FAILED Job Recovery Banner */}
        {showFailedState && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-900 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4.5 w-4.5 text-rose-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {lastJob?.status === "FAILED"
                    ? `Solver job failed (${lastJob.mode})`
                    : "Solver request error"}
                </p>
                <p className="text-rose-800">
                  {error ??
                    lastJob?.errorMessage ??
                    "Unable to satisfy all hard seating constraints."}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isPolling}
                onClick={() => void runSolve()}
                className="tactile-btn rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-900 hover:bg-rose-100 disabled:opacity-50"
              >
                Run Full Solve
              </button>
              <button
                type="button"
                onClick={() => void resetDemo()}
                className="tactile-btn rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800"
              >
                Reset Demo
              </button>
              {error && (
                <button
                  type="button"
                  onClick={clearError}
                  className="tactile-btn rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        )}

        {/* Unseated Empty State Banner when activeJob === null after Reset Demo */}
        {!isBooting && event && !activeJob && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-amber-950">
                {totalGuests} guests ({event.parties.length} parties) unseated
                across {event.tables.length} tables
              </p>
              <p className="text-xs text-amber-800">
                Event was seeded with no active seating job. Run the
                multi-strategy solver to seat every party with 0 hard
                violations.
              </p>
            </div>
            <button
              type="button"
              disabled={isPolling}
              onClick={() => void runSolve()}
              className="tactile-btn inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {isPolling ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              Run Initial Solve ({totalGuests} Guests)
            </button>
          </div>
        )}

        {isBooting ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-white p-6 space-y-4 animate-pulse">
            <div className="h-5 w-64 rounded bg-stone-200" />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-8 aspect-[3/2] rounded-xl bg-stone-100" />
              <div className="lg:col-span-4 h-72 rounded-xl bg-stone-100" />
            </div>
          </div>
        ) : (
          children
        )}
      </main>
    </div>
  );
}
