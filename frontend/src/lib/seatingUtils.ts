import type {
  CandidatePlan,
  Party,
  SeatingJob,
  ShaadiEvent,
  Table,
} from "./contracts";
import { getGroupStyle, ZONE_STYLES } from "./theme";

export interface PinValidationResult {
  valid: boolean;
  reason?: string;
}

export interface DisruptionComparison {
  patchPartiesMoved: number;
  fullResolvePartiesMoved: number | null;
  partiesSaved: number | null;
  patchGuestsMoved: number;
  fullResolveGuestsMoved: number | null;
  guestsSaved: number | null;
}

export interface EventConstraintStats {
  totalGuests: number;
  totalWheelchairs: number;
  totalCapacity: number;
  warmSeatsCapacity: number;
  elderSeatCost: number;
  warmDeficit: number;
  eldersInDraughtCount: number;
  firstDraughtElderTableId: string | null;
  totalFeudPairs: number;
  accessibleTableCount: number;
}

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

export function partySeatCost(party: Party): number {
  return party.size + party.wheelchairs;
}

/** Formats plain-English party headcount without cryptic g/w/e abbreviations. */
export function formatPartyCounts(
  party: Pick<Party, "size" | "elders" | "wheelchairs">,
  options: { includeElders?: boolean } = {}
): string {
  const { includeElders = true } = options;
  const guestPart = `${party.size} ${party.size === 1 ? "guest" : "guests"}`;
  const wcPart =
    party.wheelchairs > 0
      ? ` + ${party.wheelchairs} ${
          party.wheelchairs === 1 ? "wheelchair" : "wheelchairs"
        }`
      : "";
  const elderPart =
    includeElders && party.elders > 0
      ? `, ${party.elders} ${party.elders === 1 ? "elder" : "elders"}`
      : "";
  return `${guestPart}${wcPart}${elderPart}`;
}

export function isDraughtTable(
  table: Pick<Table, "nearDraught" | "zone">
): boolean {
  return Boolean(table.nearDraught || table.zone === "DRAUGHT");
}

export function hasFeudBetween(a: Party, b: Party): boolean {
  return a.mustAvoid.includes(b.partyId) || b.mustAvoid.includes(a.partyId);
}

export function countDistinctFeudPairs(parties: Party[]): number {
  const seen = new Set<string>();
  for (const p of parties) {
    for (const enemyId of p.mustAvoid) {
      seen.add([p.partyId, enemyId].sort().join("|"));
    }
  }
  return seen.size;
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
      hasElderInDraught: eldersCount > 0 && isDraughtTable(t),
    });
  }
  return result;
}

export function computeEventConstraintStats(
  event: ShaadiEvent,
  plan: CandidatePlan | null | undefined
): EventConstraintStats {
  const tablesById = new Map(event.tables.map((t) => [t.tableId, t]));
  const totalGuests = event.parties.reduce((s, p) => s + p.size, 0);
  const totalWheelchairs = event.parties.reduce((s, p) => s + p.wheelchairs, 0);
  const totalCapacity = event.tables.reduce((s, t) => s + t.capacity, 0);
  const warmSeatsCapacity = event.tables
    .filter((t) => t.zone === "WARM_HEATER")
    .reduce((s, t) => s + t.capacity, 0);
  const accessibleTableCount = event.tables.filter(
    (t) => t.wheelchairAccessible
  ).length;
  const elderSeatCost = event.parties
    .filter((p) => p.elders > 0)
    .reduce((s, p) => s + partySeatCost(p), 0);

  let eldersInDraughtCount = 0;
  let firstDraughtElderTableId: string | null = null;
  if (plan) {
    for (const p of event.parties) {
      if (p.elders <= 0) continue;
      const tid = plan.assignments[p.partyId];
      const t = tid ? tablesById.get(tid) : undefined;
      if (t && isDraughtTable(t)) {
        eldersInDraughtCount += p.elders;
        if (!firstDraughtElderTableId) {
          firstDraughtElderTableId = t.tableId;
        }
      }
    }
  }

  return {
    totalGuests,
    totalWheelchairs,
    totalCapacity,
    warmSeatsCapacity,
    elderSeatCost,
    warmDeficit: Math.max(0, elderSeatCost - warmSeatsCapacity),
    eldersInDraughtCount,
    firstDraughtElderTableId,
    totalFeudPairs: countDistinctFeudPairs(event.parties),
    accessibleTableCount,
  };
}

export function resolveCandidatePlan(
  job: SeatingJob | null | undefined,
  preferredStrategy?: string
): CandidatePlan | null {
  if (!job) return null;
  if (preferredStrategy && job.candidates[preferredStrategy]) {
    return job.candidates[preferredStrategy];
  }
  if (job.selectedStrategy && job.candidates[job.selectedStrategy]) {
    return job.candidates[job.selectedStrategy];
  }
  return job.candidates.BALANCED ?? Object.values(job.candidates)[0] ?? null;
}

export function canPinPartyToTable(
  party: Party,
  targetTable: Table,
  allParties: Party[],
  assignments: Record<string, string>
): PinValidationResult {
  if (party.wheelchairs > 0 && !targetTable.wheelchairAccessible) {
    return {
      valid: false,
      reason: "Requires a wheelchair-accessible wide-aisle table",
    };
  }

  const othersAtTable = allParties.filter(
    (other) =>
      other.partyId !== party.partyId &&
      assignments[other.partyId] === targetTable.tableId
  );

  for (const other of othersAtTable) {
    if (hasFeudBetween(party, other)) {
      return {
        valid: false,
        reason: `Feud with ${other.name}`,
      };
    }
  }

  const usedByOthers = othersAtTable.reduce(
    (sum, other) => sum + partySeatCost(other),
    0
  );
  const needed = partySeatCost(party);
  if (usedByOthers + needed > targetTable.capacity) {
    return {
      valid: false,
      reason: `Exceeds table capacity (${usedByOthers + needed}/${targetTable.capacity} Seat Cost)`,
    };
  }

  return { valid: true };
}

export function buildWhyThisTableReasons(
  party: Party,
  table: Table,
  tableParties: Party[],
  allPartiesById: Map<string, Party>,
  assignments: Record<string, string>,
  vipSightlineMaxY: number = 320
): string[] {
  const reasons: string[] = [];

  if (party.pinnedTableId === table.tableId) {
    reasons.push(`Pinned to ${table.label} (VIP Pinned Table)`);
  }

  if (party.wheelchairs > 0) {
    reasons.push(
      table.wheelchairAccessible
        ? `Wide-aisle wheelchair access (+${party.wheelchairs} Wheelchair Buffer${party.wheelchairs > 1 ? "s" : ""})`
        : "Warning: seated at non-accessible table"
    );
  }

  if (party.elders > 0) {
    if (table.zone === "WARM_HEATER") {
      reasons.push(
        `Warm heater zone (score ${table.warmthScore}) keeps ${party.elders} elder${party.elders > 1 ? "s" : ""} comfortable`
      );
    } else if (isDraughtTable(table)) {
      reasons.push(
        `Cold draught exposure (${party.elders} elder${party.elders > 1 ? "s" : ""}) due to overflow from warmer seats`
      );
    }
  }

  if (party.vip && table.y <= vipSightlineMaxY) {
    reasons.push("Close sightline to Mandap & Stage for VIP party");
  }

  const sameGroupCount = tableParties.filter(
    (m) => m.partyId !== party.partyId && m.group === party.group
  ).length;
  if (sameGroupCount > 0) {
    reasons.push(
      `Cohesion with ${sameGroupCount} other ${getGroupStyle(party.group).label} part${sameGroupCount === 1 ? "y" : "ies"}`
    );
  }

  if (party.mustAvoid.length > 0) {
    const separatedNames = party.mustAvoid
      .map((enemyId) => {
        const enemy = allPartiesById.get(enemyId);
        const enemyTid = assignments[enemyId];
        if (!enemy || !enemyTid || enemyTid === table.tableId) return null;
        return `${enemy.name} (${enemyTid})`;
      })
      .filter((item): item is string => Boolean(item));

    if (separatedNames.length > 0) {
      reasons.push(`Separated from ${separatedNames.join(", ")}`);
    }
  }

  if (reasons.length === 0) {
    reasons.push(
      `Balanced fit in ${ZONE_STYLES[table.zone].label} (${table.warmthScore} warmth)`
    );
  }

  return reasons;
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (
    str.includes(",") ||
    str.includes('"') ||
    str.includes("\n") ||
    str.includes("\r")
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportSeatingCsv(
  event: ShaadiEvent,
  plan: CandidatePlan
): string {
  const tablesById = new Map(event.tables.map((t) => [t.tableId, t]));
  const partiesById = new Map(event.parties.map((p) => [p.partyId, p]));

  const header = [
    "Table ID",
    "Table Label",
    "Thermal Zone",
    "Wheelchair Accessible",
    "Party ID",
    "Party Name",
    "Social Group",
    "Guests",
    "Wheelchair Buffers",
    "Seat Cost",
    "Elders",
    "VIP",
    "Pinned",
    "Feuds",
  ].join(",");

  const rows = event.parties
    .map((party) => {
      const tid = plan.assignments[party.partyId] ?? "UNASSIGNED";
      const table = tablesById.get(tid);
      const feudNames = party.mustAvoid
        .map((id) => partiesById.get(id)?.name ?? id)
        .join("; ");
      return {
        sortKey: `${tid.padStart(6, "0")}-${party.partyId}`,
        line: [
          tid,
          table?.label ?? "Unassigned",
          table?.zone ?? "",
          table ? (table.wheelchairAccessible ? "Yes" : "No") : "",
          party.partyId,
          party.name,
          party.group,
          party.size,
          party.wheelchairs,
          partySeatCost(party),
          party.elders,
          party.vip ? "Yes" : "No",
          party.pinnedTableId ?? "No",
          feudNames,
        ]
          .map(escapeCsvCell)
          .join(","),
      };
    })
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .map((row) => row.line);

  return [header, ...rows].join("\n");
}

export function computeDisruptionComparison(
  patchAssignments: Record<string, string>,
  fullResolveAssignments: Record<string, string> | null | undefined,
  baseAssignments: Record<string, string>,
  parties: Party[],
  addedPartyIds: Set<string> = new Set()
): DisruptionComparison {
  let patchPartiesMoved = 0;
  let patchGuestsMoved = 0;
  let fullResolvePartiesMoved = 0;
  let fullResolveGuestsMoved = 0;

  for (const party of parties) {
    if (addedPartyIds.has(party.partyId)) continue;
    const baseTid = baseAssignments[party.partyId];
    if (!baseTid) continue;

    const patchTid = patchAssignments[party.partyId];
    if (patchTid && patchTid !== baseTid) {
      patchPartiesMoved += 1;
      patchGuestsMoved += party.size;
    }

    if (fullResolveAssignments) {
      const fullTid = fullResolveAssignments[party.partyId];
      if (fullTid && fullTid !== baseTid) {
        fullResolvePartiesMoved += 1;
        fullResolveGuestsMoved += party.size;
      }
    }
  }

  return {
    patchPartiesMoved,
    fullResolvePartiesMoved: fullResolveAssignments
      ? fullResolvePartiesMoved
      : null,
    partiesSaved: fullResolveAssignments
      ? Math.max(0, fullResolvePartiesMoved - patchPartiesMoved)
      : null,
    patchGuestsMoved,
    fullResolveGuestsMoved: fullResolveAssignments
      ? fullResolveGuestsMoved
      : null,
    guestsSaved: fullResolveAssignments
      ? Math.max(0, fullResolveGuestsMoved - patchGuestsMoved)
      : null,
  };
}
