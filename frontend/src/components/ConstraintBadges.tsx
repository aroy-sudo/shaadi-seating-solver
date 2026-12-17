"use client";

import React from "react";
import {
  Accessibility,
  Flame,
  Lock,
  ShieldAlert,
  Snowflake,
  Sparkles,
} from "lucide-react";
import type { Party, Table } from "@/lib/contracts";
import { ZONE_STYLES } from "@/lib/theme";

export function ThermalZoneBadge({
  table,
  showWarmth = false,
}: {
  table: Table;
  showWarmth?: boolean;
}) {
  const zoneStyle = ZONE_STYLES[table.zone];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${zoneStyle.badgeClass}`}
    >
      {table.zone === "WARM_HEATER" ? (
        <Flame className="h-3 w-3" />
      ) : table.zone === "DRAUGHT" ? (
        <Snowflake className="h-3 w-3" />
      ) : null}
      <span>
        {zoneStyle.label}
        {showWarmth ? ` · Warmth ${table.warmthScore}` : ""}
      </span>
    </span>
  );
}

export function PartyConstraintBadges({
  party,
  partiesById,
  showPinnedTableId = false,
}: {
  party: Party;
  partiesById: Map<string, Party>;
  showPinnedTableId?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {party.vip && (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#fef5e2] border border-[#efd29a] px-2 py-0.5 text-[11px] font-semibold text-[#8a5105]">
          <Sparkles className="h-2.5 w-2.5" />
          VIP
        </span>
      )}
      {party.elders > 0 && (
        <span className="rounded-full bg-[#ece6da] border border-[#d6cdbd] px-2 py-0.5 text-[11px] font-medium text-[#3b423e]">
          {party.elders} elder{party.elders > 1 ? "s" : ""}
        </span>
      )}
      {party.wheelchairs > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f7f0] border border-[#a7e2c8] px-2 py-0.5 text-[11px] font-semibold text-[#047857]">
          <Accessibility className="h-3 w-3" />
          +{party.wheelchairs} Wheelchair Buffer
        </span>
      )}
      {party.pinnedTableId && (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#c27d18] px-2 py-0.5 text-[11px] font-semibold text-white">
          <Lock className="h-2.5 w-2.5" />
          {showPinnedTableId ? `Pinned ${party.pinnedTableId}` : "Pinned"}
        </span>
      )}
      {party.mustAvoid.map((id) => (
        <span
          key={id}
          className="inline-flex items-center gap-1 rounded-full bg-[#fae9ec] border border-[#e7bbc3] px-2 py-0.5 text-[11px] font-medium text-[#751d2d]"
        >
          <ShieldAlert className="h-2.5 w-2.5" />
          Avoids {partiesById.get(id)?.name ?? id}
        </span>
      ))}
    </div>
  );
}
