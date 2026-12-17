import type { ChangeDiff, MoveRecord, ShaadiEvent, Table } from "@/lib/contracts";
import type { TableOccupancySummary } from "@/lib/seatingUtils";
import { getMacroSideColor } from "@/lib/theme";

export type FloorplanLens =
  | "THERMAL"
  | "GROUPS"
  | "ACCESSIBILITY"
  | "FEUDS_MOVES";

export interface RepairFlags {
  isMovedTo: boolean;
  isMovedFrom: boolean;
  hasNewParty: boolean;
}

export interface TrimmedMoveArrow {
  startX: number;
  startY: number;
  ctrlX: number;
  ctrlY: number;
  endX: number;
  endY: number;
  pathD: string;
}

export interface FeudArc {
  key: string;
  from: Table;
  to: Table;
  sameTableCollision: boolean;
  emphasized: boolean;
  arrow: TrimmedMoveArrow;
}

export interface MoveArc {
  key: string;
  move: MoveRecord;
  fromTable: Table;
  toTable: Table;
  arrow: TrimmedMoveArrow;
}

const TABLE_ARROW_TRIM_RADIUS = 41;

export function getTableVisualStyle(
  table: Table,
  summary: TableOccupancySummary | undefined,
  lens: FloorplanLens,
  repair: RepairFlags
): { ringStroke: string; circleFill: string } {
  const seatsUsed = summary?.seatsUsed ?? 0;
  if (seatsUsed > table.capacity) {
    return { ringStroke: "#b91c1c", circleFill: "#fef2f2" };
  }

  if (lens === "THERMAL") {
    return {
      ringStroke: summary?.hasElderInDraught
        ? "#b91c1c"
        : table.zone === "WARM_HEATER"
        ? "#c27d18"
        : table.zone === "DRAUGHT" || table.nearDraught
        ? "#256d8c"
        : "#7a7367",
      circleFill: summary?.hasElderInDraught
        ? "#fff4f2"
        : table.zone === "WARM_HEATER"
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
        : summary?.hasPinned || summary?.hasVip
        ? "#c27d18"
        : "#b0a799",
      circleFill: table.wheelchairAccessible
        ? "#eaf9f2"
        : summary?.hasPinned || summary?.hasVip
        ? "#fff9ea"
        : "#faf8f4",
    };
  }

  if (lens === "FEUDS_MOVES") {
    return {
      ringStroke:
        repair.isMovedTo || repair.hasNewParty
          ? "#047857"
          : repair.isMovedFrom
          ? "#c27d18"
          : summary?.hasFeudMember
          ? "#8e2638"
          : "#989082",
      circleFill:
        repair.isMovedTo || repair.hasNewParty
          ? "#e6f8ef"
          : repair.isMovedFrom
          ? "#fff7e3"
          : "#ffffff",
    };
  }

  return { ringStroke: "#7a7367", circleFill: "#ffffff" };
}

/**
 * Computes a curved quadratic Bezier move arrow trimmed cleanly to stop just
 * outside both table chair rims, bowing opposite ways on reciprocal 2-table swaps.
 */
export function computeTrimmedMoveArrow(
  fromTable: Pick<Table, "tableId" | "x" | "y">,
  toTable: Pick<Table, "tableId" | "x" | "y">,
  arcIndex: number = 0,
  isBidirectionalSwap: boolean = false
): TrimmedMoveArrow {
  const dx = toTable.x - fromTable.x;
  const dy = toTable.y - fromTable.y;
  const dist = Math.hypot(dx, dy) || 1;
  // Unit perpendicular normal pointing consistently relative to chord direction
  const nx = -dy / dist;
  const ny = dx / dist;

  const baseBow = Math.min(84, Math.max(42, dist * 0.22)) + arcIndex * 24;
  // On swaps, keep opposite bow directions cleanly apart by bowing along chord normal
  const sign = isBidirectionalSwap ? 1 : ny <= 0 ? 1 : -1;
  const midX = (fromTable.x + toTable.x) / 2;
  const midY = (fromTable.y + toTable.y) / 2;
  const ctrlX = midX + nx * baseBow * sign;
  const ctrlY = midY + ny * baseBow * sign;

  // Quadratic Bezier tangent at t=0 is (ctrl - from); at t=1 is (to - ctrl)
  const startTanX = ctrlX - fromTable.x;
  const startTanY = ctrlY - fromTable.y;
  const startLen = Math.hypot(startTanX, startTanY) || 1;
  const trimStart = Math.min(TABLE_ARROW_TRIM_RADIUS, dist * 0.35);
  const startX = fromTable.x + (startTanX / startLen) * trimStart;
  const startY = fromTable.y + (startTanY / startLen) * trimStart;

  const endTanX = toTable.x - ctrlX;
  const endTanY = toTable.y - ctrlY;
  const endLen = Math.hypot(endTanX, endTanY) || 1;
  const trimEnd = Math.min(TABLE_ARROW_TRIM_RADIUS + 2, dist * 0.35);
  const endX = toTable.x - (endTanX / endLen) * trimEnd;
  const endY = toTable.y - (endTanY / endLen) * trimEnd;

  return {
    startX,
    startY,
    ctrlX,
    ctrlY,
    endX,
    endY,
    pathD: `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`,
  };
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
  const pairCounts = new Map<string, number>();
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
      const isSpotlightedFeud = Boolean(
        spotlightFeudPartyIds?.has(party.partyId) ||
          spotlightFeudPartyIds?.has(enemyId)
      );

      // Show focused/colliding arcs on any lens, and show ALL separated pairs on FEUDS_MOVES
      if (!sameTableCollision && !isFocused && lens !== "FEUDS_MOVES") {
        continue;
      }

      const emphasized =
        sameTableCollision ||
        isFocused ||
        (lens === "FEUDS_MOVES" && !focusTableId && isSpotlightedFeud);

      const [canonFrom, canonTo] =
        tableA.tableId <= tableB.tableId ? [tableA, tableB] : [tableB, tableA];
      const pairKey = `${canonFrom.tableId}|${canonTo.tableId}`;
      const feudIndex = pairCounts.get(pairKey) ?? 0;
      pairCounts.set(pairKey, feudIndex + 1);

      arcs.push({
        key,
        from: canonFrom,
        to: canonTo,
        sameTableCollision,
        emphasized,
        arrow: computeTrimmedMoveArrow(canonFrom, canonTo, feudIndex, false),
      });
    }
  }
  return arcs;
}

/** Precomputes non-overlapping Bezier move arcs from a ChangeDiff outside SVG render. */
export function buildMoveArcs(
  changeDiff: ChangeDiff | null | undefined,
  tablesById: Map<string, Table>
): MoveArc[] {
  if (!changeDiff || changeDiff.moves.length === 0) return [];

  const moveDirectionSet = new Set(
    changeDiff.moves.map((m) => `${m.fromTableId}->${m.toTableId}`)
  );
  const routeCounts = new Map<string, number>();
  const arcs: MoveArc[] = [];

  for (const move of changeDiff.moves) {
    const fromTable = tablesById.get(move.fromTableId);
    const toTable = tablesById.get(move.toTableId);
    if (!fromTable || !toTable) continue;

    const routeKey = `${move.fromTableId}->${move.toTableId}`;
    const count = routeCounts.get(routeKey) ?? 0;
    routeCounts.set(routeKey, count + 1);

    const isSwap = moveDirectionSet.has(`${move.toTableId}->${move.fromTableId}`);
    arcs.push({
      key: `${move.partyId}-${move.fromTableId}-${move.toTableId}`,
      move,
      fromTable,
      toTable,
      arrow: computeTrimmedMoveArrow(fromTable, toTable, count, isSwap),
    });
  }

  return arcs;
}
