"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Accessibility,
  ArrowRight,
  Check,
  Clock,
  Flame,
  Lock,
  LockOpen,
  LocateFixed,
  ShieldCheck,
  Users,
  X,
  Zap,
} from "lucide-react";
import type { Party } from "@/lib/contracts";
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
  formatPartyCounts,
  partySeatCost,
  type TableOccupancySummary,
} from "@/lib/seatingUtils";
import { getGroupStyle, STRATEGY_META, ZONE_STYLES } from "@/lib/theme";

interface TableInspectorProps {
  selectedTableId: string | null;
  onSelectTable: (tableId: string) => void;
  onClose?: () => void;
  onSwitchToChaos?: () => void;
  mappingPartyId?: string | null;
  onToggleMapOnHall?: (party: Party, sourceTableId: string) => void;
}

export function TableInspector({
  selectedTableId,
  onSelectTable,
  onClose,
  onSwitchToChaos,
  mappingPartyId = null,
  onToggleMapOnHall,
}: TableInspectorProps) {
  const {
    event,
    activeJob,
    activePlan,
    canonicalPlan,
    canonicalStrategy,
    constraintStats,
    selectedStrategy,
    setSelectedStrategy,
    isPolling,
    runRsvpPatch,
  } = useShaadi();
  const [pinDrafts, setPinDrafts] = useState<Record<string, string>>({});
  const [hoveredPartyId, setHoveredPartyId] = useState<string | null>(null);
  const partyListScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPinDrafts({});
    setHoveredPartyId(null);
    partyListScrollRef.current?.scrollTo({ top: 0 });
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
        addItem(p.pinnedTableId, `${p.pinnedTableId} · ${p.name}`, "Fixed VIP");
      }
    }

    const assignments = activePlan?.assignments ?? {};
    const firstFeudParty = event.parties.find((p) => p.mustAvoid.length > 0);
    if (firstFeudParty) {
      addItem(
        assignments[firstFeudParty.partyId],
        `${assignments[firstFeudParty.partyId]} · ${firstFeudParty.name}`,
        "Kept Apart"
      );
      const enemy = partiesById.get(firstFeudParty.mustAvoid[0]);
      if (enemy) {
        addItem(
          assignments[enemy.partyId],
          `${assignments[enemy.partyId]} · ${enemy.name}`,
          "Kept Apart"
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
        "Elder Near Cold Door"
      );
    }

    if (items.length === 0 && event.tables[0]) {
      addItem(
        event.tables[0].tableId,
        `${event.tables[0].tableId} · Head Table`,
        "Front Row"
      );
    }
    return items.slice(0, 4);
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
    const warmSeats = constraintStats?.warmSeatsCapacity ?? 180;
    const elderSeats = constraintStats?.elderSeatCost ?? 229;
    const warmCoveragePct = Math.min(
      100,
      Math.round((warmSeats / Math.max(1, elderSeats)) * 100)
    );
    const totalRivals = constraintStats?.totalFeudPairs ?? 8;
    const accessibleCount = constraintStats?.accessibleTableCount ?? 17;

    return (
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 space-y-3.5">
        <div className="flex items-center gap-2 text-sm font-bold text-[#0d2824]">
          {activeJob ? (
            <ShieldCheck className="h-4 w-4 text-[#047857]" />
          ) : (
            <Clock className="h-4 w-4 text-[#c27d18]" />
          )}
          <span>
            {activeJob
              ? "Click a table to view seats"
              : "Run Initial Solve first"}
          </span>
        </div>

        {/* Visual Hall Scarcity Proof */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[#fbf9f4] p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#8a5105] whitespace-nowrap">
              <Flame className="h-3.5 w-3.5 text-[#c27d18] shrink-0" />
              Why Seating Here Is Hard
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] font-medium">
            <span className="text-[#8a5105] font-mono font-semibold">
              {warmSeats} warm seats
            </span>
            <span className="text-[var(--ink-secondary)]">
              vs <strong className="text-[#b91c1c] font-mono">{elderSeats}</strong> elder seats needed
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#fae8e8] border border-[#fecaca] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#c27d18] transition-all duration-300"
              style={{ width: `${warmCoveragePct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-[var(--ink-secondary)]">
            <span>Rows 1–2 heated seats ({warmCoveragePct}%)</span>
            <span className="text-[#b91c1c] font-semibold">
              {Math.max(0, elderSeats - warmSeats)} compete for spillover
            </span>
          </div>
          <div className="pt-1 flex flex-wrap gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-md bg-white border border-[var(--border-subtle)] px-2 py-0.5 font-medium text-[#047857]">
              <Accessibility className="h-3 w-3" />
              {accessibleCount} Wheelchair Tables
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-white border border-[var(--border-subtle)] px-2 py-0.5 font-medium text-[#8e2638]">
              {totalRivals} Rival Pairs Apart
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
            Key Highlights
          </div>
          <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] overflow-hidden">
            {quickJumps.map((item) => {
              const badgeTone = item.tag.includes("Cold")
                ? "bg-[#fef2f2] text-[#b91c1c] border border-[#fecaca]"
                : item.tag.includes("Apart")
                ? "bg-[#fdf1f3] text-[#8e2638] border border-[#ecc4cc]"
                : "bg-[#fef5e2] text-[#8a5105] border border-[#efd29a]";
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTable(item.id)}
                  className="tactile-btn w-full flex items-center justify-between gap-2 bg-[#fffdf9] px-3 py-2.5 text-left text-xs hover:bg-[#f5efe4]"
                >
                  <span className="font-semibold text-[var(--ink-primary)] truncate">
                    {item.label}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeTone}`}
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
            className="tactile-btn w-full flex items-center justify-between rounded-xl border border-[#efd29a] bg-[#fef5e2] px-3.5 py-2.5 text-left hover:bg-[#fbe8be]"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[#704004]">
              <Zap className="h-4 w-4 text-[#c27d18] shrink-0" />
              <span>Test Late-RSVP Surprise</span>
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
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden divide-y divide-[var(--border-subtle)]">
      {/* Sticky Table Summary & Compact Interactive Mini-Table */}
      <div className="shrink-0 p-3 space-y-2 bg-white">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold tracking-[-0.015em] text-[#0d2824]">
                {table.label} ({table.tableId})
              </h2>
              <span className="font-mono text-xs font-bold text-[#0d2824]">
                {seatsUsed}/{table.capacity} seats
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <ThermalZoneBadge table={table} showWarmth />
              {table.wheelchairAccessible && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f7f0] border border-[#a7e2c8] px-2 py-0.5 text-[11px] font-medium text-[#047857]">
                  <Accessibility className="h-3 w-3" />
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
              className="tactile-btn rounded-lg p-1 text-[var(--ink-secondary)] hover:bg-[#ece6da] hover:text-[var(--ink-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="h-1.5 rounded-full bg-[#ece6da] overflow-hidden">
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

        <TableMiniDiagram
          table={table}
          parties={parties}
          seatsUsed={seatsUsed}
          hoveredPartyId={hoveredPartyId}
          onHoverParty={setHoveredPartyId}
        />
      </div>

      {/* Single Switch Banner When Previewing Another Priority (never repeated per card) */}
      {isPreviewingAltStrategy && (
        <div className="shrink-0 bg-[#fef5e2] px-3.5 py-2 text-[11px] text-[#704004] flex items-center justify-between gap-2">
          <span>
            Switch back to{" "}
            <strong>
              {STRATEGY_META[canonicalStrategy]?.title ?? canonicalStrategy}
            </strong>{" "}
            to lock or move families.
          </span>
          <button
            type="button"
            onClick={() => setSelectedStrategy(canonicalStrategy)}
            className="tactile-btn shrink-0 rounded-md bg-[#0d2824] px-2.5 py-1 text-[11px] font-semibold text-[#e3b65b] hover:bg-[#153933]"
          >
            Switch
          </button>
        </div>
      )}

      {/* Single Clean Scrollable Family List */}
      <div
        ref={partyListScrollRef}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-[var(--border-subtle)]"
      >
        <div className="sticky top-0 z-10 px-3.5 py-2 bg-[#f8f5ee] border-b border-[var(--border-subtle)] flex items-center justify-between text-[11.5px] font-semibold text-[var(--ink-secondary)]">
          <span>Families Seated Here ({parties.length})</span>
          <span className="text-[11px]">
            {STRATEGY_META[selectedStrategy]?.title ?? selectedStrategy}
          </span>
        </div>

        {parties.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--ink-secondary)] space-y-2">
            <Users className="h-6 w-6 mx-auto text-[#a39a8c]" />
            <p className="font-medium text-[var(--ink-primary)]">
              Empty Open Table
            </p>
            <p>
              Ready to absorb late-arriving guests or relieve nearby tables.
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
            const leadReason = reasons[0];

            return (
              <div
                key={party.partyId}
                onMouseEnter={() => setHoveredPartyId(party.partyId)}
                onMouseLeave={() => setHoveredPartyId(null)}
                className={`p-3.5 space-y-2 transition-colors ${
                  mappingPartyId === party.partyId
                    ? "bg-[#ecfdf5]/55 ring-1 ring-inset ring-[#047857]"
                    : hoveredPartyId === party.partyId
                    ? "bg-[#fff8e8] ring-1 ring-inset ring-[#e3b65b]"
                    : "bg-white"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[13.5px] font-bold text-[#0d2824]">
                        {party.name}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10.5px] font-semibold ${gStyle.bg} ${gStyle.text}`}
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
                  <div
                    className="shrink-0 text-right font-mono tabular-nums"
                    title={formatPartyCounts(party)}
                  >
                    <div className="text-xs font-bold text-[#0d2824]">
                      {partySeatCost(party)}{" "}
                      {partySeatCost(party) === 1 ? "seat" : "seats"}
                    </div>
                    <div className="text-[11px] font-sans text-[var(--ink-secondary)]">
                      {formatPartyCounts(party, { includeElders: false })}
                    </div>
                  </div>
                </div>

                {leadReason && (
                  <p className="flex items-start gap-1.5 text-[11.5px] text-[var(--ink-secondary)]">
                    <Check className="h-3.5 w-3.5 text-[#047857] shrink-0 mt-0.5" />
                    <span>{leadReason}</span>
                  </p>
                )}

                {/* Lock / Move Family Controls (shown cleanly when editable) */}
                {activeJob?.status === "SUCCEEDED" && !isPreviewingAltStrategy && (
                  <div className="pt-1 flex flex-wrap items-center gap-1.5">
                    {isPinnedHere ? (
                      <button
                        type="button"
                        disabled={isPolling}
                        onClick={() => void handlePinChange(party.partyId, null)}
                        className="tactile-btn inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[#f8f5ee] px-2.5 py-1 text-[11.5px] font-semibold text-[#0d2824] hover:bg-[#ece6da] disabled:opacity-50"
                      >
                        <LockOpen className="h-3 w-3" />
                        Unlock
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isPolling || !selfPinCheck.valid}
                        title={selfPinCheck.reason}
                        onClick={() =>
                          void handlePinChange(party.partyId, table.tableId)
                        }
                        className="tactile-btn inline-flex items-center gap-1 rounded-lg border border-[#efd29a] bg-[#fef5e2] px-2.5 py-1 text-[11.5px] font-semibold text-[#8a5105] hover:bg-[#fbe8be] disabled:opacity-50"
                      >
                        <Lock className="h-3 w-3" />
                        Lock Here
                      </button>
                    )}

                    {/* Lock / Visual Map / Dropdown Move Controls */}
                    {onToggleMapOnHall && (
                      <button
                        type="button"
                        disabled={isPolling}
                        onClick={() => onToggleMapOnHall(party, table.tableId)}
                        className={`tactile-btn inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold disabled:opacity-50 ${
                          mappingPartyId === party.partyId
                            ? "border-[#047857] bg-[#047857] text-white"
                            : "border-[#6ee7b7] bg-[#ecfdf5] text-[#065f46] hover:bg-[#d1fae5]"
                        }`}
                      >
                        <LocateFixed className="h-3 w-3" />
                        {mappingPartyId === party.partyId
                          ? "Pick Target..."
                          : "Map on Hall"}
                      </button>
                    )}

                    <select
                      aria-label={`Move ${party.name} to another table`}
                      value={draftTarget}
                      disabled={isPolling}
                      onChange={(e) =>
                        setPinDrafts((prev) => ({
                          ...prev,
                          [party.partyId]: e.target.value,
                        }))
                      }
                      className="flex-1 min-w-[120px] rounded-lg border border-[var(--border-subtle)] bg-white px-2 py-1 text-base sm:text-[11.5px] text-[var(--ink-primary)]"
                    >
                      <option value="">Move &amp; lock to...</option>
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
                        Move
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
