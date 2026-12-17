"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  LayoutGrid,
  Loader2,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Users,
  Zap,
} from "lucide-react";
import {
  DemoGuidePopover,
  TelemetryPopover,
  useDismissOnEscapeAndOutside,
} from "@/components/HeaderPopovers";
import { useShaadi } from "@/context/ShaadiProvider";
import { STRATEGY_META } from "@/lib/theme";

const NAV_ITEMS = [
  { href: "/", label: "Wedding Hall", mobileLabel: "Hall", icon: LayoutGrid },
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

const STRATEGY_ORDER = [
  "BALANCED",
  "WARMTH_FIRST",
  "FAMILY_FIRST",
  "FAST_LOCAL_PATCH",
  "FULL_MIN_DISRUPTION",
];

function MandapCrest({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M5 27V13.5C5 8.8 11.2 4.5 16 2.5C20.8 4.5 27 8.8 27 13.5V27"
        stroke="#e3b65b"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.5 27V15.5C9.5 11.8 13.2 8.7 16 7.5C18.8 8.7 22.5 11.8 22.5 15.5V27"
        stroke="#e3b65b"
        strokeWidth="1.35"
        strokeOpacity="0.72"
      />
      <circle cx="16" cy="17.5" r="2.75" stroke="#e3b65b" strokeWidth="1.5" />
      <path
        d="M3.5 27H28.5"
        stroke="#e3b65b"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    event,
    activeJob,
    lastJob,
    dismissedFailedJobId,
    activePlan,
    selectedStrategy,
    setSelectedStrategy,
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
  const popoverContainerRef = useRef<HTMLDivElement | null>(null);

  useDismissOnEscapeAndOutside(
    openPopover !== null,
    popoverContainerRef,
    () => setOpenPopover(null)
  );

  const totalGuests =
    event?.parties.reduce((sum, p) => sum + p.size, 0) ?? 400;
  const totalTables = event?.tables.length ?? 45;
  const jobForTelemetry = activeJob ?? lastJob;
  const showFailedState =
    Boolean(error) ||
    (lastJob?.status === "FAILED" && lastJob.jobId !== dismissedFailedJobId);

  const strategyKeys = activeJob
    ? Object.keys(activeJob.candidates).sort((a, b) => {
        const ia = STRATEGY_ORDER.indexOf(a);
        const ib = STRATEGY_ORDER.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      })
    : ["BALANCED", "WARMTH_FIRST", "FAMILY_FIRST"];

  const statusLabel = isPolling
    ? "SOLVING"
    : showFailedState
    ? "FAILED"
    : activeJob?.status === "SUCCEEDED"
    ? "SUCCEEDED"
    : "READY";

  const durationLabel = jobForTelemetry?.timingsMs.total
    ? `${(jobForTelemetry.timingsMs.total / 1000).toFixed(2)}s`
    : "—";

  const isNavActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname?.startsWith(href);

  return (
    <div
      ref={popoverContainerRef}
      className="min-h-screen flex flex-col lg:flex-row bg-[var(--bg-canvas)] text-[var(--ink-primary)]"
    >
      {/* Desktop Deep Peacock Emerald Command Rail */}
      <aside
        aria-label="Primary Workspace Navigation"
        className="no-print hidden lg:flex lg:w-[224px] lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen bg-[var(--rail-bg)] text-[var(--rail-ink)] border-r border-[var(--rail-border)] select-none"
      >
        {/* Brand Header */}
        <Link
          href="/"
          className="px-4 pt-5 pb-4 flex flex-col items-start gap-2 border-b border-[var(--rail-border)] hover:bg-[var(--rail-hover)] transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <MandapCrest className="h-8 w-8 shrink-0" />
            <div className="min-w-0">
              <div className="text-base font-bold tracking-[-0.02em] text-[#f6f3ec] leading-tight">
                Shaadi Seating
              </div>
              <div className="text-xs font-semibold text-[#e3b65b] leading-tight">
                Solver Studio
              </div>
            </div>
          </div>
          <p className="text-xs text-[var(--rail-muted)] leading-snug tabular-nums">
            {event?.name ?? "Rohan & Meera's Winter Wedding"} · {totalGuests}{" "}
            Guests · {totalTables} Tables
          </p>
        </Link>

        {/* Primary Navigation */}
        <nav className="px-3 py-3.5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`tactile-btn flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium ${
                  active
                    ? "bg-[var(--rail-surface)] text-[#f6f3ec] shadow-[inset_0_0_0_1px_rgba(227,182,91,0.34)]"
                    : "text-[var(--rail-muted)] hover:bg-[var(--rail-hover)] hover:text-[#f6f3ec]"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-[#e3b65b]" : "text-[#8ca8a1]"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Live Strategy Profiles */}
        <div className="px-3 pt-3.5 pb-3 border-t border-[var(--rail-border)] flex-1 overflow-y-auto space-y-4">
          <div>
            <div className="px-2.5 mb-2 flex items-center justify-between text-xs font-semibold text-[#9cb5af]">
              <span>Strategy Profiles</span>
              {activeJob?.mode === "LATE_RSVP" && (
                <span className="font-mono text-[11px] text-[#e3b65b]">
                  Patch Active
                </span>
              )}
            </div>
            <div
              className="space-y-1"
              role="radiogroup"
              aria-label="Seating strategy"
            >
              {strategyKeys.map((key) => {
                const candidate = activeJob?.candidates[key];
                const meta = STRATEGY_META[key] ?? {
                  title: key.replace(/_/g, " "),
                };
                const isSelected = selectedStrategy === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={!activeJob || isPolling}
                    onClick={() => setSelectedStrategy(key)}
                    className={`tactile-btn w-full flex flex-col gap-1 rounded-lg px-2.5 py-2 text-left disabled:opacity-50 ${
                      isSelected
                        ? "bg-[var(--rail-surface)] text-[#f6f3ec] shadow-[inset_0_0_0_1px_rgba(227,182,91,0.4)]"
                        : "text-[#c3d3cf] hover:bg-[var(--rail-hover)] hover:text-[#f6f3ec]"
                    }`}
                  >
                    <div className="w-full flex items-center justify-between gap-2 text-[13px]">
                      <span
                        className={`truncate font-medium ${
                          isSelected ? "text-[#e3b65b]" : ""
                        }`}
                      >
                        {meta.title}
                      </span>
                      <span
                        className={`font-mono tabular-nums text-xs rounded px-1.5 py-0.5 shrink-0 ${
                          isSelected
                            ? "bg-[#e3b65b] text-[#0d2824] font-bold"
                            : "bg-[#12332d] text-[#a6bdb7]"
                        }`}
                      >
                        {candidate ? candidate.score.toFixed(1) : "—"}
                      </span>
                    </div>
                    {candidate && (
                      <div className="text-[11px] font-mono tabular-nums text-[#9cb5af]">
                        {candidate.metrics.eldersInWarmZonePct}% warm ·{" "}
                        {candidate.metrics.familyCohesionPct}% cluster
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Concise At-A-Glance Floorplan Key */}
          <div className="px-2.5 pt-3 border-t border-[var(--rail-border)] space-y-2 text-xs text-[#b7cbc6]">
            <div className="font-semibold text-[#9cb5af]">Hall Key</div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-[#e3b65b] shrink-0" />
                <span>Patio Heater Warmth</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-[#3895bd] shrink-0" />
                <span>Doorway Cold Draught</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-sm bg-[#2b8a76] border border-[#5fc2ac] shrink-0" />
                <span>Seated Chair</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-[#10b981] shrink-0" />
                <span>Wheelchair Bay (+1)</span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Telemetry & Controls */}
        <div className="px-3 py-3 border-t border-[var(--rail-border)] space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() =>
                setOpenPopover((v) =>
                  v === "DEMO_GUIDE" ? null : "DEMO_GUIDE"
                )
              }
              aria-expanded={openPopover === "DEMO_GUIDE"}
              className="tactile-btn inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#11312c] hover:bg-[#17403a] px-2 py-2 text-xs font-medium text-[#e2ece9] border border-[#1f4d45]"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#e3b65b]" />
              <span>Demo Script</span>
            </button>
            <button
              type="button"
              disabled={isBooting || isPolling}
              onClick={() => void resetDemo()}
              className="tactile-btn inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#11312c] hover:bg-[#17403a] px-2 py-2 text-xs font-medium text-[#e2ece9] border border-[#1f4d45] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#a6bdb7]" />
              <span>Reset</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              setOpenPopover((v) => (v === "TELEMETRY" ? null : "TELEMETRY"))
            }
            aria-expanded={openPopover === "TELEMETRY"}
            className="tactile-btn w-full flex items-center justify-between gap-2 rounded-lg bg-[#11312c] hover:bg-[#17403a] px-2.5 py-2 text-xs border border-[#1f4d45]"
          >
            <span className="flex items-center gap-2 min-w-0">
              <span
                className={`h-2 w-2 rounded-full shrink-0 ${
                  isPolling
                    ? "bg-[#e3b65b] animate-pulse"
                    : showFailedState
                    ? "bg-rose-400"
                    : "bg-emerald-400"
                }`}
              />
              <span className="truncate font-medium text-[#f6f3ec]">
                {mockMode ? "Mock Sandbox" : "Live AWS"}
              </span>
            </span>
            <span className="font-mono tabular-nums text-[11px] text-[#e3b65b] shrink-0">
              {statusLabel} {durationLabel}
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile & Tablet Top Header (< lg) */}
      <header className="no-print lg:hidden sticky top-0 z-40 bg-[var(--rail-bg)] text-[var(--rail-ink)] border-b border-[var(--rail-border)] px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2 min-w-0">
            <MandapCrest className="h-6 w-6 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-[-0.02em] truncate">
                Shaadi Seating Solver
              </div>
              <div className="text-[11px] text-[var(--rail-muted)] truncate tabular-nums">
                {totalGuests} Guests ·{" "}
                {STRATEGY_META[selectedStrategy]?.title ?? selectedStrategy}
                {activePlan ? ` (${activePlan.score.toFixed(1)})` : ""}
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setOpenPopover((v) => (v === "TELEMETRY" ? null : "TELEMETRY"))
              }
              aria-label="AWS Step Functions Telemetry"
              className="tactile-btn inline-flex items-center gap-1.5 rounded-lg bg-[var(--rail-surface)] border border-[#245149] px-2 py-1.5 text-[11px] font-medium text-[#f6f3ec]"
            >
              <Activity className="h-3.5 w-3.5 text-[#e3b65b]" />
              <span className="hidden sm:inline">
                {mockMode ? "Mock" : "AWS"}
              </span>
            </button>
            <button
              type="button"
              onClick={() =>
                setOpenPopover((v) =>
                  v === "DEMO_GUIDE" ? null : "DEMO_GUIDE"
                )
              }
              aria-label="3-Minute Demo Script"
              className="tactile-btn inline-flex items-center gap-1 rounded-lg bg-[var(--rail-surface)] border border-[#245149] px-2 py-1.5 text-[11px] font-medium text-[#f6f3ec]"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#e3b65b]" />
              <span className="hidden sm:inline">Script</span>
            </button>
            <button
              type="button"
              disabled={isBooting || isPolling}
              onClick={() => void resetDemo()}
              aria-label="Reset Demo"
              className="tactile-btn inline-flex items-center gap-1 rounded-lg bg-[var(--rail-surface)] border border-[#245149] px-2 py-1.5 text-[11px] font-medium text-[#f6f3ec] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Shared Popovers */}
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

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-0">
        {isPolling && (
          <div
            role="status"
            className="no-print border-b border-[#efd29a] bg-[#fef5e2] px-4 py-1.5 text-xs text-[#704004] flex items-center justify-center gap-2 font-medium"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#b36808]" />
            <span>{pollingMessage ?? "Running Step Functions solver..."}</span>
          </div>
        )}

        {showFailedState && (
          <div
            role="alert"
            className="no-print border-b border-rose-200 bg-rose-50 px-4 sm:px-6 py-2.5 text-xs sm:text-sm text-rose-950 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-rose-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">
                  {lastJob?.status === "FAILED"
                    ? `Solver job failed (${lastJob.mode}): `
                    : "Solver request error: "}
                </span>
                <span className="text-rose-900">
                  {error ??
                    lastJob?.errorMessage ??
                    "Unable to satisfy all hard seating constraints."}
                </span>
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
              {lastJob?.status === "FAILED" && (
                <button
                  type="button"
                  onClick={clearError}
                  className="tactile-btn rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100"
                >
                  Dismiss
                </button>
              )}
              {error && lastJob?.status !== "FAILED" && (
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

        {!isBooting && event && !activeJob && !showFailedState && (
          <div className="no-print border-b border-[#efd29a] bg-[#fef5e2] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-[#704004]">
              <span className="font-semibold">
                {totalGuests} guests unseated across {totalTables} tables.
              </span>{" "}
              <span className="text-[#8a5105]">
                Run the multi-strategy solver to seat every party with 0 hard
                violations.
              </span>
            </div>
            <button
              type="button"
              disabled={isPolling}
              onClick={() => void runSolve()}
              className="tactile-btn inline-flex items-center gap-2 rounded-lg bg-[#0d2824] px-4 py-2 text-xs font-semibold text-[#f6f3ec] hover:bg-[#153933] disabled:opacity-50"
            >
              {isPolling ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#e3b65b]" />
              ) : (
                <Play className="h-3.5 w-3.5 text-[#e3b65b]" />
              )}
              Run Initial Solve
            </button>
          </div>
        )}

        {isBooting ? (
          <div className="p-6 sm:p-8 space-y-4 animate-pulse">
            <div className="h-12 w-full rounded-lg bg-[#e6dfd3]" />
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              <div className="xl:col-span-8 aspect-[3/2] rounded-xl bg-[#e6dfd3]" />
              <div className="xl:col-span-4 h-96 rounded-xl bg-[#e6dfd3]" />
            </div>
          </div>
        ) : (
          <main className="flex-1 min-w-0">{children}</main>
        )}
      </div>

      {/* Fixed Bottom Navigation on Mobile & Tablet (< lg) */}
      <nav
        aria-label="Mobile Navigation"
        className="no-print lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--rail-bg)]/95 backdrop-blur border-t border-[var(--rail-border)] grid grid-cols-4 pb-[env(safe-area-inset-bottom)]"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium ${
                active ? "text-[#e3b65b]" : "text-[#9cb2ac]"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.mobileLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
