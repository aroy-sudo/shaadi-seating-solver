import type { Party, SolverStrategy, Table, TableZone } from "./contracts";
import { partySeatCost } from "./seatingUtils";

export const ZONE_STYLES: Record<
  TableZone,
  { label: string; badgeClass: string }
> = {
  WARM_HEATER: {
    label: "WARM HEATER",
    badgeClass: "bg-amber-100 text-amber-900",
  },
  NEUTRAL: {
    label: "NEUTRAL",
    badgeClass: "bg-stone-100 text-stone-700",
  },
  DRAUGHT: {
    label: "DRAUGHT",
    badgeClass: "bg-sky-100 text-sky-900",
  },
};

export interface GroupStyle {
  label: string;
  short: string;
  color: string;
  bg: string;
  text: string;
  border: string;
}

export const GROUP_STYLES: Record<string, GroupStyle> = {
  VIP_FAMILY: {
    label: "VIP & Immediate Family",
    short: "VIP",
    color: "#d97706",
    bg: "bg-amber-100",
    text: "text-amber-900",
    border: "border-amber-300",
  },
  GROOM_FAMILY: {
    label: "Groom Family",
    short: "Groom Fam",
    color: "#0284c7",
    bg: "bg-sky-100",
    text: "text-sky-900",
    border: "border-sky-300",
  },
  BRIDE_FAMILY: {
    label: "Bride Family",
    short: "Bride Fam",
    color: "#db2777",
    bg: "bg-pink-100",
    text: "text-pink-900",
    border: "border-pink-300",
  },
  GROOM_EXTENDED: {
    label: "Groom Extended",
    short: "Groom Ext",
    color: "#4f46e5",
    bg: "bg-indigo-100",
    text: "text-indigo-900",
    border: "border-indigo-300",
  },
  BRIDE_EXTENDED: {
    label: "Bride Extended",
    short: "Bride Ext",
    color: "#9333ea",
    bg: "bg-purple-100",
    text: "text-purple-900",
    border: "border-purple-300",
  },
  GROOM_FRIENDS: {
    label: "Groom Friends",
    short: "Groom Friends",
    color: "#0d9488",
    bg: "bg-teal-100",
    text: "text-teal-900",
    border: "border-teal-300",
  },
  BRIDE_FRIENDS: {
    label: "Bride Friends",
    short: "Bride Friends",
    color: "#e11d48",
    bg: "bg-rose-100",
    text: "text-rose-900",
    border: "border-rose-300",
  },
  COLLEAGUES: {
    label: "Colleagues & Work",
    short: "Colleagues",
    color: "#475569",
    bg: "bg-slate-100",
    text: "text-slate-800",
    border: "border-slate-300",
  },
};

export function getGroupStyle(group: string): GroupStyle {
  return (
    GROUP_STYLES[group] ?? {
      label: group.replace(/_/g, " "),
      short: group,
      color: "#64748b",
      bg: "bg-stone-100",
      text: "text-stone-800",
      border: "border-stone-300",
    }
  );
}

export const STRATEGY_META: Record<
  SolverStrategy | string,
  { title: string; subtitle: string; badge: string }
> = {
  BALANCED: {
    title: "Balanced Harmony",
    subtitle: "Optimal trade-off between elder warmth, VIP stage proximity & family clusters",
    badge: "Recommended",
  },
  WARMTH_FIRST: {
    title: "Warmth First",
    subtitle: "Maximizes elders near patio heaters & away from entrance draughts",
    badge: "Thermal Max",
  },
  FAMILY_FIRST: {
    title: "Family Cohesion First",
    subtitle: "Keeps extended family & friend squads tightly grouped together",
    badge: "Cluster Max",
  },
  FAST_LOCAL_PATCH: {
    title: "Fast Local Patch",
    subtitle: "Minimal-disruption repair moving only the fewest tables for late RSVPs",
    badge: "Low Churn",
  },
  FULL_MIN_DISRUPTION: {
    title: "Full Min-Disruption",
    subtitle: "Global CP-SAT escalation minimizing total displaced guests across hall",
    badge: "Escalated",
  },
};

export interface TableOccupancySummary {
  table: Table;
  parties: Party[];
  guestsCount: number;
  wheelchairsCount: number;
  eldersCount: number;
  seatsUsed: number;
  dominantGroup: string | null;
  hasPinned: boolean;
  hasFeudMember: boolean;
}

export function buildTableSummaries(
  tables: Table[],
  parties: Party[],
  assignments: Record<string, string>
): Map<string, TableOccupancySummary> {
  const byTable = new Map<string, Party[]>();
  for (const t of tables) {
    byTable.set(t.tableId, []);
  }
  for (const p of parties) {
    const tid = assignments[p.partyId];
    if (tid && byTable.has(tid)) {
      byTable.get(tid)!.push(p);
    }
  }

  const result = new Map<string, TableOccupancySummary>();
  for (const t of tables) {
    const members = byTable.get(t.tableId) ?? [];
    let guestsCount = 0;
    let wheelchairsCount = 0;
    let eldersCount = 0;
    let seatsUsed = 0;
    let hasPinned = false;
    let hasFeudMember = false;
    const groupWeights = new Map<string, number>();

    for (const p of members) {
      guestsCount += p.size;
      wheelchairsCount += p.wheelchairs;
      eldersCount += p.elders;
      seatsUsed += partySeatCost(p);
      if (p.pinnedTableId === t.tableId) hasPinned = true;
      if (p.mustAvoid.length > 0) hasFeudMember = true;
      groupWeights.set(p.group, (groupWeights.get(p.group) ?? 0) + p.size);
    }

    let dominantGroup: string | null = null;
    let maxWeight = -1;
    for (const [grp, w] of groupWeights.entries()) {
      if (w > maxWeight) {
        maxWeight = w;
        dominantGroup = grp;
      }
    }

    result.set(t.tableId, {
      table: t,
      parties: members,
      guestsCount,
      wheelchairsCount,
      eldersCount,
      seatsUsed,
      dominantGroup,
      hasPinned,
      hasFeudMember,
    });
  }
  return result;
}
