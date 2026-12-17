"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Flame,
  LayoutGrid,
  Loader2,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useShaadi } from "@/context/ShaadiProvider";
import { STRATEGY_META } from "@/lib/theme";

const NAV_ITEMS = [
  { href: "/", label: "Floorplan", icon: LayoutGrid },
  { href: "/simulator", label: "Chaos Simulator", icon: Zap },
  { href: "/strategies", label: "Strategy Lab", icon: SlidersHorizontal },
  { href: "/guests", label: "Party Roster", icon: Users },
];

const DEMO_STEPS = [
  {
    step: "1",
    title: "Inspect Hall & Hard Rules",
    href: "/",
    detail:
      "Toggle Thermal, Accessibility & Feud lenses on the 400-guest SVG floorplan. Verify 0 hard violations and Rajesh vs. Vikram uncles separated.",
  },
  {
    step: "2",
    title: "Compare Strategy Trade-offs",
    href: "/strategies",
    detail:
      "Compare Warmth First vs. Family First vs. Balanced, or slide custom priority weights and inspect Step Functions timings.",
  },
  {
    step: "3",
    title: "Trigger Late-RSVP Chaos",
    href: "/simulator",
    detail:
      "Click a 1-click disaster preset (e.g. Chacha's +4 Guests + Feud) and watch minimal-disruption patching vs. a full BALANCED solve.",
  },
  {
    step: "4",
    title: "Verify Move Diff & Roster",
    href: "/guests",
    detail:
      "Audit animated relocation arrows on the hall or search any party in the roster and jump straight to its table.",
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    event,
    activeJob,
    lastJob,
    activePlan,
    selectedStrategy,
    isBooting,
    isPolling,
    pollingMessage,
    error,
    mockMode,
    clearError,
    resetDemo,
    runSolve,
  } = useShaadi();

  const [showTelemetry, setShowTelemetry] = useState(false);
  const [showDemoGuide, setShowDemoGuide] = useState(false);
  const [copiedArn, setCopiedArn] = useState(false);

  const totalGuests =
    event?.parties.reduce((sum, p) => sum + p.size, 0) ?? 400;
  const totalWheelchairs =
    event?.parties.reduce((sum, p) => sum + p.wheelchairs, 0) ?? 8;
  const totalCapacity =
    event?.tables.reduce((sum, t) => sum + t.capacity, 0) ?? 450;

  const metrics = activePlan?.metrics;
  const hardViolations = activePlan?.hardViolations ?? 0;

  const jobForTelemetry = activeJob ?? lastJob;

  const copyExecutionArn = async () => {
    if (!jobForTelemetry?.executionArn) return;
    try {
      await navigator.clipboard.writeText(jobForTelemetry.executionArn);
      setCopiedArn(true);
      setTimeout(() => setCopiedArn(false), 1800);
    } catch {
      // Ignore clipboard failures on non-HTTPS origins
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Top Sticky Command Header */}
      <header className="sticky top-0 z-40 border-b border-stone-200/90 bg-white/95 backdrop-blur-md">
        <div className="mx-auto max-w-[1600px] px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          {/* Brand */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-rose-700 text-white shadow-sm">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold tracking-tight text-sm sm:text-base truncate">
                  Shaadi Seating Solver
                </span>
                <span
                  className={`hidden sm:inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium border ${
                    mockMode
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : "bg-emerald-50 text-emerald-800 border-emerald-200"
                  }`}
                >
                  <Cloud className="h-3 w-3" />
                  {mockMode ? "Mock Sandbox" : "Live AWS API"}
                </span>
              </div>
              <p className="text-[11px] text-[var(--ink-secondary)] truncate">
                {event?.name ?? "Rohan & Meera's Winter Wedding"} · {totalGuests}{" "}
                Guests · {event?.tables.length ?? 45} Tables
              </p>
            </div>
          </div>

          {/* Primary Navigation (horizontally scrollable on narrow mobile) */}
          <nav
            aria-label="Primary navigation"
            className="order-3 w-full lg:order-2 lg:w-auto flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0 no-scrollbar"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors ${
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

          {/* Right Controls: Telemetry, Demo Guide, Reset */}
          <div className="order-2 lg:order-3 flex items-center gap-1.5 sm:gap-2 relative">
            <button
              type="button"
              onClick={() => {
                setShowTelemetry((v) => !v);
                setShowDemoGuide(false);
              }}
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
              onClick={() => {
                setShowDemoGuide((v) => !v);
                setShowTelemetry(false);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              <BookOpen className="h-3.5 w-3.5 text-amber-600" />
              <span className="hidden sm:inline">Demo Guide</span>
            </button>

            <button
              type="button"
              disabled={isPolling}
              onClick={() => void resetDemo()}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
              title="Reset event back to unseated 400-guest baseline"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset Demo</span>
            </button>

            {/* Telemetry Popover */}
            {showTelemetry && (
              <div className="absolute right-0 top-11 z-50 w-80 sm:w-96 max-w-[calc(100vw-1.5rem)] rounded-xl border border-stone-200 bg-white p-4 shadow-xl text-xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-stone-900">
                    AWS Step Functions Execution
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTelemetry(false)}
                    className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mb-2 flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      mockMode
                        ? "bg-amber-100 text-amber-900"
                        : "bg-emerald-100 text-emerald-900"
                    }`}
                  >
                    {mockMode
                      ? "Simulated Step Functions (Mock Mode)"
                      : "Live API Gateway + Step Functions"}
                  </span>
                </div>
                {jobForTelemetry ? (
                  <div className="space-y-2.5">
                    <div className="rounded-lg bg-stone-50 p-2.5 font-mono text-[11px] space-y-1 border border-stone-200/80">
                      <div className="flex justify-between">
                        <span className="text-stone-500">Job ID</span>
                        <span className="text-stone-900 truncate max-w-[190px]">
                          {jobForTelemetry.jobId}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-stone-500">Mode / Strategy</span>
                        <span className="text-stone-900">
                          {jobForTelemetry.mode} ·{" "}
                          {STRATEGY_META[selectedStrategy]?.title ?? selectedStrategy}
                        </span>
                      </div>
                      <div className="pt-1 border-t border-stone-200 flex items-center justify-between gap-2">
                        <span className="truncate text-stone-600">
                          {jobForTelemetry.executionArn}
                        </span>
                        <button
                          type="button"
                          onClick={() => void copyExecutionArn()}
                          className="inline-flex shrink-0 items-center gap-1 rounded bg-white border border-stone-200 px-1.5 py-0.5 text-[10px] hover:bg-stone-100"
                        >
                          {copiedArn ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          {copiedArn ? "Copied" : "Copy ARN"}
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 text-center">
                      <div className="rounded-lg bg-stone-50 p-1.5 border border-stone-200/70">
                        <div className="text-[10px] text-stone-500">Validate</div>
                        <div className="font-mono font-semibold">
                          {jobForTelemetry.timingsMs.validate}ms
                        </div>
                      </div>
                      <div className="rounded-lg bg-stone-50 p-1.5 border border-stone-200/70">
                        <div className="text-[10px] text-stone-500">Solve</div>
                        <div className="font-mono font-semibold">
                          {jobForTelemetry.timingsMs.solve}ms
                        </div>
                      </div>
                      <div className="rounded-lg bg-stone-50 p-1.5 border border-stone-200/70">
                        <div className="text-[10px] text-stone-500">Evaluate</div>
                        <div className="font-mono font-semibold">
                          {jobForTelemetry.timingsMs.evaluate}ms
                        </div>
                      </div>
                      <div className="rounded-lg bg-amber-50 p-1.5 border border-amber-200/80">
                        <div className="text-[10px] text-amber-800">Total</div>
                        <div className="font-mono font-semibold text-amber-900">
                          {jobForTelemetry.timingsMs.total}ms
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-stone-500">
                    Event is seeded with 0 active jobs. Run an Initial Solve to
                    inspect Step Functions timings.
                  </p>
                )}
              </div>
            )}

            {/* Judge Demo Guide Popover */}
            {showDemoGuide && (
              <div className="absolute right-0 top-11 z-50 w-80 sm:w-96 max-w-[calc(100vw-1.5rem)] rounded-xl border border-stone-200 bg-white p-4 shadow-xl text-xs">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="font-semibold text-stone-900">
                    Judge Demo Walkthrough (&lt;3 min)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowDemoGuide(false)}
                    className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <ol className="space-y-2">
                  {DEMO_STEPS.map((item) => (
                    <li
                      key={item.step}
                      className="rounded-lg border border-stone-200/80 bg-stone-50/80 p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span className="font-semibold text-stone-900">
                          {item.step}. {item.title}
                        </span>
                        <Link
                          href={item.href}
                          onClick={() => setShowDemoGuide(false)}
                          className="text-[11px] font-medium text-amber-700 hover:underline"
                        >
                          Open →
                        </Link>
                      </div>
                      <p className="text-[11px] text-stone-600 leading-relaxed">
                        {item.detail}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </div>

        {/* Live Polling Progress Strip */}
        {isPolling && (
          <div className="border-t border-amber-200 bg-amber-50/90 px-4 py-1.5 text-xs text-amber-950 flex items-center justify-center gap-2">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-700" />
            <span>{pollingMessage ?? "Running Step Functions solver..."}</span>
          </div>
        )}

        {/* 5-Card Responsive KPI Strip */}
        <div className="border-t border-stone-200/70 bg-[var(--surface-muted)]/60">
          <div className="mx-auto max-w-[1600px] px-3 sm:px-6 py-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            <div className="rounded-lg bg-white px-3 py-1.5 border border-stone-200/80 flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-stone-500">
                  Hard Violations
                </div>
                <div
                  className={`text-sm sm:text-base font-bold font-mono ${
                    !activePlan
                      ? "text-stone-400"
                      : hardViolations === 0
                      ? "text-emerald-700"
                      : "text-rose-700"
                  }`}
                >
                  {activePlan ? hardViolations : "—"}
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
                <div className="text-sm sm:text-base font-bold font-mono text-amber-700">
                  {metrics ? `${metrics.eldersInWarmZonePct}%` : "—"}
                </div>
              </div>
              <Flame className="h-4 w-4 text-amber-500" />
            </div>

            <div className="rounded-lg bg-white px-3 py-1.5 border border-stone-200/80">
              <div className="text-[10px] uppercase tracking-wider text-stone-500">
                Wheelchair Access
              </div>
              <div className="text-sm sm:text-base font-bold font-mono text-emerald-700">
                {metrics ? `${metrics.wheelchairCompliancePct}%` : "—"}
              </div>
            </div>

            <div className="rounded-lg bg-white px-3 py-1.5 border border-stone-200/80">
              <div className="text-[10px] uppercase tracking-wider text-stone-500">
                Feuds Separated
              </div>
              <div className="text-sm sm:text-base font-bold font-mono text-stone-900">
                {metrics ? `${metrics.feudsSeparatedPct}%` : "—"}
              </div>
            </div>

            <div className="col-span-2 sm:col-span-1 rounded-lg bg-white px-3 py-1.5 border border-stone-200/80">
              <div className="text-[10px] uppercase tracking-wider text-stone-500">
                Seat Cost / Capacity
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-sm sm:text-base font-bold font-mono text-stone-900">
                  {metrics ? `${metrics.seatsUsed} / ${metrics.totalCapacity}` : `${totalGuests + totalWheelchairs} / ${totalCapacity}`}
                </span>
                <span className="text-[10px] text-stone-500 truncate">
                  ({totalGuests} guests + {totalWheelchairs} buffers)
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-[1600px] px-3 sm:px-6 py-4 space-y-4">
        {/* Global Error / Persistent FAILED Job Recovery Banner */}
        {(error || activeJob?.status === "FAILED") && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-900 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4.5 w-4.5 text-rose-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {activeJob?.status === "FAILED"
                    ? "Solver Job Failed (FAILED)"
                    : "Solver Constraint / Request Error"}
                </p>
                <p className="text-rose-800">
                  {error ??
                    activeJob?.errorMessage ??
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
                Retry Solve
              </button>
              <button
                type="button"
                onClick={() => void resetDemo()}
                className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800"
              >
                Reset Demo
              </button>
              {error && activeJob?.status !== "FAILED" && (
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
                {totalGuests} Guests ({event.parties.length} Parties) Unseated across{" "}
                {event.tables.length} Tables
              </p>
              <p className="text-xs text-amber-800">
                Event was seeded with no active seating job. Run the multi-strategy
                solver to seat all parties with 0 hard violations.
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
