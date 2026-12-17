"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Flame, Loader2, Play, Zap } from "lucide-react";
import { BanquetFloorplan } from "@/components/BanquetFloorplan";
import { CustomChaosBuilder } from "@/components/CustomChaosBuilder";
import { useShaadi } from "@/context/ShaadiProvider";
import { CHAOS_PRESETS } from "@/lib/chaosPresets";

export default function SimulatorPage() {
  const {
    event,
    activeJob,
    activePlan,
    addedIdSet,
    lastAddedPartyIds,
    disruptionComparison,
    selectedStrategy,
    isPolling,
    runSolve,
    runRsvpPatch,
  } = useShaadi();

  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [highlightedMovePartyId, setHighlightedMovePartyId] = useState<
    string | null
  >(null);

  useEffect(() => {
    setHighlightedMovePartyId(null);
    setSelectedTableId(null);
  }, [activeJob?.jobId]);

  const selectedTableParties = useMemo(() => {
    if (!event || !selectedTableId || !activePlan) return [];
    return event.parties.filter(
      (p) => activePlan.assignments[p.partyId] === selectedTableId
    );
  }, [event, selectedTableId, activePlan]);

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

  const totalGuests = event.parties.reduce((s, p) => s + p.size, 0);
  const isPatchReady = Boolean(activeJob && activeJob.status === "SUCCEEDED");
  const lateRsvpDiff =
    activeJob?.mode === "LATE_RSVP" ? activeJob.changeDiff : null;

  const handlePreset = async (presetId: string) => {
    if (!activeJob || activeJob.status !== "SUCCEEDED") return;
    const preset = CHAOS_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setHighlightedMovePartyId(null);
    await runRsvpPatch(preset.buildPayload(event, activeJob, selectedStrategy));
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
          <div className="max-w-lg mx-auto rounded-xl border border-[var(--border-subtle)] bg-white p-6 text-center space-y-3">
            <h2 className="text-base font-bold text-[#0d2824]">
              Run an Initial Solve Before Simulating Chaos
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
              The 400-guest event is currently unseated across{" "}
              {event.tables.length} tables. Solve the baseline layout first so
              AWS Step Functions can compute minimal-disruption late-RSVP repairs.
            </p>
            <button
              type="button"
              disabled={isPolling}
              onClick={() => void runSolve()}
              className="tactile-btn inline-flex items-center justify-center gap-2 rounded-lg bg-[#0d2824] px-4 py-2 text-xs sm:text-sm font-semibold text-[#f6f3ec] hover:bg-[#153933] disabled:opacity-50"
            >
              {isPolling ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#e3b65b]" />
              ) : (
                <Play className="h-4 w-4 text-[#e3b65b]" />
              )}
              <span>Run Initial Solve ({totalGuests} Guests)</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="p-4 sm:p-6 grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left: Top-View Hall Locked on Move-Diff Overlay */}
          <div className="xl:col-span-7 space-y-3">
            <BanquetFloorplan
              event={event}
              assignments={activePlan?.assignments ?? {}}
              lens="FEUDS_MOVES"
              showLensToolbar={false}
              selectedTableId={selectedTableId}
              onSelectTable={setSelectedTableId}
              changeDiff={lateRsvpDiff}
              highlightedMovePartyId={highlightedMovePartyId}
              addedPartyIds={
                activeJob.mode === "LATE_RSVP" ? lastAddedPartyIds : []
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
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-[#c27d18]" />
                <h2 className="text-sm font-bold text-[#0d2824]">
                  1-Click Chaos Presets
                </h2>
              </div>

              <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] overflow-hidden">
                {CHAOS_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isPolling}
                    onClick={() => void handlePreset(preset.id)}
                    className="tactile-btn w-full text-left bg-[#fffdf9] p-3 hover:bg-[#fef5e2] disabled:opacity-50"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold text-[#0d2824]">
                        {preset.title}
                      </span>
                      <span className="shrink-0 rounded-full bg-[#0d2824] px-2 py-0.5 text-[10px] font-semibold text-[#e3b65b]">
                        {preset.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--ink-secondary)] leading-relaxed">
                      {preset.subtitle}
                    </p>
                  </button>
                ))}
              </div>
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
              <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#0d2824]">
                    Late-RSVP Patch &amp; Escalation Audit
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      lateRsvpDiff.escalationTriggered
                        ? "bg-[#fef5e2] text-[#8a5105] border border-[#efd29a]"
                        : "bg-[#e8f7f0] text-[#047857] border border-[#a7e2c8]"
                    }`}
                  >
                    {lateRsvpDiff.escalationTriggered
                      ? "Escalated: FULL_MIN_DISRUPTION"
                      : "Resolved: FAST_LOCAL_PATCH"}
                  </span>
                </div>

                {newlyAddedParties.length > 0 && (
                  <div className="space-y-1.5">
                    {newlyAddedParties.map(({ party, tableId }) => (
                      <button
                        key={party.partyId}
                        type="button"
                        onClick={() => {
                          if (tableId) setSelectedTableId(tableId);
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

                <div className="grid grid-cols-3 divide-x divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[#f8f5ee] text-center text-xs tabular-nums">
                  <div className="p-2.5">
                    <div className="text-[11px] text-[var(--ink-secondary)]">
                      New seated
                    </div>
                    <div className="font-mono font-bold text-[#047857] mt-0.5">
                      +{lateRsvpDiff.newGuestsSeated}
                    </div>
                  </div>
                  <div className="p-2.5">
                    <div className="text-[11px] text-[var(--ink-secondary)]">
                      Parties moved
                    </div>
                    <div className="font-mono font-bold text-[#0d2824] mt-0.5">
                      {lateRsvpDiff.existingPartiesMoved}
                    </div>
                  </div>
                  <div className="p-2.5">
                    <div className="text-[11px] text-[var(--ink-secondary)]">
                      Guests moved
                    </div>
                    <div className="font-mono font-bold text-[#0d2824] mt-0.5">
                      {lateRsvpDiff.existingGuestsMoved}
                    </div>
                  </div>
                </div>

                {disruptionComparison && (
                  <div className="rounded-lg border border-[#a7e2c8] bg-[#e8f7f0] px-3 py-2 text-xs text-[#064e3b] flex items-start gap-2 tabular-nums">
                    <Flame className="h-4 w-4 text-[#047857] shrink-0 mt-0.5" />
                    <p>
                      <strong>Minimal disruption proof:</strong> Smart patch
                      moved{" "}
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
                          parties ({disruptionComparison.guestsSaved} guests) vs.
                          a full <code>BALANCED</code> solve (
                          {disruptionComparison.fullResolvePartiesMoved} moves).
                        </>
                      ) : (
                        " cleanly without touching unaffected tables."
                      )}
                    </p>
                  </div>
                )}

                <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] max-h-60 overflow-y-auto overscroll-contain">
                  {lateRsvpDiff.moves.length === 0 ? (
                    <p className="p-3 text-xs text-[var(--ink-secondary)]">
                      Zero existing parties displaced.
                    </p>
                  ) : (
                    lateRsvpDiff.moves.map((move) => {
                      const active = highlightedMovePartyId === move.partyId;
                      return (
                        <button
                          key={`${move.partyId}-${move.toTableId}`}
                          type="button"
                          onClick={() => {
                            setHighlightedMovePartyId(
                              active ? null : move.partyId
                            );
                            setSelectedTableId(move.toTableId);
                          }}
                          className={`tactile-btn w-full text-left px-3 py-2.5 text-xs ${
                            active
                              ? "bg-[#fef5e2]"
                              : "bg-white hover:bg-[#f8f5ee]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 font-semibold text-[#0d2824]">
                            <span className="truncate">
                              {move.partyName}{" "}
                              <span className="font-mono text-[10px] text-[var(--ink-secondary)]">
                                ({move.size}g)
                              </span>
                            </span>
                            <span className="font-mono tabular-nums text-[11px] shrink-0 text-[#047857]">
                              {move.fromTableId} → {move.toTableId}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--ink-secondary)] mt-0.5">
                            {move.reason}
                          </p>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
