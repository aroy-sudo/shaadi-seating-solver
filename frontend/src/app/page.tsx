"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Download,
  Flame,
  Loader2,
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
import { PrintableTableCards } from "@/components/PrintableTableCards";
import { TableInspector } from "@/components/TableInspector";
import { useShaadi } from "@/context/ShaadiProvider";
import { CHAOS_PRESETS } from "@/lib/chaosPresets";
import { downloadSeatingCsv } from "@/lib/seatingUtils";
import { STRATEGY_META } from "@/lib/theme";

const LENS_KEYS: FloorplanLens[] = [
  "THERMAL",
  "GROUPS",
  "ACCESSIBILITY",
  "FEUDS_MOVES",
];

type StudioTab = "INSPECTOR" | "CHAOS";

function FloorplanWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    event,
    activeJob,
    lastJob,
    activePlan,
    lastAddedPartyIds,
    addedIdSet,
    disruptionComparison,
    constraintStats,
    selectedStrategy,
    setSelectedStrategy,
    isPolling,
    runSolve,
    runRsvpPatch,
  } = useShaadi();

  const [lens, setLens] = useState<FloorplanLens>("THERMAL");
  const [studioTab, setStudioTab] = useState<StudioTab>("INSPECTOR");
  const [spotlightQuery, setSpotlightQuery] = useState("");
  const [highlightedMovePartyId, setHighlightedMovePartyId] = useState<
    string | null
  >(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const inspectorScrollRef = useRef<HTMLDivElement | null>(null);

  const rawTableParam = searchParams.get("table");
  const selectedTableId =
    rawTableParam &&
    event?.tables.some((t) => t.tableId === rawTableParam)
      ? rawTableParam
      : null;

  useEffect(() => {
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

  // Keyboard shortcuts: '/' focuses spotlight search, '1'-'4' switches floorplan lenses, 'Esc' clears table/search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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

  const newlyAddedParties = useMemo(() => {
    if (!event || addedIdSet.size === 0 || !activePlan) return [];
    return event.parties
      .filter((p) => addedIdSet.has(p.partyId))
      .map((p) => ({
        party: p,
        tableId: activePlan.assignments[p.partyId] ?? null,
      }));
  }, [event, addedIdSet, activePlan]);

  if (!event) return null;

  const handleSelectTable = (tableId: string) => {
    setStudioTab("INSPECTOR");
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
    await runRsvpPatch(preset.buildPayload(event, activeJob, selectedStrategy));
  };

  const totalGuests = constraintStats?.totalGuests ?? 400;
  const totalWheelchairs = constraintStats?.totalWheelchairs ?? 8;
  const totalCapacity = constraintStats?.totalCapacity ?? 450;
  const warmSeatsCap = constraintStats?.warmSeatsCapacity ?? 180;
  const elderSeatCost = constraintStats?.elderSeatCost ?? 229;
  const eldersInDraught = constraintStats?.eldersInDraughtCount ?? 0;

  const metrics = activePlan?.metrics;
  const hardViolations = activePlan?.hardViolations ?? 0;
  const lateRsvpDiff =
    activeJob?.mode === "LATE_RSVP" ? activeJob.changeDiff : null;

  return (
    <div className="flex flex-col">
      {/* Slim Top Operational Ledger & Action Bar */}
      <div className="no-print border-b border-[var(--border-subtle)] bg-white px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Hairline-Divided Guarantee & Scarcity Proof Metrics */}
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-x-5 gap-y-2 sm:gap-0 sm:divide-x sm:divide-[var(--border-subtle)] tabular-nums">
          <div className="sm:pr-4">
            <div className="flex items-center gap-1.5 text-base font-bold font-mono text-[#0d2824] leading-tight">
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
                  ? hardViolations
                  : lastJob?.status === "FAILED"
                  ? "FAILED"
                  : "—"}
              </span>
            </div>
            <div className="text-xs font-medium text-[var(--ink-secondary)]">
              Hard Violations
            </div>
          </div>

          <div
            className="sm:px-4"
            title={`${elderSeatCost} elder-party seats competing for ${warmSeatsCap} heated seats (${Math.max(0, elderSeatCost - warmSeatsCap)}-seat deficit)`}
          >
            <div className="flex items-baseline gap-1.5 text-base font-bold font-mono text-[#8a5105] leading-tight">
              <span>{metrics ? `${metrics.eldersInWarmZonePct}%` : "—"}</span>
              <span className="text-[11px] font-medium text-[var(--ink-secondary)]">
                ({warmSeatsCap}/{elderSeatCost} cap)
              </span>
            </div>
            <div className="text-xs font-medium text-[var(--ink-secondary)] flex items-center gap-1.5">
              <span>Elders Warm</span>
              {activePlan && eldersInDraught > 0 && (
                <span className="font-mono text-[10px] font-semibold text-[#b91c1c]">
                  · {eldersInDraught} in draught
                </span>
              )}
            </div>
          </div>

          <div className="sm:px-4">
            <div className="text-base font-bold font-mono text-[#047857] leading-tight">
              {metrics ? `${metrics.wheelchairCompliancePct}%` : "—"}
            </div>
            <div className="text-xs font-medium text-[var(--ink-secondary)]">
              Wheelchairs
            </div>
          </div>

          <div className="hidden md:block sm:px-4">
            <div className="text-base font-bold font-mono text-[#0d2824] leading-tight">
              {metrics ? `${metrics.feudsSeparatedPct}%` : "—"}
            </div>
            <div className="text-xs font-medium text-[var(--ink-secondary)]">
              {constraintStats?.totalFeudPairs ?? 8} Feuds Apart
            </div>
          </div>

          <div className="sm:pl-4">
            <div className="flex items-baseline gap-1.5 text-base font-bold font-mono text-[#0d2824] leading-tight">
              <span>
                {metrics
                  ? `${metrics.seatsUsed}/${metrics.totalCapacity}`
                  : `${totalGuests + totalWheelchairs}/${totalCapacity}`}
              </span>
              <span className="hidden xl:inline text-[11px] font-normal text-[var(--ink-secondary)]">
                ({totalGuests}g+{totalWheelchairs}wc)
              </span>
            </div>
            <div className="text-xs font-medium text-[var(--ink-secondary)]">
              Seat Cost
            </div>
          </div>
        </div>

        {/* Instant Search, Export & Primary Chaos CTA */}
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:ml-auto">
          <div className="relative flex-1 sm:w-52 sm:flex-none">
            <Search className="h-4 w-4 text-[#6f7772] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              aria-label="Spotlight party or table on floorplan"
              value={spotlightQuery}
              onChange={(e) => setSpotlightQuery(e.target.value)}
              placeholder="Find party, uncle, T05 (/)"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#f8f5ee] pl-9 pr-8 py-1.5 text-base sm:text-[13px] text-[var(--ink-primary)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#c27d18]/30"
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

          <button
            type="button"
            disabled={!activePlan}
            onClick={handleExportCsv}
            aria-label="Export seating plan as CSV"
            className="tactile-btn inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-[13px] font-medium text-[var(--ink-primary)] hover:bg-[#f4f1ea] disabled:opacity-40"
          >
            <Download className="h-4 w-4" />
            <span className="hidden md:inline">CSV</span>
          </button>

          <button
            type="button"
            disabled={!activePlan}
            onClick={() => window.print()}
            aria-label="Print table seating cards"
            className="tactile-btn hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-[13px] font-medium text-[var(--ink-primary)] hover:bg-[#f4f1ea] disabled:opacity-40"
          >
            <Printer className="h-4 w-4" />
            <span className="hidden md:inline">Print</span>
          </button>

          {activeJob && (
            <button
              type="button"
              disabled={isPolling}
              onClick={() => void runSolve()}
              className="tactile-btn hidden 2xl:inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-[13px] font-medium text-[var(--ink-primary)] hover:bg-[#f4f1ea] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 text-[#0d2824]" />
              <span>Re-Solve</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setStudioTab("CHAOS");
              inspectorScrollRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "nearest",
              });
            }}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-lg bg-[#0d2824] px-3.5 py-1.5 text-[13px] font-semibold text-[#f6f3ec] hover:bg-[#153933]"
          >
            <Zap className="h-4 w-4 text-[#e3b65b]" />
            <span>Simulate Chaos</span>
          </button>
        </div>
      </div>

      {/* Compact Strategy Bar on Mobile/Tablet (< lg; desktop uses the Emerald Rail) */}
      {activeJob && (
        <div className="no-print lg:hidden border-b border-[var(--border-subtle)] bg-[#f8f5ee] px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {Object.keys(activeJob.candidates).map((key) => {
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

      {spotlightTableIds && spotlightTableIds.size === 0 && (
        <div className="no-print border-b border-[var(--border-subtle)] bg-[#fef5e2] px-4 sm:px-6 py-2 text-xs text-[#704004] flex items-center justify-between">
          <span>
            No tables or parties matched &ldquo;{spotlightQuery}&rdquo;.
          </span>
          <button
            type="button"
            onClick={() => setSpotlightQuery("")}
            className="font-semibold text-[#8a5105] hover:underline"
          >
            Clear search
          </button>
        </div>
      )}

      {/* Main Responsive Split: Wide Top-View Hall Canvas + Fixed-Track Coordinator Studio */}
      <div className="no-print p-3 sm:p-4 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_344px] 2xl:grid-cols-[minmax(0,1fr)_372px] gap-4 items-start">
        <div className="min-w-0 space-y-3">
          <BanquetFloorplan
            event={event}
            assignments={activePlan?.assignments ?? {}}
            lens={lens}
            onLensChange={setLens}
            selectedTableId={selectedTableId}
            onSelectTable={handleSelectTable}
            changeDiff={lateRsvpDiff}
            highlightedMovePartyId={highlightedMovePartyId}
            addedPartyIds={
              activeJob?.mode === "LATE_RSVP" ? lastAddedPartyIds : []
            }
            spotlightTableIds={spotlightTableIds}
          />

          {/* Compact Audit Notes Row */}
          {activeJob && activeJob.explanations.length > 0 && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-white px-4 py-3">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2 text-[13px] font-bold text-[#0d2824]">
                  <Sparkles className="h-4 w-4 text-[#c27d18]" />
                  <span>Solver Audit Notes</span>
                </div>
                <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                  Validate {activeJob.timingsMs.validate}ms → Solve{" "}
                  {activeJob.timingsMs.solve}ms → Eval{" "}
                  {activeJob.timingsMs.evaluate}ms
                </span>
              </div>
              <ul className="space-y-1 text-[13px] text-[var(--ink-secondary)] leading-relaxed">
                {activeJob.explanations.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-[#c27d18] font-bold">•</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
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
              type="button"
              role="tab"
              aria-selected={studioTab === "INSPECTOR"}
              onClick={() => setStudioTab("INSPECTOR")}
              className={`px-3 py-3 text-[13px] font-semibold transition-colors ${
                studioTab === "INSPECTOR"
                  ? "bg-white text-[#0d2824] border-b-2 border-[#0d2824]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              Table Inspector
              {selectedTableId ? ` (${selectedTableId})` : ""}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={studioTab === "CHAOS"}
              onClick={() => setStudioTab("CHAOS")}
              className={`px-3 py-3 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                studioTab === "CHAOS"
                  ? "bg-white text-[#0d2824] border-b-2 border-[#c27d18]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <Zap className="h-4 w-4 text-[#c27d18]" />
              <span>Chaos Test</span>
            </button>
          </div>

          {studioTab === "INSPECTOR" ? (
            <TableInspector
              selectedTableId={selectedTableId}
              onSelectTable={handleSelectTable}
              onClose={selectedTableId ? handleClearTable : undefined}
              onSwitchToChaos={() => setStudioTab("CHAOS")}
            />
          ) : !activeJob || activeJob.status !== "SUCCEEDED" ? (
            <div className="p-5 space-y-3 text-center">
              <p className="text-[13px] font-semibold text-[#0d2824]">
                Seat the 400-guest baseline first
              </p>
              <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                Late-RSVP Chaos repairs require an initial solved seating chart.
                Run the multi-strategy solver to unlock 1-click chaos presets.
              </p>
              <button
                type="button"
                disabled={isPolling}
                onClick={() => void runSolve()}
                className="tactile-btn w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0d2824] px-4 py-2.5 text-[13px] font-semibold text-[#f6f3ec] hover:bg-[#153933] disabled:opacity-50"
              >
                {isPolling ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#e3b65b]" />
                ) : (
                  <Play className="h-4 w-4 text-[#e3b65b]" />
                )}
                <span>Run Initial Solve ({totalGuests} Guests)</span>
              </button>
            </div>
          ) : (
            <div className="p-4 sm:p-5 space-y-4">
              <div>
                <h2 className="text-[15px] font-bold text-[#0d2824]">
                  1-Click Late-RSVP Chaos Repair
                </h2>
                <p className="text-[13px] text-[var(--ink-secondary)] mt-1 leading-relaxed">
                  Trigger a wedding surprise and watch repair arrows land live
                  on the hall with minimal table churn.
                </p>
              </div>

              <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] overflow-hidden">
                {CHAOS_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isPolling}
                    onClick={() => void handleQuickChaosPreset(preset.id)}
                    className="tactile-btn w-full text-left bg-[#fffdf9] p-3.5 hover:bg-[#fef5e2] disabled:opacity-50"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[13px] font-bold text-[#0d2824]">
                        {preset.title}
                      </span>
                      <span className="shrink-0 rounded-full bg-[#0d2824] px-2.5 py-0.5 text-[11px] font-semibold text-[#e3b65b]">
                        {preset.badge}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                      {preset.subtitle}
                    </p>
                  </button>
                ))}
              </div>

              {lateRsvpDiff && (
                <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-[#0d2824]">
                      Repair Result
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        lateRsvpDiff.escalationTriggered
                          ? "bg-[#fef5e2] text-[#8a5105] border border-[#efd29a]"
                          : "bg-[#e8f7f0] text-[#047857] border border-[#a7e2c8]"
                      }`}
                    >
                      {lateRsvpDiff.escalationTriggered
                        ? "FULL_MIN_DISRUPTION"
                        : "FAST_LOCAL_PATCH"}
                    </span>
                  </div>

                  {/* Newly Seated Late Parties (always visible even when existing moves = 0) */}
                  {newlyAddedParties.length > 0 && (
                    <div className="space-y-1.5">
                      {newlyAddedParties.map(({ party, tableId }) => (
                        <button
                          key={party.partyId}
                          type="button"
                          onClick={() => {
                            if (tableId) handleSelectTable(tableId);
                          }}
                          className="tactile-btn w-full text-left rounded-lg border border-[#a7e2c8] bg-[#e8f7f0] px-3 py-2 text-xs hover:bg-[#d7f1e5]"
                        >
                          <div className="flex items-center justify-between gap-2 font-bold text-[#064e3b]">
                            <span className="truncate">
                              +NEW · {party.name} ({party.size}g)
                            </span>
                            <span className="font-mono shrink-0">
                              {tableId ? `Seated → ${tableId}` : "Seated"}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {disruptionComparison ? (
                    <div className="rounded-lg border border-[#a7e2c8] bg-[#e8f7f0] px-3.5 py-2.5 text-xs text-[#064e3b] flex items-start gap-2 tabular-nums leading-relaxed">
                      <Flame className="h-4 w-4 text-[#047857] shrink-0 mt-0.5" />
                      <span>
                        Moved{" "}
                        <strong>{disruptionComparison.patchPartiesMoved}</strong>{" "}
                        existing part
                        {disruptionComparison.patchPartiesMoved === 1
                          ? "y"
                          : "ies"}{" "}
                        ({disruptionComparison.patchGuestsMoved} guests)
                        {disruptionComparison.partiesSaved !== null ? (
                          <>
                            , saving{" "}
                            <strong>{disruptionComparison.partiesSaved}</strong>{" "}
                            parties ({disruptionComparison.guestsSaved} guests)
                            vs. full re-solve.
                          </>
                        ) : (
                          "."
                        )}
                      </span>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-[#a7e2c8] bg-[#e8f7f0] px-3.5 py-2.5 text-xs text-[#064e3b] flex items-start gap-2 tabular-nums">
                      <Flame className="h-4 w-4 text-[#047857] shrink-0 mt-0.5" />
                      <span>
                        Seated +{lateRsvpDiff.newGuestsSeated} late guest(s)
                        while moving{" "}
                        <strong>{lateRsvpDiff.existingPartiesMoved}</strong>{" "}
                        existing parties ({lateRsvpDiff.existingGuestsMoved}{" "}
                        guests).
                      </span>
                    </div>
                  )}

                  {lateRsvpDiff.moves.length > 0 && (
                    <div className="space-y-1.5 max-h-52 overflow-y-auto overscroll-contain">
                      {lateRsvpDiff.moves.map((move) => {
                        const active = highlightedMovePartyId === move.partyId;
                        return (
                          <button
                            key={`${move.partyId}-${move.toTableId}`}
                            type="button"
                            onClick={() => {
                              setHighlightedMovePartyId(
                                active ? null : move.partyId
                              );
                              setLens("FEUDS_MOVES");
                            }}
                            className={`tactile-btn w-full text-left rounded-lg border px-3 py-2 text-xs ${
                              active
                                ? "border-[#c27d18] bg-[#fef5e2]"
                                : "border-[var(--border-subtle)] bg-[#f8f5ee] hover:bg-[#ece6da]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 font-semibold text-[#0d2824]">
                              <span className="truncate">{move.partyName}</span>
                              <span className="font-mono text-[#047857] shrink-0">
                                {move.fromTableId} → {move.toTableId}
                              </span>
                            </div>
                            <p className="text-[11px] text-[var(--ink-secondary)] mt-0.5 leading-snug">
                              {move.reason}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <Link
                href="/simulator"
                className="tactile-btn w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-2.5 text-[13px] font-semibold text-[#0d2824] hover:bg-[#f4f1ea]"
              >
                <span>Open Custom Chaos Builder</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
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
