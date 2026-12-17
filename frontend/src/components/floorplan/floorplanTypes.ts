import type { ShaadiEvent, Table } from "@/lib/contracts";
import { getMacroSideColor, type TableOccupancySummary } from "@/lib/theme";

export type FloorplanLens =
  | "THERMAL"
  | "GROUPS"
  | "ACCESSIBILITY"
  | "FEUDS_MOVES";

export interface FeudArc {
  key: string;
  from: Table;
  to: Table;
  partyAName: string;
  partyBName: string;
  sameTableCollision: boolean;
}

export function getTableVisualStyle(
  table: Table,
  summary: TableOccupancySummary | undefined,
  lens: FloorplanLens,
  isMovedTo: boolean,
  isMovedFrom: boolean,
  hasNewParty: boolean
): { ringStroke: string; circleFill: string } {
  const seatsUsed = summary?.seatsUsed ?? 0;
  if (seatsUsed > table.capacity) {
    return { ringStroke: "#b91c1c", circleFill: "#fef2f2" };
  }

  if (lens === "THERMAL") {
    return {
      ringStroke:
        table.zone === "WARM_HEATER"
          ? "#c27d18"
          : table.zone === "DRAUGHT" || table.nearDraught
          ? "#256d8c"
          : "#7a7367",
      circleFill:
        table.zone === "WARM_HEATER"
          ? "#fff9ea"
          : table.zone === "DRAUGHT" || table.nearDraught
          ? "#ebf6fc"
          : "#ffffff",
    };
  }

  if (lens === "GROUPS" && summary?.dominantGroup) {
    return {
      ringStroke: getMacroSideColor(summary.dominantGroup),
      circleFill: "#ffffff",
    };
  }

  if (lens === "ACCESSIBILITY") {
    return {
      ringStroke: table.wheelchairAccessible
        ? "#047857"
        : summary?.hasPinned
        ? "#c27d18"
        : "#b0a799",
      circleFill: table.wheelchairAccessible
        ? "#eaf9f2"
        : summary?.hasPinned
        ? "#fff9ea"
        : "#faf8f4",
    };
  }

  if (lens === "FEUDS_MOVES") {
    return {
      ringStroke:
        isMovedTo || hasNewParty
          ? "#047857"
          : isMovedFrom
          ? "#c27d18"
          : "#989082",
      circleFill:
        isMovedTo || hasNewParty
          ? "#e6f8ef"
          : isMovedFrom
          ? "#fff7e3"
          : "#ffffff",
    };
  }

  return { ringStroke: "#7a7367", circleFill: "#ffffff" };
}

export function buildFeudArcs(
  event: ShaadiEvent,
  assignments: Record<string, string>,
  tablesById: Map<string, Table>,
  lens: FloorplanLens,
  focusTableId: string | null,
  spotlightFeudPartyIds?: Set<string>
): FeudArc[] {
  const seen = new Set<string>();
  const arcs: FeudArc[] = [];
  const partiesById = new Map(event.parties.map((p) => [p.partyId, p]));

  for (const party of event.parties) {
    const tidA = assignments[party.partyId];
    const tableA = tidA ? tablesById.get(tidA) : undefined;
    if (!tableA) continue;

    for (const enemyId of party.mustAvoid) {
      const key = [party.partyId, enemyId].sort().join("|");
      if (seen.has(key)) continue;
      seen.add(key);

      const enemy = partiesById.get(enemyId);
      const tidB = assignments[enemyId];
      const tableB = tidB ? tablesById.get(tidB) : undefined;
      if (!enemy || !tableB) continue;

      const sameTableCollision = tableA.tableId === tableB.tableId;
      const isFocused =
        focusTableId === tableA.tableId || focusTableId === tableB.tableId;
      const isSpotlightedFeud =
        lens === "FEUDS_MOVES" &&
        !focusTableId &&
        (spotlightFeudPartyIds?.has(party.partyId) ||
          spotlightFeudPartyIds?.has(enemyId));

      if (!sameTableCollision && !isFocused && !isSpotlightedFeud) continue;

      arcs.push({
        key,
        from: tableA,
        to: tableB,
        partyAName: party.name,
        partyBName: enemy.name,
        sameTableCollision,
      });
    }
  }
  return arcs;
}
