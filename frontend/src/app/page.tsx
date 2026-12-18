"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Download,
  Printer,
  Search,
  X,
  Zap,
} from "lucide-react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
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
import { LiveHallWorkspace } from "@/components/resolver/LiveHallWorkspace";
import { TableInspector } from "@/components/TableInspector";
import { useResolver } from "@/context/ResolverProvider";
import { useShaadi } from "@/context/ShaadiProvider";
import { CHAOS_PRESETS } from "@/lib/chaosPresets";
import type { Party } from "@/lib/contracts";
import { downloadSeatingCsv } from "@/lib/seatingExport";
import {
  canPinPartyToTable,
  type PinValidationResult,
} from "@/lib/seatingUtils";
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
  const [mappingState, setMappingState] = useState<{
    party: Party;
    sourceTableId: string;
  } | null>(null);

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
    setMappingState(null);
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
    if (selectedStrategy !== canonicalStrategy) {
      setMappingState(null);
    }
  }, [selectedStrategy, canonicalStrategy]);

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
        if (mappingState) setMappingState(null);
        else if (spotlightQuery) setSpotlightQuery("");
        else if (selectedTableId) router.replace("/", { scroll: false });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router, selectedTableId, spotlightQuery, mappingState]);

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

  const activeMappingState =
    mappingState &&
    !peekBeforeChaos &&
    selectedStrategy === canonicalStrategy &&
    activeJob?.status === "SUCCEEDED"
      ? mappingState
      : null;

  const mappingValidationByTableId = useMemo(() => {
    if (!activeMappingState || !event || !activePlan) return null;
    const map = new Map<string, PinValidationResult>();
    for (const table of event.tables) {
      map.set(
        table.tableId,
        canPinPartyToTable(
          activeMappingState.party,
          table,
          event.parties,
          activePlan.assignments
        )
      );
    }
    return map;
  }, [activeMappingState, event, activePlan]);

  if (!event) return null;

  const handleToggleMapOnHall = (party: Party, sourceTableId: string) => {
    setMappingState((prev) => {
      if (prev?.party.partyId === party.partyId) return null;
      if (typeof window !== "undefined" && window.innerWidth < 1280) {
        const prefersReduced = window.matchMedia(
          "(prefers-reduced-motion: reduce)"
        ).matches;
        window.scrollTo({
          top: 0,
          behavior: prefersReduced ? "auto" : "smooth",
        });
      }
      return { party, sourceTableId };
    });
  };

  const handleSelectMappingTarget = async (targetTableId: string) => {
    if (!activeMappingState || !activeJob || activeJob.status !== "SUCCEEDED") {
      setMappingState(null);
      return;
    }
    if (targetTableId === activeMappingState.sourceTableId) {
      setMappingState(null);
      return;
    }
    const check = mappingValidationByTableId?.get(targetTableId);
    if (!check?.valid) return;

    const targetParty = activeMappingState.party;
    setMappingState(null);
    const updated = await runRsvpPatch({
      baseJobId: activeJob.jobId,
      updatedParties: [
        {
          partyId: targetParty.partyId,
          pinnedTableId: targetTableId,
        },
      ],
    });
    if (updated?.status === "SUCCEEDED") {
      router.replace(`/?table=${encodeURIComponent(targetTableId)}`, {
        scroll: false,
      });
    }
  };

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
        {/* Inline Priority Switcher (Plain labels, zero mystery numbers) */}
        <div
          role="radiogroup"
          aria-label="Seating priority"
          className="flex flex-wrap items-center gap-1.5"
        >
          <span className="text-xs font-semibold text-[var(--ink-secondary)] mr-0.5">
            Priority:
          </span>
          {activeJob ? (
            sortedCandidateKeys.map((key) => {
              const meta = STRATEGY_META[key];
              const isSelected = selectedStrategy === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  title={meta?.subtitle}
                  aria-checked={isSelected}
                  disabled={isPolling}
                  onClick={() => setSelectedStrategy(key)}
                  className={`tactile-btn inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    isSelected
                      ? "bg-[#0d2824] text-[#e3b65b]"
                      : "bg-[#f4f1ea] text-[var(--ink-primary)] hover:bg-[#e7e1d4]"
                  }`}
                >
                  {meta?.title ?? key}
                </button>
              );
            })
          ) : (
            <span className="text-xs font-medium text-[var(--ink-secondary)]">
              Run Initial Solve to choose priority
            </span>
          )}
        </div>

        {/* Search, Export & Primary Late-RSVP Trigger */}
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:ml-auto">
          <div className="relative basis-full sm:basis-auto sm:w-52">
            <Search className="h-3.5 w-3.5 text-[#6f7772] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              aria-label="Find family or table"
              value={spotlightQuery}
              onChange={(e) => setSpotlightQuery(e.target.value)}
              placeholder="Search guest or T05 (/)"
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
            title="Download seating chart as CSV spreadsheet"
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
            title="Print table cards for event coordinators"
            aria-label="Print table cards"
            className="tactile-btn inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] hover:bg-[#f4f1ea] disabled:opacity-40"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStudioTab("CHAOS");
              scrollElementIntoViewRespectingMotion(
                inspectorScrollRef.current,
                "nearest"
              );
            }}
            title="Test adding late-arriving guests or new rivalries without reshuffling the hall"
            className="tactile-btn ml-auto sm:ml-0 inline-flex items-center gap-1.5 rounded-lg bg-[#0d2824] px-3 py-1.5 text-xs font-semibold text-[#f6f3ec] hover:bg-[#153933]"
          >
            <Zap className="h-3.5 w-3.5 text-[#e3b65b]" />
            <span>Late-RSVP Test</span>
          </button>
        </div>
      </div>

      {/* Ultra-Slim Plain-English Health Bar */}
      <div className="no-print border-b border-[var(--border-subtle)] bg-[#fbf9f4] px-4 sm:px-5 py-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs tabular-nums">
        <span
          className="inline-flex items-center gap-1.5 font-semibold text-[#0d2824]"
          title="Over-capacity tables, separated feuds, and wheelchair access checks"
        >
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
              ? "0 Rule Conflicts"
              : `${hardViolations} Rule Conflicts`
            : lastJob?.status === "FAILED"
            ? "Could not fit"
            : "Unseated"}
        </span>

        <span
          className="inline-flex items-center gap-1.5 text-[#8a5105] font-medium"
          title={`${warmSeatsCap} heated seats available for ${elderSeatCost} elder-party seats`}
        >
          <span>
            Elders Near Heaters:{" "}
            <strong className="font-mono">
              {metrics ? (
                <AnimatedNumber value={metrics.eldersInWarmZonePct} suffix="%" />
              ) : (
                "—"
              )}
            </strong>
          </span>
          {metrics && (
            <span
              aria-hidden="true"
              className="hidden md:inline-block h-1.5 w-14 rounded-full bg-[#f2e8d2] overflow-hidden"
            >
              <span
                className="block h-full rounded-full bg-[#c27d18] transition-all duration-300"
                style={{ width: `${Math.min(100, metrics.eldersInWarmZonePct)}%` }}
              />
            </span>
          )}
          {activePlan && eldersInDraught > 0 && firstDraughtElderTableId && (
            <button
              type="button"
              onClick={() => {
                setLens("THERMAL");
                handleSelectTable(firstDraughtElderTableId);
              }}
              className="rounded-full bg-[#fef2f2] border border-[#fecaca] px-2 py-0.5 text-[10.5px] font-semibold text-[#b91c1c] hover:bg-[#fee2e2]"
            >
              Show {eldersInDraught} at cold door ↗
            </button>
          )}
        </span>

        <span className="inline-flex items-center gap-1.5 text-[#047857] font-medium">
          <span>
            Wheelchairs:{" "}
            <strong className="font-mono">
              {metrics ? (
                <AnimatedNumber
                  value={metrics.wheelchairCompliancePct}
                  decimals={0}
                  suffix="%"
                />
              ) : (
                "—"
              )}
            </strong>
          </span>
          {metrics && (
            <span
              aria-hidden="true"
              className="hidden md:inline-block h-1.5 w-10 rounded-full bg-[#dff2e9] overflow-hidden"
            >
              <span
                className="block h-full rounded-full bg-[#047857] transition-all duration-300"
                style={{
                  width: `${Math.min(100, metrics.wheelchairCompliancePct)}%`,
                }}
              />
            </span>
          )}
        </span>

        <span className="text-[var(--ink-primary)] font-medium">
          Rivalries:{" "}
          <strong className="font-mono">
            {metrics ? `${totalFeudPairs}/${totalFeudPairs} Apart` : "—"}
          </strong>
        </span>

        <span className="text-[var(--ink-secondary)] font-medium sm:ml-auto">
          <strong className="font-mono text-[#047857]">
            <AnimatedNumber value={openChairs} decimals={0} /> open
          </strong>{" "}
          of {metrics?.totalCapacity ?? totalCapacity} seats
        </span>
      </div>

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

      {/* Full-Width Breathable Layout: Wide Hall Canvas + Spacious Docked Inspector */}
      <div className="no-print p-2.5 sm:p-3 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_396px] gap-3 items-start max-w-[1600px] w-full mx-auto">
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
            mappingParty={activeMappingState}
            mappingValidationByTableId={mappingValidationByTableId}
            onSelectMappingTarget={(tid) => void handleSelectMappingTarget(tid)}
            onCancelMapping={() => setMappingState(null)}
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

        {/* Clean Docked Right Card (Header Tabs & Table Title NEVER scroll away; fits viewport cleanly) */}
        <div
          ref={inspectorScrollRef}
          className="xl:sticky xl:top-14 xl:h-[clamp(440px,calc(100dvh-148px),720px)] xl:flex xl:flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-white"
        >
          <div
            role="tablist"
            aria-label="Workspace Panel"
            className="shrink-0 grid grid-cols-2 border-b border-[var(--border-subtle)] bg-[#f8f5ee]"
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
              <span>Table Details</span>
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
              <span>Late-RSVP Test</span>
            </button>
          </div>

          <div
            id="studio-panel-content"
            role="tabpanel"
            aria-labelledby={`studio-tab-${studioTab}`}
            className="flex-1 min-h-0 flex flex-col overflow-hidden"
          >
            {studioTab === "INSPECTOR" ? (
              <TableInspector
                selectedTableId={selectedTableId}
                onSelectTable={handleSelectTable}
                onClose={selectedTableId ? handleClearTable : undefined}
                onSwitchToChaos={() => setStudioTab("CHAOS")}
                mappingPartyId={activeMappingState?.party.partyId ?? null}
                onToggleMapOnHall={handleToggleMapOnHall}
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
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 space-y-3">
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
      <HomeModeRouter />
    </Suspense>
  );
}

function HomeModeRouter() {
  const { workspaceMode } = useResolver();
  if (workspaceMode === "live") {
    return <LiveHallWorkspace />;
  }
  return <FloorplanWorkspace />;
}
