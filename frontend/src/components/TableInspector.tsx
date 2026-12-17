"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Accessibility,
  ArrowRight,
  Check,
  Clock,
  Lock,
  LockOpen,
  ShieldCheck,
  Users,
  X,
  Zap,
} from "lucide-react";
import {
  PartyConstraintBadges,
  ThermalZoneBadge,
} from "@/components/ConstraintBadges";
import { TableMiniDiagram } from "@/components/TableMiniDiagram";
import { useShaadi } from "@/context/ShaadiProvider";
import {
  buildTableSummaries,
  buildWhyThisTableReasons,
  canPinPartyToTable,
  partySeatCost,
  type TableOccupancySummary,
} from "@/lib/seatingUtils";
import { getGroupStyle, STRATEGY_META, ZONE_STYLES } from "@/lib/theme";

interface TableInspectorProps {
  selectedTableId: string | null;
  onSelectTable: (tableId: string) => void;
  onClose?: () => void;
  onSwitchToChaos?: () => void;
}

export function TableInspector({
  selectedTableId,
  onSelectTable,
  onClose,
  onSwitchToChaos,
}: TableInspectorProps) {
  const {
    event,
    activeJob,
    activePlan,
    canonicalPlan,
    canonicalStrategy,
    selectedStrategy,
    setSelectedStrategy,
    isPolling,
    runRsvpPatch,
  } = useShaadi();
  const [pinDrafts, setPinDrafts] = useState<Record<string, string>>({});
  const [hoveredPartyId, setHoveredPartyId] = useState<string | null>(null);

  useEffect(() => {
    setPinDrafts({});
    setHoveredPartyId(null);
  }, [activeJob?.jobId, selectedTableId]);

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

  const quickJumps = useMemo(() => {
    if (!event) return [];
    const items: { id: string; label: string; tag: string }[] = [];
    const seenIds = new Set<string>();
    const addItem = (id: string | undefined, label: string, tag: string) => {
      if (!id || seenIds.has(id)) return;
      seenIds.add(id);
      items.push({ id, label, tag });
    };

    for (const p of event.parties) {
      if (p.pinnedTableId) {
        addItem(p.pinnedTableId, `${p.pinnedTableId} · ${p.name}`, "Pinned VIP");
      }
    }

    const assignments = activePlan?.assignments ?? {};
    const firstFeudParty = event.parties.find((p) => p.mustAvoid.length > 0);
    if (firstFeudParty) {
      addItem(
        assignments[firstFeudParty.partyId],
        `${assignments[firstFeudParty.partyId]} · ${firstFeudParty.name}`,
        "Feud Separated"
      );
      const enemy = partiesById.get(firstFeudParty.mustAvoid[0]);
      if (enemy) {
        addItem(
          assignments[enemy.partyId],
          `${assignments[enemy.partyId]} · ${enemy.name}`,
          "Feud Separated"
        );
      }
    }

    const draughtElderSummary = Array.from(summaries.values()).find(
      (s) => s.hasElderInDraught
    );
    if (draughtElderSummary) {
      const elderParty = draughtElderSummary.parties.find((p) => p.elders > 0);
      addItem(
        draughtElderSummary.table.tableId,
        `${draughtElderSummary.table.tableId} · ${elderParty?.name ?? "Draught Overflow"}`,
        "Elder Draught Alert"
      );
    }

    if (items.length === 0 && event.tables[0]) {
      addItem(
        event.tables[0].tableId,
        `${event.tables[0].tableId} · Head Table`,
        "Front Row"
      );
    }
    return items.slice(0, 6);
  }, [event, activePlan, partiesById, summaries]);

  if (!event) return null;

  const summary = selectedTableId ? summaries.get(selectedTableId) : null;
  const activeAssignments = activePlan?.assignments ?? {};
  // Pin mutations submit POST /rsvp-patch against activeJob's canonical strategy
  const canonicalAssignments = canonicalPlan?.assignments ?? activeAssignments;
  const isPreviewingAltStrategy = Boolean(
    activeJob && selectedStrategy !== canonicalStrategy
  );

  if (!summary) {
    const totalGuests = event.parties.reduce((s, p) => s + p.size, 0);
    const totalWheelchairs = event.parties.reduce((s, p) => s + p.wheelchairs, 0);
    return (
      <div className="p-4 sm:p-5 space-y-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[15px] font-bold text-[#0d2824]">
            {activeJob ? (
              <ShieldCheck className="h-5 w-5 text-[#047857]" />
            ) : (
              <Clock className="h-5 w-5 text-[#c27d18]" />
            )}
            <span>
              {activeJob ? "Wedding Hall Audit Ready" : "Pending Initial Solve"}
            </span>
          </div>
          <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
            {activeJob
              ? `${totalGuests} guests across ${event.parties.length} family parties. ${totalWheelchairs} Wheelchair Buffers reserved and feuding uncles isolated cleanly. Click any table on the hall or start below.`
              : `${totalGuests} guests across ${event.parties.length} family parties ready to seat. Run Initial Solve above to verify all constraints or inspect hall zones below.`}
          </p>
        </div>

        <div className="space-y-2">
          <div className="text-[13px] font-bold text-[var(--ink-primary)]">
            Key Tables to Inspect
          </div>
          <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] overflow-hidden">
            {quickJumps.map((item) => {
              const badgeTone = item.tag.includes("Draught")
                ? "bg-[#fef2f2] text-[#b91c1c] border border-[#fecaca]"
                : item.tag.includes("Feud")
                ? "bg-[#fdf1f3] text-[#8e2638] border border-[#ecc4cc]"
                : "bg-[#fef5e2] text-[#8a5105] border border-[#efd29a]";
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTable(item.id)}
                  className="tactile-btn w-full flex items-center justify-between gap-2 bg-[#fffdf9] px-3.5 py-3 text-left text-[13px] hover:bg-[#f5efe4]"
                >
                  <span className="font-semibold text-[var(--ink-primary)] truncate">
                    {item.label}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeTone}`}
                  >
                    {item.tag}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {onSwitchToChaos && (
          <button
            type="button"
            onClick={onSwitchToChaos}
            className="tactile-btn w-full flex items-center justify-between rounded-xl border border-[#efd29a] bg-[#fef5e2] px-4 py-3.5 text-left hover:bg-[#fbe8be]"
          >
            <div>
              <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#704004]">
                <Zap className="h-4 w-4 text-[#c27d18]" />
                <span>Try Late-RSVP Chaos Right Here</span>
              </div>
              <p className="text-xs text-[#8a5105] mt-0.5">
                Inject late guests or a sudden feud without resetting the hall
              </p>
            </div>
            <ArrowRight className="h-4 w-4 text-[#8a5105] shrink-0" />
          </button>
        )}
      </div>
    );
  }

  const { table, parties, seatsUsed } = summary;
  const pct = Math.min(100, Math.round((seatsUsed / table.capacity) * 100));

  const handlePinChange = async (
    partyId: string,
    pinnedTableId: string | null
  ) => {
    if (!activeJob) return;
    await runRsvpPatch({
      baseJobId: activeJob.jobId,
      updatedParties: [{ partyId, pinnedTableId }],
    });
  };

  return (
    <div className="divide-y divide-[var(--border-subtle)]">
      {/* Table Header & Occupancy Meter */}
      <div className="p-4 sm:p-5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[17px] font-bold tracking-[-0.015em] text-[#0d2824]">
              {table.label} ({table.tableId})
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <ThermalZoneBadge table={table} showWarmth />
              {table.wheelchairAccessible && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f7f0] border border-[#a7e2c8] px-2.5 py-0.5 text-xs font-medium text-[#047857]">
                  <Accessibility className="h-3.5 w-3.5" />
                  Accessible
                </span>
              )}
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Clear selected table"
              className="tactile-btn rounded-lg p-1.5 text-[var(--ink-secondary)] hover:bg-[#ece6da] hover:text-[var(--ink-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-[13px] tabular-nums">
            <span className="text-[var(--ink-secondary)] font-medium">
              Chairs Filled (Seat Cost)
            </span>
            <span className="font-mono font-bold text-[var(--ink-primary)]">
              {seatsUsed} / {table.capacity}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-[#ece6da] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                seatsUsed > table.capacity
                  ? "bg-[#b91c1c]"
                  : seatsUsed === table.capacity
                  ? "bg-[#c27d18]"
                  : "bg-[#047857]"
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)] tabular-nums">
            <span>
              {summary.guestsCount} guests
              {summary.wheelchairsCount > 0
                ? ` + ${summary.wheelchairsCount} wheelchair bay${
                    summary.wheelchairsCount === 1 ? "" : "s"
                  }`
                : ""}
            </span>
            <span className="text-xs font-medium">
              {STRATEGY_META[selectedStrategy]?.title ??
                selectedStrategy.replace(/_/g, " ")}
            </span>
          </div>
        </div>

        <TableMiniDiagram
          table={table}
          parties={parties}
          seatsUsed={seatsUsed}
          hoveredPartyId={hoveredPartyId}
          onHoverParty={setHoveredPartyId}
        />
      </div>

      {/* Seated Parties List (Flat, hairline-divided — zero nested cards) */}
      <div className="divide-y divide-[var(--border-subtle)] max-h-[430px] overflow-y-auto overscroll-contain">
        <div className="px-4 sm:px-5 py-2.5 bg-[#f8f5ee] flex items-center justify-between text-xs font-semibold text-[var(--ink-secondary)]">
          <span>Seated Parties ({parties.length})</span>
          <span className="font-mono text-[11px]">Solver Verified</span>
        </div>

        {parties.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--ink-secondary)] space-y-2">
            <Users className="h-6 w-6 mx-auto text-[#a39a8c]" />
            <p className="font-medium text-[var(--ink-primary)]">
              Unassigned Buffer Table
            </p>
            <p>
              Available to absorb sudden late-RSVP families or overflow parties.
            </p>
          </div>
        ) : (
          parties.map((party) => {
            const gStyle = getGroupStyle(party.group);
            const reasons = buildWhyThisTableReasons(
              party,
              table,
              parties,
              partiesById,
              activeAssignments
            );
            const isPinnedHere = party.pinnedTableId === table.tableId;
            const selfPinCheck = canPinPartyToTable(
              party,
              table,
              event.parties,
              activeAssignments
            );
            const draftTarget = pinDrafts[party.partyId] ?? "";

            return (
              <div
                key={party.partyId}
                onMouseEnter={() => setHoveredPartyId(party.partyId)}
                onMouseLeave={() => setHoveredPartyId(null)}
                className={`p-4 sm:px-5 space-y-2.5 transition-colors ${
                  hoveredPartyId === party.partyId ? "bg-[#faf7f0]" : "bg-white"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-[#0d2824]">
                        {party.name}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold ${gStyle.bg} ${gStyle.text}`}
                      >
                        {gStyle.short}
                      </span>
                    </div>
                    <PartyConstraintBadges
                      party={party}
                      partiesById={partiesById}
                      showPinnedTableId
                    />
                  </div>
                  <div className="shrink-0 text-right font-mono tabular-nums">
                    <div className="text-[12px] font-bold text-[#0d2824]">
                      {partySeatCost(party)} Seat Cost
                    </div>
                    <div className="text-[11px] text-[var(--ink-secondary)]">
                      {party.size}g
                      {party.wheelchairs > 0 ? ` + ${party.wheelchairs}w` : ""}
                    </div>
                  </div>
                </div>

                {/* Why Seated Here Reasons */}
                <ul className="space-y-1 text-xs text-[var(--ink-secondary)]">
                  {reasons.map((r, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <Check className="h-4 w-4 text-[#047857] shrink-0 mt-0.5" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>

                {/* Pre-validated Pin / Unpin Switch + Table Move */}
                {activeJob?.status === "SUCCEEDED" && (
                  <div className="pt-2">
                    {isPreviewingAltStrategy ? (
                      <div className="rounded-lg border border-[#efd29a] bg-[#fef5e2] px-3 py-2 text-[11px] text-[#704004] flex items-center justify-between gap-2">
                        <span>
                          Previewing{" "}
                          <strong>
                            {STRATEGY_META[selectedStrategy]?.title ??
                              selectedStrategy}
                          </strong>{" "}
                          — Switch to{" "}
                          <strong>
                            {STRATEGY_META[canonicalStrategy]?.title ??
                              canonicalStrategy}
                          </strong>{" "}
                          to edit Pinned Tables.
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedStrategy(canonicalStrategy)}
                          className="tactile-btn shrink-0 rounded bg-[#0d2824] px-2.5 py-1 text-[11px] font-semibold text-[#e3b65b] hover:bg-[#153933]"
                        >
                          Switch &amp; Edit Pins
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        {isPinnedHere ? (
                          <button
                            type="button"
                            disabled={isPolling}
                            onClick={() =>
                              void handlePinChange(party.partyId, null)
                            }
                            className="tactile-btn inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[#f8f5ee] px-3 py-1.5 text-xs font-semibold text-[#0d2824] hover:bg-[#ece6da] disabled:opacity-50"
                          >
                            <LockOpen className="h-3.5 w-3.5" />
                            Unpin {table.tableId}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isPolling || !selfPinCheck.valid}
                            title={selfPinCheck.reason}
                            onClick={() =>
                              void handlePinChange(party.partyId, table.tableId)
                            }
                            className="tactile-btn inline-flex items-center gap-1.5 rounded-lg border border-[#efd29a] bg-[#fef5e2] px-3 py-1.5 text-xs font-semibold text-[#8a5105] hover:bg-[#fbe8be] disabled:opacity-50"
                          >
                            <Lock className="h-3.5 w-3.5" />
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
                          className="flex-1 min-w-[145px] rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-base sm:text-xs text-[var(--ink-primary)]"
                        >
                          <option value="">Pin to another table...</option>
                          {event.tables
                            .filter((candidate) => candidate.tableId !== table.tableId)
                            .map((candidate) => {
                              const check = canPinPartyToTable(
                                party,
                                candidate,
                                event.parties,
                                canonicalAssignments
                              );
                              return (
                                <option
                                  key={candidate.tableId}
                                  value={candidate.tableId}
                                  disabled={!check.valid}
                                >
                                  {candidate.tableId} (
                                  {ZONE_STYLES[candidate.zone]?.label ??
                                    candidate.zone.replace(/_/g, " ")}
                                  )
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
                            className="tactile-btn rounded-lg bg-[#0d2824] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#153933] disabled:opacity-50"
                          >
                            Apply
                          </button>
                        )}
                      </div>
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
