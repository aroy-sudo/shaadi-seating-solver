"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Sparkles, Zap } from "lucide-react";
import {
  BanquetFloorplan,
  type FloorplanLens,
} from "@/components/BanquetFloorplan";
import {
  ChaosPresetList,
  LateRsvpRepairPanel,
  UnseatedSolvePrompt,
} from "@/components/ChaosPanels";
import { CustomChaosBuilder } from "@/components/CustomChaosBuilder";
import { LiveSimulatorView } from "@/components/resolver/LiveSimulatorView";
import { useResolver } from "@/context/ResolverProvider";
import { useShaadi } from "@/context/ShaadiProvider";
import { CHAOS_PRESETS } from "@/lib/chaosPresets";

type SimulatorTab = "PRESETS" | "CUSTOM";

export default function SimulatorPage() {
  const { workspaceMode } = useResolver();
  if (workspaceMode === "live") {
    return <LiveSimulatorView />;
  }
  return <ShowcaseSimulatorPage />;
}

function ShowcaseSimulatorPage() {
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
    pollingMessage,
    runSolve,
    runRsvpPatch,
  } = useShaadi();

  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [highlightedMovePartyId, setHighlightedMovePartyId] = useState<
    string | null
  >(null);
  const [hoveredMovePartyId, setHoveredMovePartyId] = useState<string | null>(
    null
  );
  const [peekBeforeChaos, setPeekBeforeChaos] = useState(false);
  const [inputTab, setInputTab] = useState<SimulatorTab>("PRESETS");
  const [simLens, setSimLens] = useState<FloorplanLens>("THERMAL");

  useEffect(() => {
    setPeekBeforeChaos(false);
    setHighlightedMovePartyId(null);
    setHoveredMovePartyId(null);
    setSelectedTableId(null);
    if (
      activeJob?.mode === "LATE_RSVP" &&
      ((activeJob.changeDiff?.moves.length ?? 0) > 0 ||
        lastAddedPartyIds.length > 0)
    ) {
      setSimLens("FEUDS_MOVES");
    }
  }, [
    activeJob?.jobId,
    activeJob?.mode,
    activeJob?.changeDiff?.moves.length,
    lastAddedPartyIds.length,
  ]);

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
      {/* Compact Header + 3-Step Story Strip */}
      <div className="border-b border-[var(--border-subtle)] bg-white px-4 sm:px-6 py-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h1 className="text-base sm:text-lg font-bold tracking-[-0.02em] text-[#0d2824]">
              Late-RSVP Surprise Simulator
            </h1>
            <p className="text-xs text-[var(--ink-secondary)]">
              See how few tables move when unexpected guests or wheelchairs arrive.
            </p>
          </div>
          <Link
            href={selectedTableId ? `/?table=${selectedTableId}` : "/"}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[#f8f5ee] px-3 py-1 text-xs font-semibold text-[#0d2824] hover:bg-[#ece6da]"
          >
            <span>Open Main Hall</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Crystal-clear 3-step visual flow */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <div
            className={`rounded-lg border px-2.5 py-1.5 flex items-center gap-2 ${
              isPatchReady
                ? "border-[#a7e2c8] bg-[#e8f7f0] text-[#064e3b]"
                : "border-[#efd29a] bg-[#fef5e2] text-[#704004]"
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              <strong>Step 1:</strong> {totalGuests} Guests Seated Safely
            </span>
          </div>

          <div
            className={`rounded-lg border px-2.5 py-1.5 flex items-center gap-2 ${
              isPatchReady && !lateRsvpDiff
                ? "border-[#c27d18] bg-[#fef5e2] text-[#704004]"
                : lateRsvpDiff
                ? "border-[#a7e2c8] bg-[#e8f7f0] text-[#064e3b]"
                : "border-[var(--border-subtle)] bg-[#f8f5ee] text-[var(--ink-secondary)]"
            }`}
          >
            <Zap className="h-4 w-4 shrink-0 text-[#c27d18]" />
            <span>
              <strong>Step 2:</strong> Trigger a Surprise
            </span>
          </div>

          <div
            className={`rounded-lg border px-2.5 py-1.5 flex items-center gap-2 ${
              lateRsvpDiff
                ? "border-[#047857] bg-[#e8f7f0] text-[#064e3b]"
                : "border-[var(--border-subtle)] bg-[#f8f5ee] text-[var(--ink-secondary)]"
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0 text-[#047857]" />
            <span>
              <strong>Step 3:</strong>{" "}
              {lateRsvpDiff
                ? `${lateRsvpDiff.existingPartiesMoved} Moved · Watch Live Arrows`
                : "See Animated Repair Arrows"}
            </span>
          </div>
        </div>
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
          {/* Left: Clean Visual Hall (Thermal context before surprise, animated move arrows after!) */}
          <div className="xl:col-span-7 space-y-3">
            <BanquetFloorplan
              event={event}
              assignments={
                peekBeforeChaos && baselineAssignments
                  ? baselineAssignments
                  : activePlan?.assignments ?? {}
              }
              lens={simLens}
              onLensChange={setSimLens}
              selectedTableId={selectedTableId}
              onSelectTable={setSelectedTableId}
              changeDiff={peekBeforeChaos ? null : lateRsvpDiff}
              highlightedMovePartyId={
                hoveredMovePartyId ?? highlightedMovePartyId
              }
              addedPartyIds={
                !peekBeforeChaos && activeJob.mode === "LATE_RSVP"
                  ? lastAddedPartyIds
                  : []
              }
              isSolving={isPolling}
              solvingMessage={pollingMessage}
            />

            {selectedTableId && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-[#0d2824]">
                    {selectedTableId}
                  </span>{" "}
                  <span className="text-[var(--ink-secondary)]">
                    seats {selectedTableParties.length} famil
                    {selectedTableParties.length === 1 ? "y" : "ies"}:{" "}
                    {selectedTableParties.map((p) => p.name).join(", ") ||
                      "Empty"}
                  </span>
                </div>
                <Link
                  href={`/?table=${encodeURIComponent(selectedTableId)}`}
                  className="font-semibold text-[#8a5105] hover:underline shrink-0"
                >
                  Open {selectedTableId} Seat Diagram →
                </Link>
              </div>
            )}
          </div>

          {/* Right: Clean Single-Focus Tabs + Repair Proof */}
          <div className="xl:col-span-5 space-y-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-white overflow-hidden">
              <div
                role="tablist"
                aria-label="Surprise Mode"
                className="grid grid-cols-2 border-b border-[var(--border-subtle)] bg-[#f8f5ee]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputTab === "PRESETS"}
                  onClick={() => setInputTab("PRESETS")}
                  className={`px-3 py-2.5 text-xs sm:text-[13px] font-semibold transition-colors ${
                    inputTab === "PRESETS"
                      ? "bg-white text-[#0d2824] border-b-2 border-[#0d2824]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  Quick Surprises (3)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputTab === "CUSTOM"}
                  onClick={() => setInputTab("CUSTOM")}
                  className={`px-3 py-2.5 text-xs sm:text-[13px] font-semibold transition-colors ${
                    inputTab === "CUSTOM"
                      ? "bg-white text-[#0d2824] border-b-2 border-[#c27d18]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  Build Custom Surprise
                </button>
              </div>

              {inputTab === "PRESETS" ? (
                <div className="p-4 space-y-3">
                  <ChaosPresetList
                    isPolling={isPolling}
                    onSelectPreset={handlePreset}
                  />
                </div>
              ) : (
                <CustomChaosBuilder
                  borderless
                  event={event}
                  baseJobId={activeJob.jobId}
                  isPolling={isPolling}
                  onSubmitPatch={async (payload) => {
                    setHighlightedMovePartyId(null);
                    await runRsvpPatch(payload);
                  }}
                />
              )}
            </div>

            {lateRsvpDiff ? (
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
                highlightedMovePartyId={
                  hoveredMovePartyId ?? highlightedMovePartyId
                }
                onHoverMove={setHoveredMovePartyId}
                onSelectAddedTable={(tableId) => {
                  setPeekBeforeChaos(false);
                  setSimLens("FEUDS_MOVES");
                  setSelectedTableId(tableId);
                }}
                onSelectMove={(move) => {
                  setPeekBeforeChaos(false);
                  setHighlightedMovePartyId((prev) =>
                    prev === move.partyId ? null : move.partyId
                  );
                  setSimLens("FEUDS_MOVES");
                  setSelectedTableId(move.toTableId);
                }}
              />
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[#fbf9f4] p-5 text-center space-y-1.5">
                <p className="text-xs font-bold text-[#0d2824]">
                  No surprise applied yet
                </p>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                  Click any surprise above — the map will switch automatically
                  to show animated repair arrows and how few tables changed.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
