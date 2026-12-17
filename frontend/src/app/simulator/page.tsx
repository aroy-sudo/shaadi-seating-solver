"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BanquetFloorplan } from "@/components/BanquetFloorplan";
import {
  ChaosPresetCardHeader,
  ChaosPresetList,
  LateRsvpRepairPanel,
  UnseatedSolvePrompt,
} from "@/components/ChaosPanels";
import { CustomChaosBuilder } from "@/components/CustomChaosBuilder";
import { useShaadi } from "@/context/ShaadiProvider";
import { CHAOS_PRESETS } from "@/lib/chaosPresets";

export default function SimulatorPage() {
  const {
    event,
    activeJob,
    activePlan,
    baselineAssignments,
    addedIdSet,
    lastAddedPartyIds,
    disruptionComparison,
    constraintStats,
    canonicalStrategy,
    isPolling,
    runSolve,
    runRsvpPatch,
  } = useShaadi();

  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [highlightedMovePartyId, setHighlightedMovePartyId] = useState<
    string | null
  >(null);
  const [peekBeforeChaos, setPeekBeforeChaos] = useState(false);

  useEffect(() => {
    setPeekBeforeChaos(false);
    setHighlightedMovePartyId(null);
    setSelectedTableId(null);
  }, [activeJob?.jobId]);

  const selectedTableParties = useMemo(() => {
    if (!event || !selectedTableId || !activePlan) return [];
    return event.parties.filter(
      (p) => activePlan.assignments[p.partyId] === selectedTableId
    );
  }, [event, selectedTableId, activePlan]);

  if (!event) return null;

  const totalGuests =
    constraintStats?.totalGuests ??
    event.parties.reduce((s, p) => s + p.size, 0);
  const isPatchReady = Boolean(activeJob && activeJob.status === "SUCCEEDED");
  const lateRsvpDiff =
    activeJob?.mode === "LATE_RSVP" ? activeJob.changeDiff : null;

  const handlePreset = async (presetId: string) => {
    if (!activeJob || activeJob.status !== "SUCCEEDED") return;
    const preset = CHAOS_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setHighlightedMovePartyId(null);
    await runRsvpPatch(preset.buildPayload(event, activeJob, canonicalStrategy));
  };

  return (
    <div className="flex flex-col">
      <div className="border-b border-[var(--border-subtle)] bg-white px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold tracking-[-0.02em] text-[#0d2824]">
            Late-RSVP Chaos Simulator
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ink-secondary)] mt-0.5 max-w-2xl">
            Inject last-minute families, sudden wheelchair requests, or new
            feuds and inspect minimal-disruption repair moves on the hall.
          </p>
        </div>
        <Link
          href={selectedTableId ? `/?table=${selectedTableId}` : "/"}
          className="tactile-btn inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[#f8f5ee] px-3 py-1.5 text-xs font-semibold text-[#0d2824] hover:bg-[#ece6da]"
        >
          <span>Open Full Inspector</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {!isPatchReady || !activeJob ? (
        <div className="p-6 sm:p-10">
          <UnseatedSolvePrompt
            totalGuests={totalGuests}
            tableCount={event.tables.length}
            isPolling={isPolling}
            onRunSolve={runSolve}
          />
        </div>
      ) : (
        <div className="p-4 sm:p-6 grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left: Top-View Hall Locked on Move-Diff Overlay */}
          <div className="xl:col-span-7 space-y-3">
            <BanquetFloorplan
              event={event}
              assignments={
                peekBeforeChaos && baselineAssignments
                  ? baselineAssignments
                  : activePlan?.assignments ?? {}
              }
              lens="FEUDS_MOVES"
              showLensToolbar={false}
              selectedTableId={selectedTableId}
              onSelectTable={setSelectedTableId}
              changeDiff={peekBeforeChaos ? null : lateRsvpDiff}
              highlightedMovePartyId={highlightedMovePartyId}
              addedPartyIds={
                !peekBeforeChaos && activeJob.mode === "LATE_RSVP"
                  ? lastAddedPartyIds
                  : []
              }
            />

            {selectedTableId && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-[#0d2824]">
                    {selectedTableId}
                  </span>{" "}
                  <span className="text-[var(--ink-secondary)]">
                    seats {selectedTableParties.length} part
                    {selectedTableParties.length === 1 ? "y" : "ies"}:{" "}
                    {selectedTableParties.map((p) => p.name).join(", ") ||
                      "Empty"}
                  </span>
                </div>
                <Link
                  href={`/?table=${encodeURIComponent(selectedTableId)}`}
                  className="font-semibold text-[#8a5105] hover:underline shrink-0"
                >
                  Inspect {selectedTableId} →
                </Link>
              </div>
            )}
          </div>

          {/* Right: 1-Click Presets + Custom Builder + Patch Audit */}
          <div className="xl:col-span-5 space-y-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-4 space-y-3">
              <ChaosPresetCardHeader />
              <ChaosPresetList
                isPolling={isPolling}
                onSelectPreset={handlePreset}
              />
            </div>

            <CustomChaosBuilder
              event={event}
              baseJobId={activeJob.jobId}
              isPolling={isPolling}
              onSubmitPatch={async (payload) => {
                setHighlightedMovePartyId(null);
                await runRsvpPatch(payload);
              }}
            />

            {lateRsvpDiff && (
              <LateRsvpRepairPanel
                wrappedInCard
                showStatGrid
                event={event}
                activeJob={activeJob}
                activePlan={activePlan}
                lateRsvpDiff={lateRsvpDiff}
                baselineAssignments={baselineAssignments}
                addedIdSet={addedIdSet}
                disruptionComparison={disruptionComparison}
                peekBeforeChaos={peekBeforeChaos}
                onPeekChange={setPeekBeforeChaos}
                highlightedMovePartyId={highlightedMovePartyId}
                onSelectAddedTable={(tableId) => {
                  setPeekBeforeChaos(false);
                  setSelectedTableId(tableId);
                }}
                onSelectMove={(move) => {
                  setPeekBeforeChaos(false);
                  setHighlightedMovePartyId((prev) =>
                    prev === move.partyId ? null : move.partyId
                  );
                  setSelectedTableId(move.toTableId);
                }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
