"use client";

import React, { useMemo } from "react";
import { Flame, Loader2, Play } from "lucide-react";
import { ChaosPeekToggle } from "@/components/ChaosPeekToggle";
import { CHAOS_PRESETS } from "@/lib/chaosPresets";
import type {
  CandidatePlan,
  ChangeDiff,
  MoveRecord,
  SeatingJob,
  ShaadiEvent,
} from "@/lib/contracts";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { formatPartyCounts, type DisruptionComparison } from "@/lib/seatingUtils";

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
  onHoverMove?: (partyId: string | null) => void;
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
  onHoverMove,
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

  const untouchedTablesInfo = useMemo(() => {
    const touched = new Set<string>();
    for (const move of lateRsvpDiff.moves) {
      touched.add(move.fromTableId);
      touched.add(move.toTableId);
    }
    for (const { tableId } of newlyAddedParties) {
      if (tableId) touched.add(tableId);
    }
    const total = Math.max(1, event.tables.length);
    const untouched = Math.max(0, total - touched.size);
    const untouchedPct = Math.round((untouched / total) * 100);
    return { total, touched: touched.size, untouched, untouchedPct };
  }, [event.tables.length, lateRsvpDiff.moves, newlyAddedParties]);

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
            ? "Minimal-Disruption Result"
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
            ? "Smart Full Rebalance"
            : "Quick Local Swap"}
        </span>
      </div>

      {/* Visual Calm Bar: Shows how almost the entire hall stayed untouched */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[#fbf9f4] p-2.5 space-y-1.5 text-xs tabular-nums">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-[#047857]">
            {untouchedTablesInfo.untouched} of {untouchedTablesInfo.total} tables
            untouched ({untouchedTablesInfo.untouchedPct}%)
          </span>
          <span className="font-mono text-[11px] text-[#8a5105] font-semibold">
            {untouchedTablesInfo.touched} touched
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-[#fef5e2] border border-[#efd29a]/60 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#047857] transition-all duration-300"
            style={{ width: `${untouchedTablesInfo.untouchedPct}%` }}
          />
        </div>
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
                +NEW · {party.name} ({formatPartyCounts(party, { includeElders: false })}){" "}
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
              New guests seated
            </div>
            <div className="font-mono font-bold text-[#047857] mt-0.5">
              +<AnimatedNumber value={lateRsvpDiff.newGuestsSeated} decimals={0} />
            </div>
          </div>
          <div className="p-2.5">
            <div className="text-[11px] text-[var(--ink-secondary)]">
              Families moved
            </div>
            <div className="font-mono font-bold text-[#0d2824] mt-0.5">
              <AnimatedNumber value={lateRsvpDiff.existingPartiesMoved} decimals={0} />
            </div>
          </div>
          <div className="p-2.5">
            <div className="text-[11px] text-[var(--ink-secondary)]">
              Guests moved
            </div>
            <div className="font-mono font-bold text-[#0d2824] mt-0.5">
              <AnimatedNumber value={lateRsvpDiff.existingGuestsMoved} decimals={0} />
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
                  parties ({disruptionComparison.guestsSaved} guests) vs.
                  reshuffling the whole hall (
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
                onMouseEnter={() => onHoverMove?.(move.partyId)}
                onMouseLeave={() => onHoverMove?.(null)}
                onClick={() => onSelectMove(move)}
                className={`tactile-btn w-full text-left px-3 py-2.5 text-xs ${
                  active ? "bg-[#fef5e2]" : "bg-white hover:bg-[#f8f5ee]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-semibold text-[#0d2824]">
                  <span className="truncate">
                    {move.partyName}{" "}
                    <span className="font-mono text-[10px] text-[var(--ink-secondary)]">
                      ({move.size} {move.size === 1 ? "guest" : "guests"})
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
