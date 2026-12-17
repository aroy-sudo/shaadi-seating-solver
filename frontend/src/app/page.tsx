"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, Play, Sparkles } from "lucide-react";
import {
  BanquetFloorplan,
  type FloorplanLens,
} from "@/components/BanquetFloorplan";
import { TableInspector } from "@/components/TableInspector";
import { useShaadi } from "@/context/ShaadiProvider";
import { exportSeatingCsv } from "@/lib/seatingUtils";
import { STRATEGY_META } from "@/lib/theme";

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
  }, [activeJob?.jobId, activeJob?.mode, activeJob?.changeDiff?.moves.length, lastAddedPartyIds.length]);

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
    <div className="space-y-4">
      {/* Strategy Switcher & Actions Bar */}
      <div className="rounded-2xl border border-stone-200 bg-white px-3 sm:px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
            Active Plan:
          </span>
          {candidateKeys.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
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
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      isSelected
                        ? "bg-stone-900 text-white shadow-sm"
                        : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                    }`}
                  >
                    <span>{meta?.title ?? key}</span>
                    {plan && (
                      <span
                        className={`font-mono text-[10px] rounded px-1.5 py-0.5 ${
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
              Unassigned — run solver above to compare strategies
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 ml-auto">
          {activeJob && (
            <button
              type="button"
              disabled={isPolling}
              onClick={() => void runSolve()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Run Fresh Solve</span>
            </button>
          )}
          <button
            type="button"
            disabled={!activePlan}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Main Responsive Split: SVG Floorplan + Table Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 space-y-4">
          <BanquetFloorplan
            event={event}
            assignments={activePlan?.assignments ?? {}}
            lens={lens}
            onLensChange={setLens}
            selectedTableId={selectedTableId}
            onSelectTable={handleSelectTable}
            changeDiff={lateRsvpDiff}
            addedPartyIds={activeJob?.mode === "LATE_RSVP" ? lastAddedPartyIds : []}
          />

          {/* Solver Explanations Strip */}
          {activeJob && activeJob.explanations.length > 0 && (
            <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-600 mb-2">
                <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                <span>Solver Audit Notes</span>
              </div>
              <ul className="space-y-1.5 text-xs text-stone-700">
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

        <div className="lg:col-span-4 lg:sticky lg:top-[175px]">
          <TableInspector
            selectedTableId={selectedTableId}
            onSelectTable={handleSelectTable}
            onClose={selectedTableId ? handleClearTable : undefined}
          />
        </div>
      </div>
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
