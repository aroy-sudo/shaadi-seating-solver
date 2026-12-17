import type {
  CandidatePlan,
  Party,
  SeatingJob,
  ShaadiEvent,
  Table,
} from "./contracts";

export interface PinValidationResult {
  valid: boolean;
  reason?: string;
}

export interface DisruptionComparison {
  patchPartiesMoved: number;
  fullResolvePartiesMoved: number;
  partiesSaved: number;
  patchGuestsMoved: number;
  fullResolveGuestsMoved: number;
  guestsSaved: number;
}

export function partySeatCost(party: Party): number {
  return party.size + party.wheelchairs;
}

export function hasFeudBetween(a: Party, b: Party): boolean {
  return a.mustAvoid.includes(b.partyId) || b.mustAvoid.includes(a.partyId);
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
  assignments: Record<string, string>
): string[] {
  const reasons: string[] = [];

  if (party.pinnedTableId === table.tableId) {
    reasons.push(`Pinned to ${table.label} (locked VIP assignment)`);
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
    } else if (table.nearDraught || table.zone === "DRAUGHT") {
      reasons.push(
        `Cold draught warning near entrance for ${party.elders} elder${party.elders > 1 ? "s" : ""}`
      );
    }
  }

  if (party.vip && table.y <= 320) {
    reasons.push("Close sightline to Mandap & Stage for VIP party");
  }

  const sameGroupCount = tableParties.filter(
    (m) => m.partyId !== party.partyId && m.group === party.group
  ).length;
  if (sameGroupCount > 0) {
    reasons.push(
      `Clustered with ${sameGroupCount} other ${party.group.replace(/_/g, " ")} part${sameGroupCount === 1 ? "y" : "ies"}`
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
      `Balanced fit in ${table.zone.replace(/_/g, " ")} zone (${table.warmthScore} warmth)`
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
  fullResolveAssignments: Record<string, string>,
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

    const fullTid = fullResolveAssignments[party.partyId];
    if (fullTid && fullTid !== baseTid) {
      fullResolvePartiesMoved += 1;
      fullResolveGuestsMoved += party.size;
    }
  }

  return {
    patchPartiesMoved,
    fullResolvePartiesMoved,
    partiesSaved: Math.max(0, fullResolvePartiesMoved - patchPartiesMoved),
    patchGuestsMoved,
    fullResolveGuestsMoved,
    guestsSaved: Math.max(0, fullResolveGuestsMoved - patchGuestsMoved),
  };
}
