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
import { useResolver } from "@/context/ResolverProvider";
import { useShaadi } from "@/context/ShaadiProvider";
import { STRATEGY_META } from "@/lib/theme";

const NAV_ITEMS = [
  { href: "/", label: "Seating Plan", mobileLabel: "Plan", icon: LayoutGrid },
  {
    href: "/simulator",
    label: "Late Changes",
    mobileLabel: "Changes",
    icon: Zap,
  },
  {
    href: "/strategies",
    label: "Trade-offs & AWS",
    mobileLabel: "Trade-offs",
    icon: SlidersHorizontal,
  },
  { href: "/guests", label: "Guest List", mobileLabel: "Guests", icon: Users },
];

function MandapCrest({ className = "h-6 w-6" }: { className?: string }) {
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
    constraintStats,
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

  const {
    workspaceMode,
    setWorkspaceMode,
    backendOnline,
    isBooting: liveBooting,
    isBusy: liveBusy,
    busyMessage: liveBusyMessage,
    wsConnected,
    activeEvent: liveEvent,
    seatingPlan: livePlan,
    roster: liveRoster,
    error: liveError,
    clearError: clearLiveError,
    seedNewDemoEvent,
  } = useResolver();

  const [openPopover, setOpenPopover] = useState<
    "TELEMETRY" | "DEMO_GUIDE" | null
  >(null);
  const topActionsRef = useRef<HTMLDivElement | null>(null);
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
    [topActionsRef, activePopoverRef],
    handleClosePopover
  );

  const isLive = workspaceMode === "live";
  const effectiveBooting = isLive ? liveBooting : isBooting;
  const effectiveBusy = isLive ? liveBusy : isPolling;
  const effectiveBusyMessage = isLive ? liveBusyMessage : pollingMessage;

  const totalGuests = isLive
    ? liveRoster?.guests.length ?? 0
    : constraintStats?.totalGuests ??
      event?.parties.reduce((sum, p) => sum + p.size, 0) ??
      400;
  const totalTables = event?.tables.length ?? 45;
  const jobForTelemetry = activeJob ?? lastJob;
  const showFailedState = isLive
    ? Boolean(liveError)
    : Boolean(error) ||
      (lastJob?.status === "FAILED" && lastJob.jobId !== dismissedFailedJobId);

  const isNavActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname?.startsWith(href);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Unified Slim Top Header */}
      <header className="no-print sticky top-0 z-40 h-12 bg-[var(--rail-bg)] text-[var(--rail-ink)] border-b border-[var(--rail-border)] px-3 sm:px-5 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-4 min-w-0">
          <Link href="/" className="flex items-center gap-2.5 min-w-0 shrink-0">
            <MandapCrest className="h-6 w-6 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-[-0.02em] leading-tight text-[#f6f3ec]">
                Shaadi Seating
              </div>
              <div className="text-[11px] text-[var(--rail-muted)] leading-tight tabular-nums truncate max-w-[120px] sm:max-w-[210px]">
                {effectiveBooting
                  ? "Loading hall..."
                  : isLive
                  ? liveEvent
                    ? `${totalGuests} guests · ${liveEvent.name}`
                    : "Live FastAPI Studio"
                  : `${totalGuests} guests · ${
                      STRATEGY_META[selectedStrategy]?.title ?? selectedStrategy
                    }`}
              </div>
            </div>
          </Link>

          {/* Clean Inline Desktop Route Links */}
          <nav
            aria-label="Primary Workspace Navigation"
            className="hidden lg:flex items-center gap-1"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item.href);
              const navLabel = isLive
                ? item.href === "/"
                  ? "Seating Hall"
                  : item.href === "/simulator"
                  ? "Walk-In & WS"
                  : item.href === "/strategies"
                  ? "Pipeline & KPIs"
                  : "RSVPs & Check-In"
                : item.label;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`tactile-btn inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium whitespace-nowrap ${
                    active
                      ? "bg-[var(--rail-surface)] text-[#f6f3ec] shadow-[inset_0_0_0_1px_rgba(227,182,91,0.36)]"
                      : "text-[var(--rail-muted)] hover:bg-[var(--rail-hover)] hover:text-[#f6f3ec]"
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      active ? "text-[#e3b65b]" : "text-[#8ca8a1]"
                    }`}
                  />
                  <span>{navLabel}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right Workspace Switcher, Live Status, How It Works & Reset Controls */}
        <div
          ref={topActionsRef}
          className="flex items-center gap-1.5 shrink-0"
        >
          {/* Seamless Dual-Mode Pill: Live FastAPI AI vs 400-Guest Showcase */}
          <div
            role="group"
            aria-label="Workspace Data Source"
            className="inline-flex items-center rounded-lg bg-[#091c19] border border-[#1f4d45] p-0.5 text-[11px] font-semibold"
          >
            <button
              type="button"
              disabled={!backendOnline}
              title={
                backendOnline
                  ? "Connected to local FastAPI + Spatial + CP-SAT + WebSocket backend"
                  : "Start FastAPI backend on port 8000 to enable Live Venue AI"
              }
              onClick={() => setWorkspaceMode("live")}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors disabled:opacity-40 ${
                isLive
                  ? "bg-[#e3b65b] text-[#0d2824]"
                  : "text-[#a6bdb7] hover:text-white"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  backendOnline
                    ? wsConnected
                      ? "bg-emerald-600"
                      : "bg-emerald-500"
                    : "bg-rose-400"
                }`}
              />
              <span>Live AI</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceMode("showcase")}
              className={`rounded-md px-2 py-1 transition-colors ${
                !isLive
                  ? "bg-[#e3b65b] text-[#0d2824]"
                  : "text-[#a6bdb7] hover:text-white"
              }`}
            >
              <span>400 Hall</span>
            </button>
          </div>

          {!isLive && (
            <button
              type="button"
              onClick={(e) => {
                lastTriggerRef.current = e.currentTarget;
                setOpenPopover((v) => (v === "TELEMETRY" ? null : "TELEMETRY"));
              }}
              aria-expanded={openPopover === "TELEMETRY"}
              aria-label="Solver Status and Timings"
              title="View solver runtime and AWS execution status"
              className="tactile-btn hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[#11312c] hover:bg-[#17403a] border border-[#1f4d45] px-2.5 py-1.5 text-xs font-medium text-[#f6f3ec]"
            >
              <span
                className={`h-2 w-2 rounded-full shrink-0 ${
                  effectiveBusy
                    ? "bg-[#e3b65b] animate-pulse"
                    : showFailedState
                    ? "bg-rose-400"
                    : "bg-emerald-400"
                }`}
              />
              <Activity className="h-3.5 w-3.5 text-[#8ca8a1]" />
              <span>{mockMode ? "Demo Mode" : "Live AWS"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              lastTriggerRef.current = e.currentTarget;
              setOpenPopover((v) =>
                v === "DEMO_GUIDE" ? null : "DEMO_GUIDE"
              );
            }}
            aria-expanded={openPopover === "DEMO_GUIDE"}
            aria-label="How This App Works"
            title="Read a quick explanation of how the seating solver works"
            className="tactile-btn inline-flex items-center gap-1.5 rounded-lg bg-[#11312c] hover:bg-[#17403a] border border-[#1f4d45] px-2.5 py-1.5 text-xs font-medium text-[#f6f3ec]"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#e3b65b]" />
            <span className="hidden md:inline">How It Works</span>
          </button>

          <button
            type="button"
            disabled={effectiveBooting || effectiveBusy}
            onClick={() => {
              if (isLive) void seedNewDemoEvent();
              else void resetDemo();
            }}
            aria-label={isLive ? "Seed Fresh Demo Hall" : "Reset Demo"}
            title={
              isLive
                ? "Create and solve a fresh Grand Ballroom demo event"
                : "Reset all late changes back to the original 400-guest hall"
            }
            className="tactile-btn inline-flex items-center gap-1.5 rounded-lg bg-[#11312c] hover:bg-[#17403a] border border-[#1f4d45] px-2.5 py-1.5 text-xs font-medium text-[#e2ece9] disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#a6bdb7]" />
            <span className="hidden md:inline">
              {isLive ? "Fresh Hall" : "Reset Demo"}
            </span>
          </button>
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
      <div className="flex-1 min-w-0 flex flex-col pb-16 lg:pb-0">
        {effectiveBusy && (
          <div
            role="status"
            className="no-print border-b border-[#efd29a] bg-[#fef5e2] px-4 py-1.5 text-xs text-[#704004] flex items-center justify-center gap-2 font-medium"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#b36808]" />
            <span>{effectiveBusyMessage ?? "Updating seating plan..."}</span>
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
                  {isLive
                    ? "Backend notice: "
                    : lastJob?.status === "FAILED"
                    ? "Could not satisfy all rules: "
                    : "Request error: "}
                </span>
                <span className="text-rose-900">
                  {isLive
                    ? liveError
                    : error ??
                      lastJob?.errorMessage ??
                      "Unable to satisfy all hard seating constraints."}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {!isLive && (
                <>
                  <button
                    type="button"
                    disabled={isPolling}
                    onClick={() => void runSolve()}
                    className="tactile-btn rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-900 hover:bg-rose-100 disabled:opacity-50"
                  >
                    Re-run Solve
                  </button>
                  <button
                    type="button"
                    onClick={() => void resetDemo()}
                    className="tactile-btn rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800"
                  >
                    Reset
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={isLive ? clearLiveError : clearError}
                className="tactile-btn rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {!isLive && !isBooting && event && !activeJob && !showFailedState && (
          <div className="no-print border-b border-[#efd29a] bg-[#fef5e2] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-[#704004]">
              <span className="font-semibold">
                {totalGuests} guests ready across {totalTables} tables.
              </span>{" "}
              <span className="text-[#8a5105]">
                Run Initial Solve to seat everyone safely.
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

        {effectiveBooting ? (
          <div className="p-4 sm:p-6 space-y-4">
            <div className="h-16 w-full rounded-xl border border-[var(--border-subtle)] bg-white/80 p-4 flex items-center gap-3">
              <Loader2 className="h-4 w-4 animate-spin text-[#0d2824]" />
              <span className="text-xs font-medium text-[var(--ink-secondary)]">
                {livePlan || !isLive
                  ? "Loading wedding hall studio..."
                  : "Connecting to FastAPI backend & spatial engine..."}
              </span>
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
