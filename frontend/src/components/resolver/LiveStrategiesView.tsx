"use client";

import React, { useMemo, useState } from "react";
import {
  Accessibility,
  CheckCircle2,
  Cpu,
  EyeOff,
  Play,
  ScanLine,
  SlidersHorizontal,
  Workflow,
} from "lucide-react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import {
  LiveMetricFloorplan,
  type LiveLens,
} from "@/components/resolver/LiveMetricFloorplan";
import { extractFloorplanParts } from "@/components/resolver/floorplanGeometry";
import { useResolver } from "@/context/ResolverProvider";
import type { SolveMode } from "@/lib/resolverTypes";

export function LiveStrategiesView() {
  const {
    activeEvent,
    floorplan,
    seatingPlan,
    roster,
    currentRole,
    isBusy,
    busyMessage,
    runSolve,
    submitHitlApprove,
  } = useResolver();

  const [solveMode, setSolveMode] = useState<SolveMode>("FULL");
  const [bufferSeats, setBufferSeats] = useState<number>(0);
  const [lens, setLens] = useState<LiveLens>("SPATIAL");
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [editMode, setEditMode] = useState(false);

  const canSolve = currentRole === "PLANNER" || currentRole === "HOST";
  const parts = useMemo(() => extractFloorplanParts(floorplan), [floorplan]);
  const checkedInSet = useMemo(
    () => new Set(roster?.checked_in_guest_ids ?? []),
    [roster?.checked_in_guest_ids]
  );

  const kpi = seatingPlan?.explainability;

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1440px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold tracking-[-0.02em] text-[#0d2824]">
            Spatial Pipeline A → B → C &amp; Explainability Audit
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
            Live backend telemetry from {activeEvent?.name ?? "FastAPI"}: Perception + Spatial Graph + OR-Tools CP-SAT.
          </p>
        </div>
      </div>

      {/* 3-Stage Pipeline Telemetry Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0d2824]">
              <ScanLine className="h-4 w-4 text-[#c27d18]" />
              Pipeline A · Vision &amp; Polygons
            </span>
            <span className="rounded-full bg-[#fef5e2] border border-[#efd29a] px-2 py-0.5 text-[10.5px] font-semibold text-[#8a5105]">
              {activeEvent?.floorplan_status ?? "PENDING"}
            </span>
          </div>
          <p className="text-xs text-[var(--ink-secondary)]">
            {parts.tables.length} tables &amp; {parts.zones.length} venue zones vectorized in metric SRID=0 coordinates.
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0d2824]">
              <Workflow className="h-4 w-4 text-[#047857]" />
              Pipeline B · Spatial Clearance
            </span>
            <span className="rounded-full bg-[#e8f7f0] border border-[#a7e2c8] px-2 py-0.5 text-[10.5px] font-semibold text-[#047857]">
              -0.60m Erosion
            </span>
          </div>
          <p className="text-xs text-[var(--ink-secondary)]">
            {parts.tables.filter((t) => t.properties.wheelchair_accessible).length}/
            {parts.tables.length} wheelchair clear ·{" "}
            {floorplan?.bottleneck_warnings.length ?? 0} corridor bottleneck alerts.
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0d2824]">
              <Cpu className="h-4 w-4 text-[#294c7a]" />
              Pipeline C · OR-Tools CP-SAT
            </span>
            <span className="rounded-full bg-[#eef4fb] border border-[#c4d6ec] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#294c7a]">
              {seatingPlan?.solver_time_ms != null
                ? `${seatingPlan.solver_time_ms} ms`
                : "Not Solved"}
            </span>
          </div>
          <p className="text-xs text-[var(--ink-secondary)]">
            Plan v{seatingPlan?.version ?? 0} ({seatingPlan?.status ?? "—"}) ·{" "}
            {kpi?.conflict_violations ?? 0} hard conflicts · Seed=42 deterministic.
          </p>
        </div>
      </div>

      {/* Solver Controls + Spatial Table Matrix + Floorplan */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-5 space-y-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0d2824]">
              <SlidersHorizontal className="h-4 w-4 text-[#c27d18]" />
              <span>CP-SAT Solver Controls</span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Solve Mode</label>
                <select
                  value={solveMode}
                  onChange={(e) => setSolveMode(e.target.value as SolveMode)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#fbf9f4] px-2.5 py-1.5"
                >
                  <option value="FULL">FULL Re-Optimize</option>
                  <option value="INCREMENTAL_DELTA">
                    INCREMENTAL_DELTA (Keep Checked-In)
                  </option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Reserve Walk-In Buffer / Table ({bufferSeats})
                </label>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={1}
                  value={bufferSeats}
                  onChange={(e) => setBufferSeats(Number(e.target.value))}
                  className="w-full accent-[#0d2824] mt-2"
                />
              </div>
            </div>

            {canSolve && (
              <button
                type="button"
                disabled={isBusy || !activeEvent}
                onClick={() =>
                  void runSolve({
                    mode: solveMode,
                    buffer_seats_per_table: bufferSeats,
                  })
                }
                className="tactile-btn w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0d2824] px-4 py-2 text-xs font-semibold text-[#e3b65b] disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                Run POST /v1/events/&#123;id&#125;/solve
              </button>
            )}
          </div>

          {kpi && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-4 grid grid-cols-2 gap-3 text-xs">
              {[
                { label: "Families Together", val: kpi.families_kept_together_pct },
                { label: "Wheelchair Compliance", val: kpi.wheelchair_compliance_pct },
                { label: "VIP Stage Clear View", val: kpi.vip_unobstructed_stage_pct },
                { label: "Elders Quiet Zone", val: kpi.elderly_away_from_speaker_pct },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[#fbf9f4] p-2.5"
                >
                  <div className="text-[11px] text-[var(--ink-secondary)]">
                    {m.label}
                  </div>
                  <div className="font-mono text-lg font-bold text-[#0d2824]">
                    <AnimatedNumber value={m.val} suffix="%" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Per-Table Metric Matrix */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-white overflow-hidden">
            <div className="px-4 py-2.5 bg-[#f8f5ee] border-b border-[var(--border-subtle)] text-xs font-bold text-[#0d2824]">
              Per-Table Metric Audit (Pipeline B)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="border-b border-[var(--border-subtle)] text-[var(--ink-secondary)]">
                  <tr>
                    <th className="px-3 py-2">Table</th>
                    <th className="px-3 py-2">Stage</th>
                    <th className="px-3 py-2">Speaker</th>
                    <th className="px-3 py-2">WC</th>
                    <th className="px-3 py-2">Stage LOS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {parts.tables.map((t) => (
                    <tr
                      key={t.properties.table_id}
                      onClick={() => setSelectedTableId(t.properties.table_id)}
                      className="cursor-pointer hover:bg-[#fbf9f4]"
                    >
                      <td className="px-3 py-2 font-bold text-[#0d2824]">
                        {t.properties.table_code}
                      </td>
                      <td className="px-3 py-2 font-mono">
                        {t.properties.dist_stage_m?.toFixed(1) ?? "—"}m
                      </td>
                      <td className="px-3 py-2 font-mono">
                        {t.properties.dist_speaker_m?.toFixed(1) ?? "—"}m
                      </td>
                      <td className="px-3 py-2">
                        {t.properties.wheelchair_accessible ? (
                          <Accessibility className="h-3.5 w-3.5 text-[#047857]" />
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {t.properties.pillar_blocked_stage ? (
                          <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                            <EyeOff className="h-3 w-3" /> Blocked
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#047857]">
                            <CheckCircle2 className="h-3 w-3" /> Clear
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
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
            canEditFloorplan={false}
          />
        </div>
      </div>
    </div>
  );
}
