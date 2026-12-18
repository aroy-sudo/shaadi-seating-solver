import type {
  CandidateMetrics,
  CandidatePlan,
  ChangeDiff,
  MoveRecord,
  Party,
  ShaadiEvent,
  SolverStrategy,
  Table,
} from "../contracts";
import {
  hasFeudBetween,
  isDraughtTable,
  partySeatCost,
} from "../seatingUtils";

export interface SolverWeights {
  warmth: number;
  family: number;
  vip: number;
}

class TableTracker {
  readonly assignments: Record<string, string> = {};
  private readonly usedByTable = new Map<string, number>();
  private readonly membersByTable = new Map<string, Set<string>>();

  constructor(private readonly partiesById: Map<string, Party>) {}

  canPlace(party: Party, table: Table): boolean {
    if (party.pinnedTableId && party.pinnedTableId !== table.tableId) {
      return false;
    }
    if (party.wheelchairs > 0 && !table.wheelchairAccessible) {
      return false;
    }
    const used = this.usedByTable.get(table.tableId) ?? 0;
    if (used + partySeatCost(party) > table.capacity) {
      return false;
    }
    const members = this.membersByTable.get(table.tableId);
    if (members) {
      for (const mId of members) {
        const other = this.partiesById.get(mId);
        if (other && hasFeudBetween(party, other)) return false;
      }
    }
    return true;
  }

  place(party: Party, tableId: string) {
    this.assignments[party.partyId] = tableId;
    this.usedByTable.set(
      tableId,
      (this.usedByTable.get(tableId) ?? 0) + partySeatCost(party)
    );
    const set = this.membersByTable.get(tableId) ?? new Set<string>();
    set.add(party.partyId);
    this.membersByTable.set(tableId, set);
  }

  remove(party: Party, tableId: string) {
    delete this.assignments[party.partyId];
    this.usedByTable.set(
      tableId,
      Math.max(0, (this.usedByTable.get(tableId) ?? 0) - partySeatCost(party))
    );
    this.membersByTable.get(tableId)?.delete(party.partyId);
  }

  memberIds(tableId: string): string[] {
    return Array.from(this.membersByTable.get(tableId) ?? []);
  }

  sameGroupCount(tableId: string, group: string): number {
    let count = 0;
    for (const mId of this.memberIds(tableId)) {
      if (this.partiesById.get(mId)?.group === group) count += 1;
    }
    return count;
  }
}

export function computeMetrics(
  event: ShaadiEvent,
  assignments: Record<string, string>
): { metrics: CandidateMetrics; hardViolations: number; vipProximityPct: number } {
  const tablesById = new Map(event.tables.map((t) => [t.tableId, t]));
  const frontRowY = event.tables.reduce(
    (minY, t) => Math.min(minY, t.y),
    Infinity
  );
  const resolvedFrontY = Number.isFinite(frontRowY) ? frontRowY : 190;
  const tableOccupancy = new Map<string, number>();
  const tableMembers = new Map<string, Party[]>();

  let hardViolations = 0;
  let totalElders = 0;
  let eldersInWarm = 0;
  let totalWheelchairParties = 0;
  let wheelchairCompliant = 0;
  let totalSeatsUsed = 0;
  let vipParties = 0;
  let vipProximitySum = 0;

  for (const p of event.parties) {
    totalElders += p.elders;
    totalSeatsUsed += partySeatCost(p);
    if (p.wheelchairs > 0) totalWheelchairParties += 1;
    if (p.vip) vipParties += 1;

    const tid = assignments[p.partyId];
    const table = tid ? tablesById.get(tid) : undefined;
    if (!table) {
      hardViolations += 1;
      continue;
    }

    if (p.pinnedTableId && p.pinnedTableId !== tid) {
      hardViolations += 1;
    }

    if (p.wheelchairs > 0) {
      if (table.wheelchairAccessible) {
        wheelchairCompliant += 1;
      } else {
        hardViolations += 1;
      }
    }

    if (table.zone === "WARM_HEATER") {
      eldersInWarm += p.elders;
    }
    if (p.vip) {
      const distRatio = Math.max(
        0,
        1 -
          Math.max(0, table.y - resolvedFrontY) /
            Math.max(1, event.venue.height - resolvedFrontY)
      );
      vipProximitySum += distRatio * 100;
    }

    tableOccupancy.set(tid, (tableOccupancy.get(tid) ?? 0) + partySeatCost(p));
    const members = tableMembers.get(tid) ?? [];
    members.push(p);
    tableMembers.set(tid, members);
  }

  for (const [tid, used] of tableOccupancy.entries()) {
    const cap = tablesById.get(tid)?.capacity ?? 0;
    if (used > cap) {
      hardViolations += 1;
    }
  }

  const feudPairs = new Set<string>();
  const violatedPairs = new Set<string>();
  for (const p of event.parties) {
    const tid = assignments[p.partyId];
    for (const avoidId of p.mustAvoid) {
      const key = [p.partyId, avoidId].sort().join("|");
      feudPairs.add(key);
      if (tid && assignments[avoidId] === tid) {
        violatedPairs.add(key);
      }
    }
  }
  hardViolations += violatedPairs.size;

  const groupCounts = new Map<string, number>();
  for (const p of event.parties) {
    groupCounts.set(p.group, (groupCounts.get(p.group) ?? 0) + 1);
  }
  let cohesiveParties = 0;
  for (const members of tableMembers.values()) {
    const localCounts = new Map<string, number>();
    for (const m of members) {
      localCounts.set(m.group, (localCounts.get(m.group) ?? 0) + 1);
    }
    for (const m of members) {
      if ((localCounts.get(m.group) ?? 0) >= 2 || (groupCounts.get(m.group) ?? 0) === 1) {
        cohesiveParties += 1;
      }
    }
  }

  const totalCapacity = event.tables.reduce((acc, t) => acc + t.capacity, 0);
  const eldersInWarmZonePct =
    totalElders > 0 ? Number(((eldersInWarm / totalElders) * 100).toFixed(1)) : 100.0;
  const wheelchairCompliancePct =
    totalWheelchairParties > 0
      ? Number(((wheelchairCompliant / totalWheelchairParties) * 100).toFixed(1))
      : 100.0;
  const feudsSeparatedPct =
    feudPairs.size > 0
      ? Number((((feudPairs.size - violatedPairs.size) / feudPairs.size) * 100).toFixed(1))
      : 100.0;
  const familyCohesionPct =
    event.parties.length > 0
      ? Number(((cohesiveParties / event.parties.length) * 100).toFixed(1))
      : 100.0;
  const vipProximityPct = vipParties > 0 ? vipProximitySum / vipParties : 100;

  return {
    hardViolations,
    vipProximityPct,
    metrics: {
      eldersInWarmZonePct,
      wheelchairCompliancePct,
      feudsSeparatedPct,
      familyCohesionPct,
      seatsUsed: totalSeatsUsed,
      totalCapacity,
    },
  };
}

function scoreTableForParty(
  party: Party,
  table: Table,
  tracker: TableTracker,
  weights: SolverWeights,
  frontRowY: number,
  preferredTableId?: string
): number {
  let score = 0;
  if (preferredTableId && preferredTableId === table.tableId) {
    score += 180;
  }
  const elderFactor = party.elders > 0 ? 1 + party.elders * 0.5 : 0.15;
  score += weights.warmth * table.warmthScore * elderFactor;
  if (party.elders > 0 && isDraughtTable(table)) {
    score -= weights.warmth * 90;
  }
  if (party.vip) {
    const stageDistPenalty = Math.max(0, (table.y - frontRowY) / 10);
    score += weights.vip * (50 - stageDistPenalty);
  }
  score += weights.family * tracker.sameGroupCount(table.tableId, party.group) * 45;
  if (party.wheelchairs === 0 && table.wheelchairAccessible) {
    score -= 6;
  }
  return score;
}

function tryPlaceWithSingleSwap(
  party: Party,
  event: ShaadiEvent,
  tracker: TableTracker,
  partiesById: Map<string, Party>,
  weights: SolverWeights,
  frontRowY: number,
  protectedIds: Set<string>,
  preferredAssignments?: Record<string, string>
): { placedTable: Table; relocatedParty: Party; relocatedTo: Table } | null {
  for (const table of event.tables) {
    if (party.wheelchairs > 0 && !table.wheelchairAccessible) continue;
    if (party.pinnedTableId && party.pinnedTableId !== table.tableId) continue;

    const candidates = tracker
      .memberIds(table.tableId)
      .map((id) => partiesById.get(id))
      .filter(
        (p): p is Party =>
          Boolean(p && !p.pinnedTableId && !protectedIds.has(p.partyId))
      )
      .sort((a, b) => a.size - b.size);

    for (const evict of candidates) {
      tracker.remove(evict, table.tableId);
      if (tracker.canPlace(party, table)) {
        let altTable: Table | null = null;
        let altScore = -Infinity;
        for (const candidateAlt of event.tables) {
          if (candidateAlt.tableId === table.tableId) continue;
          if (!tracker.canPlace(evict, candidateAlt)) continue;
          const s = scoreTableForParty(
            evict,
            candidateAlt,
            tracker,
            weights,
            frontRowY,
            preferredAssignments?.[evict.partyId]
          );
          if (s > altScore) {
            altScore = s;
            altTable = candidateAlt;
          }
        }
        if (altTable) {
          tracker.place(evict, altTable.tableId);
          tracker.place(party, table.tableId);
          return {
            placedTable: table,
            relocatedParty: evict,
            relocatedTo: altTable,
          };
        }
      }
      tracker.place(evict, table.tableId);
    }
  }
  return null;
}

export function greedySolve(
  event: ShaadiEvent,
  weights: SolverWeights,
  strategy: SolverStrategy,
  baseAssignments?: Record<string, string>
): CandidatePlan {
  const partiesById = new Map(event.parties.map((p) => [p.partyId, p]));
  const tablesById = new Map(event.tables.map((t) => [t.tableId, t]));
  const frontRowY = event.tables.reduce(
    (minY, t) => Math.min(minY, t.y),
    190
  );
  const tracker = new TableTracker(partiesById);

  const ordered = [...event.parties].sort((a, b) => {
    if (Boolean(a.pinnedTableId) !== Boolean(b.pinnedTableId)) {
      return a.pinnedTableId ? -1 : 1;
    }
    if ((a.wheelchairs > 0) !== (b.wheelchairs > 0)) {
      return a.wheelchairs > 0 ? -1 : 1;
    }
    if (baseAssignments) {
      const aHasBase = Boolean(baseAssignments[a.partyId]);
      const bHasBase = Boolean(baseAssignments[b.partyId]);
      if (aHasBase !== bHasBase) return aHasBase ? -1 : 1;
    }
    if (strategy === "WARMTH_FIRST" || (strategy === "BALANCED" && weights.warmth >= 0.5)) {
      if (b.elders !== a.elders) return b.elders - a.elders;
    }
    if (strategy === "FAMILY_FIRST" || (strategy === "BALANCED" && weights.family > weights.warmth)) {
      if (a.group !== b.group) return a.group.localeCompare(b.group);
    }
    if (strategy === "BALANCED") {
      const aScore = a.elders * weights.warmth + (a.vip ? 1 : 0) * weights.vip;
      const bScore = b.elders * weights.warmth + (b.vip ? 1 : 0) * weights.vip;
      if (Math.abs(bScore - aScore) > 0.05) return bScore - aScore;
    }
    if (b.mustAvoid.length !== a.mustAvoid.length) {
      return b.mustAvoid.length - a.mustAvoid.length;
    }
    return b.size - a.size;
  });

  for (const party of ordered) {
    if (party.pinnedTableId && tablesById.has(party.pinnedTableId)) {
      const pinTable = tablesById.get(party.pinnedTableId)!;
      if (tracker.canPlace(party, pinTable)) {
        tracker.place(party, pinTable.tableId);
        continue;
      }
    }

    let bestTable: Table | null = null;
    let bestScore = -Infinity;
    for (const table of event.tables) {
      if (!tracker.canPlace(party, table)) continue;
      const s = scoreTableForParty(
        party,
        table,
        tracker,
        weights,
        frontRowY,
        baseAssignments?.[party.partyId]
      );
      if (s > bestScore) {
        bestScore = s;
        bestTable = table;
      }
    }

    if (bestTable) {
      tracker.place(party, bestTable.tableId);
    } else {
      tryPlaceWithSingleSwap(
        party,
        event,
        tracker,
        partiesById,
        weights,
        frontRowY,
        new Set(),
        baseAssignments
      );
    }
  }

  const { metrics, hardViolations, vipProximityPct } = computeMetrics(
    event,
    tracker.assignments
  );
  const score = Number(
    (
      metrics.eldersInWarmZonePct * weights.warmth +
      metrics.familyCohesionPct * weights.family +
      vipProximityPct * weights.vip
    ).toFixed(1)
  );

  return {
    strategy,
    score,
    hardViolations,
    metrics,
    assignments: tracker.assignments,
  };
}

function buildChangeDiff(
  parties: Party[],
  newAssignments: Record<string, string>,
  baseAssignments: Record<string, string>,
  addedPartyIds: Set<string>,
  moveReasons: Map<string, string>,
  fallbackReason: string,
  escalationTriggered: boolean
): ChangeDiff {
  const moves: MoveRecord[] = [];
  let existingGuestsMoved = 0;
  let existingPartiesMoved = 0;
  let newGuestsSeated = 0;

  for (const p of parties) {
    const newTid = newAssignments[p.partyId];
    if (!newTid) continue;
    if (addedPartyIds.has(p.partyId)) {
      newGuestsSeated += p.size;
      continue;
    }
    const oldTid = baseAssignments[p.partyId];
    if (oldTid && oldTid !== newTid) {
      existingPartiesMoved += 1;
      existingGuestsMoved += p.size;
      moves.push({
        partyId: p.partyId,
        partyName: p.name,
        size: p.size,
        fromTableId: oldTid,
        toTableId: newTid,
        reason: moveReasons.get(p.partyId) ?? fallbackReason,
      });
    }
  }

  return {
    newGuestsSeated,
    existingGuestsMoved,
    existingPartiesMoved,
    escalationTriggered,
    moves,
  };
}

function computePatchScore(
  metrics: CandidateMetrics,
  existingPartiesMoved: number
): number {
  return Number(
    (
      metrics.eldersInWarmZonePct * 0.4 +
      metrics.familyCohesionPct * 0.4 +
      Math.max(0, 100 - existingPartiesMoved * 5) * 0.2
    ).toFixed(1)
  );
}

export function patchFromBase(
  event: ShaadiEvent,
  baseAssignments: Record<string, string>,
  addedPartyIds: Set<string>,
  updatedPartyReasons: Map<string, string>
): { plan: CandidatePlan; diff: ChangeDiff } {
  const partiesById = new Map(event.parties.map((p) => [p.partyId, p]));
  const tablesById = new Map(event.tables.map((t) => [t.tableId, t]));
  const frontRowY = event.tables.reduce(
    (minY, t) => Math.min(minY, t.y),
    190
  );
  const tracker = new TableTracker(partiesById);
  const displaced: { party: Party; reason: string }[] = [];

  // Anchor pinned parties first so unpinned roommates never occupy their reserved seat slots
  const existingPrioritized = [...event.parties]
    .filter((p) => !addedPartyIds.has(p.partyId))
    .sort((a, b) => Number(Boolean(b.pinnedTableId)) - Number(Boolean(a.pinnedTableId)));

  for (const party of existingPrioritized) {
    const baseTid = baseAssignments[party.partyId];
    const baseTable = baseTid ? tablesById.get(baseTid) : undefined;

    if (!baseTable) {
      displaced.push({ party, reason: "Unassigned in baseline plan" });
      continue;
    }
    if (party.pinnedTableId && party.pinnedTableId !== baseTid) {
      displaced.push({ party, reason: "Pinned to new table" });
      continue;
    }
    if (party.wheelchairs > 0 && !baseTable.wheelchairAccessible) {
      displaced.push({
        party,
        reason: "Requires wheelchair-accessible wide-aisle table (+1 Wheelchair Buffer)",
      });
      continue;
    }
    if (!tracker.canPlace(party, baseTable)) {
      displaced.push({
        party,
        reason: "Displaced by updated capacity or newly added feud constraint",
      });
      continue;
    }

    tracker.place(party, baseTid);
  }

  const toPlace = [
    ...displaced.map((d) => ({ ...d, isNew: false })),
    ...event.parties
      .filter((p) => addedPartyIds.has(p.partyId))
      .map((p) => ({ party: p, reason: "Late RSVP guest seated", isNew: true })),
  ].sort((a, b) => {
    if ((a.party.wheelchairs > 0) !== (b.party.wheelchairs > 0)) {
      return a.party.wheelchairs > 0 ? -1 : 1;
    }
    return partySeatCost(b.party) - partySeatCost(a.party);
  });

  const localMoveReasons = new Map<string, string>(updatedPartyReasons);
  const localWeights: SolverWeights = { warmth: 0.45, family: 0.4, vip: 0.15 };

  for (const item of toPlace) {
    const { party } = item;
    let chosen: Table | null = null;
    let bestScore = -Infinity;

    for (const table of event.tables) {
      if (!tracker.canPlace(party, table)) continue;
      const s = scoreTableForParty(
        party,
        table,
        tracker,
        localWeights,
        frontRowY
      );
      if (s > bestScore) {
        bestScore = s;
        chosen = table;
      }
    }

    if (chosen) {
      tracker.place(party, chosen.tableId);
      if (!item.isNew && !localMoveReasons.has(party.partyId)) {
        localMoveReasons.set(party.partyId, item.reason);
      }
    } else {
      const swapped = tryPlaceWithSingleSwap(
        party,
        event,
        tracker,
        partiesById,
        { warmth: 0.4, family: 0.4, vip: 0.2 },
        frontRowY,
        addedPartyIds
      );
      if (swapped) {
        localMoveReasons.set(
          swapped.relocatedParty.partyId,
          `Relocated to free seats at ${swapped.placedTable.label} for ${party.name}`
        );
        if (!item.isNew && !localMoveReasons.has(party.partyId)) {
          localMoveReasons.set(party.partyId, item.reason);
        }
      }
    }
  }

  const localEval = computeMetrics(event, tracker.assignments);
  const localDiff = buildChangeDiff(
    event.parties,
    tracker.assignments,
    baseAssignments,
    addedPartyIds,
    localMoveReasons,
    "Adjusted to maintain zero-violation minimal-disruption layout",
    false
  );

  // Escalate to global FULL_MIN_DISRUPTION solve whenever local repair leaves violations or moves >4 parties;
  // fall back to a feasible local patch only if global escalate cannot avoid hard violations.
  if (localEval.hardViolations > 0 || localDiff.existingPartiesMoved > 4) {
    const escalated = greedySolve(
      event,
      { warmth: 0.4, family: 0.4, vip: 0.2 },
      "FULL_MIN_DISRUPTION",
      baseAssignments
    );
    const escDiff = buildChangeDiff(
      event.parties,
      escalated.assignments,
      baseAssignments,
      addedPartyIds,
      updatedPartyReasons,
      "Escalated to FULL_MIN_DISRUPTION to satisfy all hard constraints",
      true
    );
    if (escalated.hardViolations === 0 || localEval.hardViolations > 0) {
      return {
        plan: {
          ...escalated,
          strategy: "FULL_MIN_DISRUPTION",
          score: computePatchScore(escalated.metrics, escDiff.existingPartiesMoved),
        },
        diff: escDiff,
      };
    }
  }

  return {
    plan: {
      strategy: "FAST_LOCAL_PATCH",
      score: computePatchScore(localEval.metrics, localDiff.existingPartiesMoved),
      hardViolations: localEval.hardViolations,
      metrics: localEval.metrics,
      assignments: tracker.assignments,
    },
    diff: localDiff,
  };
}
