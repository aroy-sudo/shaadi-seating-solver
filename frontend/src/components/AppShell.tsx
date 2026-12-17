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
  { href: "/", label: "Floorplan", icon: LayoutGrid },
  { href: "/simulator", label: "Chaos Simulator", icon: Zap },
  { href: "/strategies", label: "Strategy Lab", icon: SlidersHorizontal },
  { href: "/guests", label: "Party Roster", icon: Users },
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
  const showFailedState =
    Boolean(error) || lastJob?.status === "FAILED";

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Top Sticky Command Header */}
      <header className="sticky top-0 z-40 border-b border-stone-200/90 bg-white/95 backdrop-blur-md">
        <div className="mx-auto max-w-[1600px] px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
          {/* Brand */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-rose-700 text-white shadow-sm">
              <Sparkles className="h-4 w-4" />
            </div>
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
              <p className="text-[11px] text-[var(--ink-secondary)] truncate">
                {event?.name ?? "Rohan & Meera's Winter Wedding"} · {totalGuests}{" "}
                Guests · {event?.tables.length ?? 45} Tables
              </p>
            </div>
          </div>

          {/* Primary Navigation */}
          <nav
            aria-label="Primary navigation"
            className="order-3 w-full xl:order-2 xl:w-auto flex items-center gap-1 overflow-x-auto pb-0.5 xl:pb-0 no-scrollbar"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors ${
                    active
                      ? "bg-stone-900 text-white shadow-sm"
                      : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div
            ref={controlsRef}
            className="order-2 xl:order-3 flex items-center gap-1.5 sm:gap-2 relative"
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
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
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
              <span className="hidden sm:inline font-mono">
                {isPolling
                  ? "RUNNING"
                  : jobForTelemetry
                  ? `${jobForTelemetry.status} (${(
                      jobForTelemetry.timingsMs.total / 1000
                    ).toFixed(2)}s)`
                  : "NO ACTIVE JOB"}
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
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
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
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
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
          <div className="border-t border-amber-200 bg-amber-50/90 px-4 py-1 text-xs text-amber-950 flex items-center justify-center gap-2">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-700" />
            <span>{pollingMessage ?? "Running Step Functions solver..."}</span>
          </div>
        )}

        {/* 5-Card Responsive KPI Strip */}
        <div className="border-t border-stone-200/70 bg-[var(--surface-muted)]/60">
          <div className="mx-auto max-w-[1600px] px-3 sm:px-6 py-1.5 grid grid-cols-2 md:grid-cols-5 gap-2">
            <div className="rounded-lg bg-white px-3 py-1.5 border border-stone-200/80 flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-stone-500">
                  Hard Violations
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
                className={`h-4 w-4 ${
                  !activePlan
                    ? "text-stone-300"
                    : hardViolations === 0
                    ? "text-emerald-600"
                    : "text-rose-600"
                }`}
              />
            </div>

            <div className="rounded-lg bg-white px-3 py-1.5 border border-stone-200/80 flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-stone-500">
                  Elders in Warm Zone
                </div>
                <div className="text-sm font-bold font-mono text-amber-700">
                  {metrics ? `${metrics.eldersInWarmZonePct}%` : "—"}
                </div>
              </div>
              <Flame className="h-4 w-4 text-amber-500" />
            </div>

            <div className="rounded-lg bg-white px-3 py-1.5 border border-stone-200/80">
              <div className="text-[10px] uppercase tracking-wider text-stone-500">
                Wheelchair Access
              </div>
              <div className="text-sm font-bold font-mono text-emerald-700">
                {metrics ? `${metrics.wheelchairCompliancePct}%` : "—"}
              </div>
            </div>

            <div className="rounded-lg bg-white px-3 py-1.5 border border-stone-200/80">
              <div className="text-[10px] uppercase tracking-wider text-stone-500">
                Feuds Separated
              </div>
              <div className="text-sm font-bold font-mono text-stone-900">
                {metrics ? `${metrics.feudsSeparatedPct}%` : "—"}
              </div>
            </div>

            <div className="col-span-2 md:col-span-1 rounded-lg bg-white px-3 py-1.5 border border-stone-200/80">
              <div className="text-[10px] uppercase tracking-wider text-stone-500">
                Seat Cost / Capacity
              </div>
              <div className="flex flex-wrap items-baseline gap-x-1.5">
                <span className="text-sm font-bold font-mono text-stone-900 whitespace-nowrap">
                  {metrics
                    ? `${metrics.seatsUsed} / ${metrics.totalCapacity}`
                    : `${totalGuests + totalWheelchairs} / ${totalCapacity}`}
                </span>
                <span className="text-[10px] text-stone-500 whitespace-nowrap">
                  ({totalGuests}g + {totalWheelchairs} buffers)
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-[1600px] px-3 sm:px-6 py-4 space-y-4">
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
                    ? `Solver Job Failed (${lastJob.mode})`
                    : "Solver Constraint / Request Error"}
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
                className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-900 hover:bg-rose-100 disabled:opacity-50"
              >
                Run Full Solve
              </button>
              <button
                type="button"
                onClick={() => void resetDemo()}
                className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800"
              >
                Reset Demo
              </button>
              {error && (
                <button
                  type="button"
                  onClick={clearError}
                  className="rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100"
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
                {totalGuests} Guests ({event.parties.length} Parties) Unseated
                across {event.tables.length} Tables
              </p>
              <p className="text-xs text-amber-800">
                Event was seeded with no active seating job. Run the
                multi-strategy solver to seat all parties with 0 hard
                violations.
              </p>
            </div>
            <button
              type="button"
              disabled={isPolling}
              onClick={() => void runSolve()}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-amber-700 disabled:opacity-50"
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
          <div className="rounded-2xl border border-stone-200 bg-white p-12 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-amber-600 mx-auto mb-3" />
            <p className="text-sm font-medium text-stone-700">
              Loading {event?.name ?? "winter wedding"} banquet layout...
            </p>
          </div>
        ) : (
          children
        )}
      </main>
    </div>
  );
}
