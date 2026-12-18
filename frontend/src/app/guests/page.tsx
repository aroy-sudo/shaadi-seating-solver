"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Download, Printer, Search } from "lucide-react";
import {
  PartyConstraintBadges,
  ThermalZoneBadge,
} from "@/components/ConstraintBadges";
import { PrintableTableCards } from "@/components/PrintableTableCards";
import { LiveGuestsView } from "@/components/resolver/LiveGuestsView";
import { useResolver } from "@/context/ResolverProvider";
import { useShaadi } from "@/context/ShaadiProvider";
import type { Party, Table } from "@/lib/contracts";
import { downloadSeatingCsv } from "@/lib/seatingExport";
import {
  formatPartyCounts,
  isDraughtTable,
  partySeatCost,
} from "@/lib/seatingUtils";
import { getGroupStyle } from "@/lib/theme";

type QuickFilter =
  | "ALL"
  | "WHEELCHAIRS"
  | "ELDERS"
  | "VIP"
  | "FEUDS"
  | "PINNED"
  | "DRAUGHT";

const QUICK_FILTER_PREDICATES: Record<
  QuickFilter,
  (party: Party, table: Table | undefined) => boolean
> = {
  ALL: () => true,
  WHEELCHAIRS: (p) => p.wheelchairs > 0,
  ELDERS: (p) => p.elders > 0,
  VIP: (p) => p.vip,
  FEUDS: (p) => p.mustAvoid.length > 0,
  PINNED: (p) => Boolean(p.pinnedTableId),
  DRAUGHT: (_p, table) => Boolean(table && isDraughtTable(table)),
};

export default function GuestsPage() {
  const { workspaceMode } = useResolver();
  if (workspaceMode === "live") {
    return <LiveGuestsView />;
  }
  return <ShowcaseGuestsPage />;
}

function ShowcaseGuestsPage() {
  const { event, activePlan, selectedStrategy } = useShaadi();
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

  const { groupOptions, counts } = useMemo(() => {
    const groups = new Set<string>();
    const tally: Record<QuickFilter, number> = {
      ALL: 0,
      WHEELCHAIRS: 0,
      ELDERS: 0,
      VIP: 0,
      FEUDS: 0,
      PINNED: 0,
      DRAUGHT: 0,
    };
    if (!event) return { groupOptions: [], counts: tally };
    const assignments = activePlan?.assignments ?? {};

    for (const party of event.parties) {
      groups.add(party.group);
      const tid = assignments[party.partyId];
      const table = tid ? tablesById.get(tid) : undefined;
      for (const key of Object.keys(QUICK_FILTER_PREDICATES) as QuickFilter[]) {
        if (QUICK_FILTER_PREDICATES[key](party, table)) {
          tally[key] += 1;
        }
      }
    }

    return { groupOptions: Array.from(groups).sort(), counts: tally };
  }, [event, activePlan, tablesById]);

  const filteredParties = useMemo(() => {
    if (!event) return [];
    const q = query.trim().toLowerCase();
    const assignments = activePlan?.assignments ?? {};
    const matchesQuick = QUICK_FILTER_PREDICATES[quickFilter];

    return event.parties.filter((party) => {
      if (groupFilter !== "ALL" && party.group !== groupFilter) return false;

      const tid = assignments[party.partyId];
      const table = tid ? tablesById.get(tid) : undefined;
      if (!matchesQuick(party, table)) return false;

      if (q) {
        const groupLabel = getGroupStyle(party.group).label;
        const avoidedNames = party.mustAvoid
          .map((id) => partiesById.get(id)?.name ?? id)
          .join(" ");
        const hay =
          `${party.partyId} ${party.name} ${party.group} ${groupLabel} ${tid ?? ""} ${avoidedNames}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [
    event,
    activePlan,
    query,
    groupFilter,
    quickFilter,
    tablesById,
    partiesById,
  ]);

  if (!event) return null;

  const assignments = activePlan?.assignments ?? {};

  const filterChips: { id: QuickFilter; label: string }[] = [
    { id: "ALL", label: `All (${counts.ALL})` },
    { id: "WHEELCHAIRS", label: `Wheelchair Access (${counts.WHEELCHAIRS})` },
    { id: "ELDERS", label: `With Elders (${counts.ELDERS})` },
    { id: "VIP", label: `VIP (${counts.VIP})` },
    { id: "FEUDS", label: `Has Rivalry (${counts.FEUDS})` },
    { id: "PINNED", label: `Fixed VIP (${counts.PINNED})` },
    { id: "DRAUGHT", label: `Near Cold Door (${counts.DRAUGHT})` },
  ];

  const resetFilters = () => {
    setQuery("");
    setGroupFilter("ALL");
    setQuickFilter("ALL");
  };

  const handleExportCsv = () => {
    if (activePlan) downloadSeatingCsv(event, activePlan, selectedStrategy);
  };

  return (
    <div className="flex flex-col">
      <div className="no-print border-b border-[var(--border-subtle)] bg-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold tracking-[-0.02em] text-[#0d2824]">
            Guest &amp; Family Directory
          </h1>
          <p className="text-xs text-[var(--ink-secondary)] mt-0.5 max-w-2xl">
            Find any guest family, inspect wheelchair spaces (1 extra seat each), and print coordinator table cards.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!activePlan}
            onClick={handleExportCsv}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[#f8f5ee] px-3 py-1.5 text-xs font-semibold text-[#0d2824] hover:bg-[#ece6da] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            disabled={!activePlan}
            onClick={() => window.print()}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-lg bg-[#0d2824] px-3 py-1.5 text-xs font-semibold text-[#f6f3ec] hover:bg-[#153933] disabled:opacity-40"
          >
            <Printer className="h-3.5 w-3.5 text-[#e3b65b]" />
            <span>Print Cards</span>
          </button>
        </div>
      </div>

      <div className="no-print p-4 sm:p-6 space-y-4">
        {/* Filters Panel */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-[#7a827d] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Search parties by name, ID, table, social group, or feud"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Rajesh, T05, Groom Family..."
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#fffdf9] pl-9 pr-3 py-2 text-base sm:text-sm text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#c27d18]/30"
              />
            </div>
            <select
              aria-label="Filter by social group"
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-2 text-base sm:text-sm text-[var(--ink-primary)]"
            >
              <option value="ALL">All Social Groups</option>
              {groupOptions.map((key) => (
                <option key={key} value={key}>
                  {getGroupStyle(key).label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {filterChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                aria-pressed={quickFilter === chip.id}
                onClick={() => setQuickFilter(chip.id)}
                className={`tactile-btn rounded-full px-3 py-1 text-xs font-medium tabular-nums ${
                  quickFilter === chip.id
                    ? "bg-[#0d2824] text-[#e3b65b]"
                    : "bg-[#f4f1ea] text-[var(--ink-secondary)] hover:bg-[#e7e1d4] hover:text-[var(--ink-primary)]"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        <div className="text-xs text-[var(--ink-secondary)] px-1 tabular-nums">
          Showing <strong>{filteredParties.length}</strong> parties (
          {filteredParties.reduce((s, p) => s + p.size, 0)} guests ·{" "}
          {filteredParties.reduce((s, p) => s + partySeatCost(p), 0)} Seat Cost)
        </div>

        {filteredParties.length === 0 ? (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-8 text-center space-y-2.5">
            <p className="text-sm font-semibold text-[#0d2824]">
              No matching parties found
            </p>
            <p className="text-xs text-[var(--ink-secondary)]">
              {!activePlan && quickFilter === "DRAUGHT"
                ? "Run an Initial Solve first to check which parties landed near entrance draught zones."
                : "Try clearing the search query or switching back to All parties."}
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="tactile-btn rounded-lg bg-[#0d2824] px-3 py-1.5 text-xs font-semibold text-[#f6f3ec] hover:bg-[#153933]"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Directory Table */}
            <div className="hidden md:block rounded-xl border border-[var(--border-subtle)] bg-white overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="bg-[#f8f5ee] border-b border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--ink-secondary)]">
                  <tr>
                    <th scope="col" className="px-3.5 py-2.5">
                      Party
                    </th>
                    <th scope="col" className="px-3.5 py-2.5">
                      Social Group
                    </th>
                    <th scope="col" className="px-3.5 py-2.5 text-right">
                      Guests
                    </th>
                    <th scope="col" className="px-3.5 py-2.5 text-right">
                      Wheelchairs
                    </th>
                    <th scope="col" className="px-3.5 py-2.5 text-right">
                      Seat Cost
                    </th>
                    <th scope="col" className="px-3.5 py-2.5">
                      Constraints &amp; Feuds
                    </th>
                    <th scope="col" className="px-3.5 py-2.5">
                      Assigned Table
                    </th>
                    <th scope="col" className="px-3.5 py-2.5 text-right">
                      Floorplan
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredParties.map((party) => {
                    const style = getGroupStyle(party.group);
                    const tid = assignments[party.partyId];
                    const table = tid ? tablesById.get(tid) : undefined;
                    return (
                      <tr key={party.partyId} className="hover:bg-[#faf8f2]">
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold text-[#0d2824]">
                            {party.name}
                          </div>
                          <div className="font-mono text-[10px] text-[var(--ink-secondary)]">
                            {party.partyId}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${style.bg} ${style.text} ${style.border}`}
                          >
                            {style.short}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono">
                          {party.size}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono">
                          {party.wheelchairs > 0
                            ? `+${party.wheelchairs}`
                            : "0"}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-bold text-[#0d2824]">
                          {partySeatCost(party)}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <PartyConstraintBadges
                            party={party}
                            partiesById={partiesById}
                            showPinnedTableId
                          />
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          {table ? (
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-[#0d2824]">
                                {table.tableId}
                              </span>
                              <ThermalZoneBadge table={table} />
                            </div>
                          ) : (
                            <span className="text-[var(--ink-secondary)]">
                              Unseated
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                          {table ? (
                            <Link
                              href={`/?table=${table.tableId}`}
                              className="tactile-btn inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0d2824] hover:bg-[#fef5e2] hover:border-[#c27d18]"
                            >
                              View on Hall
                              <ArrowUpRight className="h-3 w-3" />
                            </Link>
                          ) : (
                            <span className="text-[var(--ink-secondary)]">—</span>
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
                    className="rounded-xl border border-[var(--border-subtle)] bg-white p-3.5 space-y-2 text-xs tabular-nums"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-[#0d2824]">
                          {party.name}
                        </div>
                        <div className="font-mono text-[10px] text-[var(--ink-secondary)]">
                          {party.partyId} ·{" "}
                          {formatPartyCounts(party, { includeElders: false })} ={" "}
                          {partySeatCost(party)} Seat Cost
                        </div>
                      </div>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${style.bg} ${style.text} ${style.border}`}
                      >
                        {style.short}
                      </span>
                    </div>

                    <PartyConstraintBadges
                      party={party}
                      partiesById={partiesById}
                      showPinnedTableId
                    />

                    <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
                      {table ? (
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold text-[#0d2824]">
                            {table.tableId}
                          </span>
                          <ThermalZoneBadge table={table} />
                        </div>
                      ) : (
                        <span className="font-mono text-[var(--ink-secondary)]">
                          Unseated
                        </span>
                      )}
                      {table && (
                        <Link
                          href={`/?table=${table.tableId}`}
                          className="tactile-btn inline-flex items-center gap-1 rounded-lg bg-[#0d2824] px-2.5 py-1 text-[11px] font-semibold text-[#f6f3ec]"
                        >
                          Locate
                          <ArrowUpRight className="h-3 w-3 text-[#e3b65b]" />
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      <PrintableTableCards
        event={event}
        plan={activePlan}
        strategy={selectedStrategy}
      />
    </div>
  );
}
