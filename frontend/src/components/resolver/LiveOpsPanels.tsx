"use client";

import React, { useState } from "react";
import {
  Activity,
  CheckCircle2,
  Loader2,
  Radio,
  UserPlus,
  Zap,
} from "lucide-react";
import { useResolver } from "@/context/ResolverProvider";
import type { SideType, VIPTier } from "@/lib/resolverTypes";

const WALKIN_PRESETS: {
  title: string;
  subtitle: string;
  full_name: string;
  family_name: string;
  side: SideType;
  vip_tier: VIPTier;
  is_wheelchair: boolean;
  is_elderly: boolean;
}[] = [
  {
    title: "Uncle Sharma Walk-In",
    subtitle: "Last-minute Groom relative · placed in <2s, 0 displaced",
    full_name: "Uncle Sharma Walk-In",
    family_name: "Sharma Walk-In",
    side: "GROOM",
    vip_tier: "STANDARD",
    is_wheelchair: false,
    is_elderly: true,
  },
  {
    title: "Wheelchair Elder Auntie",
    subtitle: "Needs 2-slot accessible chair near exit",
    full_name: "Bua Ji (Wheelchair)",
    family_name: "Kapoor Walk-In",
    side: "BRIDE",
    vip_tier: "VIP",
    is_wheelchair: true,
    is_elderly: true,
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
  },
];

export function LiveWalkInPanel({
  onAssignedTable,
}: {
  onAssignedTable?: (tableId: string) => void;
}) {
  const {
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
  const [side, setSide] = useState<SideType>("MUTUAL");
  const [vipTier, setVipTier] = useState<VIPTier>("STANDARD");
  const [isWheelchair, setIsWheelchair] = useState(false);
  const [isElderly, setIsElderly] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    const res = await performWalkIn({
      full_name: fullName.trim(),
      family_name: familyName.trim() || "Walk-In Guest",
      side,
      vip_tier: vipTier,
      is_wheelchair: isWheelchair,
      is_elderly: isElderly,
      needs_highchair: false,
    });
    if (res) {
      setFullName("");
      onAssignedTable?.(res.assigned_table_id);
    }
  };

  const handlePreset = async (preset: (typeof WALKIN_PRESETS)[number]) => {
    const res = await performWalkIn({
      full_name: preset.full_name,
      family_name: preset.family_name,
      side: preset.side,
      vip_tier: preset.vip_tier,
      is_wheelchair: preset.is_wheelchair,
      is_elderly: preset.is_elderly,
      needs_highchair: false,
    });
    if (res) {
      onAssignedTable?.(res.assigned_table_id);
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0d2824]">
          <Zap className="h-4 w-4 text-[#c27d18]" />
          Wedding-Day Walk-In (&lt;2s Path)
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
            <div className="rounded-xl border border-[#a7e2c8] bg-[#ecfdf5] p-3 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2 font-bold text-[#047857]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" />
                  Seated {lastWalkIn.full_name}
                </span>
                <span className="font-mono text-[11px]">
                  {lastWalkIn.solver_time_ms} ms
                </span>
              </div>
              <p className="text-[#065f46]">
                Placed at <strong>{lastWalkIn.assigned_table_code}</strong> · Chair #
                {lastWalkIn.seat_index} ·{" "}
                <strong>{lastWalkIn.displaced_guests} displaced guests</strong>
              </p>
            </div>
          )}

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

          {/* Custom Walk-In Form */}
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-[var(--border-subtle)] bg-[#fbf9f4] p-3 space-y-2.5 text-xs"
          >
            <div className="font-bold text-[#0d2824]">Custom Walk-In Guest</div>
            <input
              type="text"
              required
              placeholder="Guest full name (e.g. Chacha Verma)"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={side}
                onChange={(e) => setSide(e.target.value as SideType)}
                className="rounded-lg border border-[var(--border-subtle)] bg-white px-2 py-1.5 text-xs"
              >
                <option value="MUTUAL">Mutual Side</option>
                <option value="BRIDE">Bride Side</option>
                <option value="GROOM">Groom Side</option>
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
            </div>
            <div className="flex flex-wrap gap-3">
              <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={isWheelchair}
                  onChange={(e) => setIsWheelchair(e.target.checked)}
                  className="accent-[#047857]"
                />
                Wheelchair (2 slots)
              </label>
              <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={isElderly}
                  onChange={(e) => setIsElderly(e.target.checked)}
                  className="accent-[#c27d18]"
                />
                Elder (Quiet table)
              </label>
            </div>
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
              <span>Seat Walk-In Without Moving Seated Guests</span>
            </button>
          </form>

          {/* Real-Time WebSocket Stream Feed */}
          {wsFeed.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
                <Activity className="h-3.5 w-3.5 text-[#047857]" />
                <span>Live WebSocket Stream</span>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-white divide-y divide-[var(--border-subtle)] max-h-40 overflow-y-auto text-[11px]">
                {wsFeed.slice(0, 6).map((item) => (
                  <div key={item.id} className="px-2.5 py-1.5 flex items-center justify-between gap-2">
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
