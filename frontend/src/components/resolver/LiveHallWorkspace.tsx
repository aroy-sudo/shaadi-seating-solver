"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Camera,
  CheckCircle2,
  FileDown,
  Play,
  Plus,
  Shield,
  Sparkles,
  UserPlus,
  Zap,
} from "lucide-react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { LiveWalkInPanel } from "@/components/resolver/LiveOpsPanels";
import { GroupChatPdfSheet } from "@/components/resolver/GroupChatPdfSheet";
import {
  LiveMetricFloorplan,
  type LiveLens,
  type LiveMappingRequest,
} from "@/components/resolver/LiveMetricFloorplan";
import { LiveTableInspector } from "@/components/resolver/LiveTableInspector";
import { VenueScannerModal } from "@/components/resolver/VenueScannerModal";
import { useResolver } from "@/context/ResolverProvider";
import type { UserRole } from "@/lib/resolverTypes";

const ROLES: { id: UserRole; label: string }[] = [
  { id: "PLANNER", label: "Planner" },
  { id: "HOST", label: "Host" },
  { id: "CHECKIN_STAFF", label: "Door Staff" },
];

export function LiveHallWorkspace() {
  const {
    isBusy,
    busyMessage,
    wsConnected,
    currentRole,
    switchRole,
    events,
    activeEvent,
    floorplan,
    seatingPlan,
    roster,
    lastScanPreview,
    lastWalkIn,
    infeasibility,
    clearError,
    selectEvent,
    createNewEvent,
    seedNewDemoEvent,
    submitHitlApprove,
    runSolve,
    pinAndSolve,
    performCheckIn,
  } = useResolver();

  const [lens, setLens] = useState<LiveLens>("CHAIRS");
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<"INSPECTOR" | "WALKIN">("INSPECTOR");
  const [editMode, setEditMode] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [mappingRequest, setMappingRequest] =
    useState<LiveMappingRequest | null>(null);
  const [newEventOpen, setNewEventOpen] = useState(false);
  const [newEventName, setNewEventName] = useState("");
  const [newEventType, setNewEventType] = useState("RECEPTION");

  const canSolve = currentRole === "PLANNER" || currentRole === "HOST";

  useEffect(() => {
    setSelectedTableId(null);
    setMappingRequest(null);
    setEditMode(false);
  }, [activeEvent?.event_id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (mappingRequest) setMappingRequest(null);
        else if (scannerOpen) setScannerOpen(false);
        else if (editMode) setEditMode(false);
        else if (selectedTableId) setSelectedTableId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mappingRequest, scannerOpen, editMode, selectedTableId]);

  const checkedInSet = useMemo(
    () => new Set(roster?.checked_in_guest_ids ?? []),
    [roster?.checked_in_guest_ids]
  );

  const kpi = seatingPlan?.explainability;
  const bottlenecks = floorplan?.bottleneck_warnings.length ?? 0;

  const handleCommitMappingTarget = async (targetTableId: string) => {
    if (!mappingRequest) return;
    const req = mappingRequest;
    setMappingRequest(null);
    const updated = await pinAndSolve({
      party_id: req.partyId,
      guest_id: req.guestId,
      target_table_id: targetTableId,
    });
    if (updated) {
      setSelectedTableId(targetTableId);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEventName.trim()) return;
    const created = await createNewEvent({
      name: newEventName.trim(),
      event_type: newEventType,
      event_date: new Date(Date.now() + 7 * 86400 * 1000).toISOString(),
    });
    if (created) {
      setNewEventOpen(false);
      setNewEventName("");
      setScannerOpen(true);
    }
  };

  return (
    <div className="flex flex-col">
      {/* Compact Live Event, RBAC Role & AI Actions Toolbar */}
      <div className="no-print border-b border-[var(--border-subtle)] bg-white px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {events.length > 0 && (
            <select
              aria-label="Active wedding event"
              value={activeEvent?.event_id ?? ""}
              disabled={isBusy}
              onChange={(e) => void selectEvent(e.target.value)}
              className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[#f8f5ee] px-2.5 py-1 text-xs font-semibold text-[#0d2824] max-w-[230px] truncate"
            >
              {events.map((ev) => (
                <option key={ev.event_id} value={ev.event_id}>
                  {ev.name} ({ev.floorplan_status})
                </option>
              ))}
            </select>
          )}

          {canSolve && (
            <button
              type="button"
              onClick={() => setNewEventOpen((v) => !v)}
              className="tactile-btn inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[#f8f5ee] px-2.5 py-1 text-xs font-semibold text-[#0d2824] hover:bg-[#ece6da]"
            >
              <Plus className="h-3.5 w-3.5 text-[#c27d18]" />
              <span>New Event</span>
            </button>
          )}

          {/* Live RBAC Switcher */}
          <div
            role="group"
            aria-label="Switch user RBAC role"
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[#fbf9f4] px-1.5 py-0.5 text-[11px]"
          >
            <Shield className="h-3 w-3 text-[#8a5105] ml-1 shrink-0" />
            {ROLES.map((r) => (
              <button
                key={r.id}
                type="button"
                disabled={isBusy}
                onClick={() => void switchRole(r.id)}
                className={`rounded-md px-2 py-0.5 font-semibold transition-colors ${
                  currentRole === r.id
                    ? "bg-[#0d2824] text-[#e3b65b]"
                    : "text-[var(--ink-secondary)] hover:text-[#0d2824]"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Right Primary Actions: Scan Hall Photo + Solve CP-SAT + Walk-In */}
        <div className="flex flex-wrap items-center gap-1.5">
          {canSolve && (
            <button
              type="button"
              disabled={isBusy || !activeEvent}
              onClick={() => setScannerOpen(true)}
              className="tactile-btn inline-flex items-center gap-1.5 rounded-lg border border-[#efd29a] bg-[#fef5e2] px-3 py-1.5 text-xs font-semibold text-[#704004] hover:bg-[#fbe8be] disabled:opacity-50"
            >
              <Camera className="h-3.5 w-3.5 text-[#c27d18]" />
              <span>Scan Venue Photo</span>
            </button>
          )}

          {canSolve && (
            <button
              type="button"
              disabled={isBusy || !activeEvent}
              onClick={() => void runSolve({ mode: "FULL" })}
              className="tactile-btn inline-flex items-center gap-1.5 rounded-lg bg-[#0d2824] px-3 py-1.5 text-xs font-semibold text-[#f6f3ec] hover:bg-[#153933] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 text-[#e3b65b]" />
              <span>Solve CP-SAT</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setRightTab("WALKIN")}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-lg border border-[#a7e2c8] bg-[#ecfdf5] px-3 py-1.5 text-xs font-semibold text-[#047857] hover:bg-[#d1fae5]"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>&lt;2s Walk-In</span>
          </button>

          <button
            type="button"
            disabled={!seatingPlan}
            onClick={() => window.print()}
            title="Save revised seating plan as PDF to share in wedding group chat"
            className="tactile-btn inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-1.5 text-xs font-semibold text-[#0d2824] hover:bg-[#fef5e2] disabled:opacity-45"
          >
            <FileDown className="h-3.5 w-3.5 text-[#c27d18]" />
            <span className="hidden sm:inline">Export PDF</span>
          </button>
        </div>
      </div>

      {/* Inline New Event Creation Strip */}
      {newEventOpen && (
        <form
          onSubmit={handleCreateEvent}
          className="border-b border-[#efd29a] bg-[#fef5e2] px-4 sm:px-5 py-2.5 flex flex-wrap items-center gap-2 text-xs"
        >
          <Sparkles className="h-4 w-4 text-[#c27d18]" />
          <input
            type="text"
            required
            placeholder="Event Name (e.g. Ananya & Kabir Sangeet)"
            value={newEventName}
            onChange={(e) => setNewEventName(e.target.value)}
            className="rounded-lg border border-[#efd29a] bg-white px-2.5 py-1.5 text-xs min-w-[240px]"
          />
          <select
            value={newEventType}
            onChange={(e) => setNewEventType(e.target.value)}
            className="rounded-lg border border-[#efd29a] bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="RECEPTION">Reception</option>
            <option value="SANGEET">Sangeet</option>
            <option value="HALDI">Haldi</option>
            <option value="WEDDING">Wedding</option>
          </select>
          <button
            type="submit"
            disabled={isBusy}
            className="tactile-btn rounded-lg bg-[#0d2824] px-3 py-1.5 font-semibold text-[#e3b65b]"
          >
            Create &amp; Scan Hall Photo →
          </button>
          <button
            type="button"
            onClick={() => setNewEventOpen(false)}
            className="rounded-lg px-2 py-1 text-[#704004] hover:underline"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Slim Explainability & Spatial Telemetry Strip */}
      <div className="no-print border-b border-[var(--border-subtle)] bg-[#fbf9f4] px-4 sm:px-5 py-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs tabular-nums">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#0d2824]">
          <span
            className={`h-2 w-2 rounded-full ${
              (kpi?.conflict_violations ?? 0) === 0 ? "bg-[#047857]" : "bg-[#b91c1c]"
            }`}
          />
          {kpi ? `${kpi.conflict_violations} Conflict Violations` : "Awaiting Solve"}
        </span>

        {kpi && (
          <>
            <span className="text-[var(--ink-secondary)]">
              Families Together:{" "}
              <strong className="font-mono text-[#0d2824]">
                <AnimatedNumber value={kpi.families_kept_together_pct} suffix="%" />
              </strong>
            </span>
            <span className="text-[var(--ink-secondary)]">
              Wheelchairs:{" "}
              <strong className="font-mono text-[#047857]">
                <AnimatedNumber value={kpi.wheelchair_compliance_pct} suffix="%" />
              </strong>
            </span>
            <span className="text-[var(--ink-secondary)]">
              VIP Stage View:{" "}
              <strong className="font-mono text-[#c27d18]">
                <AnimatedNumber value={kpi.vip_unobstructed_stage_pct} suffix="%" />
              </strong>
            </span>
            <span className="text-[var(--ink-secondary)]">
              Checked In:{" "}
              <strong className="font-mono text-[#0d2824]">
                {checkedInSet.size}/{kpi.total_confirmed_guests}
              </strong>
            </span>
          </>
        )}

        <span className="text-[var(--ink-secondary)] sm:ml-auto flex items-center gap-3">
          {bottlenecks > 0 && (
            <button
              type="button"
              onClick={() => setLens("SPATIAL")}
              className="text-[#b91c1c] font-semibold hover:underline"
            >
              {bottlenecks} Bottleneck{bottlenecks === 1 ? "" : "s"} →
            </button>
          )}
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#047857]">
            <CheckCircle2 className="h-3 w-3" />
            {wsConnected ? "WebSocket Live" : "FastAPI Synced"}
          </span>
        </span>
      </div>

      {/* Main Responsive Split Grid: Metric GeoJSON Floorplan + Single-Scrollbar Docked Inspector */}
      <div className="no-print p-2.5 sm:p-3 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_396px] gap-3 items-start max-w-[1600px] w-full mx-auto">
        <div className="min-w-0">
          <LiveMetricFloorplan
            floorplan={floorplan}
            seatingPlan={seatingPlan}
            constraints={roster?.constraints ?? []}
            checkedInGuestIds={checkedInSet}
            selectedTableId={selectedTableId}
            onSelectTable={(tid) => {
              setSelectedTableId(tid);
              setRightTab("INSPECTOR");
            }}
            lens={lens}
            onLensChange={setLens}
            editMode={editMode}
            onEditModeChange={setEditMode}
            onSaveHitlApprove={submitHitlApprove}
            mappingRequest={mappingRequest}
            onCommitMappingTarget={(tid) => void handleCommitMappingTarget(tid)}
            onCancelMapping={() => setMappingRequest(null)}
            scanPreview={lastScanPreview}
            isBusy={isBusy}
            busyMessage={busyMessage}
            lastWalkInGuestId={lastWalkIn?.guest_id ?? null}
            canEditFloorplan={canSolve}
          />
        </div>

        {/* Docked Right Studio Panel */}
        <div className="xl:sticky xl:top-14 xl:h-[clamp(440px,calc(100dvh-148px),720px)] xl:flex xl:flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-white">
          <div
            role="tablist"
            aria-label="Live Studio Side Panel"
            className="shrink-0 grid grid-cols-2 border-b border-[var(--border-subtle)] bg-[#f8f5ee]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === "INSPECTOR"}
              onClick={() => setRightTab("INSPECTOR")}
              className={`px-3 py-2.5 text-xs sm:text-[13px] font-semibold transition-colors ${
                rightTab === "INSPECTOR"
                  ? "bg-white text-[#0d2824] border-b-2 border-[#0d2824]"
                  : "text-[var(--ink-secondary)] hover:text-[#0d2824]"
              }`}
            >
              Table &amp; Chairs
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === "WALKIN"}
              onClick={() => setRightTab("WALKIN")}
              className={`px-3 py-2.5 text-xs sm:text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                rightTab === "WALKIN"
                  ? "bg-white text-[#0d2824] border-b-2 border-[#c27d18]"
                  : "text-[var(--ink-secondary)] hover:text-[#0d2824]"
              }`}
            >
              <Zap className="h-3.5 w-3.5 text-[#c27d18]" />
              <span>Walk-In &amp; Live</span>
            </button>
          </div>

          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {rightTab === "INSPECTOR" ? (
              <LiveTableInspector
                floorplan={floorplan}
                seatingPlan={seatingPlan}
                roster={roster}
                selectedTableId={selectedTableId}
                onSelectTable={setSelectedTableId}
                onClearTable={() => setSelectedTableId(null)}
                onStartMapping={setMappingRequest}
                onClearPin={async (payload) => {
                  await pinAndSolve({ ...payload, target_table_id: null });
                }}
                onCheckIn={async (guestId) => {
                  await performCheckIn(guestId);
                }}
                onRunSolve={async () => {
                  await runSolve({ mode: "FULL" });
                }}
                onOpenScanner={() => setScannerOpen(true)}
                onSwitchToWalkIn={() => setRightTab("WALKIN")}
                infeasibility={infeasibility}
                onDismissError={clearError}
                canSolve={canSolve}
                isBusy={isBusy}
              />
            ) : (
              <LiveWalkInPanel
                onAssignedTable={(tid) => {
                  setSelectedTableId(tid);
                  setLens("CONSTRAINTS");
                }}
              />
            )}
          </div>
        </div>
      </div>

      {!activeEvent && !isBusy && (
        <div className="px-4 pb-6 flex justify-center">
          <button
            type="button"
            onClick={() => void seedNewDemoEvent()}
            className="tactile-btn rounded-xl bg-[#0d2824] px-4 py-2 text-xs font-semibold text-[#e3b65b]"
          >
            Seed Grand Ballroom Demo Event
          </button>
        </div>
      )}

      <VenueScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onAfterScan={() => {
          setSelectedTableId(null);
        }}
      />

      <GroupChatPdfSheet
        event={activeEvent}
        plan={seatingPlan}
        lastWalkIn={lastWalkIn}
      />
    </div>
  );
}
