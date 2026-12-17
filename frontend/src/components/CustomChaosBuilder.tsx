"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { nextPartyId } from "@/lib/chaosPresets";
import type { RsvpPatchRequest, ShaadiEvent } from "@/lib/contracts";
import { GROUP_STYLES } from "@/lib/theme";

type BuilderTab = "ADD_PARTY" | "UPDATE_PARTY" | "ADD_FEUD";

interface CustomChaosBuilderProps {
  event: ShaadiEvent;
  baseJobId: string;
  isPolling: boolean;
  onSubmitPatch: (payload: RsvpPatchRequest) => Promise<void>;
}

export function CustomChaosBuilder({
  event,
  baseJobId,
  isPolling,
  onSubmitPatch,
}: CustomChaosBuilderProps) {
  const [builderTab, setBuilderTab] = useState<BuilderTab>("ADD_PARTY");

  const [newName, setNewName] = useState("Mahesh Mama's Late Family");
  const [newSize, setNewSize] = useState(4);
  const [newElders, setNewElders] = useState(1);
  const [newWheelchairs, setNewWheelchairs] = useState(0);
  const [newGroup, setNewGroup] = useState("BRIDE_EXTENDED");
  const [newVip, setNewVip] = useState(false);

  const [patchPartyId, setPatchPartyId] = useState(
    () =>
      event.parties.find((p) => p.wheelchairs === 0 && !p.pinnedTableId)
        ?.partyId ??
      event.parties[0]?.partyId ??
      ""
  );
  const [patchSize, setPatchSize] = useState(4);
  const [patchElders, setPatchElders] = useState(0);
  const [patchWheelchairs, setPatchWheelchairs] = useState(1);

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
      setPatchSize(selected.size);
      setPatchElders(selected.elders);
      setPatchWheelchairs(selected.wheelchairs);
    } else if (event.parties[0]) {
      setPatchPartyId(event.parties[0].partyId);
    }
  }, [event.parties, patchPartyId]);

  const feudPartyA = event.parties.find((p) => p.partyId === feudA);
  const feudAlreadyExists = Boolean(feudPartyA?.mustAvoid.includes(feudB));
  const feudInvalid = feudA === feudB || feudAlreadyExists;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (builderTab === "ADD_FEUD" && feudInvalid) return;

    let payload: RsvpPatchRequest = { baseJobId };

    if (builderTab === "ADD_PARTY") {
      const clampedSize = Math.max(1, Math.min(10, newSize));
      payload = {
        baseJobId,
        addedParties: [
          {
            partyId: nextPartyId(event),
            name: newName.trim() || "Late Guest Party",
            size: clampedSize,
            elders: Math.max(0, Math.min(clampedSize, newElders)),
            wheelchairs: Math.max(0, Math.min(clampedSize, newWheelchairs)),
            group: newGroup,
            vip: newVip,
            mustAvoid: [],
            pinnedTableId: null,
          },
        ],
      };
    } else if (builderTab === "UPDATE_PARTY") {
      const clampedSize = Math.max(1, Math.min(10, patchSize));
      payload = {
        baseJobId,
        updatedParties: [
          {
            partyId: patchPartyId,
            size: clampedSize,
            elders: Math.max(0, Math.min(clampedSize, patchElders)),
            wheelchairs: Math.max(0, Math.min(clampedSize, patchWheelchairs)),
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

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-[#0d2824]">
          Custom Chaos Builder
        </h2>
        <div
          role="tablist"
          aria-label="Late-RSVP patch operation"
          className="flex items-center gap-1 rounded-lg bg-[#ece6da] p-0.5 text-xs"
        >
          {[
            { id: "ADD_PARTY" as const, label: "+ Add Party" },
            { id: "UPDATE_PARTY" as const, label: "Update Party" },
            { id: "ADD_FEUD" as const, label: "New Feud" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={builderTab === tab.id}
              onClick={() => setBuilderTab(tab.id)}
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

      <form onSubmit={handleSubmit} className="space-y-3 text-xs">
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
            <div>
              <label
                htmlFor="chaos-party-size"
                className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1"
              >
                Guests
              </label>
              <input
                id="chaos-party-size"
                type="number"
                min={1}
                max={10}
                value={newSize}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(10, Number(e.target.value)));
                  setNewSize(val);
                  setNewElders((prev) => Math.min(prev, val));
                  setNewWheelchairs((prev) => Math.min(prev, val));
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#fffdf9] px-3 py-1.5 text-base sm:text-xs tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="chaos-party-elders"
                className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1"
              >
                Elders
              </label>
              <input
                id="chaos-party-elders"
                type="number"
                min={0}
                max={newSize}
                value={newElders}
                onChange={(e) =>
                  setNewElders(
                    Math.max(0, Math.min(newSize, Number(e.target.value)))
                  )
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#fffdf9] px-3 py-1.5 text-base sm:text-xs tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="chaos-party-wheelchairs"
                className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1"
              >
                Wheelchair Buffers (+1 Seat Cost)
              </label>
              <input
                id="chaos-party-wheelchairs"
                type="number"
                min={0}
                max={Math.min(2, newSize)}
                value={newWheelchairs}
                onChange={(e) =>
                  setNewWheelchairs(
                    Math.max(
                      0,
                      Math.min(Math.min(2, newSize), Number(e.target.value))
                    )
                  )
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#fffdf9] px-3 py-1.5 text-base sm:text-xs tabular-nums"
              />
            </div>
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
                    {p.partyId} · {p.name} ({p.size}g, {p.wheelchairs}w)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="chaos-update-size"
                className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1"
              >
                Guests
              </label>
              <input
                id="chaos-update-size"
                type="number"
                min={1}
                max={10}
                value={patchSize}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(10, Number(e.target.value)));
                  setPatchSize(val);
                  setPatchElders((prev) => Math.min(prev, val));
                  setPatchWheelchairs((prev) => Math.min(prev, val));
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#fffdf9] px-2.5 py-1.5 text-base sm:text-xs tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="chaos-update-elders"
                className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1"
              >
                Elders
              </label>
              <input
                id="chaos-update-elders"
                type="number"
                min={0}
                max={patchSize}
                value={patchElders}
                onChange={(e) =>
                  setPatchElders(
                    Math.max(0, Math.min(patchSize, Number(e.target.value)))
                  )
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#fffdf9] px-2.5 py-1.5 text-base sm:text-xs tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="chaos-update-wheelchairs"
                className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1"
              >
                WC Buffers
              </label>
              <input
                id="chaos-update-wheelchairs"
                type="number"
                min={0}
                max={Math.min(2, patchSize)}
                value={patchWheelchairs}
                onChange={(e) =>
                  setPatchWheelchairs(
                    Math.max(
                      0,
                      Math.min(Math.min(2, patchSize), Number(e.target.value))
                    )
                  )
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#fffdf9] px-2.5 py-1.5 text-base sm:text-xs tabular-nums"
              />
            </div>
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
