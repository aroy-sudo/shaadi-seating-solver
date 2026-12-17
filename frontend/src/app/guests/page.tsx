"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Accessibility,
  ArrowUpRight,
  Flame,
  Lock,
  Search,
  ShieldAlert,
  Snowflake,
  Sparkles,
} from "lucide-react";
import { useShaadi } from "@/context/ShaadiProvider";
import { partySeatCost } from "@/lib/seatingUtils";
import { GROUP_STYLES, getGroupStyle, ZONE_STYLES } from "@/lib/theme";

type QuickFilter =
  | "ALL"
  | "WHEELCHAIRS"
  | "ELDERS"
  | "VIP"
  | "FEUDS"
  | "PINNED"
  | "DRAUGHT";

export default function GuestsPage() {
  const { event, activePlan } = useShaadi();
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState("ALL");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("ALL");

  const tablesById = useMemo(
    () => new Map((event?.tables ?? []).map((t) => [t.tableId, t])),
    [event?.tables]
  );

  const partiesById = useMemo(
    () => new Map((event?.parties ?? []).map((p) => [p.partyId, p])),
    [event?.parties]
  );

  const filteredParties = useMemo(() => {
    if (!event) return [];
    const q = query.trim().toLowerCase();
    const assignments = activePlan?.assignments ?? {};

    return event.parties.filter((party) => {
      if (groupFilter !== "ALL" && party.group !== groupFilter) return false;

      if (quickFilter === "WHEELCHAIRS" && party.wheelchairs === 0) return false;
      if (quickFilter === "ELDERS" && party.elders === 0) return false;
      if (quickFilter === "VIP" && !party.vip) return false;
      if (quickFilter === "FEUDS" && party.mustAvoid.length === 0) return false;
      if (quickFilter === "PINNED" && !party.pinnedTableId) return false;
      if (quickFilter === "DRAUGHT") {
        const tid = assignments[party.partyId];
        const table = tid ? tablesById.get(tid) : undefined;
        if (!table || (!table.nearDraught && table.zone !== "DRAUGHT")) {
          return false;
        }
      }

      if (q) {
        const hay = `${party.partyId} ${party.name} ${party.group}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [event, activePlan, query, groupFilter, quickFilter, tablesById]);

  if (!event) return null;

  const assignments = activePlan?.assignments ?? {};

  const filterChips: { id: QuickFilter; label: string }[] = [
    { id: "ALL", label: `All (${event.parties.length})` },
    {
      id: "WHEELCHAIRS",
      label: `Wheelchair Buffers (${event.parties.filter((p) => p.wheelchairs > 0).length})`,
    },
    {
      id: "ELDERS",
      label: `Elders (${event.parties.filter((p) => p.elders > 0).length})`,
    },
    {
      id: "VIP",
      label: `VIP (${event.parties.filter((p) => p.vip).length})`,
    },
    {
      id: "FEUDS",
      label: `Feud-Involved (${event.parties.filter((p) => p.mustAvoid.length > 0).length})`,
    },
    {
      id: "PINNED",
      label: `Pinned (${event.parties.filter((p) => Boolean(p.pinnedTableId)).length})`,
    },
    { id: "DRAUGHT", label: "In Draught Zone" },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg sm:text-xl font-bold text-stone-900">
          Party &amp; Constraint Roster
        </h1>
        <p className="text-xs sm:text-sm text-stone-600">
          Search every atomic <strong>Party</strong>, inspect{" "}
          <strong>Seat Cost</strong> (Guests + Wheelchair Buffers), and locate
          any family on the banquet floorplan.
        </p>
      </div>

      {/* Filters Bar */}
      <div className="rounded-2xl border border-stone-200 bg-white p-3.5 sm:p-4 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by party name or ID (e.g. Rajesh, Dada, P005)..."
              className="w-full rounded-xl border border-stone-200 pl-9 pr-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30"
            />
          </div>
          <select
            aria-label="Filter by social group"
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs sm:text-sm text-stone-700"
          >
            <option value="ALL">All Social Groups</option>
            {Object.entries(GROUP_STYLES).map(([key, style]) => (
              <option key={key} value={key}>
                {style.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {filterChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setQuickFilter(chip.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                quickFilter === chip.id
                  ? "bg-stone-900 text-white"
                  : "bg-stone-100 text-stone-700 hover:bg-stone-200"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Results Count */}
      <div className="text-xs text-stone-600 px-1">
        Showing <strong>{filteredParties.length}</strong> parties (
        {filteredParties.reduce((s, p) => s + p.size, 0)} guests ·{" "}
        {filteredParties.reduce((s, p) => s + partySeatCost(p), 0)} Seat Cost)
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block rounded-2xl border border-stone-200 bg-white shadow-sm overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-stone-50 border-b border-stone-200 text-[11px] uppercase tracking-wider text-stone-500">
            <tr>
              <th className="px-4 py-3">Party</th>
              <th className="px-4 py-3">Social Group</th>
              <th className="px-4 py-3 text-right">Guests</th>
              <th className="px-4 py-3 text-right">Buffers</th>
              <th className="px-4 py-3 text-right">Seat Cost</th>
              <th className="px-4 py-3">Constraints &amp; Feuds</th>
              <th className="px-4 py-3">Assigned Table</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {filteredParties.map((party) => {
              const style = getGroupStyle(party.group);
              const tid = assignments[party.partyId];
              const table = tid ? tablesById.get(tid) : undefined;
              return (
                <tr key={party.partyId} className="hover:bg-stone-50/80">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-stone-900">
                      {party.name}
                    </div>
                    <div className="font-mono text-[10px] text-stone-500">
                      {party.partyId}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${style.bg} ${style.text} ${style.border}`}
                    >
                      {style.short}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono">
                    {party.size}
                  </td>
                  <td className="px-4 py-3 text-right font-mono">
                    {party.wheelchairs > 0 ? `+${party.wheelchairs}` : "0"}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold">
                    {partySeatCost(party)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {party.vip && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                          <Sparkles className="h-2.5 w-2.5" />
                          VIP
                        </span>
                      )}
                      {party.elders > 0 && (
                        <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-700">
                          {party.elders} elder{party.elders > 1 ? "s" : ""}
                        </span>
                      )}
                      {party.wheelchairs > 0 && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                          <Accessibility className="h-2.5 w-2.5" />
                          Wheelchair
                        </span>
                      )}
                      {party.pinnedTableId && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          <Lock className="h-2.5 w-2.5" />
                          {party.pinnedTableId}
                        </span>
                      )}
                      {party.mustAvoid.map((id) => (
                        <span
                          key={id}
                          className="inline-flex items-center gap-0.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-medium text-rose-800"
                        >
                          <ShieldAlert className="h-2.5 w-2.5" />
                          Avoids {partiesById.get(id)?.name ?? id}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {table ? (
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-stone-900">
                          {table.tableId}
                        </span>
                        <span
                          className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-medium ${ZONE_STYLES[table.zone].badgeClass}`}
                        >
                          {table.zone === "WARM_HEATER" ? (
                            <Flame className="h-2.5 w-2.5" />
                          ) : table.zone === "DRAUGHT" ? (
                            <Snowflake className="h-2.5 w-2.5" />
                          ) : null}
                          {ZONE_STYLES[table.zone].label}
                        </span>
                      </div>
                    ) : (
                      <span className="text-stone-400">Unseated</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {table ? (
                      <Link
                        href={`/?table=${table.tableId}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-800 hover:bg-amber-50 hover:border-amber-300"
                      >
                        View on Hall
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    ) : (
                      <span className="text-stone-400">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List */}
      <div className="md:hidden space-y-2.5">
        {filteredParties.map((party) => {
          const style = getGroupStyle(party.group);
          const tid = assignments[party.partyId];
          const table = tid ? tablesById.get(tid) : undefined;
          return (
            <div
              key={party.partyId}
              className="rounded-xl border border-stone-200 bg-white p-3.5 shadow-sm space-y-2 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-stone-900">{party.name}</div>
                  <div className="font-mono text-[10px] text-stone-500">
                    {party.partyId} · {party.size}g
                    {party.wheelchairs > 0 ? ` + ${party.wheelchairs}w` : ""} ={" "}
                    {partySeatCost(party)} seats
                  </div>
                </div>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${style.bg} ${style.text} ${style.border}`}
                >
                  {style.short}
                </span>
              </div>

              {(party.vip ||
                party.elders > 0 ||
                party.wheelchairs > 0 ||
                party.pinnedTableId ||
                party.mustAvoid.length > 0) && (
                <div className="flex flex-wrap gap-1">
                  {party.vip && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                      <Sparkles className="h-2.5 w-2.5" />
                      VIP
                    </span>
                  )}
                  {party.elders > 0 && (
                    <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-700">
                      {party.elders} elder{party.elders > 1 ? "s" : ""}
                    </span>
                  )}
                  {party.wheelchairs > 0 && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                      <Accessibility className="h-2.5 w-2.5" />
                      Wheelchair
                    </span>
                  )}
                  {party.pinnedTableId && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      <Lock className="h-2.5 w-2.5" />
                      {party.pinnedTableId}
                    </span>
                  )}
                  {party.mustAvoid.map((id) => (
                    <span
                      key={id}
                      className="inline-flex items-center gap-0.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-medium text-rose-800"
                    >
                      <ShieldAlert className="h-2.5 w-2.5" />
                      Avoids {partiesById.get(id)?.name ?? id}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                <span className="font-mono font-semibold text-stone-800">
                  {table
                    ? `${table.tableId} · ${ZONE_STYLES[table.zone].label}`
                    : "Unseated"}
                </span>
                {table && (
                  <Link
                    href={`/?table=${table.tableId}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-stone-900 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    Locate
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
