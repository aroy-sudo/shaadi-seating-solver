"use client";

import React, { useMemo } from "react";
import { Flame, Loader2, Play, Zap } from "lucide-react";
import { ChaosPeekToggle } from "@/components/ChaosPeekToggle";
import { CHAOS_PRESETS } from "@/lib/chaosPresets";
import type {
  CandidatePlan,
  ChangeDiff,
  MoveRecord,
  SeatingJob,
  ShaadiEvent,
} from "@/lib/contracts";
import type { DisruptionComparison } from "@/lib/seatingUtils";

interface UnseatedSolvePromptProps {
  totalGuests: number;
  tableCount: number;
  isPolling: boolean;
  onRunSolve: () => unknown;
  title?: string;
  description?: string;
  compact?: boolean;
}

export function UnseatedSolvePrompt({
  totalGuests,
  tableCount,
  isPolling,
  onRunSolve,
  title = "Run an Initial Solve Before Simulating Chaos",
  description,
  compact = false,
}: UnseatedSolvePromptProps) {
  return (
    <div
      className={
        compact
          ? "p-5 space-y-3 text-center"
          : "max-w-lg mx-auto rounded-xl border border-[var(--border-subtle)] bg-white p-6 text-center space-y-3"
      }
    >
      <h2
        className={
          compact
            ? "text-[13px] font-semibold text-[#0d2824]"
            : "text-base font-bold text-[#0d2824]"
        }
      >
        {title}
      </h2>
      <p className="text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
        {description ??
          `All ${totalGuests} guests across ${tableCount} tables are currently unseated. Solve the baseline layout first so AWS Step Functions can compute minimal-disruption late-RSVP repairs.`}
      </p>
      <button
        type="button"
        disabled={isPolling}
        onClick={() => void onRunSolve()}
        className="tactile-btn inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#0d2824] px-4 py-2 text-xs sm:text-sm font-semibold text-[#f6f3ec] hover:bg-[#153933] disabled:opacity-50"
      >
        {isPolling ? (
          <Loader2 className="h-4 w-4 animate-spin text-[#e3b65b]" />
        ) : (
          <Play className="h-4 w-4 text-[#e3b65b]" />
        )}
        <span>Run Initial Solve ({totalGuests} Guests)</span>
      </button>
    </div>
  );
}

interface ChaosPresetListProps {
  isPolling: boolean;
  onSelectPreset: (presetId: string) => void | Promise<void>;
  compact?: boolean;
}

export function ChaosPresetList({
  isPolling,
  onSelectPreset,
  compact = false,
}: ChaosPresetListProps) {
  return (
    <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] overflow-hidden">
      {CHAOS_PRESETS.map((preset) => (
        <button
          key={preset.id}
          type="button"
          disabled={isPolling}
          onClick={() => void onSelectPreset(preset.id)}
          className={`tactile-btn w-full text-left bg-[#fffdf9] hover:bg-[#fef5e2] disabled:opacity-50 ${
            compact ? "px-3 py-2.5" : "p-3"
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <span
              className={
                compact
                  ? "text-[12.5px] font-bold text-[#0d2824]"
                  : "text-xs font-bold text-[#0d2824]"
              }
            >
              {preset.title}
            </span>
            <span className="shrink-0 rounded-full bg-[#0d2824] px-2 py-0.5 text-[10px] font-semibold text-[#e3b65b]">
              {preset.badge}
            </span>
          </div>
          <p
            className={`text-[11.5px] text-[var(--ink-secondary)] leading-snug ${
              compact ? "line-clamp-2" : ""
            }`}
          >
            {preset.subtitle}
          </p>
        </button>
      ))}
    </div>
  );
}

interface LateRsvpRepairPanelProps {
  event: ShaadiEvent;
  activeJob: SeatingJob;
  activePlan: CandidatePlan | null;
  lateRsvpDiff: ChangeDiff;
  baselineAssignments: Record<string, string> | null;
  addedIdSet: Set<string>;
  disruptionComparison: DisruptionComparison | null;
  peekBeforeChaos: boolean;
  onPeekChange: (peek: boolean) => void;
  highlightedMovePartyId: string | null;
  onSelectAddedTable: (tableId: string) => void;
  onInspectAddedTable?: (tableId: string) => void;
  onSelectMove: (move: MoveRecord) => void;
  showStatGrid?: boolean;
  wrappedInCard?: boolean;
}

export function LateRsvpRepairPanel({
  event,
  activePlan,
  lateRsvpDiff,
  baselineAssignments,
  addedIdSet,
  disruptionComparison,
  peekBeforeChaos,
  onPeekChange,
  highlightedMovePartyId,
  onSelectAddedTable,
  onInspectAddedTable,
  onSelectMove,
  showStatGrid = false,
  wrappedInCard = false,
}: LateRsvpRepairPanelProps) {
  const newlyAddedParties = useMemo(() => {
    if (addedIdSet.size === 0 || !activePlan) return [];
    return event.parties
      .filter((p) => addedIdSet.has(p.partyId))
      .map((p) => ({
        party: p,
        tableId: activePlan.assignments[p.partyId] ?? null,
      }));
  }, [event.parties, addedIdSet, activePlan]);

  const inner = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={
            wrappedInCard
              ? "text-sm font-bold text-[#0d2824]"
              : "text-[13px] font-bold text-[#0d2824]"
          }
        >
          {wrappedInCard
            ? "Late-RSVP Patch & Escalation Audit"
            : "Repair Result"}
        </span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
            lateRsvpDiff.escalationTriggered
              ? "bg-[#fef5e2] text-[#8a5105] border border-[#efd29a]"
              : "bg-[#e8f7f0] text-[#047857] border border-[#a7e2c8]"
          }`}
        >
          {lateRsvpDiff.escalationTriggered
            ? wrappedInCard
              ? "Escalated: FULL_MIN_DISRUPTION"
              : "FULL_MIN_DISRUPTION"
            : wrappedInCard
            ? "Resolved: FAST_LOCAL_PATCH"
            : "FAST_LOCAL_PATCH"}
        </span>
      </div>

      {baselineAssignments && (
        <ChaosPeekToggle
          peekBefore={peekBeforeChaos}
          onChange={onPeekChange}
        />
      )}

      {newlyAddedParties.length > 0 && (
        <div className="space-y-1.5">
          {newlyAddedParties.map(({ party, tableId }) => (
            <div
              key={party.partyId}
              className="rounded-lg border border-[#a7e2c8] bg-[#e8f7f0] px-3 py-2 text-xs flex items-center justify-between gap-2"
            >
              <button
                type="button"
                onClick={() => {
                  if (tableId) onSelectAddedTable(tableId);
                }}
                className="tactile-btn flex-1 min-w-0 text-left font-bold text-[#064e3b] hover:underline"
              >
                +NEW · {party.name} ({party.size}g){" "}
                {tableId ? `→ ${tableId}` : ""}
              </button>
              {tableId && onInspectAddedTable && (
                <button
                  type="button"
                  onClick={() => onInspectAddedTable(tableId)}
                  className="shrink-0 font-semibold text-[#047857] hover:underline"
                >
                  Inspect ↗
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {showStatGrid && (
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
      )}

      <div className="rounded-lg border border-[#a7e2c8] bg-[#e8f7f0] px-3.5 py-2.5 text-xs text-[#064e3b] flex items-start gap-2 tabular-nums leading-relaxed">
        <Flame className="h-4 w-4 text-[#047857] shrink-0 mt-0.5" />
        <span>
          {disruptionComparison ? (
            <>
              Moved{" "}
              <strong>{disruptionComparison.patchPartiesMoved}</strong>{" "}
              existing part
              {disruptionComparison.patchPartiesMoved === 1 ? "y" : "ies"} (
              {disruptionComparison.patchGuestsMoved} guests)
              {disruptionComparison.partiesSaved !== null ? (
                <>
                  , saving <strong>{disruptionComparison.partiesSaved}</strong>{" "}
                  parties ({disruptionComparison.guestsSaved} guests) vs. full{" "}
                  <code>BALANCED</code> solve (
                  {disruptionComparison.fullResolvePartiesMoved} moves).
                </>
              ) : (
                " cleanly without disturbing unaffected tables."
              )}
            </>
          ) : (
            <>
              Seated +{lateRsvpDiff.newGuestsSeated} late guest(s) while moving{" "}
              <strong>{lateRsvpDiff.existingPartiesMoved}</strong> existing
              part
              {lateRsvpDiff.existingPartiesMoved === 1 ? "y" : "ies"} (
              {lateRsvpDiff.existingGuestsMoved} guests).
            </>
          )}
        </span>
      </div>

      {lateRsvpDiff.moves.length === 0 ? (
        <p className="rounded-lg border border-[var(--border-subtle)] bg-[#f8f5ee] px-3 py-2 text-xs text-[var(--ink-secondary)]">
          Zero existing parties displaced.
        </p>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] max-h-56 overflow-y-auto overscroll-contain">
          {lateRsvpDiff.moves.map((move) => {
            const active = highlightedMovePartyId === move.partyId;
            return (
              <button
                key={`${move.partyId}-${move.toTableId}`}
                type="button"
                onClick={() => onSelectMove(move)}
                className={`tactile-btn w-full text-left px-3 py-2.5 text-xs ${
                  active ? "bg-[#fef5e2]" : "bg-white hover:bg-[#f8f5ee]"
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
                <p className="text-[11px] text-[var(--ink-secondary)] mt-0.5 leading-snug">
                  {move.reason}
                </p>
              </button>
            );
          })}
        </div>
      )}
    </>
  );

  if (wrappedInCard) {
    return (
      <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-4 space-y-3">
        {inner}
      </div>
    );
  }

  return (
    <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
      {inner}
    </div>
  );
}

export function ChaosPresetCardHeader() {
  return (
    <div className="flex items-center gap-2">
      <Zap className="h-4 w-4 text-[#c27d18]" />
      <h2 className="text-sm font-bold text-[#0d2824]">1-Click Chaos Presets</h2>
    </div>
  );
}
