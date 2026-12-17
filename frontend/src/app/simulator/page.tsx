"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Flame,
  Loader2,
  Play,
  Plus,
  ShieldAlert,
  Users,
  Zap,
} from "lucide-react";
import { BanquetFloorplan } from "@/components/BanquetFloorplan";
import { useShaadi } from "@/context/ShaadiProvider";
import { CHAOS_PRESETS } from "@/lib/chaosPresets";
import type { RsvpPatchRequest } from "@/lib/contracts";
import { computeDisruptionComparison } from "@/lib/seatingUtils";
import { GROUP_STYLES } from "@/lib/theme";

type BuilderTab = "ADD_PARTY" | "UPDATE_PARTY" | "ADD_FEUD";

export default function SimulatorPage() {
  const {
    event,
    activeJob,
    activePlan,
    baselineAssignments,
    isPolling,
    runSolve,
    runRsvpPatch,
  } = useShaadi();

  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [highlightedMovePartyId, setHighlightedMovePartyId] = useState<
    string | null
  >(null);
  const [builderTab, setBuilderTab] = useState<BuilderTab>("ADD_PARTY");

  // Custom Add Party state
  const [newName, setNewName] = useState("Mahesh Mama's Late Family");
  const [newSize, setNewSize] = useState(4);
  const [newElders, setNewElders] = useState(1);
  const [newWheelchairs, setNewWheelchairs] = useState(0);
  const [newGroup, setNewGroup] = useState("BRIDE_EXTENDED");
  const [newVip, setNewVip] = useState(false);

  // Custom Update Party state
  const [patchPartyId, setPatchPartyId] = useState("P012");
  const [patchSize, setPatchSize] = useState(4);
  const [patchWheelchairs, setPatchWheelchairs] = useState(1);

  // Custom Feud state
  const [feudA, setFeudA] = useState("P004");
  const [feudB, setFeudB] = useState("P018");

  const addedIdSet = useMemo(() => {
    if (!event) return new Set<string>();
    return new Set(
      event.parties
        .filter((p) => {
          const num = Number(p.partyId.replace(/^P/, ""));
          return !Number.isNaN(num) && num > 105;
        })
        .map((p) => p.partyId)
    );
  }, [event]);

  const disruptionComparison = useMemo(() => {
    if (
      !event ||
      !activeJob ||
      activeJob.mode !== "LATE_RSVP" ||
      !baselineAssignments
    ) {
      return null;
    }
    const patchPlan = activeJob.candidates[activeJob.selectedStrategy];
    const fullBalanced = activeJob.candidates.BALANCED;
    if (!patchPlan || !fullBalanced) return null;

    return computeDisruptionComparison(
      patchPlan.assignments,
      fullBalanced.assignments,
      baselineAssignments,
      event.parties,
      addedIdSet
    );
  }, [event, activeJob, baselineAssignments, addedIdSet]);

  if (!event) return null;

  const handlePreset = async (presetId: string) => {
    if (!activeJob) return;
    const preset = CHAOS_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const payload = preset.buildPayload(event, activeJob);
    setHighlightedMovePartyId(null);
    await runRsvpPatch(payload);
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeJob) return;

    let payload: RsvpPatchRequest = { baseJobId: activeJob.jobId };

    if (builderTab === "ADD_PARTY") {
      const maxNum = event.parties.reduce((max, p) => {
        const m = /^P(\d+)$/.exec(p.partyId);
        return m ? Math.max(max, Number(m[1])) : max;
      }, 105);
      payload = {
        baseJobId: activeJob.jobId,
        addedParties: [
          {
            partyId: `P${maxNum + 1}`,
            name: newName.trim() || "Late Guest Party",
            size: Math.max(1, Math.min(10, newSize)),
            elders: Math.max(0, Math.min(newSize, newElders)),
            wheelchairs: Math.max(0, Math.min(2, newWheelchairs)),
            group: newGroup,
            vip: newVip,
            mustAvoid: [],
            pinnedTableId: null,
          },
        ],
      };
    } else if (builderTab === "UPDATE_PARTY") {
      payload = {
        baseJobId: activeJob.jobId,
        updatedParties: [
          {
            partyId: patchPartyId,
            size: Math.max(1, Math.min(10, patchSize)),
            wheelchairs: Math.max(0, Math.min(2, patchWheelchairs)),
          },
        ],
      };
    } else {
      if (feudA === feudB) return;
      payload = {
        baseJobId: activeJob.jobId,
        newConflicts: [[feudA, feudB]],
      };
    }

    setHighlightedMovePartyId(null);
    await runRsvpPatch(payload);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-stone-900">
            Late-RSVP Chaos Simulator
          </h1>
          <p className="text-xs sm:text-sm text-stone-600">
            Inject last-minute guests, sudden wheelchair needs, or newly discovered
            family feuds and watch AWS Step Functions repair seating with minimal
            hall disruption.
          </p>
        </div>
        <Link
          href={selectedTableId ? `/?table=${selectedTableId}` : "/"}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
        >
          <span>Open Full Inspector</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {!activeJob ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 text-center space-y-3">
          <AlertCircle className="h-6 w-6 text-amber-700 mx-auto" />
          <p className="text-sm font-semibold text-amber-950">
            A baseline SUCCEEDED seating job is required before simulating a late
            RSVP patch.
          </p>
          <button
            type="button"
            disabled={isPolling}
            onClick={() => void runSolve()}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            Run Initial Solve First
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Live Floorplan locked on Move-Diff Overlay */}
          <div className="lg:col-span-7 space-y-4">
            <BanquetFloorplan
              event={event}
              assignments={activePlan?.assignments ?? {}}
              lens="FEUDS_MOVES"
              showLensToolbar={false}
              selectedTableId={selectedTableId}
              onSelectTable={setSelectedTableId}
              changeDiff={activeJob.changeDiff}
              highlightedMovePartyId={highlightedMovePartyId}
            />
          </div>

          {/* Right: Disaster Presets + Custom Form + Diff Log */}
          <div className="lg:col-span-5 space-y-4">
            {/* 1-Click Disaster Presets */}
            <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-3">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-amber-600" />
                <h2 className="text-sm font-bold text-stone-900">
                  1-Click Hackathon Chaos Presets
                </h2>
              </div>

              <div className="space-y-2">
                {CHAOS_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isPolling}
                    onClick={() => void handlePreset(preset.id)}
                    className="w-full text-left rounded-xl border border-stone-200 bg-stone-50/70 p-3 hover:border-amber-400 hover:bg-amber-50/60 transition-colors disabled:opacity-50"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold text-stone-900">
                        {preset.title}
                      </span>
                      <span className="shrink-0 rounded-full bg-stone-900 px-2 py-0.5 text-[10px] font-semibold text-white">
                        {preset.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-600 leading-relaxed">
                      {preset.subtitle}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Patch Builder */}
            <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-stone-900">
                  Custom Chaos Builder
                </h2>
                <div className="flex items-center gap-1 rounded-lg bg-stone-100 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setBuilderTab("ADD_PARTY")}
                    className={`rounded-md px-2 py-1 font-medium ${
                      builderTab === "ADD_PARTY"
                        ? "bg-white text-stone-900 shadow-sm"
                        : "text-stone-600"
                    }`}
                  >
                    + Add Party
                  </button>
                  <button
                    type="button"
                    onClick={() => setBuilderTab("UPDATE_PARTY")}
                    className={`rounded-md px-2 py-1 font-medium ${
                      builderTab === "UPDATE_PARTY"
                        ? "bg-white text-stone-900 shadow-sm"
                        : "text-stone-600"
                    }`}
                  >
                    Patch Party
                  </button>
                  <button
                    type="button"
                    onClick={() => setBuilderTab("ADD_FEUD")}
                    className={`rounded-md px-2 py-1 font-medium ${
                      builderTab === "ADD_FEUD"
                        ? "bg-white text-stone-900 shadow-sm"
                        : "text-stone-600"
                    }`}
                  >
                    New Feud
                  </button>
                </div>
              </div>

              <form onSubmit={handleCustomSubmit} className="space-y-3 text-xs">
                {builderTab === "ADD_PARTY" && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="col-span-2">
                      <label className="block text-[11px] font-medium text-stone-600 mb-1">
                        Party Name
                      </label>
                      <input
                        type="text"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-stone-600 mb-1">
                        Guests (Size)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={newSize}
                        onChange={(e) => setNewSize(Number(e.target.value))}
                        className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-stone-600 mb-1">
                        Elders
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={newSize}
                        value={newElders}
                        onChange={(e) => setNewElders(Number(e.target.value))}
                        className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-stone-600 mb-1">
                        Wheelchairs (+1 buffer)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={2}
                        value={newWheelchairs}
                        onChange={(e) => setNewWheelchairs(Number(e.target.value))}
                        className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-stone-600 mb-1">
                        Social Group
                      </label>
                      <select
                        value={newGroup}
                        onChange={(e) => setNewGroup(e.target.value)}
                        className="w-full rounded-lg border border-stone-200 px-2 py-1.5 text-xs bg-white"
                      >
                        {Object.entries(GROUP_STYLES).map(([key, val]) => (
                          <option key={key} value={key}>
                            {val.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <label className="col-span-2 inline-flex items-center gap-2 text-xs text-stone-700 pt-0.5">
                      <input
                        type="checkbox"
                        checked={newVip}
                        onChange={(e) => setNewVip(e.target.checked)}
                        className="rounded border-stone-300"
                      />
                      VIP priority (near Mandap &amp; Stage)
                    </label>
                  </div>
                )}

                {builderTab === "UPDATE_PARTY" && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="col-span-2">
                      <label className="block text-[11px] font-medium text-stone-600 mb-1">
                        Existing Party
                      </label>
                      <select
                        value={patchPartyId}
                        onChange={(e) => {
                          const pid = e.target.value;
                          setPatchPartyId(pid);
                          const p = event.parties.find((item) => item.partyId === pid);
                          if (p) {
                            setPatchSize(p.size);
                            setPatchWheelchairs(p.wheelchairs);
                          }
                        }}
                        className="w-full rounded-lg border border-stone-200 px-2 py-1.5 text-xs bg-white"
                      >
                        {event.parties.map((p) => (
                          <option key={p.partyId} value={p.partyId}>
                            {p.partyId} · {p.name} ({p.size}g, {p.wheelchairs}w)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-stone-600 mb-1">
                        New Guest Count
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={patchSize}
                        onChange={(e) => setPatchSize(Number(e.target.value))}
                        className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-stone-600 mb-1">
                        Wheelchairs
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={2}
                        value={patchWheelchairs}
                        onChange={(e) =>
                          setPatchWheelchairs(Number(e.target.value))
                        }
                        className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                )}

                {builderTab === "ADD_FEUD" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-stone-600 mb-1">
                        Party A
                      </label>
                      <select
                        value={feudA}
                        onChange={(e) => setFeudA(e.target.value)}
                        className="w-full rounded-lg border border-stone-200 px-2 py-1.5 text-xs bg-white"
                      >
                        {event.parties.map((p) => (
                          <option key={p.partyId} value={p.partyId}>
                            {p.partyId} · {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-stone-600 mb-1">
                        Must Avoid Party B
                      </label>
                      <select
                        value={feudB}
                        onChange={(e) => setFeudB(e.target.value)}
                        className="w-full rounded-lg border border-stone-200 px-2 py-1.5 text-xs bg-white"
                      >
                        {event.parties.map((p) => (
                          <option key={p.partyId} value={p.partyId}>
                            {p.partyId} · {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isPolling}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  {isPolling ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Trigger Step Functions RSVP Patch
                </button>
              </form>
            </div>

            {/* Patch Result & Disruption Diff */}
            {activeJob.changeDiff && (
              <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-stone-900">
                    Change Diff &amp; Escalation Audit
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      activeJob.changeDiff.escalationTriggered
                        ? "bg-amber-100 text-amber-900"
                        : "bg-emerald-100 text-emerald-900"
                    }`}
                  >
                    {activeJob.changeDiff.escalationTriggered
                      ? "Escalated: FULL_MIN_DISRUPTION"
                      : "Resolved: FAST_LOCAL_PATCH"}
                  </span>
                </div>

                {/* Metrics row */}
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-stone-50 p-2 border border-stone-200/70">
                    <div className="text-[10px] text-stone-500">New Seated</div>
                    <div className="font-mono font-bold text-emerald-700">
                      +{activeJob.changeDiff.newGuestsSeated}
                    </div>
                  </div>
                  <div className="rounded-xl bg-stone-50 p-2 border border-stone-200/70">
                    <div className="text-[10px] text-stone-500">Parties Moved</div>
                    <div className="font-mono font-bold text-stone-900">
                      {activeJob.changeDiff.existingPartiesMoved}
                    </div>
                  </div>
                  <div className="rounded-xl bg-stone-50 p-2 border border-stone-200/70">
                    <div className="text-[10px] text-stone-500">Guests Moved</div>
                    <div className="font-mono font-bold text-stone-900">
                      {activeJob.changeDiff.existingGuestsMoved}
                    </div>
                  </div>
                </div>

                {/* Minimal Disruption vs Full Re-solve Proof */}
                {disruptionComparison && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs text-emerald-950 flex items-start gap-2">
                    <Flame className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                    <p>
                      <strong>Minimal Disruption Proof:</strong> Smart patch moved{" "}
                      <strong>{disruptionComparison.patchPartiesMoved}</strong>{" "}
                      existing part
                      {disruptionComparison.patchPartiesMoved === 1 ? "y" : "ies"}{" "}
                      ({disruptionComparison.patchGuestsMoved} guests), saving{" "}
                      <strong>{disruptionComparison.partiesSaved}</strong>{" "}
                      parties ({disruptionComparison.guestsSaved} guests) vs. a
                      full <code>BALANCED</code> re-solve (
                      {disruptionComparison.fullResolvePartiesMoved} moves).
                    </p>
                  </div>
                )}

                {/* Moves List */}
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {activeJob.changeDiff.moves.length === 0 ? (
                    <p className="text-xs text-stone-500">
                      Zero existing parties displaced!
                    </p>
                  ) : (
                    activeJob.changeDiff.moves.map((move) => {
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
                          className={`w-full text-left rounded-xl border px-3 py-2 text-xs transition-colors ${
                            active
                              ? "border-amber-400 bg-amber-50"
                              : "border-stone-200 bg-stone-50/60 hover:bg-stone-100"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 font-semibold text-stone-900">
                            <span className="truncate">
                              {move.partyName}{" "}
                              <span className="font-mono text-[10px] text-stone-500">
                                ({move.size}g)
                              </span>
                            </span>
                            <span className="font-mono text-[11px] shrink-0 text-emerald-700">
                              {move.fromTableId} → {move.toTableId}
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-600 mt-0.5">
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
