"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Radio,
  ShieldAlert,
  Zap,
} from "lucide-react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import {
  LiveMetricFloorplan,
  type LiveLens,
} from "@/components/resolver/LiveMetricFloorplan";
import { LiveWalkInPanel } from "@/components/resolver/LiveOpsPanels";
import { useResolver } from "@/context/ResolverProvider";

export function LiveSimulatorView() {
  const {
    activeEvent,
    floorplan,
    seatingPlan,
    roster,
    lastWalkIn,
    infeasibility,
    clearError,
    wsConnected,
    isBusy,
    busyMessage,
    currentRole,
    submitHitlApprove,
    pinAndSolve,
    runSolve,
  } = useResolver();

  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [lens, setLens] = useState<LiveLens>("CONSTRAINTS");
  const [editMode, setEditMode] = useState(false);

  const checkedInSet = useMemo(
    () => new Set(roster?.checked_in_guest_ids ?? []),
    [roster?.checked_in_guest_ids]
  );

  // Trigger an authentic 422 CP-SAT IIS conflict diagnostic by pinning two DO_NOT_SIT_WITH guests to the same table
  const triggerConflictDemo = async () => {
    const avoid = roster?.constraints.find(
      (c) => c.constraint_type === "DO_NOT_SIT_WITH"
    );
    const tbl = seatingPlan?.tables[0];
    if (!avoid || !tbl) return;
    await pinAndSolve({
      guest_id: avoid.guest_a_id,
      target_table_id: tbl.table_id,
    });
    await pinAndSolve({
      guest_id: avoid.guest_b_id,
      target_table_id: tbl.table_id,
    });
  };

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold tracking-[-0.02em] text-[#0d2824] flex items-center gap-2">
            <Zap className="h-5 w-5 text-[#c27d18]" />
            Wedding-Day Live Walk-In &amp; WebSocket Studio
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
            Seat unannounced walk-in guests in &lt;2s with zero displacement, or test 422 CP-SAT IIS conflict recovery.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
              wsConnected
                ? "border-[#a7e2c8] bg-[#ecfdf5] text-[#047857]"
                : "border-[var(--border-subtle)] bg-white text-[var(--ink-secondary)]"
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            {wsConnected ? "WebSocket Subscribed" : "WS Disconnected"}
          </span>

          {(currentRole === "PLANNER" || currentRole === "HOST") &&
            (roster?.constraints.some((c) => c.constraint_type === "DO_NOT_SIT_WITH") ??
              false) && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void triggerConflictDemo()}
                className="tactile-btn inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Test 422 Feud Conflict Diagnostic
              </button>
            )}
        </div>
      </div>

      {infeasibility && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-950 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="font-bold text-rose-800 flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4" />
              422 Unsatisfiable Rules: {infeasibility.reason}
            </div>
            <p>{infeasibility.detail}</p>
            {infeasibility.suggested_tables_to_clear.length > 0 && (
              <p className="font-semibold">
                Suggested tables to clear:{" "}
                {infeasibility.suggested_tables_to_clear.join(", ")}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              clearError();
              void runSolve({ mode: "FULL" });
            }}
            className="tactile-btn rounded-lg bg-rose-700 px-3 py-1.5 font-semibold text-white"
          >
            Dismiss &amp; Re-Solve
          </button>
        </div>
      )}

      {lastWalkIn && (
        <div className="grid grid-cols-3 gap-3 rounded-xl border border-[#a7e2c8] bg-white p-3.5 text-center">
          <div>
            <div className="text-[11px] text-[var(--ink-secondary)]">Seated At</div>
            <div className="font-mono text-base font-bold text-[#047857]">
              {lastWalkIn.assigned_table_code} · #{lastWalkIn.seat_index}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--ink-secondary)]">Solver Latency</div>
            <div className="font-mono text-base font-bold text-[#0d2824]">
              <AnimatedNumber value={lastWalkIn.solver_time_ms} suffix=" ms" />
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--ink-secondary)]">Guests Displaced</div>
            <div className="font-mono text-base font-bold text-[#047857]">
              <AnimatedNumber value={lastWalkIn.displaced_guests} />
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-white overflow-hidden">
          <div className="border-b border-[var(--border-subtle)] bg-[#f8f5ee] px-4 py-2.5 text-xs font-bold text-[#0d2824]">
            {activeEvent?.name ?? "Active Event"} · Live Walk-In Injector
          </div>
          <LiveWalkInPanel
            onAssignedTable={(tid) => {
              setSelectedTableId(tid);
              setLens("CONSTRAINTS");
            }}
          />
        </div>

        <div className="xl:col-span-7">
          <LiveMetricFloorplan
            floorplan={floorplan}
            seatingPlan={seatingPlan}
            constraints={roster?.constraints ?? []}
            checkedInGuestIds={checkedInSet}
            selectedTableId={selectedTableId}
            onSelectTable={setSelectedTableId}
            lens={lens}
            onLensChange={setLens}
            editMode={editMode}
            onEditModeChange={setEditMode}
            onSaveHitlApprove={submitHitlApprove}
            mappingRequest={null}
            onCommitMappingTarget={() => {}}
            onCancelMapping={() => {}}
            isBusy={isBusy}
            busyMessage={busyMessage}
            lastWalkInGuestId={lastWalkIn?.guest_id ?? null}
            canEditFloorplan={false}
          />
        </div>
      </div>
    </div>
  );
}
