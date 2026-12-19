"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FileDown,
  Loader2,
  Radio,
  Search,
  ShieldBan,
  UserPlus,
  X,
  Zap,
} from "lucide-react";
import { useResolver } from "@/context/ResolverProvider";
import type {
  SideType,
  VIPTier,
  WalkInRequestPayload,
} from "@/lib/resolverTypes";

const WALKIN_PRESETS: {
  title: string;
  subtitle: string;
  full_name: string;
  family_name: string;
  side: SideType;
  vip_tier: VIPTier;
  is_wheelchair: boolean;
  is_elderly: boolean;
  age?: number;
  description?: string;
}[] = [
  {
    title: "Surprise Uncle (Paraplegic, 68)",
    subtitle: "Wheelchair + Elder quiet zone · placed in <2s",
    full_name: "Uncle Verma Walk-In",
    family_name: "Verma Walk-In",
    side: "GROOM",
    vip_tier: "VIP",
    is_wheelchair: true,
    is_elderly: true,
    age: 68,
    description: "Paraplegic maternal uncle arriving late, needs WC aisle access",
  },
  {
    title: "Uncle Sharma Walk-In",
    subtitle: "Last-minute Groom relative · placed in <2s, 0 displaced",
    full_name: "Uncle Sharma Walk-In",
    family_name: "Sharma Walk-In",
    side: "GROOM",
    vip_tier: "STANDARD",
    is_wheelchair: false,
    is_elderly: true,
    age: 62,
  },
  {
    title: "VIP Friend +1",
    subtitle: "High priority unobstructed stage view slot",
    full_name: "Rohan VIP Plus-One",
    family_name: "Khanna Walk-In",
    side: "MUTUAL",
    vip_tier: "VIP",
    is_wheelchair: false,
    is_elderly: false,
    age: 31,
  },
];

export function LiveWalkInPanel({
  onAssignedTable,
}: {
  onAssignedTable?: (tableId: string) => void;
}) {
  const {
    roster,
    seatingPlan,
    lastWalkIn,
    wsConnected,
    wsFeed,
    isBusy,
    performWalkIn,
    runSolve,
  } = useResolver();

  const [fullName, setFullName] = useState("");
  const [familyName, setFamilyName] = useState("Walk-In Guest");
  const [side, setSide] = useState<SideType>("GROOM");
  const [vipTier, setVipTier] = useState<VIPTier>("STANDARD");
  const [ageInput, setAgeInput] = useState("");
  const [isWheelchair, setIsWheelchair] = useState(false);
  const [isElderly, setIsElderly] = useState(false);
  const [elderManuallyToggled, setElderManuallyToggled] = useState(false);
  const [description, setDescription] = useState("");
  const [avoidGuestIds, setAvoidGuestIds] = useState<string[]>([]);
  const [avoidQuery, setAvoidQuery] = useState("");
  const [pendingReshufflePayload, setPendingReshufflePayload] =
    useState<WalkInRequestPayload | null>(null);

  const partyById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of roster?.parties ?? []) {
      map.set(p.party_id, p.family_name);
    }
    return map;
  }, [roster?.parties]);

  const filteredGuests = useMemo(() => {
    const q = avoidQuery.trim().toLowerCase();
    const all = roster?.guests ?? [];
    if (!q) return all;
    return all.filter((g) => {
      const fam = g.party_id ? partyById.get(g.party_id) ?? "" : "";
      return (
        g.full_name.toLowerCase().includes(q) || fam.toLowerCase().includes(q)
      );
    });
  }, [roster?.guests, avoidQuery, partyById]);

  const toggleAvoidGuest = (guestId: string) => {
    setAvoidGuestIds((prev) =>
      prev.includes(guestId)
        ? prev.filter((id) => id !== guestId)
        : [...prev, guestId]
    );
  };

  const toggleAvoidFamily = (partyId: string) => {
    const memberIds = (roster?.guests ?? [])
      .filter((g) => g.party_id === partyId)
      .map((g) => g.guest_id);
    if (memberIds.length === 0) return;
    const allSelected = memberIds.every((id) => avoidGuestIds.includes(id));
    setAvoidGuestIds((prev) =>
      allSelected
        ? prev.filter((id) => !memberIds.includes(id))
        : Array.from(new Set([...prev, ...memberIds]))
    );
  };

  const handleAgeChange = (val: string) => {
    setAgeInput(val);
    const parsed = Number(val);
    if (!elderManuallyToggled && val !== "" && Number.isFinite(parsed)) {
      setIsElderly(parsed >= 60);
    }
  };

  const resetForm = () => {
    setFullName("");
    setAgeInput("");
    setDescription("");
    setAvoidGuestIds([]);
    setAvoidQuery("");
    setIsWheelchair(false);
    setIsElderly(false);
    setElderManuallyToggled(false);
    setPendingReshufflePayload(null);
  };

  const buildPayload = (allowReshuffle: boolean): WalkInRequestPayload => {
    const parsedAge =
      ageInput.trim() === "" ? null : Math.max(0, Math.min(120, Math.round(Number(ageInput))));
    return {
      full_name: fullName.trim(),
      family_name: familyName.trim() || "Walk-In Guest",
      side,
      vip_tier: vipTier,
      is_wheelchair: isWheelchair,
      is_elderly: isElderly || (parsedAge !== null && parsedAge >= 60),
      needs_highchair: false,
      age: parsedAge,
      description: description.trim() || null,
      avoid_guest_ids: avoidGuestIds,
      allow_reshuffle: allowReshuffle,
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    const payload = buildPayload(false);
    const res = await performWalkIn(payload);
    if (res) {
      resetForm();
      onAssignedTable?.(res.assigned_table_id);
    } else {
      setPendingReshufflePayload(payload);
    }
  };

  const handleMinimalReshuffle = async () => {
    if (!pendingReshufflePayload) return;
    const res = await performWalkIn({
      ...pendingReshufflePayload,
      allow_reshuffle: true,
    });
    if (res) {
      resetForm();
      onAssignedTable?.(res.assigned_table_id);
    }
  };

  const handlePreset = async (preset: (typeof WALKIN_PRESETS)[number]) => {
    setPendingReshufflePayload(null);
    const payload: WalkInRequestPayload = {
      full_name: preset.full_name,
      family_name: preset.family_name,
      side: preset.side,
      vip_tier: preset.vip_tier,
      is_wheelchair: preset.is_wheelchair,
      is_elderly: preset.is_elderly,
      needs_highchair: false,
      age: preset.age ?? null,
      description: preset.description ?? null,
      avoid_guest_ids: [],
      allow_reshuffle: false,
    };
    const res = await performWalkIn(payload);
    if (res) {
      onAssignedTable?.(res.assigned_table_id);
    } else {
      setPendingReshufflePayload(payload);
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0d2824]">
          <Zap className="h-4 w-4 text-[#c27d18]" />
          Surprise Walk-In (&lt;2s Path)
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold border ${
            wsConnected
              ? "bg-[#e8f7f0] border-[#a7e2c8] text-[#047857]"
              : "bg-[#f8f5ee] border-[var(--border-subtle)] text-[var(--ink-secondary)]"
          }`}
        >
          <Radio className="h-3 w-3" />
          {wsConnected ? "WS Live" : "Connecting"}
        </span>
      </div>

      {!seatingPlan ? (
        <div className="rounded-xl border border-[#efd29a] bg-[#fef5e2] p-3.5 space-y-2 text-xs">
          <p className="font-semibold text-[#704004]">
            Solve the baseline plan first before adding live wedding-day walk-ins.
          </p>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void runSolve()}
            className="tactile-btn rounded-lg bg-[#0d2824] px-3 py-1.5 font-semibold text-[#f6f3ec]"
          >
            Run CP-SAT Solve
          </button>
        </div>
      ) : (
        <>
          {lastWalkIn && (
            <div className="rounded-xl border border-[#a7e2c8] bg-[#ecfdf5] p-3 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2 font-bold text-[#047857]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Seated {lastWalkIn.full_name}
                </span>
                <span className="font-mono text-[11px] shrink-0">
                  {lastWalkIn.solver_time_ms} ms
                </span>
              </div>
              <p className="text-[#065f46]">
                Placed at <strong>{lastWalkIn.assigned_table_code}</strong> · Chair #
                {lastWalkIn.seat_index} ·{" "}
                <strong>{lastWalkIn.displaced_guests} displaced guests</strong>
              </p>
              <div className="flex flex-wrap gap-1">
                {lastWalkIn.is_wheelchair && (
                  <span className="rounded-full bg-white border border-[#a7e2c8] px-2 py-0.5 text-[10px] font-semibold text-[#047857]">
                    Paraplegic / Wheelchair (2 slots)
                  </span>
                )}
                {typeof lastWalkIn.age === "number" && (
                  <span className="rounded-full bg-white border border-[#a7e2c8] px-2 py-0.5 text-[10px] font-semibold text-[#0d2824]">
                    Age {lastWalkIn.age}
                    {lastWalkIn.is_elderly ? " · Elder Quiet Zone" : ""}
                  </span>
                )}
              </div>
              {lastWalkIn.avoided_guest_names &&
                lastWalkIn.avoided_guest_names.length > 0 && (
                  <p className="text-[11px] text-[#065f46]">
                    Kept apart from:{" "}
                    <strong>{lastWalkIn.avoided_guest_names.join(", ")}</strong>
                  </p>
                )}
              {lastWalkIn.description && (
                <p className="text-[11px] italic text-[#065f46]/90">
                  “{lastWalkIn.description}”
                </p>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="tactile-btn w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#047857]/30 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#047857] hover:bg-[#d1fae5]"
              >
                <FileDown className="h-3.5 w-3.5" />
                Export Revised PDF for Group Chat
              </button>
            </div>
          )}

          {/* Minimal Reshuffle Fallback when 0-displacement hits 422 */}
          {pendingReshufflePayload && (
            <div className="rounded-xl border border-[#efd29a] bg-[#fef5e2] p-3 text-xs space-y-2">
              <div className="flex items-start gap-2 text-[#704004] font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#c27d18]" />
                <span>
                  Couldn&apos;t fit {pendingReshufflePayload.full_name} with 0
                  guests moved under the current constraints.
                </span>
              </div>
              <p className="text-[11px] text-[#704004]/90">
                Re-solve keeping only already checked-in guests locked to free a
                compatible seat?
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleMinimalReshuffle()}
                  className="tactile-btn flex-1 rounded-lg bg-[#0d2824] px-2.5 py-1.5 text-[11px] font-semibold text-[#e3b65b] disabled:opacity-50"
                >
                  Revise Plan (Minimal Reshuffle)
                </button>
                <button
                  type="button"
                  onClick={() => setPendingReshufflePayload(null)}
                  className="rounded-lg border border-[#efd29a] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#704004]"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* Structured Surprise Walk-In Form */}
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-[var(--border-subtle)] bg-[#fbf9f4] p-3 space-y-2.5 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#0d2824]">
                Describe Surprise Guest
              </span>
              {(fullName || description || avoidGuestIds.length > 0 || ageInput) && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-[10.5px] font-medium text-[var(--ink-secondary)] hover:text-[#0d2824]"
                >
                  Clear
                </button>
              )}
            </div>

            <input
              type="text"
              required
              placeholder="Guest name (e.g. Uncle Verma)"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-xs"
            />

            <div className="grid grid-cols-3 gap-2">
              <select
                value={side}
                onChange={(e) => setSide(e.target.value as SideType)}
                className="rounded-lg border border-[var(--border-subtle)] bg-white px-2 py-1.5 text-xs"
              >
                <option value="GROOM">Groom Side</option>
                <option value="BRIDE">Bride Side</option>
                <option value="MUTUAL">Mutual</option>
              </select>
              <select
                value={vipTier}
                onChange={(e) => setVipTier(e.target.value as VIPTier)}
                className="rounded-lg border border-[var(--border-subtle)] bg-white px-2 py-1.5 text-xs"
              >
                <option value="STANDARD">Standard</option>
                <option value="VIP">VIP</option>
                <option value="V_VIP">V-VIP</option>
              </select>
              <input
                type="number"
                min={0}
                max={120}
                placeholder="Age"
                value={ageInput}
                onChange={(e) => handleAgeChange(e.target.value)}
                aria-label="Guest age"
                className="rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-xs tabular-nums"
              />
            </div>

            {/* Paraplegic / Wheelchair explicit Yes/No toggle */}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5">
              <div>
                <div className="font-semibold text-[#0d2824]">
                  Paraplegic / Wheelchair?
                </div>
                <div className="text-[10px] text-[var(--ink-secondary)]">
                  Uses 2 seat slots on WC Clear table
                </div>
              </div>
              <div className="inline-flex rounded-lg border border-[var(--border-subtle)] overflow-hidden shrink-0">
                <button
                  type="button"
                  onClick={() => setIsWheelchair(false)}
                  className={`px-2.5 py-1 text-[11px] font-semibold ${
                    !isWheelchair
                      ? "bg-[#0d2824] text-[#f6f3ec]"
                      : "bg-white text-[var(--ink-secondary)]"
                  }`}
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => setIsWheelchair(true)}
                  className={`px-2.5 py-1 text-[11px] font-semibold ${
                    isWheelchair
                      ? "bg-[#047857] text-white"
                      : "bg-white text-[var(--ink-secondary)]"
                  }`}
                >
                  Yes
                </button>
              </div>
            </div>

            <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer text-[11.5px]">
              <input
                type="checkbox"
                checked={isElderly}
                onChange={(e) => {
                  setElderManuallyToggled(true);
                  setIsElderly(e.target.checked);
                }}
                className="accent-[#c27d18]"
              />
              Elder quiet table (auto-on for Age ≥ 60)
            </label>

            {/* Avoid relatives (DO_NOT_SIT_WITH) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#0d2824]">
                <span className="inline-flex items-center gap-1">
                  <ShieldBan className="h-3.5 w-3.5 text-[#8e2638]" />
                  Doesn&apos;t get along with (Keep apart)
                </span>
                {avoidGuestIds.length > 0 && (
                  <span className="rounded-full bg-[#fdf2f4] border border-[#f5c2c9] px-1.5 py-0.5 text-[10px] text-[#8e2638]">
                    {avoidGuestIds.length} selected
                  </span>
                )}
              </div>

              {(roster?.parties ?? []).length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {(roster?.parties ?? []).slice(0, 6).map((p) => {
                    const memberIds = (roster?.guests ?? [])
                      .filter((g) => g.party_id === p.party_id)
                      .map((g) => g.guest_id);
                    const active =
                      memberIds.length > 0 &&
                      memberIds.every((id) => avoidGuestIds.includes(id));
                    return (
                      <button
                        key={p.party_id}
                        type="button"
                        onClick={() => toggleAvoidFamily(p.party_id)}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold border transition-colors ${
                          active
                            ? "bg-[#8e2638] border-[#8e2638] text-white"
                            : "bg-white border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:border-[#8e2638]/50"
                        }`}
                      >
                        {active ? "✓ " : "+ "}
                        {p.family_name} family
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="relative">
                <Search className="h-3 w-3 absolute left-2.5 top-2 text-[var(--ink-secondary)]" />
                <input
                  type="text"
                  value={avoidQuery}
                  onChange={(e) => setAvoidQuery(e.target.value)}
                  placeholder="Filter relatives by name or family..."
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-white pl-7 pr-7 py-1 text-[11px]"
                />
                {avoidQuery && (
                  <button
                    type="button"
                    onClick={() => setAvoidQuery("")}
                    aria-label="Clear filter"
                    className="absolute right-2 top-1.5 text-[var(--ink-secondary)] hover:text-[#0d2824]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              <div className="max-h-28 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-white divide-y divide-[var(--border-subtle)]">
                {filteredGuests.length === 0 ? (
                  <div className="px-2.5 py-2 text-[10.5px] text-[var(--ink-secondary)]">
                    No matching guests in roster.
                  </div>
                ) : (
                  filteredGuests.slice(0, 24).map((g) => {
                    const checked = avoidGuestIds.includes(g.guest_id);
                    const fam = g.party_id ? partyById.get(g.party_id) : null;
                    return (
                      <label
                        key={g.guest_id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1 text-[11px] hover:bg-[#fbf9f4] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAvoidGuest(g.guest_id)}
                            className="accent-[#8e2638] shrink-0"
                          />
                          <span className="truncate font-medium text-[#0d2824]">
                            {g.full_name}
                          </span>
                        </span>
                        {fam && (
                          <span className="text-[10px] text-[var(--ink-secondary)] shrink-0">
                            {fam}
                          </span>
                        )}
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            <textarea
              rows={2}
              placeholder="Optional description / notes (e.g. Paraplegic uncle arriving late, prefers aisle)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-xs resize-none"
            />

            <button
              type="submit"
              disabled={isBusy || !fullName.trim()}
              className="tactile-btn w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0d2824] px-3 py-2 text-xs font-semibold text-[#e3b65b] disabled:opacity-50"
            >
              {isBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UserPlus className="h-3.5 w-3.5" />
              )}
              <span>Add Guest &amp; Revise Seating Plan</span>
            </button>
          </form>

          {/* 1-Click Presets */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
              1-Click Door Walk-In Scenarios
            </div>
            <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] overflow-hidden">
              {WALKIN_PRESETS.map((p) => (
                <button
                  key={p.title}
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handlePreset(p)}
                  className="tactile-btn w-full bg-[#fffdf9] hover:bg-[#fef5e2] px-3 py-2 text-left disabled:opacity-50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0d2824]">
                      {p.title}
                    </span>
                    <span className="rounded-full bg-[#0d2824] px-2 py-0.5 text-[10px] font-semibold text-[#e3b65b]">
                      {p.side}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-secondary)] mt-0.5">
                    {p.subtitle}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Real-Time WebSocket Stream Feed */}
          {wsFeed.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
                <Activity className="h-3.5 w-3.5 text-[#047857]" />
                <span>Live WebSocket Stream</span>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-white divide-y divide-[var(--border-subtle)] max-h-40 overflow-y-auto text-[11px]">
                {wsFeed.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="px-2.5 py-1.5 flex items-center justify-between gap-2"
                  >
                    <span className="text-[#0d2824] truncate">{item.summary}</span>
                    <span className="font-mono text-[10px] text-[var(--ink-secondary)] shrink-0">
                      {item.timestamp}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
