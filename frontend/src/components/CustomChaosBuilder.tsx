"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { nextPartyId } from "@/lib/chaosPresets";
import type { RsvpPatchRequest, ShaadiEvent } from "@/lib/contracts";
import { formatPartyCounts } from "@/lib/seatingUtils";
import { GROUP_STYLES } from "@/lib/theme";

type BuilderTab = "ADD_PARTY" | "UPDATE_PARTY" | "ADD_FEUD";

const BUILDER_TABS: { id: BuilderTab; label: string }[] = [
  { id: "ADD_PARTY", label: "+ Add Party" },
  { id: "UPDATE_PARTY", label: "Update Party" },
  { id: "ADD_FEUD", label: "New Feud" },
];

interface CustomChaosBuilderProps {
  event: ShaadiEvent;
  baseJobId: string;
  isPolling: boolean;
  onSubmitPatch: (payload: RsvpPatchRequest) => Promise<void>;
  borderless?: boolean;
}

function clampBoundedInt(
  raw: string,
  min: number,
  max: number,
  fallback: number
): number {
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

interface PartyCountFieldsProps {
  idPrefix: string;
  sizeInput: string;
  eldersInput: string;
  wheelchairsInput: string;
  onSizeInput: (v: string) => void;
  onEldersInput: (v: string) => void;
  onWheelchairsInput: (v: string) => void;
  onSizeBlur: () => void;
  onEldersBlur: () => void;
  onWheelchairsBlur: () => void;
  effectiveSize: number;
  threeColumn?: boolean;
}

function PartyCountFields({
  idPrefix,
  sizeInput,
  eldersInput,
  wheelchairsInput,
  onSizeInput,
  onEldersInput,
  onWheelchairsInput,
  onSizeBlur,
  onEldersBlur,
  onWheelchairsBlur,
  effectiveSize,
  threeColumn = false,
}: PartyCountFieldsProps) {
  return (
    <>
      <div>
        <label
          htmlFor={`${idPrefix}-size`}
          className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1"
        >
          Guests
        </label>
        <input
          id={`${idPrefix}-size`}
          type="number"
          min={1}
          max={10}
          value={sizeInput}
          onChange={(e) => onSizeInput(e.target.value)}
          onBlur={onSizeBlur}
          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#fffdf9] px-2.5 py-1.5 text-base sm:text-xs tabular-nums"
        />
      </div>
      <div>
        <label
          htmlFor={`${idPrefix}-elders`}
          className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1"
        >
          Elders
        </label>
        <input
          id={`${idPrefix}-elders`}
          type="number"
          min={0}
          max={effectiveSize}
          value={eldersInput}
          onChange={(e) => onEldersInput(e.target.value)}
          onBlur={onEldersBlur}
          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#fffdf9] px-2.5 py-1.5 text-base sm:text-xs tabular-nums"
        />
      </div>
      <div>
        <label
          htmlFor={`${idPrefix}-wheelchairs`}
          className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1"
        >
          {threeColumn ? "Wheelchairs" : "Wheelchair Bays (+1 Seat Cost)"}
        </label>
        <input
          id={`${idPrefix}-wheelchairs`}
          type="number"
          min={0}
          max={Math.min(2, effectiveSize)}
          value={wheelchairsInput}
          onChange={(e) => onWheelchairsInput(e.target.value)}
          onBlur={onWheelchairsBlur}
          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#fffdf9] px-2.5 py-1.5 text-base sm:text-xs tabular-nums"
        />
      </div>
    </>
  );
}

export function CustomChaosBuilder({
  event,
  baseJobId,
  isPolling,
  onSubmitPatch,
  borderless = false,
}: CustomChaosBuilderProps) {
  const [builderTab, setBuilderTab] = useState<BuilderTab>("ADD_PARTY");

  const [newName, setNewName] = useState("Mahesh Mama's Late Family");
  const [newSizeStr, setNewSizeStr] = useState("4");
  const [newEldersStr, setNewEldersStr] = useState("1");
  const [newWcStr, setNewWcStr] = useState("0");
  const [newGroup, setNewGroup] = useState("BRIDE_EXTENDED");
  const [newVip, setNewVip] = useState(false);

  const [patchPartyId, setPatchPartyId] = useState(
    () =>
      event.parties.find((p) => p.wheelchairs === 0 && !p.pinnedTableId)
        ?.partyId ??
      event.parties[0]?.partyId ??
      ""
  );
  const [patchSizeStr, setPatchSizeStr] = useState("4");
  const [patchEldersStr, setPatchEldersStr] = useState("0");
  const [patchWcStr, setPatchWcStr] = useState("1");

  const [feudA, setFeudA] = useState(
    () =>
      event.parties.find((p) => !p.pinnedTableId)?.partyId ??
      event.parties[0]?.partyId ??
      ""
  );
  const [feudB, setFeudB] = useState(() => {
    const first =
      event.parties.find((p) => !p.pinnedTableId)?.partyId ??
      event.parties[0]?.partyId ??
      "";
    return (
      event.parties.find(
        (p) => p.partyId !== first && !p.mustAvoid.includes(first)
      )?.partyId ??
      event.parties[1]?.partyId ??
      ""
    );
  });

  useEffect(() => {
    const selected = event.parties.find((p) => p.partyId === patchPartyId);
    if (selected) {
      setPatchSizeStr(String(selected.size));
      setPatchEldersStr(String(selected.elders));
      setPatchWcStr(String(selected.wheelchairs));
    } else if (event.parties[0]) {
      setPatchPartyId(event.parties[0].partyId);
    }
  }, [event.parties, patchPartyId]);

  const effectiveNewSize = clampBoundedInt(newSizeStr, 1, 10, 4);
  const effectiveNewElders = clampBoundedInt(
    newEldersStr,
    0,
    effectiveNewSize,
    0
  );
  const effectiveNewWc = clampBoundedInt(
    newWcStr,
    0,
    Math.min(2, effectiveNewSize),
    0
  );

  const effectivePatchSize = clampBoundedInt(patchSizeStr, 1, 10, 4);
  const effectivePatchElders = clampBoundedInt(
    patchEldersStr,
    0,
    effectivePatchSize,
    0
  );
  const effectivePatchWc = clampBoundedInt(
    patchWcStr,
    0,
    Math.min(2, effectivePatchSize),
    0
  );

  const feudPartyA = event.parties.find((p) => p.partyId === feudA);
  const feudAlreadyExists = Boolean(feudPartyA?.mustAvoid.includes(feudB));
  const feudInvalid = feudA === feudB || feudAlreadyExists;

  const maxTableCapacity = Math.max(
    10,
    ...event.tables.map((t) => t.capacity)
  );
  const previewSeatCost =
    builderTab === "ADD_PARTY"
      ? effectiveNewSize + effectiveNewWc
      : builderTab === "UPDATE_PARTY"
      ? effectivePatchSize + effectivePatchWc
      : 0;
  const exceedsMaxTableCap =
    builderTab !== "ADD_FEUD" && previewSeatCost > maxTableCapacity;

  const commitNewFields = () => {
    const sz = clampBoundedInt(newSizeStr, 1, 10, 4);
    const el = clampBoundedInt(newEldersStr, 0, sz, 0);
    const wc = clampBoundedInt(newWcStr, 0, Math.min(2, sz), 0);
    setNewSizeStr(String(sz));
    setNewEldersStr(String(el));
    setNewWcStr(String(wc));
    return { sz, el, wc };
  };

  const commitPatchFields = () => {
    const sz = clampBoundedInt(patchSizeStr, 1, 10, 4);
    const el = clampBoundedInt(patchEldersStr, 0, sz, 0);
    const wc = clampBoundedInt(patchWcStr, 0, Math.min(2, sz), 0);
    setPatchSizeStr(String(sz));
    setPatchEldersStr(String(el));
    setPatchWcStr(String(wc));
    return { sz, el, wc };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (builderTab === "ADD_FEUD" && feudInvalid) return;

    let payload: RsvpPatchRequest = { baseJobId };

    if (builderTab === "ADD_PARTY") {
      const { sz, el, wc } = commitNewFields();
      payload = {
        baseJobId,
        addedParties: [
          {
            partyId: nextPartyId(event),
            name: newName.trim() || "Late Guest Party",
            size: sz,
            elders: el,
            wheelchairs: wc,
            group: newGroup,
            vip: newVip,
            mustAvoid: [],
            pinnedTableId: null,
          },
        ],
      };
    } else if (builderTab === "UPDATE_PARTY") {
      const { sz, el, wc } = commitPatchFields();
      payload = {
        baseJobId,
        updatedParties: [
          {
            partyId: patchPartyId,
            size: sz,
            elders: el,
            wheelchairs: wc,
          },
        ],
      };
    } else {
      payload = {
        baseJobId,
        newConflicts: [[feudA, feudB]],
      };
    }

    await onSubmitPatch(payload);
  };

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const delta = e.key === "ArrowRight" ? 1 : -1;
    const next =
      BUILDER_TABS[(idx + delta + BUILDER_TABS.length) % BUILDER_TABS.length];
    setBuilderTab(next.id);
  };

  return (
    <div
      className={
        borderless
          ? "p-4 space-y-3.5"
          : "rounded-xl border border-[var(--border-subtle)] bg-white p-4 space-y-3.5"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!borderless && (
          <h2 className="text-sm font-bold text-[#0d2824]">
            Custom Chaos Builder
          </h2>
        )}
        <div
          role="tablist"
          aria-label="Late-RSVP patch operation"
          className="flex items-center gap-1 rounded-lg bg-[#ece6da] p-0.5 text-xs"
        >
          {BUILDER_TABS.map((tab, idx) => (
            <button
              key={tab.id}
              id={`chaos-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={builderTab === tab.id}
              aria-controls="chaos-builder-panel"
              onClick={() => setBuilderTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`tactile-btn rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                builderTab === tab.id
                  ? "bg-[#0d2824] text-[#f6f3ec]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <form
        id="chaos-builder-panel"
        role="tabpanel"
        aria-labelledby={`chaos-tab-${builderTab}`}
        onSubmit={handleSubmit}
        className="space-y-3 text-xs"
      >
        {builderTab === "ADD_PARTY" && (
          <div className="grid grid-cols-2 gap-2.5">
            <div className="col-span-2">
              <label
                htmlFor="chaos-party-name"
                className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1"
              >
                Party name
              </label>
              <input
                id="chaos-party-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#fffdf9] px-3 py-1.5 text-base sm:text-xs text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#c27d18]/30"
                required
              />
            </div>

            <PartyCountFields
              idPrefix="chaos-party"
              sizeInput={newSizeStr}
              eldersInput={newEldersStr}
              wheelchairsInput={newWcStr}
              onSizeInput={setNewSizeStr}
              onEldersInput={setNewEldersStr}
              onWheelchairsInput={setNewWcStr}
              onSizeBlur={commitNewFields}
              onEldersBlur={commitNewFields}
              onWheelchairsBlur={commitNewFields}
              effectiveSize={effectiveNewSize}
            />

            <div>
              <label
                htmlFor="chaos-party-group"
                className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1"
              >
                Social group
              </label>
              <select
                id="chaos-party-group"
                value={newGroup}
                onChange={(e) => setNewGroup(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-base sm:text-xs"
              >
                {Object.entries(GROUP_STYLES).map(([key, val]) => (
                  <option key={key} value={key}>
                    {val.label}
                  </option>
                ))}
              </select>
            </div>
            <label className="col-span-2 inline-flex items-center gap-2 text-xs text-[var(--ink-primary)] pt-0.5">
              <input
                type="checkbox"
                checked={newVip}
                onChange={(e) => setNewVip(e.target.checked)}
                className="rounded border-[var(--border-strong)] accent-[#0d2824]"
              />
              VIP priority (near Mandap &amp; Stage)
            </label>
          </div>
        )}

        {builderTab === "UPDATE_PARTY" && (
          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-3">
              <label
                htmlFor="chaos-update-party"
                className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1"
              >
                Existing party
              </label>
              <select
                id="chaos-update-party"
                value={patchPartyId}
                onChange={(e) => setPatchPartyId(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-base sm:text-xs"
              >
                {event.parties.map((p) => (
                  <option key={p.partyId} value={p.partyId}>
                    {p.partyId} · {p.name} ({formatPartyCounts(p, { includeElders: false })})
                  </option>
                ))}
              </select>
            </div>

            <PartyCountFields
              idPrefix="chaos-update"
              sizeInput={patchSizeStr}
              eldersInput={patchEldersStr}
              wheelchairsInput={patchWcStr}
              onSizeInput={setPatchSizeStr}
              onEldersInput={setPatchEldersStr}
              onWheelchairsInput={setPatchWcStr}
              onSizeBlur={commitPatchFields}
              onEldersBlur={commitPatchFields}
              onWheelchairsBlur={commitPatchFields}
              effectiveSize={effectivePatchSize}
              threeColumn
            />
          </div>
        )}

        {builderTab === "ADD_FEUD" && (
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="chaos-feud-a"
                  className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1"
                >
                  Party A
                </label>
                <select
                  id="chaos-feud-a"
                  value={feudA}
                  onChange={(e) => setFeudA(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-base sm:text-xs"
                >
                  {event.parties.map((p) => (
                    <option key={p.partyId} value={p.partyId}>
                      {p.partyId} · {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="chaos-feud-b"
                  className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1"
                >
                  Must Avoid Party B
                </label>
                <select
                  id="chaos-feud-b"
                  value={feudB}
                  onChange={(e) => setFeudB(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-base sm:text-xs"
                >
                  {event.parties.map((p) => (
                    <option key={p.partyId} value={p.partyId}>
                      {p.partyId} · {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {feudInvalid && (
              <p className="text-[11px] text-[#b91c1c] font-medium">
                {feudA === feudB
                  ? "Select two different parties to create a Feud."
                  : "These two parties already have a Feud between them."}
              </p>
            )}
          </div>
        )}

        {builderTab !== "ADD_FEUD" && (
          <div
            className={`rounded-lg px-2.5 py-1.5 text-[11px] tabular-nums flex items-center justify-between gap-2 ${
              exceedsMaxTableCap
                ? "border border-rose-200 bg-rose-50 text-[#b91c1c] font-medium"
                : "bg-[#f8f5ee] text-[var(--ink-secondary)]"
            }`}
          >
            <span>
              {exceedsMaxTableCap
                ? "Exceeds single-table max capacity — solver will reject with FAILED"
                : "Combined Seat Cost (Guests + Wheelchair Buffers)"}
            </span>
            <span className="font-mono font-bold shrink-0">
              {previewSeatCost}/{maxTableCapacity}
            </span>
          </div>
        )}

        <button
          type="submit"
          disabled={isPolling || (builderTab === "ADD_FEUD" && feudInvalid)}
          className="tactile-btn w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0d2824] px-4 py-2 text-xs font-semibold text-[#f6f3ec] hover:bg-[#153933] disabled:opacity-50"
        >
          {isPolling ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#e3b65b]" />
          ) : (
            <Plus className="h-3.5 w-3.5 text-[#e3b65b]" />
          )}
          Run Late-RSVP Patch
        </button>
      </form>
    </div>
  );
}
