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
import {
  DEFAULT_STRATEGY,
  STRATEGY_META,
  STRATEGY_ORDER,
} from "@/lib/theme";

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
    constraintStats,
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
  const sidebarPopoverActionsRef = useRef<HTMLDivElement | null>(null);
  const mobilePopoverActionsRef = useRef<HTMLDivElement | null>(null);
  const activePopoverRef = useRef<HTMLDivElement | null>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);

  const handleClosePopover = (restoreFocus?: boolean) => {
    setOpenPopover(null);
    if (restoreFocus && lastTriggerRef.current) {
      requestAnimationFrame(() => lastTriggerRef.current?.focus());
    }
  };

  useDismissOnEscapeAndOutside(
    openPopover !== null,
    [sidebarPopoverActionsRef, mobilePopoverActionsRef, activePopoverRef],
    handleClosePopover
  );

  const totalGuests =
    constraintStats?.totalGuests ??
    event?.parties.reduce((sum, p) => sum + p.size, 0) ??
    400;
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
    : [DEFAULT_STRATEGY, "WARMTH_FIRST", "FAMILY_FIRST"];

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
    <div className="min-h-screen flex flex-col lg:flex-row bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Desktop Deep Peacock Emerald Command Rail */}
      <aside
        aria-label="Primary Workspace Navigation"
        className="no-print hidden lg:flex lg:w-[236px] lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen bg-[var(--rail-bg)] text-[var(--rail-ink)] border-r border-[var(--rail-border)] select-none"
      >
        {/* Brand Header */}
        <Link
          href="/"
          className="px-4 pt-3.5 pb-3 flex flex-col items-start gap-1.5 border-b border-[var(--rail-border)] hover:bg-[var(--rail-hover)] transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <MandapCrest className="h-7 w-7 shrink-0" />
            <div className="min-w-0">
              <div className="text-[15px] font-bold tracking-[-0.02em] text-[#f6f3ec] leading-tight">
                Shaadi Seating
              </div>
              <div className="text-[11px] font-semibold text-[#e3b65b] leading-tight">
                Solver Studio
              </div>
            </div>
          </div>
          <p className="text-[11.5px] text-[var(--rail-muted)] leading-snug tabular-nums">
            {event?.name ?? "Rohan & Meera's Winter Wedding"} · {totalGuests}{" "}
            Guests · {totalTables} Tables
          </p>
        </Link>

        {/* Primary Navigation */}
        <nav className="px-3 py-2.5 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`tactile-btn flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] font-medium ${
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
        <div className="px-3 pt-2.5 pb-2.5 border-t border-[var(--rail-border)] flex-1 overflow-y-auto space-y-3">
          <div>
            <div className="px-2 mb-1.5 flex items-center justify-between text-[11.5px] font-semibold text-[#9cb5af]">
              <span>Strategy Profiles</span>
              {activeJob?.mode === "LATE_RSVP" && (
                <span className="font-mono text-[10.5px] text-[#e3b65b]">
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
                    className={`tactile-btn w-full flex flex-col gap-0.5 rounded-lg px-2.5 py-1.5 text-left disabled:opacity-50 ${
                      isSelected
                        ? "bg-[var(--rail-surface)] text-[#f6f3ec] shadow-[inset_0_0_0_1px_rgba(227,182,91,0.4)]"
                        : "text-[#c3d3cf] hover:bg-[var(--rail-hover)] hover:text-[#f6f3ec]"
                    }`}
                  >
                    <div className="w-full flex items-center justify-between gap-2 text-[12.5px]">
                      <span
                        className={`truncate font-medium ${
                          isSelected ? "text-[#e3b65b]" : ""
                        }`}
                      >
                        {meta.title}
                      </span>
                      <span
                        className={`font-mono tabular-nums text-[11px] rounded px-1.5 py-0.5 shrink-0 ${
                          isSelected
                            ? "bg-[#e3b65b] text-[#0d2824] font-bold"
                            : "bg-[#12332d] text-[#a6bdb7]"
                        }`}
                      >
                        {candidate ? candidate.score.toFixed(1) : "—"}
                      </span>
                    </div>
                    {candidate && (
                      <div className="text-[10.5px] font-mono tabular-nums text-[#9cb5af]">
                        {candidate.metrics.eldersInWarmZonePct}% warm ·{" "}
                        {candidate.metrics.familyCohesionPct}% cohesion
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Compact 2x2 At-A-Glance Floorplan Key */}
          <div className="px-2 pt-2.5 border-t border-[var(--rail-border)] space-y-1.5 text-[11px] text-[#b7cbc6]">
            <div className="font-semibold text-[#9cb5af]">Hall Key</div>
            <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#e3b65b] shrink-0" />
                <span className="truncate">Heater Glow</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#3895bd] shrink-0" />
                <span className="truncate">Cold Draught</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#2b8a76] border border-[#5fc2ac] shrink-0" />
                <span className="truncate">Seated Chair</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#10b981] shrink-0" />
                <span className="truncate">WC Bay (+1)</span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Telemetry & Controls */}
        <div
          ref={sidebarPopoverActionsRef}
          className="px-3 py-2.5 border-t border-[var(--rail-border)] space-y-1.5"
        >
          <button
            type="button"
            onClick={(e) => {
              lastTriggerRef.current = e.currentTarget;
              setOpenPopover((v) => (v === "TELEMETRY" ? null : "TELEMETRY"));
            }}
            aria-expanded={openPopover === "TELEMETRY"}
            className="tactile-btn w-full flex flex-col gap-0.5 rounded-lg bg-[#11312c] hover:bg-[#17403a] px-2.5 py-2 text-left text-xs border border-[#1f4d45]"
          >
            <div className="w-full flex items-center justify-between gap-2">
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
                <span className="font-semibold text-[#f6f3ec]">
                  {mockMode ? "Mock Sandbox" : "Live AWS API"}
                </span>
              </span>
              <Activity className="h-3.5 w-3.5 text-[#8ca8a1] shrink-0" />
            </div>
            <div className="w-full flex items-center justify-between font-mono tabular-nums text-[11px] text-[#e3b65b] pl-4">
              <span>{statusLabel}</span>
              <span>{durationLabel}</span>
            </div>
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                lastTriggerRef.current = e.currentTarget;
                setOpenPopover((v) =>
                  v === "DEMO_GUIDE" ? null : "DEMO_GUIDE"
                );
              }}
              aria-expanded={openPopover === "DEMO_GUIDE"}
              className="tactile-btn inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#11312c] hover:bg-[#17403a] px-2 py-2 text-[11.5px] font-medium text-[#e2ece9] border border-[#1f4d45] whitespace-nowrap"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#e3b65b] shrink-0" />
              <span>Demo Script</span>
            </button>
            <button
              type="button"
              disabled={isBooting || isPolling}
              onClick={() => void resetDemo()}
              className="tactile-btn inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#11312c] hover:bg-[#17403a] px-2 py-2 text-[11.5px] font-medium text-[#e2ece9] border border-[#1f4d45] disabled:opacity-50 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#a6bdb7] shrink-0" />
              <span>Reset</span>
            </button>
          </div>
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
                {isBooting
                  ? "Loading seating state..."
                  : `${totalGuests} Guests · ${
                      STRATEGY_META[selectedStrategy]?.title ?? selectedStrategy
                    }${activePlan ? ` (${activePlan.score.toFixed(1)})` : ""}`}
              </div>
            </div>
          </Link>

          <div ref={mobilePopoverActionsRef} className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                lastTriggerRef.current = e.currentTarget;
                setOpenPopover((v) => (v === "TELEMETRY" ? null : "TELEMETRY"));
              }}
              aria-expanded={openPopover === "TELEMETRY"}
              aria-label="AWS Step Functions Telemetry"
              className="tactile-btn inline-flex items-center gap-1.5 rounded-lg bg-[var(--rail-surface)] border border-[#245149] px-2 py-1.5 text-[11px] font-medium text-[#f6f3ec]"
            >
              <span
                className={`h-2 w-2 rounded-full shrink-0 ${
                  isPolling
                    ? "bg-[#e3b65b] animate-pulse"
                    : showFailedState
                    ? "bg-rose-400"
                    : "bg-emerald-400"
                }`}
              />
              <Activity className="h-3.5 w-3.5 text-[#e3b65b] hidden sm:inline" />
              <span className="hidden sm:inline">
                {mockMode ? "Mock" : "AWS"}
              </span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                lastTriggerRef.current = e.currentTarget;
                setOpenPopover((v) =>
                  v === "DEMO_GUIDE" ? null : "DEMO_GUIDE"
                );
              }}
              aria-expanded={openPopover === "DEMO_GUIDE"}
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
          popoverRef={activePopoverRef}
          job={jobForTelemetry}
          mockMode={mockMode}
          onClose={handleClosePopover}
        />
      )}
      {openPopover === "DEMO_GUIDE" && (
        <DemoGuidePopover
          popoverRef={activePopoverRef}
          constraintStats={constraintStats}
          job={jobForTelemetry}
          onClose={handleClosePopover}
        />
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
              <button
                type="button"
                onClick={clearError}
                className="tactile-btn rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100"
              >
                Dismiss
              </button>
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
          <div className="p-4 sm:p-6 space-y-4">
            <div className="h-20 w-full rounded-xl border border-[var(--border-subtle)] bg-white/80 p-4 flex items-center gap-3">
              <Loader2 className="h-4 w-4 animate-spin text-[#0d2824]" />
              <span className="text-xs font-medium text-[var(--ink-secondary)]">
                Initializing 400-guest seating workspace...
              </span>
            </div>
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
              <div className="xl:col-span-8 aspect-[3/2] rounded-xl border border-[var(--border-subtle)] bg-[#fffdf9]/70 animate-pulse" />
              <div className="xl:col-span-4 h-80 rounded-xl border border-[var(--border-subtle)] bg-white/70 animate-pulse" />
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
