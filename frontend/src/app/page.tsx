"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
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
import { TableInspector } from "@/components/TableInspector";
import { useShaadi } from "@/context/ShaadiProvider";
import { exportSeatingCsv, partySeatCost } from "@/lib/seatingUtils";
import { buildTableSummaries, STRATEGY_META } from "@/lib/theme";

const LENS_KEYS: FloorplanLens[] = [
  "THERMAL",
  "GROUPS",
  "ACCESSIBILITY",
  "FEUDS_MOVES",
];

function FloorplanWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    event,
    activeJob,
    activePlan,
    lastAddedPartyIds,
    selectedStrategy,
    setSelectedStrategy,
    isPolling,
    runSolve,
  } = useShaadi();

  const [lens, setLens] = useState<FloorplanLens>("THERMAL");
  const [spotlightQuery, setSpotlightQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);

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

  const printSummaries = useMemo(() => {
    if (!event || !activePlan) return [];
    const map = buildTableSummaries(
      event.tables,
      event.parties,
      activePlan.assignments
    );
    return event.tables.map((t) => map.get(t.tableId)!).filter(Boolean);
  }, [event, activePlan]);

  if (!event) return null;

  const handleSelectTable = (tableId: string) => {
    router.replace(`/?table=${encodeURIComponent(tableId)}`, { scroll: false });
  };

  const handleClearTable = () => {
    router.replace("/", { scroll: false });
  };

  const handleExportCsv = () => {
    if (!activePlan) return;
    const csv = exportSeatingCsv(event, activePlan);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${event.eventId}-${selectedStrategy.toLowerCase()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const candidateKeys = activeJob ? Object.keys(activeJob.candidates) : [];
  const lateRsvpDiff =
    activeJob?.mode === "LATE_RSVP" ? activeJob.changeDiff : null;

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Unified Command Bar: Plan Switcher + Spotlight Search + Actions */}
      <div className="no-print rounded-2xl border border-[var(--border-subtle)] bg-white px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-stone-500">
            Active plan
          </span>
          {candidateKeys.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1">
              {candidateKeys.map((key) => {
                const meta = STRATEGY_META[key];
                const plan = activeJob?.candidates[key];
                const isSelected = selectedStrategy === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedStrategy(key)}
                    className={`tactile-btn inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      isSelected
                        ? "bg-stone-900 text-white shadow-sm"
                        : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                    }`}
                  >
                    <span>{meta?.title ?? key}</span>
                    {plan && (
                      <span
                        className={`font-mono tabular-nums text-[10px] rounded px-1.5 py-0.5 ${
                          isSelected
                            ? "bg-white/15 text-amber-300"
                            : "bg-white text-stone-600"
                        }`}
                      >
                        {plan.score}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="text-xs text-stone-500">
              Unassigned — run solver above
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 ml-auto w-full sm:w-auto">
          {/* Spotlight Search on Hall */}
          <div className="relative w-full sm:w-52">
            <Search className="h-3.5 w-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              aria-label="Spotlight party or table on floorplan"
              value={spotlightQuery}
              onChange={(e) => setSpotlightQuery(e.target.value)}
              placeholder="Find party or table (/)..."
              className="w-full rounded-lg border border-stone-200 bg-stone-50/70 pl-8 pr-7 py-1 text-base sm:text-xs text-stone-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
            />
            {spotlightQuery && (
              <button
                type="button"
                onClick={() => setSpotlightQuery("")}
                aria-label="Clear floorplan search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <Link
            href="/simulator"
            className="tactile-btn inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
          >
            <Zap className="h-3.5 w-3.5" />
            <span>Simulate Chaos</span>
          </Link>

          {activeJob && (
            <button
              type="button"
              disabled={isPolling}
              onClick={() => void runSolve()}
              className="tactile-btn inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Fresh Solve</span>
            </button>
          )}

          <button
            type="button"
            disabled={!activePlan}
            onClick={handleExportCsv}
            aria-label="Export seating plan as CSV"
            className="tactile-btn inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden md:inline">CSV</span>
          </button>

          <button
            type="button"
            disabled={!activePlan}
            onClick={() => window.print()}
            aria-label="Print table seating cards"
            className="tactile-btn hidden sm:inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40"
          >
            <Printer className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Print</span>
          </button>
        </div>
      </div>

      {spotlightTableIds && spotlightTableIds.size === 0 && (
        <div className="no-print rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs text-stone-600 flex items-center justify-between">
          <span>
            No tables or parties matched &ldquo;{spotlightQuery}&rdquo;.
          </span>
          <button
            type="button"
            onClick={() => setSpotlightQuery("")}
            className="font-semibold text-amber-700 hover:underline"
          >
            Clear search
          </button>
        </div>
      )}

      {/* Main Responsive Split: SVG Floorplan + Table Inspector */}
      <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 space-y-4">
          <BanquetFloorplan
            event={event}
            assignments={activePlan?.assignments ?? {}}
            lens={lens}
            onLensChange={setLens}
            selectedTableId={selectedTableId}
            onSelectTable={handleSelectTable}
            changeDiff={lateRsvpDiff}
            addedPartyIds={
              activeJob?.mode === "LATE_RSVP" ? lastAddedPartyIds : []
            }
            spotlightTableIds={spotlightTableIds}
          />

          {/* Solver Explanations Strip */}
          {activeJob && activeJob.explanations.length > 0 && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-white p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-stone-700 mb-2">
                <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                <span>Solver audit notes</span>
              </div>
              <ul className="space-y-1.5 text-xs text-stone-600 leading-relaxed">
                {activeJob.explanations.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-amber-600 font-bold">•</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 lg:sticky lg:top-[155px]">
          <TableInspector
            selectedTableId={selectedTableId}
            onSelectTable={handleSelectTable}
            onClose={selectedTableId ? handleClearTable : undefined}
          />
        </div>
      </div>

      {/* Print-Only Table Cards View */}
      {activePlan && (
        <div className="hidden print:block space-y-4">
          <h1 className="text-xl font-bold">
            {event.name} — Coordinator Seating Cards ({selectedStrategy})
          </h1>
          <div className="grid grid-cols-3 gap-3">
            {printSummaries.map((s) => (
              <div
                key={s.table.tableId}
                className="border border-stone-300 rounded-lg p-2.5 text-xs break-inside-avoid"
              >
                <div className="flex justify-between font-bold border-b border-stone-200 pb-1 mb-1">
                  <span>
                    {s.table.label} ({s.table.tableId})
                  </span>
                  <span>
                    {s.seatsUsed}/{s.table.capacity}
                  </span>
                </div>
                <ul className="space-y-0.5 text-[11px]">
                  {s.parties.map((p) => (
                    <li key={p.partyId}>
                      • {p.name} ({partySeatCost(p)}s)
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
          Preparing 2D banquet floorplan...
        </div>
      }
    >
      <FloorplanWorkspace />
    </Suspense>
  );
}
