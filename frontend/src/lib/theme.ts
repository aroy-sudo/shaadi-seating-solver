import type { Party, SolverStrategy, Table, TableZone } from "./contracts";
import { partySeatCost } from "./seatingUtils";

export const ZONE_STYLES: Record<
  TableZone,
  { label: string; badgeClass: string }
> = {
  WARM_HEATER: {
    label: "Heater Zone",
    badgeClass: "bg-[#fef5e2] text-[#8a5105] border border-[#efd29a]",
  },
  NEUTRAL: {
    label: "Neutral Zone",
    badgeClass: "bg-[#ece6da] text-[#434c47] border border-[#d6cdbd]",
  },
  DRAUGHT: {
    label: "Draught Zone",
    badgeClass: "bg-[#e7f4fb] text-[#0c5679] border border-[#b6ddf1]",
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
    label: "Immediate Family & VIP",
    short: "VIP",
    color: "#c27d18",
    bg: "bg-[#fef5e2]",
    text: "text-[#8a5105]",
    border: "border-[#efd29a]",
  },
  GROOM_FAMILY: {
    label: "Groom Family",
    short: "Groom Side",
    color: "#294c7a",
    bg: "bg-[#eaf0f7]",
    text: "text-[#1e3a5f]",
    border: "border-[#bdd0e4]",
  },
  BRIDE_FAMILY: {
    label: "Bride Family",
    short: "Bride Side",
    color: "#8e2638",
    bg: "bg-[#fae9ec]",
    text: "text-[#751d2d]",
    border: "border-[#e7bbc3]",
  },
  GROOM_EXTENDED: {
    label: "Groom Extended",
    short: "Groom Side",
    color: "#365c8d",
    bg: "bg-[#edf2f8]",
    text: "text-[#254268]",
    border: "border-[#c3d3e6]",
  },
  BRIDE_EXTENDED: {
    label: "Bride Extended",
    short: "Bride Side",
    color: "#a13b4d",
    bg: "bg-[#fbecef]",
    text: "text-[#7f2636]",
    border: "border-[#ebc2ca]",
  },
  GROOM_FRIENDS: {
    label: "Groom Friends",
    short: "Friends",
    color: "#1b5e50",
    bg: "bg-[#e7f3ef]",
    text: "text-[#13463b]",
    border: "border-[#b5d8cd]",
  },
  BRIDE_FRIENDS: {
    label: "Bride Friends",
    short: "Friends",
    color: "#1b5e50",
    bg: "bg-[#e7f3ef]",
    text: "text-[#13463b]",
    border: "border-[#b5d8cd]",
  },
  COLLEAGUES: {
    label: "Colleagues & Work",
    short: "Colleagues",
    color: "#525e58",
    bg: "bg-[#eef0ee]",
    text: "text-[#38413c]",
    border: "border-[#ccd1ce]",
  },
};

export function getGroupStyle(group: string): GroupStyle {
  return (
    GROUP_STYLES[group] ?? {
      label: group.replace(/_/g, " "),
      short: group,
      color: "#525e58",
      bg: "bg-[#ece6da]",
      text: "text-[#38413c]",
      border: "border-[#d6cdbd]",
    }
  );
}

/** 4 cohesive heritage wedding tones for the clean top-view Family Sides lens. */
export function getMacroSideColor(group: string): string {
  if (group === "VIP_FAMILY") return "#c27d18"; // Antique Gold
  if (group === "GROOM_FAMILY" || group === "GROOM_EXTENDED") return "#294c7a"; // Royal Slate Navy
  if (group === "BRIDE_FAMILY" || group === "BRIDE_EXTENDED") return "#8e2638"; // Regal Burgundy
  if (group === "GROOM_FRIENDS" || group === "BRIDE_FRIENDS") return "#1b5e50"; // Deep Emerald Sage
  return "#5e6862"; // Warm Pewter Slate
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
    title: "Family Cohesion",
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
  hasVip: boolean;
  hasFeudMember: boolean;
  hasElderInDraught: boolean;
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
    let hasVip = false;
    let hasFeudMember = false;
    const groupWeights = new Map<string, number>();

    for (const p of members) {
      guestsCount += p.size;
      wheelchairsCount += p.wheelchairs;
      eldersCount += p.elders;
      seatsUsed += partySeatCost(p);
      if (p.pinnedTableId === t.tableId) hasPinned = true;
      if (p.vip) hasVip = true;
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
      hasVip,
      hasFeudMember,
      hasElderInDraught:
        eldersCount > 0 && (t.nearDraught || t.zone === "DRAUGHT"),
    });
  }
  return result;
}
