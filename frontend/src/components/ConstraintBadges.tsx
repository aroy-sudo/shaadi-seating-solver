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
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${zoneStyle.badgeClass}`}
    >
      {table.zone === "WARM_HEATER" ? (
        <Flame className="h-2.5 w-2.5" />
      ) : table.zone === "DRAUGHT" ? (
        <Snowflake className="h-2.5 w-2.5" />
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
    <div className="flex flex-wrap items-center gap-1">
      {party.vip && (
        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
          <Sparkles className="h-2.5 w-2.5" />
          VIP
        </span>
      )}
      {party.elders > 0 && (
        <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-700">
          {party.elders} elder{party.elders > 1 ? "s" : ""}
        </span>
      )}
      {party.wheelchairs > 0 && (
        <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-900">
          <Accessibility className="h-2.5 w-2.5" />
          +{party.wheelchairs} Wheelchair Buffer
        </span>
      )}
      {party.pinnedTableId && (
        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-600 px-2 py-0.5 text-[10px] font-semibold text-white">
          <Lock className="h-2.5 w-2.5" />
          {showPinnedTableId ? `Pinned ${party.pinnedTableId}` : "Pinned"}
        </span>
      )}
      {party.mustAvoid.map((id) => (
        <span
          key={id}
          className="inline-flex items-center gap-0.5 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-medium text-rose-800"
        >
          <ShieldAlert className="h-2.5 w-2.5" />
          Avoids {partiesById.get(id)?.name ?? id}
        </span>
      ))}
    </div>
  );
}
