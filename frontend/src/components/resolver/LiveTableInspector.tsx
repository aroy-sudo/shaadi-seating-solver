"use client";

import React, { useMemo, useState } from "react";
import {
  Accessibility,
  AlertTriangle,
  CheckCircle2,
  EyeOff,
  LocateFixed,
  LockOpen,
  Play,
  QrCode,
  ShieldCheck,
  UserPlus,
  X,
} from "lucide-react";
import type {
  EventRosterView,
  FloorplanGeoJSONView,
  InfeasibilityDiagnosticView,
  SeatingPlanView,
  TableFeature,
} from "@/lib/resolverTypes";
import { buildPlanTableMap, extractFloorplanParts } from "./floorplanGeometry";
import type { LiveMappingRequest } from "./LiveMetricFloorplan";

interface LiveTableInspectorProps {
  floorplan: FloorplanGeoJSONView | null;
  seatingPlan: SeatingPlanView | null;
  roster: EventRosterView | null;
  selectedTableId: string | null;
  onSelectTable: (tableId: string) => void;
  onClearTable: () => void;
  onStartMapping: (req: LiveMappingRequest) => void;
  onClearPin: (payload: { guest_id?: string; party_id?: string }) => Promise<void>;
  onCheckIn: (guestId: string) => Promise<void>;
  onRunSolve: () => Promise<void>;
  onOpenScanner: () => void;
  onSwitchToWalkIn: () => void;
  infeasibility: InfeasibilityDiagnosticView | null;
  onDismissError: () => void;
  canSolve?: boolean;
  isBusy?: boolean;
}

const SIDE_STYLE: Record<string, string> = {
  BRIDE: "bg-[#fdf1f3] text-[#8e2638] border-[#ecc4cc]",
  GROOM: "bg-[#eef4fb] text-[#294c7a] border-[#c4d6ec]",
  MUTUAL: "bg-[#fef5e2] text-[#8a5105] border-[#efd29a]",
};

export function LiveTableInspector({
  floorplan,
  seatingPlan,
  roster,
  selectedTableId,
  onSelectTable,
  onClearTable,
  onStartMapping,
  onClearPin,
  onCheckIn,
  onRunSolve,
  onOpenScanner,
  onSwitchToWalkIn,
  infeasibility,
  onDismissError,
  canSolve = true,
  isBusy = false,
}: LiveTableInspectorProps) {
  const [hoveredSeatIdx, setHoveredSeatIdx] = useState<number | null>(null);

  const parts = useMemo(() => extractFloorplanParts(floorplan), [floorplan]);
  const planMap = useMemo(() => buildPlanTableMap(seatingPlan), [seatingPlan]);
  const checkedInSet = useMemo(
    () => new Set(roster?.checked_in_guest_ids ?? []),
    [roster?.checked_in_guest_ids]
  );
  const pinnedByGuestId = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const g of roster?.guests ?? []) {
      map.set(g.guest_id, g.pinned_table_id);
    }
    return map;
  }, [roster?.guests]);

  const selectedTable: TableFeature | undefined = selectedTableId
    ? parts.tables.find((t) => t.properties.table_id === selectedTableId)
    : undefined;
  const selectedPlanTable = selectedTable
    ? planMap.get(selectedTable.properties.table_id)
    : undefined;

  const diagnosticBanner = infeasibility && (
    <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-950 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 font-bold text-rose-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Scheduling Conflict: {infeasibility.reason}</span>
        </div>
        <button
          type="button"
          onClick={onDismissError}
          className="rounded p-0.5 text-rose-700 hover:bg-rose-100"
          aria-label="Dismiss diagnostic"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <p className="leading-snug text-rose-900">{infeasibility.detail}</p>
      {infeasibility.suggested_tables_to_clear.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="font-semibold text-[11px]">Suggested tables:</span>
          {infeasibility.suggested_tables_to_clear.map((code) => {
            const match = parts.tables.find((t) => t.properties.table_code === code);
            return (
              <button
                key={code}
                type="button"
                onClick={() => match && onSelectTable(match.properties.table_id)}
                className="rounded bg-white border border-rose-300 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-900 hover:bg-rose-100"
              >
                {code}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  if (!selectedTable) {
    const kpi = seatingPlan?.explainability;
    const warnings = floorplan?.bottleneck_warnings ?? [];

    return (
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 space-y-3.5">
        {diagnosticBanner}

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0d2824]">
            <ShieldCheck className="h-4 w-4 text-[#047857]" />
            <span>
              {seatingPlan
                ? `Plan v${seatingPlan.version} (${seatingPlan.status})`
                : "Ready to Solve Hall"}
            </span>
          </div>
          {seatingPlan?.solver_time_ms != null && (
            <span className="rounded-full bg-[#e8f7f0] border border-[#a7e2c8] px-2 py-0.5 font-mono text-[11px] font-bold text-[#047857]">
              {seatingPlan.solver_time_ms} ms
            </span>
          )}
        </div>

        {!seatingPlan ? (
          <div className="rounded-xl border border-[#efd29a] bg-[#fef5e2] p-3.5 space-y-2.5 text-xs">
            <p className="font-semibold text-[#704004]">
              {roster?.guests.length
                ? `${roster.guests.length} guests & ${parts.tables.length} metric tables loaded.`
                : "Scan a venue photo or seed guests to begin."}
            </p>
            <div className="flex flex-wrap gap-2">
              {canSolve && (
                <button
                  type="button"
                  disabled={isBusy || parts.tables.length === 0}
                  onClick={() => void onRunSolve()}
                  className="tactile-btn inline-flex items-center gap-1.5 rounded-lg bg-[#0d2824] px-3 py-1.5 text-xs font-semibold text-[#f6f3ec] disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5 text-[#e3b65b]" />
                  Generate Seating Plan
                </button>
              )}
              <button
                type="button"
                onClick={onOpenScanner}
                className="tactile-btn rounded-lg border border-[#efd29a] bg-white px-3 py-1.5 text-xs font-semibold text-[#704004]"
              >
                Scan Venue Photo
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[#fbf9f4] p-3 space-y-2 text-xs">
            {[
              {
                label: "Families Kept Together",
                val: kpi?.families_kept_together_pct ?? 100,
                bar: "bg-[#294c7a]",
              },
              {
                label: "Wheelchair Access Clear",
                val: kpi?.wheelchair_compliance_pct ?? 100,
                bar: "bg-[#047857]",
              },
              {
                label: "VIP Stage Unobstructed",
                val: kpi?.vip_unobstructed_stage_pct ?? 100,
                bar: "bg-[#c27d18]",
              },
              {
                label: "Elders Quiet Zone",
                val: kpi?.elderly_away_from_speaker_pct ?? 100,
                bar: "bg-[#1b5e50]",
              },
            ].map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[var(--ink-secondary)]">{row.label}</span>
                  <span className="font-mono font-bold text-[#0d2824]">
                    {row.val.toFixed(0)}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[#ece6da] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${row.bar}`}
                    style={{ width: `${Math.min(100, row.val)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {warnings.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1 text-xs text-amber-950">
            <div className="font-bold flex items-center gap-1.5 text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>Buffet Bottleneck Alerts ({warnings.length})</span>
            </div>
            {warnings.map((w) => (
              <p key={w.warning_id} className="text-[11px] leading-snug">
                • {w.message}
              </p>
            ))}
          </div>
        )}

        {/* Quick Table Directory */}
        {parts.tables.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
              Tables Detected ({parts.tables.length})
            </div>
            <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] overflow-hidden">
              {parts.tables.map((t) => {
                const s = planMap.get(t.properties.table_id);
                return (
                  <button
                    key={t.properties.table_id}
                    type="button"
                    onClick={() => onSelectTable(t.properties.table_id)}
                    className="tactile-btn w-full flex items-center justify-between gap-2 bg-[#fffdf9] px-3 py-2 text-left text-xs hover:bg-[#f5efe4]"
                  >
                    <span className="font-bold text-[#0d2824]">
                      {t.properties.table_code}{" "}
                      <span className="font-normal text-[var(--ink-secondary)]">
                        · {s?.used_seat_weight ?? 0}/{t.properties.capacity} seats
                      </span>
                    </span>
                    <div className="flex items-center gap-1">
                      {t.properties.wheelchair_accessible && (
                        <span className="rounded-full bg-[#e8f7f0] border border-[#a7e2c8] px-1.5 py-0.5 text-[10px] font-semibold text-[#047857]">
                          WC Clear
                        </span>
                      )}
                      {t.properties.pillar_blocked_stage && (
                        <span className="rounded-full bg-rose-50 border border-rose-200 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                          Pillar LOS
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onSwitchToWalkIn}
          className="tactile-btn w-full flex items-center justify-between rounded-xl border border-[#efd29a] bg-[#fef5e2] px-3.5 py-2.5 text-left text-xs font-bold text-[#704004] hover:bg-[#fbe8be]"
        >
          <span className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-[#c27d18]" />
            <span>Add &lt;2s Walk-In Guest (0 Displaced)</span>
          </span>
          <span>→</span>
        </button>
      </div>
    );
  }

  const guests = selectedPlanTable?.guests ?? [];
  const used = selectedPlanTable?.used_seat_weight ?? 0;
  const cap = selectedTable.properties.capacity;
  const pct = Math.min(100, Math.round((used / Math.max(1, cap)) * 100));

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden divide-y divide-[var(--border-subtle)]">
      {/* Sticky Selected Table Spatial Summary */}
      <div className="shrink-0 p-3 space-y-2 bg-white">
        {diagnosticBanner}

        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-[#0d2824]">
                Table {selectedTable.properties.table_code}
              </h2>
              <span className="font-mono text-xs font-bold text-[#0d2824]">
                {used}/{cap} slots
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px]">
              {selectedTable.properties.wheelchair_accessible ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f7f0] border border-[#a7e2c8] px-2 py-0.5 font-semibold text-[#047857]">
                  <Accessibility className="h-3 w-3" />
                  1.5m Wheelchair Clear
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#f5f2eb] border border-[var(--border-subtle)] px-2 py-0.5 font-medium text-[var(--ink-secondary)]">
                  Narrow Aisle
                </span>
              )}
              {selectedTable.properties.pillar_blocked_stage ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 font-semibold text-rose-700">
                  <EyeOff className="h-3 w-3" />
                  Pillar Blocks Stage
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#fef5e2] border border-[#efd29a] px-2 py-0.5 font-semibold text-[#8a5105]">
                  Clear Stage View
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClearTable}
            aria-label="Close table inspector"
            className="rounded-lg p-1 text-[var(--ink-secondary)] hover:bg-[#ece6da]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="h-1.5 rounded-full bg-[#ece6da] overflow-hidden">
          <div
            className={`h-full rounded-full ${
              used > cap ? "bg-rose-600" : used === cap ? "bg-[#c27d18]" : "bg-[#047857]"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Spatial Distances Strip */}
        <div className="grid grid-cols-4 gap-1 rounded-lg border border-[var(--border-subtle)] bg-[#fbf9f4] p-1.5 text-center text-[10.5px]">
          <div>
            <div className="text-[var(--ink-secondary)]">Stage</div>
            <div className="font-mono font-bold text-[#0d2824]">
              {selectedTable.properties.dist_stage_m?.toFixed(1) ?? "—"}m
            </div>
          </div>
          <div>
            <div className="text-[var(--ink-secondary)]">Buffet</div>
            <div className="font-mono font-bold text-[#0d2824]">
              {selectedTable.properties.dist_buffet_m?.toFixed(1) ?? "—"}m
            </div>
          </div>
          <div>
            <div className="text-[var(--ink-secondary)]">Speaker</div>
            <div className="font-mono font-bold text-[#0d2824]">
              {selectedTable.properties.dist_speaker_m?.toFixed(1) ?? "—"}m
            </div>
          </div>
          <div>
            <div className="text-[var(--ink-secondary)]">Exit</div>
            <div className="font-mono font-bold text-[#0d2824]">
              {selectedTable.properties.dist_exit_m?.toFixed(1) ?? "—"}m
            </div>
          </div>
        </div>
      </div>

      {/* Scrollable Chair & Guest List */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-[var(--border-subtle)]">
        <div className="sticky top-0 z-10 px-3.5 py-2 bg-[#f8f5ee] border-b border-[var(--border-subtle)] flex items-center justify-between text-[11.5px] font-semibold text-[var(--ink-secondary)]">
          <span>Seated Guests &amp; Chairs ({guests.length})</span>
          <span className="font-mono text-[11px]">
            {selectedTable.properties.chair_positions.length} detected chairs
          </span>
        </div>

        {guests.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--ink-secondary)] space-y-1.5">
            <p className="font-semibold text-[#0d2824]">Open Table ({cap} seats)</p>
            <p>Ready for Map on Hall moves or instant Walk-In seating.</p>
          </div>
        ) : (
          guests.map((guest) => {
            const isCheckedIn = checkedInSet.has(guest.guest_id);
            const pinnedTid = pinnedByGuestId.get(guest.guest_id);
            const isPinnedHere = pinnedTid === selectedTable.properties.table_id;
            const sideTone =
              SIDE_STYLE[guest.side ?? "MUTUAL"] ?? SIDE_STYLE.MUTUAL;

            return (
              <div
                key={guest.guest_id}
                onMouseEnter={() => setHoveredSeatIdx(guest.seat_index)}
                onMouseLeave={() => setHoveredSeatIdx(null)}
                className={`p-3 space-y-2 transition-colors ${
                  hoveredSeatIdx === guest.seat_index ? "bg-[#fff8e8]" : "bg-white"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="rounded bg-[#0d2824] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#e3b65b]">
                        #{guest.seat_index}
                      </span>
                      <span className="text-[13px] font-bold text-[#0d2824]">
                        {guest.full_name}
                      </span>
                      <span
                        className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${sideTone}`}
                      >
                        {guest.side ?? "MUTUAL"}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--ink-secondary)] flex flex-wrap items-center gap-1.5">
                      <span>{guest.family_name ?? "Walk-In / Solo"}</span>
                      {guest.vip_tier !== "STANDARD" && (
                        <span className="rounded bg-[#fef5e2] px-1.5 py-0.5 font-semibold text-[#8a5105]">
                          {guest.vip_tier}
                        </span>
                      )}
                      {guest.is_wheelchair && (
                        <span className="rounded bg-[#e8f7f0] px-1.5 py-0.5 font-semibold text-[#047857]">
                          Wheelchair (2 slots)
                        </span>
                      )}
                      {guest.is_elderly && (
                        <span className="rounded bg-[#f3efe6] px-1.5 py-0.5 font-medium text-[#5d5246]">
                          Elder
                        </span>
                      )}
                    </div>
                  </div>
                  {isCheckedIn && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f7f0] border border-[#a7e2c8] px-2 py-0.5 text-[10px] font-bold text-[#047857] shrink-0">
                      <CheckCircle2 className="h-3 w-3" />
                      Checked In
                    </span>
                  )}
                </div>

                {/* Live Guest Actions: QR Check-In, Map Guest on Hall, Unlock Pin */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {!isCheckedIn && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void onCheckIn(guest.guest_id)}
                      className="tactile-btn inline-flex items-center gap-1 rounded-lg border border-[#a7e2c8] bg-[#e8f7f0] px-2.5 py-1 text-[11px] font-semibold text-[#047857] hover:bg-[#d1fae5] disabled:opacity-50"
                    >
                      <QrCode className="h-3 w-3" />
                      Check In
                    </button>
                  )}

                  {canSolve && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          onStartMapping({
                            label: guest.full_name,
                            guestId: guest.guest_id,
                            seatWeightNeeded: guest.seat_weight,
                            requiresWheelchair: guest.is_wheelchair,
                            sourceTableId: selectedTable.properties.table_id,
                          })
                        }
                        className="tactile-btn inline-flex items-center gap-1 rounded-lg border border-[#6ee7b7] bg-[#ecfdf5] px-2.5 py-1 text-[11px] font-semibold text-[#065f46] hover:bg-[#d1fae5] disabled:opacity-50"
                      >
                        <LocateFixed className="h-3 w-3" />
                        Map on Hall
                      </button>

                      {isPinnedHere && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void onClearPin({ guest_id: guest.guest_id })}
                          className="tactile-btn inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[#f8f5ee] px-2 py-1 text-[11px] font-semibold text-[#0d2824] hover:bg-[#ece6da] disabled:opacity-50"
                        >
                          <LockOpen className="h-3 w-3" />
                          Unlock
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
