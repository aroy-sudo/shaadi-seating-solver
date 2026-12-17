import type { SolverStrategy, TableZone } from "./contracts";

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

export function getMacroSideTint(group: string): string {
  if (group === "VIP_FAMILY") return "#fef3d6";
  if (group === "GROOM_FAMILY" || group === "GROOM_EXTENDED") return "#e8eef8";
  if (group === "BRIDE_FAMILY" || group === "BRIDE_EXTENDED") return "#fae8ec";
  if (group === "GROOM_FRIENDS" || group === "BRIDE_FRIENDS") return "#e4f4ee";
  return "#eef0ef";
}

export const DEFAULT_STRATEGY: SolverStrategy = "BALANCED";

export const STRATEGY_ORDER: string[] = [
  "BALANCED",
  "WARMTH_FIRST",
  "FAMILY_FIRST",
  "FAST_LOCAL_PATCH",
  "FULL_MIN_DISRUPTION",
];

export const STRATEGY_META: Record<
  SolverStrategy | string,
  { title: string; subtitle: string; badge: string }
> = {
  BALANCED: {
    title: "Balanced Mix",
    subtitle: "Best all-round mix of heated seats for elders, front VIP seats, and keeping families together",
    badge: "Default",
  },
  WARMTH_FIRST: {
    title: "Keep Elders Warm",
    subtitle: "Puts as many elders as possible near patio heaters and away from cold doors",
    badge: "Warmth Priority",
  },
  FAMILY_FIRST: {
    title: "Keep Families Close",
    subtitle: "Seats extended family and friend groups next to each other first",
    badge: "Family Priority",
  },
  FAST_LOCAL_PATCH: {
    title: "Quick Swap",
    subtitle: "Seats late arrivals by moving only the fewest nearby tables",
    badge: "Low Disruption",
  },
  FULL_MIN_DISRUPTION: {
    title: "Full Rebalance",
    subtitle: "Re-optimizes the hall while keeping existing moves as low as possible",
    badge: "Smart Rebalance",
  },
};
