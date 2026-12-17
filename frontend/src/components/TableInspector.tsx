"use client";

import React, { useMemo, useState } from "react";
import {
  Accessibility,
  Lock,
  LockOpen,
  Users,
  X,
} from "lucide-react";
import {
  PartyConstraintBadges,
  ThermalZoneBadge,
} from "@/components/ConstraintBadges";
import { useShaadi } from "@/context/ShaadiProvider";
import {
  buildWhyThisTableReasons,
  canPinPartyToTable,
  partySeatCost,
} from "@/lib/seatingUtils";
import {
  buildTableSummaries,
  getGroupStyle,
  type TableOccupancySummary,
} from "@/lib/theme";

interface TableInspectorProps {
  selectedTableId: string | null;
  onSelectTable: (tableId: string) => void;
  onClose?: () => void;
}

export function TableInspector({
  selectedTableId,
  onSelectTable,
  onClose,
}: TableInspectorProps) {
  const {
    event,
    activeJob,
    activePlan,
    baselinePlan,
    selectedStrategy,
    isPolling,
    runRsvpPatch,
  } = useShaadi();
  const [pinDrafts, setPinDrafts] = useState<Record<string, string>>({});

  const partiesById = useMemo(
    () => new Map((event?.parties ?? []).map((p) => [p.partyId, p])),
    [event?.parties]
  );

  const summaries = useMemo(() => {
    if (!event) return new Map<string, TableOccupancySummary>();
    return buildTableSummaries(
      event.tables,
      event.parties,
      activePlan?.assignments ?? {}
    );
  }, [event, activePlan]);

  // Derive Quick Jump items dynamically from live event & assignments
  const quickJumps = useMemo(() => {
    if (!event) return [];
    const items: { id: string; label: string }[] = [];
    const seenIds = new Set<string>();
    const addItem = (id: string | undefined, label: string) => {
      if (!id || seenIds.has(id)) return;
      seenIds.add(id);
      items.push({ id, label });
    };

    for (const p of event.parties) {
      if (p.pinnedTableId) {
        addItem(p.pinnedTableId, `${p.pinnedTableId} · ${p.name} (Pinned)`);
      }
    }
    const assignments = activePlan?.assignments ?? {};
    for (const pid of ["P005", "P006"]) {
      const party = partiesById.get(pid);
      const tid = assignments[pid];
      if (party && tid) {
        addItem(tid, `${tid} · ${party.name}`);
      }
    }
    if (items.length === 0 && event.tables[0]) {
      addItem(event.tables[0].tableId, `${event.tables[0].tableId} · Head Table`);
    }
    return items.slice(0, 5);
  }, [event, activePlan, partiesById]);

  if (!event) return null;

  const summary = selectedTableId ? summaries.get(selectedTableId) : null;
  const baselineAssignments =
    baselinePlan?.assignments ?? activePlan?.assignments ?? {};
  const previewDiffersFromBase = Boolean(
    activeJob && selectedStrategy !== activeJob.selectedStrategy
  );

  const handlePinChange = async (
    partyId: string,
    pinnedTableId: string | null
  ) => {
    if (!activeJob || activeJob.status !== "SUCCEEDED") return;
    const result = await runRsvpPatch({
      baseJobId: activeJob.jobId,
      updatedParties: [{ partyId, pinnedTableId }],
    });
    if (result?.status === "SUCCEEDED" && pinnedTableId) {
      onSelectTable(pinnedTableId);
    }
  };

  if (!summary) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
        <div>
          <h2 className="text-sm font-bold text-stone-900">
            Table &amp; Party Inspector
          </h2>
          <p className="text-xs text-stone-500 mt-1">
            Tap any of the {event.tables.length} banquet tables on the floorplan
            to inspect seated guests, thermal comfort, feud separations, and VIP
            table pins.
          </p>
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            Quick Jump Highlights
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
            {quickJumps.map((item) => (
              <button
                key={`${item.id}-${item.label}`}
                type="button"
                onClick={() => onSelectTable(item.id)}
                className="text-left rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2 text-xs font-medium text-stone-800 hover:bg-amber-50 hover:border-amber-300 transition-colors"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const {
    table,
    parties,
    guestsCount,
    wheelchairsCount,
    eldersCount,
    seatsUsed,
  } = summary;
  const pct = Math.min(100, Math.round((seatsUsed / table.capacity) * 100));

  return (
    <div className="rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden flex flex-col">
      {/* Header */}
      <div className="border-b border-stone-200/80 px-4 py-3.5 bg-stone-50/70 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-stone-900">
            {table.label}{" "}
            <span className="font-mono text-xs text-stone-500">
              ({table.tableId})
            </span>
          </h2>
          <div className="flex items-center gap-1.5">
            <span
              className={`font-mono text-xs font-bold px-2.5 py-1 rounded-full ${
                seatsUsed > table.capacity
                  ? "bg-rose-100 text-rose-800"
                  : "bg-stone-900 text-white"
              }`}
            >
              {seatsUsed} / {table.capacity} Seat Cost
            </span>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close table inspector"
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-200/70 hover:text-stone-900"
                title="Close table inspector"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Occupancy Bar */}
        <div className="h-2 w-full rounded-full bg-stone-200 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              seatsUsed > table.capacity
                ? "bg-rose-600"
                : pct >= 90
                ? "bg-amber-500"
                : "bg-emerald-600"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Table Attributes */}
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          <ThermalZoneBadge table={table} showWarmth />

          {table.wheelchairAccessible && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-900">
              <Accessibility className="h-3 w-3" />
              Wide-Aisle Accessible
            </span>
          )}

          <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-[10px] text-stone-700">
            <Users className="h-3 w-3" />
            {guestsCount} guests · {wheelchairsCount} buffers · {eldersCount}{" "}
            elders
          </span>
        </div>

        {previewDiffersFromBase && activeJob && (
          <p className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
            Previewing {selectedStrategy}. Pin actions apply against baseline{" "}
            <strong>{activeJob.selectedStrategy}</strong>.
          </p>
        )}
      </div>

      {/* Seated Parties */}
      <div className="p-4 space-y-3 max-h-[540px] overflow-y-auto">
        {parties.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-300 p-5 text-center text-xs text-stone-500">
            No parties currently assigned to {table.label}.
          </div>
        ) : (
          parties.map((party) => {
            const style = getGroupStyle(party.group);
            const reasons = buildWhyThisTableReasons(
              party,
              table,
              parties,
              partiesById,
              activePlan?.assignments ?? {}
            );
            const isPinnedHere = party.pinnedTableId === table.tableId;
            const draftTarget = pinDrafts[party.partyId] ?? "";
            const selfPinCheck = canPinPartyToTable(
              party,
              table,
              event.parties,
              baselineAssignments
            );

            return (
              <div
                key={party.partyId}
                className="rounded-xl border border-stone-200 bg-stone-50/50 p-3 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] font-semibold text-stone-500">
                        {party.partyId}
                      </span>
                      <span className="font-semibold text-sm text-stone-900">
                        {party.name}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${style.bg} ${style.text} ${style.border}`}
                      >
                        {style.short}
                      </span>
                    </div>
                    <PartyConstraintBadges
                      party={party}
                      partiesById={partiesById}
                    />
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-xs font-bold text-stone-900">
                      {partySeatCost(party)} Seat Cost
                    </div>
                    <div className="text-[10px] text-stone-500">
                      {party.size}g
                      {party.wheelchairs > 0 ? ` + ${party.wheelchairs}w` : ""}
                      {party.elders > 0 ? ` · ${party.elders}e` : ""}
                    </div>
                  </div>
                </div>

                {/* Why This Table? Reasons */}
                <ul className="space-y-1 text-[11px] text-stone-600">
                  {reasons.map((r, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span className="text-emerald-600 font-bold">✓</span>
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>

                {/* Pre-validated Pin / Unpin via rsvp-patch */}
                {activeJob?.status === "SUCCEEDED" && (
                  <div className="pt-2 border-t border-stone-200/80 flex flex-wrap items-center gap-1.5">
                    {isPinnedHere ? (
                      <button
                        type="button"
                        disabled={isPolling}
                        onClick={() => void handlePinChange(party.partyId, null)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-50"
                      >
                        <LockOpen className="h-3 w-3" />
                        Unpin from {table.tableId}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isPolling || !selfPinCheck.valid}
                        title={selfPinCheck.reason}
                        onClick={() =>
                          void handlePinChange(party.partyId, table.tableId)
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                      >
                        <Lock className="h-3 w-3" />
                        Pin to {table.tableId}
                      </button>
                    )}

                    <select
                      aria-label={`Move and pin ${party.name} to another table`}
                      value={draftTarget}
                      disabled={isPolling}
                      onChange={(e) =>
                        setPinDrafts((prev) => ({
                          ...prev,
                          [party.partyId]: e.target.value,
                        }))
                      }
                      className="flex-1 min-w-[135px] rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] text-stone-700"
                    >
                      <option value="">Pin to another table...</option>
                      {event.tables
                        .filter((candidate) => candidate.tableId !== table.tableId)
                        .map((candidate) => {
                          const check = canPinPartyToTable(
                            party,
                            candidate,
                            event.parties,
                            baselineAssignments
                          );
                          return (
                            <option
                              key={candidate.tableId}
                              value={candidate.tableId}
                              disabled={!check.valid}
                            >
                              {candidate.tableId} (
                              {candidate.zone.replace(/_/g, " ")})
                              {!check.valid ? ` — ${check.reason}` : ""}
                            </option>
                          );
                        })}
                    </select>

                    {draftTarget && (
                      <button
                        type="button"
                        disabled={isPolling}
                        onClick={() => {
                          void handlePinChange(party.partyId, draftTarget);
                          setPinDrafts((prev) => ({
                            ...prev,
                            [party.partyId]: "",
                          }));
                        }}
                        className="rounded-lg bg-stone-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                      >
                        Apply Pin
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
