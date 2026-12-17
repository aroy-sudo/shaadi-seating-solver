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
    if (
      prev &&
      prev.jobId === activeJob.jobId &&
      prev.strategy !== selectedStrategy
    ) {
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

  const openChairs = metrics
    ? Math.max(0, metrics.totalCapacity - metrics.seatsUsed)
    : Math.max(0, totalCapacity - (totalGuests + totalWheelchairs));

  return (
    <div className="flex flex-col">
      {/* Compact Strategy & Quick Actions Bar */}
      <div className="no-print border-b border-[var(--border-subtle)] bg-white px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2.5">
        {/* Inline Strategy Priority Switcher */}
        <div
          role="radiogroup"
          aria-label="Seating priority"
          className="flex flex-wrap items-center gap-1.5"
        >
          {activeJob ? (
            sortedCandidateKeys.map((key) => {
              const candidate = activeJob.candidates[key];
              const isSelected = selectedStrategy === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={isPolling}
                  onClick={() => setSelectedStrategy(key)}
                  className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    isSelected
                      ? "bg-[#0d2824] text-[#e3b65b]"
                      : "bg-[#f4f1ea] text-[var(--ink-primary)] hover:bg-[#e7e1d4]"
                  }`}
                >
                  <span>{STRATEGY_META[key]?.title ?? key}</span>
                  {candidate && (
                    <span className="font-mono text-[10.5px] opacity-80">
                      {candidate.score.toFixed(0)}
                    </span>
                  )}
                </button>
              );
            })
          ) : (
            <span className="text-xs font-medium text-[var(--ink-secondary)]">
              Run Initial Solve to compare priorities
            </span>
          )}
        </div>

        {/* Search, Export & Primary Surprise Trigger */}
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:ml-auto">
          <div className="relative basis-full sm:basis-auto sm:w-48">
            <Search className="h-3.5 w-3.5 text-[#6f7772] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              aria-label="Find party or table"
              value={spotlightQuery}
              onChange={(e) => setSpotlightQuery(e.target.value)}
              placeholder="Find party or T05 (/)"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#fbf9f4] pl-8 pr-7 py-1 text-base sm:text-xs text-[var(--ink-primary)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#c27d18]/30"
            />
            {spotlightQuery && (
              <button
                type="button"
                onClick={() => setSpotlightQuery("")}
                aria-label="Clear floorplan search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6f7772] hover:text-[var(--ink-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={!activePlan}
            onClick={handleExportCsv}
            aria-label="Export seating plan as CSV"
            className="tactile-btn inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] hover:bg-[#f4f1ea] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            disabled={!activePlan}
            onClick={() => window.print()}
            aria-label="Print table cards"
            className="tactile-btn inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] hover:bg-[#f4f1ea] disabled:opacity-40"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </button>

          {activeJob && (
            <button
              type="button"
              disabled={isPolling}
              onClick={() => void runSolve()}
              className="tactile-btn hidden md:inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] hover:bg-[#f4f1ea] disabled:opacity-50"
            >
              <Play className="h-3 w-3 text-[#0d2824]" />
              <span>Re-run</span>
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
            className="tactile-btn ml-auto sm:ml-0 inline-flex items-center gap-1.5 rounded-lg bg-[#0d2824] px-3 py-1.5 text-xs font-semibold text-[#f6f3ec] hover:bg-[#153933]"
          >
            <Zap className="h-3.5 w-3.5 text-[#e3b65b]" />
            <span>Surprise Test</span>
          </button>
        </div>
      </div>

      {/* Ultra-Slim Calm Constraint Pill Strip */}
      <div className="no-print border-b border-[var(--border-subtle)] bg-[#fbf9f4] px-4 sm:px-5 py-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs tabular-nums">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#0d2824]">
          <span
            className={`h-2 w-2 rounded-full ${
              !activePlan
                ? "bg-[#b0a899]"
                : hardViolations === 0
                ? "bg-[#047857]"
                : "bg-[#b91c1c]"
            }`}
          />
          {activePlan
            ? hardViolations === 0
              ? "All Rules Safe"
              : `${hardViolations} Rule Violations`
            : lastJob?.status === "FAILED"
            ? "FAILED"
            : "Unseated"}
        </span>

        <span
          className="inline-flex items-center gap-1.5 text-[#8a5105] font-medium"
          title={`${warmSeatsCap} heated seats available for ${elderSeatCost} elder-party seats`}
        >
          <span>
            Elders Warm:{" "}
            <strong className="font-mono">
              {metrics ? `${metrics.eldersInWarmZonePct}%` : "—"}
            </strong>
          </span>
          {activePlan && eldersInDraught > 0 && firstDraughtElderTableId && (
            <button
              type="button"
              onClick={() => {
                setLens("THERMAL");
                handleSelectTable(firstDraughtElderTableId);
              }}
              className="rounded-full bg-[#fef2f2] border border-[#fecaca] px-2 py-0.5 text-[10.5px] font-semibold text-[#b91c1c] hover:bg-[#fee2e2]"
            >
              {eldersInDraught} near cold door ↗
            </button>
          )}
        </span>

        <span className="text-[#047857] font-medium">
          Wheelchairs:{" "}
          <strong className="font-mono">
            {metrics ? `${metrics.wheelchairCompliancePct}%` : "—"}
          </strong>
        </span>

        <span className="text-[var(--ink-primary)] font-medium">
          Feuds:{" "}
          <strong className="font-mono">
            {metrics ? `${totalFeudPairs}/${totalFeudPairs} Apart` : "—"}
          </strong>
        </span>

        <span className="text-[var(--ink-secondary)] font-medium sm:ml-auto">
          <strong className="font-mono text-[#047857]">{openChairs} open</strong>{" "}
          of {metrics?.totalCapacity ?? totalCapacity} chairs
        </span>
      </div>

      {strategyShiftNotice && strategyShiftNotice.changedTables.size > 0 && (
        <div className="no-print border-b border-[#efd29a] bg-[#fff9ea] px-4 sm:px-5 py-1.5 text-xs text-[#704004] flex items-center justify-between gap-2">
          <span>
            <strong>{strategyShiftNotice.strategyTitle}:</strong>{" "}
            {strategyShiftNotice.changedTables.size} tables updated
            {strategyShiftNotice.warmDeltaPct !== 0 && (
              <>
                {" "}
                ({strategyShiftNotice.warmDeltaPct > 0 ? "+" : ""}
                {strategyShiftNotice.warmDeltaPct}% elders heated)
              </>
            )}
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
        <div className="no-print border-b border-[var(--border-subtle)] bg-[#fef5e2] px-4 sm:px-5 py-1.5 text-xs text-[#704004] flex items-center justify-between gap-2">
          <span>
            {spotlightTableIds.size === 0
              ? `No tables or families matching "${spotlightQuery}".`
              : `Highlighting ${spotlightTableIds.size} table${
                  spotlightTableIds.size === 1 ? "" : "s"
                } matching "${spotlightQuery}".`}
          </span>
          <button
            type="button"
            onClick={() => setSpotlightQuery("")}
            className="font-semibold text-[#8a5105] hover:underline shrink-0"
          >
            Clear
          </button>
        </div>
      )}

      {/* Full-Width Breathable Layout: Wide Hall Canvas + Concise Context Panel */}
      <div className="no-print p-2.5 sm:p-3 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_336px] gap-3 items-start">
        <div className="min-w-0">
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
              className="xl:hidden mt-2 w-full rounded-lg border border-[#efd29a] bg-[#fef5e2] px-3 py-2 text-xs font-semibold text-[#704004] flex items-center justify-between"
            >
              <span>Inspecting {selectedTableId} below</span>
              <span>View ↓</span>
            </button>
          )}
        </div>

        {/* Clean Docked Right Card */}
        <div
          ref={inspectorScrollRef}
          className="xl:sticky xl:top-14 xl:max-h-[calc(100dvh-68px)] xl:overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-white"
        >
          <div
            role="tablist"
            aria-label="Workspace Panel"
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
              className={`px-3 py-2.5 text-xs sm:text-[13px] font-semibold transition-colors ${
                studioTab === "INSPECTOR"
                  ? "bg-white text-[#0d2824] border-b-2 border-[#0d2824]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              Table View
              {selectedTableId ? ` · ${selectedTableId}` : ""}
            </button>
            <button
              id="studio-tab-CHAOS"
              type="button"
              role="tab"
              aria-selected={studioTab === "CHAOS"}
              aria-controls="studio-panel-content"
              onClick={() => setStudioTab("CHAOS")}
              onKeyDown={handleStudioTabKeyDown}
              className={`px-3 py-2.5 text-xs sm:text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                studioTab === "CHAOS"
                  ? "bg-white text-[#0d2824] border-b-2 border-[#c27d18]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <Zap className="h-3.5 w-3.5 text-[#c27d18]" />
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
                title={`Seat ${totalGuests} guests first`}
                description="Solve the initial layout to unlock 1-click surprise tests."
              />
            ) : (
              <div className="p-3.5 space-y-3">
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
          Loading seating plan...
        </div>
      }
    >
      <FloorplanWorkspace />
    </Suspense>
  );
}
