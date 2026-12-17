"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Download,
  Play,
  Printer,
  Search,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import {
  BanquetFloorplan,
  type FloorplanLens,
} from "@/components/BanquetFloorplan";
import {
  ChaosPresetList,
  LateRsvpRepairPanel,
  UnseatedSolvePrompt,
} from "@/components/ChaosPanels";
import { PrintableTableCards } from "@/components/PrintableTableCards";
import { TableInspector } from "@/components/TableInspector";
import { useShaadi } from "@/context/ShaadiProvider";
import { CHAOS_PRESETS } from "@/lib/chaosPresets";
import { downloadSeatingCsv } from "@/lib/seatingExport";
import { STRATEGY_META, STRATEGY_ORDER } from "@/lib/theme";

const LENS_KEYS: FloorplanLens[] = [
  "THERMAL",
  "GROUPS",
  "ACCESSIBILITY",
  "FEUDS_MOVES",
];

type StudioTab = "INSPECTOR" | "CHAOS";

function scrollElementIntoViewRespectingMotion(
  el: HTMLElement | null,
  block: ScrollLogicalPosition
) {
  if (!el) return;
  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({
    behavior: prefersReduced ? "auto" : "smooth",
    block,
  });
}

function FloorplanWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    event,
    activeJob,
    lastJob,
    activePlan,
    baselineAssignments,
    lastAddedPartyIds,
    addedIdSet,
    disruptionComparison,
    constraintStats,
    selectedStrategy,
    canonicalStrategy,
    setSelectedStrategy,
    isPolling,
    pollingMessage,
    runSolve,
    runRsvpPatch,
  } = useShaadi();

  const [lens, setLens] = useState<FloorplanLens>("THERMAL");
  const [studioTab, setStudioTab] = useState<StudioTab>("INSPECTOR");
  const [spotlightQuery, setSpotlightQuery] = useState("");
  const [highlightedMovePartyId, setHighlightedMovePartyId] = useState<
    string | null
  >(null);
  const [hoveredMovePartyId, setHoveredMovePartyId] = useState<string | null>(
    null
  );
  const [peekBeforeChaos, setPeekBeforeChaos] = useState(false);

  // Track strategy switch deltas so toggling profiles visibly explains what changed
  const prevSnapshotRef = useRef<{
    jobId: string;
    strategy: string;
    assignments: Record<string, string>;
    eldersWarmPct: number;
  } | null>(null);
  const [strategyShiftNotice, setStrategyShiftNotice] = useState<{
    strategyTitle: string;
    changedTables: Set<string>;
    warmDeltaPct: number;
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const inspectorScrollRef = useRef<HTMLDivElement | null>(null);

  const rawTableParam = searchParams.get("table");
  const selectedTableId =
    rawTableParam &&
    event?.tables.some((t) => t.tableId === rawTableParam)
      ? rawTableParam
      : null;

  useEffect(() => {
    setPeekBeforeChaos(false);
    setHighlightedMovePartyId(null);
    setHoveredMovePartyId(null);
    if (
      activeJob?.mode === "LATE_RSVP" &&
      (activeJob.changeDiff?.moves.length || lastAddedPartyIds.length > 0)
    ) {
      setLens("FEUDS_MOVES");
    }
  }, [
    activeJob?.jobId,
    activeJob?.mode,
    activeJob?.changeDiff?.moves.length,
    lastAddedPartyIds.length,
  ]);

  useEffect(() => {
    if (!activeJob || !activePlan) {
      prevSnapshotRef.current = null;
      setStrategyShiftNotice(null);
      return;
    }

    const prev = prevSnapshotRef.current;
    if (prev && prev.jobId === activeJob.jobId && prev.strategy !== selectedStrategy) {
      const changed = new Set<string>();
      for (const [pid, tid] of Object.entries(activePlan.assignments)) {
        if (prev.assignments[pid] && prev.assignments[pid] !== tid) {
          changed.add(tid);
          changed.add(prev.assignments[pid]);
        }
      }
      const warmDeltaPct = Number(
        (activePlan.metrics.eldersInWarmZonePct - prev.eldersWarmPct).toFixed(1)
      );
      setStrategyShiftNotice({
        strategyTitle: STRATEGY_META[selectedStrategy]?.title ?? selectedStrategy,
        changedTables: changed,
        warmDeltaPct,
      });
    } else if (!prev || prev.jobId !== activeJob.jobId) {
      setStrategyShiftNotice(null);
    }

    prevSnapshotRef.current = {
      jobId: activeJob.jobId,
      strategy: selectedStrategy,
      assignments: activePlan.assignments,
      eldersWarmPct: activePlan.metrics.eldersInWarmZonePct,
    };
  }, [activeJob, activePlan, selectedStrategy]);

  // Keyboard shortcuts: '/' focuses spotlight search, '1'-'4' switches floorplan lenses, 'Esc' clears table/search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === "INPUT" ||
        target?.tagName === "SELECT" ||
        target?.tagName === "TEXTAREA";
      if (isInput) {
        if (e.key === "Escape" && target === searchInputRef.current) {
          setSpotlightQuery("");
          searchInputRef.current?.blur();
        }
        return;
      }

      if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key >= "1" && e.key <= "4") {
        setLens(LENS_KEYS[Number(e.key) - 1]);
      } else if (e.key === "Escape") {
        if (spotlightQuery) setSpotlightQuery("");
        else if (selectedTableId) router.replace("/", { scroll: false });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router, selectedTableId, spotlightQuery]);

  const spotlightTableIds = useMemo(() => {
    const q = spotlightQuery.trim().toLowerCase();
    if (!q || !event) return null;
    const assignments = activePlan?.assignments ?? {};
    const matched = new Set<string>();

    for (const table of event.tables) {
      if (
        table.tableId.toLowerCase().includes(q) ||
        table.label.toLowerCase().includes(q) ||
        table.zone.toLowerCase().includes(q)
      ) {
        matched.add(table.tableId);
      }
    }
    for (const party of event.parties) {
      const hay = `${party.partyId} ${party.name} ${party.group}`.toLowerCase();
      if (hay.includes(q)) {
        const tid = assignments[party.partyId];
        if (tid) matched.add(tid);
      }
    }
    return matched;
  }, [spotlightQuery, event, activePlan]);

  if (!event) return null;

  const handleSelectTable = (
    tableId: string,
    switchToInspectorTab: boolean = true
  ) => {
    if (switchToInspectorTab) {
      setStudioTab("INSPECTOR");
    }
    router.replace(`/?table=${encodeURIComponent(tableId)}`, { scroll: false });
  };

  const handleClearTable = () => {
    router.replace("/", { scroll: false });
  };

  const handleExportCsv = () => {
    if (activePlan) downloadSeatingCsv(event, activePlan, selectedStrategy);
  };

  const handleQuickChaosPreset = async (presetId: string) => {
    if (!activeJob || activeJob.status !== "SUCCEEDED") return;
    const preset = CHAOS_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setHighlightedMovePartyId(null);
    await runRsvpPatch(preset.buildPayload(event, activeJob, canonicalStrategy));
  };

  const handleStudioTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      setStudioTab((prev) => (prev === "INSPECTOR" ? "CHAOS" : "INSPECTOR"));
    }
  };

  const sortedCandidateKeys = activeJob
    ? Object.keys(activeJob.candidates).sort((a, b) => {
        const ia = STRATEGY_ORDER.indexOf(a);
        const ib = STRATEGY_ORDER.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      })
    : [];

  const totalGuests = constraintStats?.totalGuests ?? 400;
  const totalWheelchairs = constraintStats?.totalWheelchairs ?? 8;
  const totalCapacity = constraintStats?.totalCapacity ?? 450;
  const warmSeatsCap = constraintStats?.warmSeatsCapacity ?? 180;
  const elderSeatCost = constraintStats?.elderSeatCost ?? 229;
  const eldersInDraught = constraintStats?.eldersInDraughtCount ?? 0;
  const firstDraughtElderTableId =
    constraintStats?.firstDraughtElderTableId ?? null;
  const totalFeudPairs = constraintStats?.totalFeudPairs ?? 8;

  const metrics = activePlan?.metrics;
  const hardViolations = activePlan?.hardViolations ?? 0;
  const lateRsvpDiff =
    activeJob?.mode === "LATE_RSVP" ? activeJob.changeDiff : null;
  const displayedAssignments =
    peekBeforeChaos && baselineAssignments
      ? baselineAssignments
      : activePlan?.assignments ?? {};

  const warmPct = metrics?.eldersInWarmZonePct ?? 0;
  const capacityPct = metrics
    ? Math.min(100, Math.round((metrics.seatsUsed / metrics.totalCapacity) * 100))
    : Math.min(100, Math.round(((totalGuests + totalWheelchairs) / totalCapacity) * 100));
  const openChairs = metrics
    ? Math.max(0, metrics.totalCapacity - metrics.seatsUsed)
    : Math.max(0, totalCapacity - (totalGuests + totalWheelchairs));

  return (
    <div className="flex flex-col">
      {/* Composed Edge-to-Edge Visual Ledger & Command Bar */}
      <div className="no-print border-b border-[var(--border-subtle)] bg-white">
        {/* Search & Quick Export / Simulation Controls */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2.5 bg-[#fcfbf8]">
          <div className="flex items-center gap-3 w-full sm:w-auto sm:flex-1 min-w-0">
            <div className="relative w-full sm:max-w-[270px]">
              <Search className="h-4 w-4 text-[#6f7772] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                aria-label="Spotlight party or table on floorplan"
                value={spotlightQuery}
                onChange={(e) => setSpotlightQuery(e.target.value)}
                placeholder="Find party, uncle, or T05 (/)"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-white pl-9 pr-8 py-1.5 text-base sm:text-[13px] text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#c27d18]/30"
              />
              {spotlightQuery && (
                <button
                  type="button"
                  onClick={() => setSpotlightQuery("")}
                  aria-label="Clear floorplan search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6f7772] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <span className="hidden 2xl:inline text-xs text-[var(--ink-secondary)] truncate">
              Click any table to see who sits there · Keys{" "}
              <kbd className="font-mono text-[11px] rounded border border-[var(--border-subtle)] bg-[#f4f1ea] px-1 py-0.5">
                1
              </kbd>
              –
              <kbd className="font-mono text-[11px] rounded border border-[var(--border-subtle)] bg-[#f4f1ea] px-1 py-0.5">
                4
              </kbd>{" "}
              switch views
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              disabled={!activePlan}
              onClick={handleExportCsv}
              aria-label="Export seating plan as CSV"
              className="tactile-btn inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-xs sm:text-[13px] font-medium text-[var(--ink-primary)] hover:bg-[#f4f1ea] disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV</span>
            </button>

            <button
              type="button"
              disabled={!activePlan}
              onClick={() => window.print()}
              aria-label="Print table seating cards"
              className="tactile-btn inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-xs sm:text-[13px] font-medium text-[var(--ink-primary)] hover:bg-[#f4f1ea] disabled:opacity-40"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>

            {activeJob && (
              <button
                type="button"
                disabled={isPolling}
                onClick={() => void runSolve()}
                className="tactile-btn hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-[13px] font-medium text-[var(--ink-primary)] hover:bg-[#f4f1ea] disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5 text-[#0d2824]" />
                <span>Re-run Solve</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setStudioTab("CHAOS");
                scrollElementIntoViewRespectingMotion(
                  inspectorScrollRef.current,
                  "nearest"
                );
              }}
              className="tactile-btn ml-auto sm:ml-0 inline-flex items-center gap-1.5 rounded-lg bg-[#0d2824] px-3.5 py-1.5 text-xs sm:text-[13px] font-semibold text-[#f6f3ec] hover:bg-[#153933]"
            >
              <Zap className="h-4 w-4 text-[#e3b65b]" />
              <span>Test Last-Minute Surprise</span>
            </button>
          </div>
        </div>

        {/* Full-Width Visual 5-Rule Wedding Status Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)] tabular-nums">
          <div className="px-4 sm:px-5 py-2.5 space-y-1">
            <div className="flex items-center gap-1.5 text-sm sm:text-base font-bold font-mono text-[#0d2824] leading-tight">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  !activePlan
                    ? "bg-[#b0a899]"
                    : hardViolations === 0
                    ? "bg-[#047857]"
                    : "bg-[#b91c1c]"
                }`}
              />
              <span>
                {activePlan
                  ? hardViolations === 0
                    ? "All Safe (0)"
                    : `${hardViolations} Broken`
                  : lastJob?.status === "FAILED"
                  ? "FAILED"
                  : "Unseated"}
              </span>
            </div>
            <div className="text-xs font-medium text-[var(--ink-secondary)]">
              Safety Rules
            </div>
          </div>

          <div
            className="px-4 sm:px-5 py-2.5 space-y-1"
            title={`${elderSeatCost} elder-party seats competing for ${warmSeatsCap} heated seats (${Math.max(0, elderSeatCost - warmSeatsCap)} spillover)`}
          >
            <div className="flex items-baseline justify-between gap-1 text-sm sm:text-base font-bold font-mono text-[#8a5105] leading-tight">
              <span>{metrics ? `${metrics.eldersInWarmZonePct}%` : "—"}</span>
              <span className="text-[11px] font-medium text-[var(--ink-secondary)]">
                {warmSeatsCap}/{elderSeatCost} warm cap
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#f3ead8] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#c27d18] transition-all duration-300"
                style={{ width: `${Math.min(100, warmPct)}%` }}
              />
            </div>
            <div className="text-xs font-medium text-[var(--ink-secondary)] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span>Elders Heated</span>
              {activePlan && eldersInDraught > 0 && firstDraughtElderTableId && (
                <button
                  type="button"
                  onClick={() => {
                    setLens("THERMAL");
                    handleSelectTable(firstDraughtElderTableId);
                  }}
                  title={`Click to inspect draught-exposed elder at ${firstDraughtElderTableId}`}
                  className="font-mono text-[10px] font-semibold text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-full px-1.5 py-0.5 hover:bg-[#fee2e2]"
                >
                  {eldersInDraught} near cold door ↗
                </button>
              )}
            </div>
          </div>

          <div className="px-4 sm:px-5 py-2.5 space-y-1">
            <div className="flex items-baseline justify-between text-sm sm:text-base font-bold font-mono text-[#047857] leading-tight">
              <span>
                {metrics ? `${metrics.wheelchairCompliancePct}%` : "—"}
              </span>
              <span className="text-[11px] font-medium text-[var(--ink-secondary)]">
                {totalWheelchairs}/{totalWheelchairs} bays
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#e4f3ec] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#047857] transition-all duration-300"
                style={{
                  width: `${metrics ? metrics.wheelchairCompliancePct : 0}%`,
                }}
              />
            </div>
            <div className="text-xs font-medium text-[var(--ink-secondary)]">
              Wheelchair Fit
            </div>
          </div>

          <div className="px-4 sm:px-5 py-2.5 space-y-1">
            <div className="flex items-baseline justify-between text-sm sm:text-base font-bold font-mono text-[#0d2824] leading-tight">
              <span>{metrics ? `${metrics.feudsSeparatedPct}%` : "—"}</span>
              <span className="text-[11px] font-medium text-[var(--ink-secondary)]">
                {totalFeudPairs}/{totalFeudPairs} apart
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#e7e2d8] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#0d2824] transition-all duration-300"
                style={{
                  width: `${metrics ? metrics.feudsSeparatedPct : 0}%`,
                }}
              />
            </div>
            <div className="text-xs font-medium text-[var(--ink-secondary)]">
              Feuds Separated
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 px-4 sm:px-5 py-2.5 space-y-1">
            <div className="flex items-baseline justify-between gap-1 text-sm sm:text-base font-bold font-mono text-[#0d2824] leading-tight">
              <span>
                {metrics
                  ? `${metrics.seatsUsed}/${metrics.totalCapacity}`
                  : `${totalGuests + totalWheelchairs}/${totalCapacity}`}
              </span>
              <span className="text-[11px] font-normal text-[#047857] font-semibold">
                {openChairs} open
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#ece6da] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#0d2824] transition-all duration-300"
                style={{ width: `${capacityPct}%` }}
              />
            </div>
            <div className="text-xs font-medium text-[var(--ink-secondary)]">
              Chairs Filled ({totalGuests}g + {totalWheelchairs}wc)
            </div>
          </div>
        </div>
      </div>

      {/* Compact Strategy Bar on Mobile/Tablet (< lg; desktop uses the Emerald Rail) */}
      {activeJob && (
        <div className="no-print lg:hidden border-b border-[var(--border-subtle)] bg-[#f8f5ee] px-3 py-2 flex flex-wrap items-center gap-1.5">
          {sortedCandidateKeys.map((key) => {
            const candidate = activeJob.candidates[key];
            const isSelected = selectedStrategy === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={isSelected}
                disabled={isPolling}
                onClick={() => setSelectedStrategy(key)}
                className={`tactile-btn inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold disabled:opacity-50 ${
                  isSelected
                    ? "bg-[#0d2824] text-[#e3b65b]"
                    : "bg-white border border-[var(--border-subtle)] text-[var(--ink-primary)]"
                }`}
              >
                <span>{STRATEGY_META[key]?.title ?? key}</span>
                {candidate && (
                  <span className="font-mono text-[10px] opacity-85">
                    {candidate.score.toFixed(1)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {strategyShiftNotice && strategyShiftNotice.changedTables.size > 0 && (
        <div className="no-print border-b border-[#efd29a] bg-[#fff9ea] px-4 sm:px-6 py-1.5 text-xs text-[#704004] flex items-center justify-between gap-2">
          <span>
            Switched to <strong>{strategyShiftNotice.strategyTitle}</strong>:{" "}
            <strong>{strategyShiftNotice.changedTables.size} tables</strong>{" "}
            adjusted on the hall
            {strategyShiftNotice.warmDeltaPct !== 0 && (
              <>
                {" "}
                (
                <strong>
                  {strategyShiftNotice.warmDeltaPct > 0 ? "+" : ""}
                  {strategyShiftNotice.warmDeltaPct}%
                </strong>{" "}
                elders heated)
              </>
            )}
            .
          </span>
          <button
            type="button"
            onClick={() => setStrategyShiftNotice(null)}
            className="font-semibold text-[#8a5105] hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {spotlightTableIds && (
        <div className="no-print border-b border-[var(--border-subtle)] bg-[#fef5e2] px-4 sm:px-6 py-2 text-xs text-[#704004] flex items-center justify-between gap-2">
          <span>
            {spotlightTableIds.size === 0 ? (
              activePlan ? (
                <>No tables or parties matched &ldquo;{spotlightQuery}&rdquo;.</>
              ) : (
                <>
                  No tables matched &ldquo;{spotlightQuery}&rdquo;. Run Initial
                  Solve to search by seated family name.
                </>
              )
            ) : (
              <>
                Spotlight active: highlighting{" "}
                <strong>{spotlightTableIds.size}</strong> table
                {spotlightTableIds.size === 1 ? "" : "s"} for &ldquo;
                {spotlightQuery}&rdquo;.
              </>
            )}
          </span>
          <button
            type="button"
            onClick={() => setSpotlightQuery("")}
            className="font-semibold text-[#8a5105] hover:underline shrink-0"
          >
            Clear search
          </button>
        </div>
      )}

      {/* Main Responsive Split: Wide Top-View Hall Canvas + Fixed-Track Coordinator Studio */}
      <div className="no-print p-3 sm:p-4 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_348px] 2xl:grid-cols-[minmax(0,1fr)_376px] gap-4 items-start">
        <div className="min-w-0 space-y-3">
          <BanquetFloorplan
            event={event}
            assignments={displayedAssignments}
            lens={lens}
            onLensChange={setLens}
            selectedTableId={selectedTableId}
            onSelectTable={handleSelectTable}
            changeDiff={peekBeforeChaos ? null : lateRsvpDiff}
            highlightedMovePartyId={
              hoveredMovePartyId ?? highlightedMovePartyId
            }
            addedPartyIds={
              !peekBeforeChaos && activeJob?.mode === "LATE_RSVP"
                ? lastAddedPartyIds
                : []
            }
            spotlightTableIds={spotlightTableIds}
            changedTableIds={strategyShiftNotice?.changedTables ?? null}
            isSolving={isPolling}
            solvingMessage={pollingMessage}
          />

          {selectedTableId && (
            <button
              type="button"
              onClick={() =>
                scrollElementIntoViewRespectingMotion(
                  inspectorScrollRef.current,
                  "start"
                )
              }
              className="xl:hidden w-full rounded-lg border border-[#efd29a] bg-[#fef5e2] px-3 py-2 text-xs font-semibold text-[#704004] flex items-center justify-between"
            >
              <span>Table {selectedTableId} selected in Inspector</span>
              <span>Jump ↓</span>
            </button>
          )}

          {/* Compact Audit Summary Strip */}
          {activeJob && activeJob.explanations.length > 0 && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[var(--ink-primary)] min-w-0">
                <Sparkles className="h-4 w-4 text-[#c27d18] shrink-0" />
                <span className="truncate font-medium">
                  {activeJob.explanations[0]}
                </span>
              </div>
              <span className="font-mono text-[11px] text-[var(--ink-secondary)] shrink-0">
                Solved in {(activeJob.timingsMs.total / 1000).toFixed(2)}s
              </span>
            </div>
          )}
        </div>

        {/* Right Docked Studio: Table Inspector + Live In-Place Chaos Test */}
        <div
          ref={inspectorScrollRef}
          className="xl:sticky xl:top-3 rounded-xl border border-[var(--border-subtle)] bg-white overflow-hidden"
        >
          {/* Studio Mode Tabs */}
          <div
            role="tablist"
            aria-label="Coordinator Studio Panel"
            className="grid grid-cols-2 border-b border-[var(--border-subtle)] bg-[#f8f5ee]"
          >
            <button
              id="studio-tab-INSPECTOR"
              type="button"
              role="tab"
              aria-selected={studioTab === "INSPECTOR"}
              aria-controls="studio-panel-content"
              onClick={() => setStudioTab("INSPECTOR")}
              onKeyDown={handleStudioTabKeyDown}
              className={`px-3 py-3 text-[13px] font-semibold transition-colors ${
                studioTab === "INSPECTOR"
                  ? "bg-white text-[#0d2824] border-b-2 border-[#0d2824]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              Table View
              {selectedTableId ? ` (${selectedTableId})` : ""}
            </button>
            <button
              id="studio-tab-CHAOS"
              type="button"
              role="tab"
              aria-selected={studioTab === "CHAOS"}
              aria-controls="studio-panel-content"
              onClick={() => setStudioTab("CHAOS")}
              onKeyDown={handleStudioTabKeyDown}
              className={`px-3 py-3 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                studioTab === "CHAOS"
                  ? "bg-white text-[#0d2824] border-b-2 border-[#c27d18]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <Zap className="h-4 w-4 text-[#c27d18]" />
              <span>Surprise Test</span>
            </button>
          </div>

          <div
            id="studio-panel-content"
            role="tabpanel"
            aria-labelledby={`studio-tab-${studioTab}`}
          >
            {studioTab === "INSPECTOR" ? (
              <TableInspector
                selectedTableId={selectedTableId}
                onSelectTable={handleSelectTable}
                onClose={selectedTableId ? handleClearTable : undefined}
                onSwitchToChaos={() => setStudioTab("CHAOS")}
              />
            ) : !activeJob || activeJob.status !== "SUCCEEDED" ? (
              <UnseatedSolvePrompt
                compact
                totalGuests={totalGuests}
                tableCount={event.tables.length}
                isPolling={isPolling}
                onRunSolve={runSolve}
                title={`Seat the ${totalGuests}-guest baseline first`}
                description="Seat everyone first so you can test last-minute guest surprises right on this hall."
              />
            ) : (
              <div className="p-3.5 sm:p-4 space-y-3">
                <div>
                  <h2 className="text-[14.5px] font-bold text-[#0d2824]">
                    Pick a Last-Minute Surprise
                  </h2>
                  <p className="text-xs text-[var(--ink-secondary)] mt-0.5 leading-snug">
                    Watch the solver seat newcomers or wheelchairs by moving only
                    a tiny fraction of the hall.
                  </p>
                </div>

                <ChaosPresetList
                  compact
                  isPolling={isPolling}
                  onSelectPreset={handleQuickChaosPreset}
                />

                {lateRsvpDiff && (
                  <LateRsvpRepairPanel
                    event={event}
                    activeJob={activeJob}
                    activePlan={activePlan}
                    lateRsvpDiff={lateRsvpDiff}
                    baselineAssignments={baselineAssignments}
                    addedIdSet={addedIdSet}
                    disruptionComparison={disruptionComparison}
                    peekBeforeChaos={peekBeforeChaos}
                    onPeekChange={setPeekBeforeChaos}
                    highlightedMovePartyId={
                      hoveredMovePartyId ?? highlightedMovePartyId
                    }
                    onHoverMove={setHoveredMovePartyId}
                    onSelectAddedTable={(tableId) => {
                      setPeekBeforeChaos(false);
                      setLens("FEUDS_MOVES");
                      handleSelectTable(tableId, false);
                    }}
                    onInspectAddedTable={(tableId) => {
                      setPeekBeforeChaos(false);
                      handleSelectTable(tableId, true);
                    }}
                    onSelectMove={(move) => {
                      setPeekBeforeChaos(false);
                      setHighlightedMovePartyId((prev) =>
                        prev === move.partyId ? null : move.partyId
                      );
                      setLens("FEUDS_MOVES");
                      handleSelectTable(move.toTableId, false);
                    }}
                  />
                )}

                <Link
                  href="/simulator"
                  className="tactile-btn w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-2 text-xs font-semibold text-[#0d2824] hover:bg-[#f4f1ea]"
                >
                  <span>Build Custom Surprise</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>

      <PrintableTableCards
        event={event}
        plan={activePlan}
        strategy={selectedStrategy}
      />
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="m-6 rounded-xl border border-[var(--border-subtle)] bg-white p-10 text-center text-sm text-[var(--ink-secondary)]">
          Preparing 2D banquet floorplan...
        </div>
      }
    >
      <FloorplanWorkspace />
    </Suspense>
  );
}
