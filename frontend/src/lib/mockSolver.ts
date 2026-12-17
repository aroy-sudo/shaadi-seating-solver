import {
  SAMPLE_EVENT_400,
  SAMPLE_JOB_RESULT,
  type CandidateMetrics,
  type CandidatePlan,
  type ChangeDiff,
  type GetEventResponse,
  type JobAcceptedResponse,
  type MoveRecord,
  type Party,
  type RsvpPatchRequest,
  type SeatingJob,
  type ShaadiEvent,
  type SolveRequest,
  type SolverStrategy,
  type Table,
} from "./contracts";

interface MockJobEntry {
  job: SeatingJob;
  readyAtMs: number;
  finalJob: SeatingJob;
}

interface MockStore {
  event: ShaadiEvent;
  jobs: Record<string, MockJobEntry>;
  initialized: boolean;
  dirty: boolean;
}

const SESSION_STORAGE_KEY = "shaadi-mock-store-v1";
const clone = <T>(val: T): T => JSON.parse(JSON.stringify(val)) as T;

const store: MockStore = {
  event: clone(SAMPLE_EVENT_400),
  jobs: {},
  initialized: false,
  dirty: false,
};

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage ?? null;
  } catch {
    return null;
  }
}

function persistStore() {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({
        event: store.event,
        jobs: store.jobs,
        initialized: store.initialized,
        dirty: store.dirty,
      })
    );
  } catch {
    // Ignore quota or serialization errors in restricted browsers
  }
}

function hydrateFromSession(): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    const raw = storage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<MockStore>;
    if (!parsed.event || !parsed.jobs) return false;
    store.event = parsed.event;
    store.jobs = parsed.jobs;
    store.initialized = true;
    store.dirty = Boolean(parsed.dirty);
    return true;
  } catch {
    return false;
  }
}

export function resetMockStoreForTests(opts?: { clearStorage?: boolean }) {
  store.event = clone(SAMPLE_EVENT_400);
  store.jobs = {};
  store.initialized = false;
  store.dirty = false;
  if (opts?.clearStorage !== false) {
    getStorage()?.removeItem(SESSION_STORAGE_KEY);
  }
}

function ensureInitialized() {
  if (store.initialized) return;
  if (hydrateFromSession()) return;
  const initialEvent = clone(SAMPLE_EVENT_400);
  const initialJob = clone(SAMPLE_JOB_RESULT);
  initialEvent.activeJobId = initialJob.jobId;
  store.event = initialEvent;
  store.jobs[initialJob.jobId] = {
    job: clone(initialJob),
    finalJob: clone(initialJob),
    readyAtMs: 0,
  };
  store.initialized = true;
  store.dirty = false;
  persistStore();
}

export function seatCost(p: Party): number {
  return p.size + p.wheelchairs;
}

export function computeMetrics(
  event: ShaadiEvent,
  assignments: Record<string, string>
): { metrics: CandidateMetrics; hardViolations: number } {
  const tablesById = new Map(event.tables.map((t) => [t.tableId, t]));
  const partiesById = new Map(event.parties.map((p) => [p.partyId, p]));

  const tableOccupancy = new Map<string, number>();
  const tableMembers = new Map<string, Party[]>();

  let hardViolations = 0;
  let totalElders = 0;
  let eldersInWarm = 0;
  let totalWheelchairParties = 0;
  let wheelchairCompliant = 0;
  let totalSeatsUsed = 0;

  for (const p of event.parties) {
    totalElders += p.elders;
    totalSeatsUsed += seatCost(p);
    if (p.wheelchairs > 0) totalWheelchairParties += 1;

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

    tableOccupancy.set(tid, (tableOccupancy.get(tid) ?? 0) + seatCost(p));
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

  // Family cohesion: % of parties sharing a table with >= 1 party of the same group (or sole party of group)
  const groupCounts = new Map<string, number>();
  for (const p of event.parties) {
    groupCounts.set(p.group, (groupCounts.get(p.group) ?? 0) + 1);
  }
  let cohesiveParties = 0;
  for (const members of tableMembers.values()) {
    const localGroupCounts = new Map<string, number>();
    for (const m of members) {
      localGroupCounts.set(m.group, (localGroupCounts.get(m.group) ?? 0) + 1);
    }
    for (const m of members) {
      if ((localGroupCounts.get(m.group) ?? 0) >= 2 || (groupCounts.get(m.group) ?? 0) === 1) {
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

  return {
    hardViolations,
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

function canPlaceAtTable(
  party: Party,
  table: Table,
  usedByTable: Map<string, number>,
  membersByTable: Map<string, Set<string>>,
  partiesById: Map<string, Party>
): boolean {
  if (party.pinnedTableId && party.pinnedTableId !== table.tableId) return false;
  if (party.wheelchairs > 0 && !table.wheelchairAccessible) return false;
  const used = usedByTable.get(table.tableId) ?? 0;
  if (used + seatCost(party) > table.capacity) return false;
  const members = membersByTable.get(table.tableId);
  if (members) {
    for (const mId of members) {
      if (party.mustAvoid.includes(mId)) return false;
      const other = partiesById.get(mId);
      if (other && other.mustAvoid.includes(party.partyId)) return false;
    }
  }
  return true;
}

function scoreTableForParty(
  party: Party,
  table: Table,
  membersByTable: Map<string, Set<string>>,
  partiesById: Map<string, Party>,
  weights: { warmth: number; family: number; vip: number },
  preferredTableId?: string
): number {
  let score = 0;
  if (preferredTableId && preferredTableId === table.tableId) {
    score += 180;
  }
  const elderFactor = party.elders > 0 ? 1 + party.elders * 0.5 : 0.15;
  score += weights.warmth * table.warmthScore * elderFactor;
  if (party.elders > 0 && table.nearDraught) {
    score -= weights.warmth * 90;
  }
  if (party.vip) {
    // Stage is at y=30..125; closer tables get VIP bonus
    const stageDistPenalty = Math.max(0, (table.y - 190) / 10);
    score += weights.vip * (50 - stageDistPenalty);
  }
  const members = membersByTable.get(table.tableId);
  if (members) {
    let sameGroup = 0;
    for (const mId of members) {
      if (partiesById.get(mId)?.group === party.group) {
        sameGroup += 1;
      }
    }
    score += weights.family * sameGroup * 45;
  }
  // Slight preference for tighter fit to preserve capacity on accessible tables
  if (party.wheelchairs === 0 && table.wheelchairAccessible) {
    score -= 6;
  }
  return score;
}

function greedySolve(
  event: ShaadiEvent,
  weights: { warmth: number; family: number; vip: number },
  strategy: SolverStrategy,
  baseAssignments?: Record<string, string>
): CandidatePlan {
  const partiesById = new Map(event.parties.map((p) => [p.partyId, p]));
  const tablesById = new Map(event.tables.map((t) => [t.tableId, t]));
  const usedByTable = new Map<string, number>();
  const membersByTable = new Map<string, Set<string>>();
  const assignments: Record<string, string> = {};

  // Sort constrained parties first: pinned -> wheelchair -> elders/vip -> feud-heavy -> group -> size
  const ordered = [...event.parties].sort((a, b) => {
    if (Boolean(a.pinnedTableId) !== Boolean(b.pinnedTableId)) {
      return a.pinnedTableId ? -1 : 1;
    }
    if ((a.wheelchairs > 0) !== (b.wheelchairs > 0)) {
      return a.wheelchairs > 0 ? -1 : 1;
    }
    if (strategy === "WARMTH_FIRST") {
      if (b.elders !== a.elders) return b.elders - a.elders;
    } else if (strategy === "FAMILY_FIRST") {
      if (a.group !== b.group) return a.group.localeCompare(b.group);
    }
    if (b.mustAvoid.length !== a.mustAvoid.length) {
      return b.mustAvoid.length - a.mustAvoid.length;
    }
    return b.size - a.size;
  });

  for (const party of ordered) {
    if (party.pinnedTableId && tablesById.has(party.pinnedTableId)) {
      const tid = party.pinnedTableId;
      assignments[party.partyId] = tid;
      usedByTable.set(tid, (usedByTable.get(tid) ?? 0) + seatCost(party));
      const set = membersByTable.get(tid) ?? new Set<string>();
      set.add(party.partyId);
      membersByTable.set(tid, set);
      continue;
    }

    let bestTable: Table | null = null;
    let bestScore = -Infinity;
    for (const table of event.tables) {
      if (!canPlaceAtTable(party, table, usedByTable, membersByTable, partiesById)) {
        continue;
      }
      const s = scoreTableForParty(
        party,
        table,
        membersByTable,
        partiesById,
        weights,
        baseAssignments?.[party.partyId]
      );
      if (s > bestScore) {
        bestScore = s;
        bestTable = table;
      }
    }

    // Backtrack fallback: swap one flexible party if needed
    if (!bestTable) {
      for (const candidateTable of event.tables) {
        if (party.wheelchairs > 0 && !candidateTable.wheelchairAccessible) continue;
        const members = Array.from(membersByTable.get(candidateTable.tableId) ?? []);
        for (const mId of members) {
          const displaced = partiesById.get(mId);
          if (!displaced || displaced.pinnedTableId) continue;
          // Temporarily remove displaced
          usedByTable.set(
            candidateTable.tableId,
            (usedByTable.get(candidateTable.tableId) ?? 0) - seatCost(displaced)
          );
          membersByTable.get(candidateTable.tableId)?.delete(mId);
          if (canPlaceAtTable(party, candidateTable, usedByTable, membersByTable, partiesById)) {
            // Can displaced go somewhere else?
            const altTable = event.tables.find(
              (t) =>
                t.tableId !== candidateTable.tableId &&
                canPlaceAtTable(displaced, t, usedByTable, membersByTable, partiesById)
            );
            if (altTable) {
              bestTable = candidateTable;
              assignments[displaced.partyId] = altTable.tableId;
              usedByTable.set(altTable.tableId, (usedByTable.get(altTable.tableId) ?? 0) + seatCost(displaced));
              const altSet = membersByTable.get(altTable.tableId) ?? new Set<string>();
              altSet.add(displaced.partyId);
              membersByTable.set(altTable.tableId, altSet);
              break;
            }
          }
          // Restore displaced
          usedByTable.set(
            candidateTable.tableId,
            (usedByTable.get(candidateTable.tableId) ?? 0) + seatCost(displaced)
          );
          membersByTable.get(candidateTable.tableId)?.add(mId);
        }
        if (bestTable) break;
      }
    }

    if (bestTable) {
      assignments[party.partyId] = bestTable.tableId;
      usedByTable.set(bestTable.tableId, (usedByTable.get(bestTable.tableId) ?? 0) + seatCost(party));
      const set = membersByTable.get(bestTable.tableId) ?? new Set<string>();
      set.add(party.partyId);
      membersByTable.set(bestTable.tableId, set);
    }
  }

  const { metrics, hardViolations } = computeMetrics(event, assignments);
  const score = Number(
    (
      metrics.eldersInWarmZonePct * weights.warmth +
      metrics.familyCohesionPct * weights.family +
      100 * weights.vip
    ).toFixed(1)
  );

  return {
    strategy,
    score,
    hardViolations,
    metrics,
    assignments,
  };
}

function patchFromBase(
  event: ShaadiEvent,
  baseAssignments: Record<string, string>,
  addedPartyIds: Set<string>,
  updatedPartyReasons: Map<string, string>
): { plan: CandidatePlan; diff: ChangeDiff } {
  const partiesById = new Map(event.parties.map((p) => [p.partyId, p]));
  const tablesById = new Map(event.tables.map((t) => [t.tableId, t]));

  const assignments: Record<string, string> = {};
  const usedByTable = new Map<string, number>();
  const membersByTable = new Map<string, Set<string>>();
  const displaced: { party: Party; reason: string }[] = [];

  // Keep valid existing assignments first
  for (const party of event.parties) {
    if (addedPartyIds.has(party.partyId)) continue;
    const baseTid = baseAssignments[party.partyId];
    const baseTable = baseTid ? tablesById.get(baseTid) : undefined;

    if (!baseTable) {
      displaced.push({ party, reason: "Unassigned in baseline plan" });
      continue;
    }
    if (party.pinnedTableId && party.pinnedTableId !== baseTid) {
      displaced.push({ party, reason: "Re-aligned to pinned table" });
      continue;
    }
    if (party.wheelchairs > 0 && !baseTable.wheelchairAccessible) {
      displaced.push({
        party,
        reason: "Requires wheelchair-accessible wide-aisle table (+1 buffer seat)",
      });
      continue;
    }
    const used = usedByTable.get(baseTid) ?? 0;
    if (used + seatCost(party) > baseTable.capacity) {
      displaced.push({
        party,
        reason: "Table capacity exceeded after party update",
      });
      continue;
    }
    const existingMembers = membersByTable.get(baseTid) ?? new Set<string>();
    let hasFeudCollision = false;
    for (const mId of existingMembers) {
      if (party.mustAvoid.includes(mId) || partiesById.get(mId)?.mustAvoid.includes(party.partyId)) {
        hasFeudCollision = true;
        break;
      }
    }
    if (hasFeudCollision) {
      displaced.push({
        party,
        reason: "Separated due to newly discovered feud constraint",
      });
      continue;
    }

    assignments[party.partyId] = baseTid;
    usedByTable.set(baseTid, used + seatCost(party));
    existingMembers.add(party.partyId);
    membersByTable.set(baseTid, existingMembers);
  }

  // Queue all newly added parties + displaced existing parties
  const toPlace: { party: Party; reason: string; isNew: boolean }[] = [
    ...displaced.map((d) => ({ ...d, isNew: false })),
    ...event.parties
      .filter((p) => addedPartyIds.has(p.partyId))
      .map((p) => ({ party: p, reason: "Late RSVP guest seated", isNew: true })),
  ].sort((a, b) => {
    if ((a.party.wheelchairs > 0) !== (b.party.wheelchairs > 0)) {
      return a.party.wheelchairs > 0 ? -1 : 1;
    }
    return seatCost(b.party) - seatCost(a.party);
  });

  const moveReasons = new Map<string, string>(updatedPartyReasons);

  for (const item of toPlace) {
    const { party } = item;
    let chosen: Table | null = null;
    let bestScore = -Infinity;

    for (const table of event.tables) {
      if (!canPlaceAtTable(party, table, usedByTable, membersByTable, partiesById)) continue;
      const s = scoreTableForParty(party, table, membersByTable, partiesById, {
        warmth: 0.45,
        family: 0.4,
        vip: 0.15,
      });
      if (s > bestScore) {
        bestScore = s;
        chosen = table;
      }
    }

    // If no direct fit, free up space by moving 1 non-pinned existing party from a candidate table
    if (!chosen) {
      for (const table of event.tables) {
        if (party.wheelchairs > 0 && !table.wheelchairAccessible) continue;
        if (party.pinnedTableId && party.pinnedTableId !== table.tableId) continue;

        const candidatesToEvict = Array.from(membersByTable.get(table.tableId) ?? [])
          .map((id) => partiesById.get(id)!)
          .filter((p) => p && !p.pinnedTableId && !addedPartyIds.has(p.partyId))
          .sort((a, b) => a.size - b.size);

        for (const evict of candidatesToEvict) {
          usedByTable.set(table.tableId, (usedByTable.get(table.tableId) ?? 0) - seatCost(evict));
          membersByTable.get(table.tableId)?.delete(evict.partyId);

          if (canPlaceAtTable(party, table, usedByTable, membersByTable, partiesById)) {
            let altTable: Table | null = null;
            let altScore = -Infinity;
            for (const t of event.tables) {
              if (t.tableId === table.tableId) continue;
              if (!canPlaceAtTable(evict, t, usedByTable, membersByTable, partiesById)) continue;
              const s = scoreTableForParty(evict, t, membersByTable, partiesById, {
                warmth: 0.4,
                family: 0.4,
                vip: 0.2,
              });
              if (s > altScore) {
                altScore = s;
                altTable = t;
              }
            }
            if (altTable) {
              chosen = table;
              assignments[evict.partyId] = altTable.tableId;
              usedByTable.set(altTable.tableId, (usedByTable.get(altTable.tableId) ?? 0) + seatCost(evict));
              const altSet = membersByTable.get(altTable.tableId) ?? new Set<string>();
              altSet.add(evict.partyId);
              membersByTable.set(altTable.tableId, altSet);
              moveReasons.set(
                evict.partyId,
                `Relocated to free seats at ${table.label} for ${party.name}`
              );
              break;
            }
          }

          // Revert eviction attempt
          usedByTable.set(table.tableId, (usedByTable.get(table.tableId) ?? 0) + seatCost(evict));
          membersByTable.get(table.tableId)?.add(evict.partyId);
        }
        if (chosen) break;
      }
    }

    if (chosen) {
      assignments[party.partyId] = chosen.tableId;
      usedByTable.set(chosen.tableId, (usedByTable.get(chosen.tableId) ?? 0) + seatCost(party));
      const set = membersByTable.get(chosen.tableId) ?? new Set<string>();
      set.add(party.partyId);
      membersByTable.set(chosen.tableId, set);
      if (!item.isNew && !moveReasons.has(party.partyId)) {
        moveReasons.set(party.partyId, item.reason);
      }
    }
  }

  const moves: MoveRecord[] = [];
  let existingGuestsMoved = 0;
  let existingPartiesMoved = 0;
  let newGuestsSeated = 0;

  for (const p of event.parties) {
    const newTid = assignments[p.partyId];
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
        reason:
          moveReasons.get(p.partyId) ??
          "Adjusted to maintain zero-violation minimal-disruption layout",
      });
    }
  }

  const { metrics, hardViolations } = computeMetrics(event, assignments);

  // If local 1-party eviction could not eliminate all hard violations, escalate to a full solve
  // seeded to preserve as many baseline assignments as possible.
  if (hardViolations > 0) {
    const escalated = greedySolve(
      event,
      { warmth: 0.4, family: 0.4, vip: 0.2 },
      "FULL_MIN_DISRUPTION",
      baseAssignments
    );
    if (escalated.hardViolations === 0) {
      const escMoves: MoveRecord[] = [];
      let escExistingMoved = 0;
      let escPartiesMoved = 0;
      let escNewSeated = 0;
      for (const p of event.parties) {
        const newTid = escalated.assignments[p.partyId];
        if (!newTid) continue;
        if (addedPartyIds.has(p.partyId)) {
          escNewSeated += p.size;
          continue;
        }
        const oldTid = baseAssignments[p.partyId];
        if (oldTid && oldTid !== newTid) {
          escPartiesMoved += 1;
          escExistingMoved += p.size;
          escMoves.push({
            partyId: p.partyId,
            partyName: p.name,
            size: p.size,
            fromTableId: oldTid,
            toTableId: newTid,
            reason:
              moveReasons.get(p.partyId) ??
              "Escalated to FULL_MIN_DISRUPTION to satisfy all hard constraints",
          });
        }
      }
      return {
        plan: {
          ...escalated,
          strategy: "FULL_MIN_DISRUPTION",
        },
        diff: {
          newGuestsSeated: escNewSeated,
          existingGuestsMoved: escExistingMoved,
          existingPartiesMoved: escPartiesMoved,
          escalationTriggered: true,
          moves: escMoves,
        },
      };
    }
  }

  const escalationTriggered = existingPartiesMoved > 4 || hardViolations > 0;
  const strategy: SolverStrategy = escalationTriggered
    ? "FULL_MIN_DISRUPTION"
    : "FAST_LOCAL_PATCH";

  const score = Number(
    (
      metrics.eldersInWarmZonePct * 0.4 +
      metrics.familyCohesionPct * 0.4 +
      Math.max(0, 100 - existingPartiesMoved * 5) * 0.2
    ).toFixed(1)
  );

  return {
    plan: {
      strategy,
      score,
      hardViolations,
      metrics,
      assignments,
    },
    diff: {
      newGuestsSeated,
      existingGuestsMoved,
      existingPartiesMoved,
      escalationTriggered,
      moves,
    },
  };
}

export async function mockSeedDemo(): Promise<ShaadiEvent> {
  store.event = clone(SAMPLE_EVENT_400);
  store.event.activeJobId = null;
  store.event.updatedAt = new Date().toISOString();
  store.jobs = {};
  store.initialized = true;
  store.dirty = false;
  persistStore();
  return clone(store.event);
}

export async function mockGetEvent(eventId: string): Promise<GetEventResponse> {
  ensureInitialized();
  if (eventId !== store.event.eventId) {
    throw new Error(`EVENT_NOT_FOUND: ${eventId}`);
  }
  const activeJobId = store.event.activeJobId;
  const entry = activeJobId ? store.jobs[activeJobId] : undefined;
  const activeJob = entry ? resolveMockJob(entry) : null;
  return {
    event: clone(store.event),
    activeJob,
  };
}

function resolveMockJob(entry: MockJobEntry): SeatingJob {
  if (Date.now() >= entry.readyAtMs) {
    return clone(entry.finalJob);
  }
  return clone(entry.job);
}

export async function mockTriggerSolve(
  eventId: string,
  req: SolveRequest = {}
): Promise<JobAcceptedResponse> {
  ensureInitialized();
  if (eventId !== store.event.eventId) {
    throw new Error(`EVENT_NOT_FOUND: ${eventId}`);
  }

  const jobId = `job-${Date.now()}-mock`;
  const executionArn = `arn:aws:states:us-east-1:123456789012:execution:ShaadiSolverSM:${jobId}`;
  const now = new Date().toISOString();

  const runningJob: SeatingJob = {
    eventId,
    jobId,
    mode: "INITIAL",
    status: "RUNNING",
    executionArn,
    selectedStrategy: "BALANCED",
    createdAt: now,
    completedAt: null,
    timingsMs: { validate: 0, solve: 0, evaluate: 0, total: 0 },
    candidates: {},
    changeDiff: null,
    explanations: [],
    errorMessage: null,
  };

  let finalJob: SeatingJob;
  const hasCustomWeights = Boolean(req.customWeights);
  const isUnpatchedDemo = !store.dirty && !hasCustomWeights;

  if (isUnpatchedDemo) {
    finalJob = {
      ...clone(SAMPLE_JOB_RESULT),
      jobId,
      executionArn,
      createdAt: now,
      completedAt: new Date(Date.now() + 1450).toISOString(),
    };
  } else {
    const weights = req.customWeights ?? { warmth: 0.4, family: 0.4, vip: 0.2 };
    const warmthPlan = greedySolve(store.event, { warmth: 0.7, family: 0.2, vip: 0.1 }, "WARMTH_FIRST");
    const familyPlan = greedySolve(store.event, { warmth: 0.2, family: 0.7, vip: 0.1 }, "FAMILY_FIRST");
    const balancedPlan = greedySolve(store.event, weights, "BALANCED");

    const allPlans = [warmthPlan, familyPlan, balancedPlan];
    const best = allPlans.sort((a, b) => {
      if (a.hardViolations !== b.hardViolations) return a.hardViolations - b.hardViolations;
      return b.score - a.score;
    })[0];

    finalJob = {
      eventId,
      jobId,
      mode: "INITIAL",
      status: best.hardViolations > 0 ? "FAILED" : "SUCCEEDED",
      executionArn,
      selectedStrategy: best.strategy,
      createdAt: now,
      completedAt: new Date(Date.now() + 1450).toISOString(),
      timingsMs: {
        validate: 112,
        solve: 1180,
        evaluate: 158,
        total: 1450,
      },
      candidates: {
        WARMTH_FIRST: warmthPlan,
        FAMILY_FIRST: familyPlan,
        BALANCED: balancedPlan,
      },
      changeDiff: null,
      explanations: [
        `Solved ${store.event.parties.reduce((s, p) => s + p.size, 0)} guests across ${store.event.parties.length} parties with ${best.hardViolations} hard constraint violations.`,
        `Custom solver weights applied (Warmth ${Math.round(weights.warmth * 100)}% / Family ${Math.round(weights.family * 100)}% / VIP ${Math.round(weights.vip * 100)}%).`,
        `${best.strategy} achieved ${best.metrics.eldersInWarmZonePct}% elders in warm zones and ${best.metrics.familyCohesionPct}% family cohesion.`,
      ],
      errorMessage:
        best.hardViolations > 0
          ? `Solver finished with ${best.hardViolations} hard constraint violation(s). Reset demo or adjust pins/capacity.`
          : null,
    };
  }

  store.event.activeJobId = jobId;
  store.event.updatedAt = now;
  store.jobs[jobId] = {
    job: runningJob,
    finalJob,
    readyAtMs: Date.now() + 1350,
  };
  persistStore();

  return {
    eventId,
    jobId,
    status: "RUNNING",
    executionArn,
  };
}

export async function mockTriggerRsvpPatch(
  eventId: string,
  req: RsvpPatchRequest
): Promise<JobAcceptedResponse> {
  ensureInitialized();
  if (eventId !== store.event.eventId) {
    throw new Error(`EVENT_NOT_FOUND: ${eventId}`);
  }
  const baseEntry = store.jobs[req.baseJobId];
  if (!baseEntry) {
    throw new Error(`BASE_JOB_NOT_FOUND: ${req.baseJobId}`);
  }
  const baseJob = resolveMockJob(baseEntry);
  if (baseJob.status !== "SUCCEEDED") {
    throw new Error(`INVALID_JOB_STATE: ${baseJob.status}`);
  }

  const basePlan =
    baseJob.candidates[baseJob.selectedStrategy] ??
    baseJob.candidates.BALANCED ??
    Object.values(baseJob.candidates)[0];
  const baseAssignments = basePlan?.assignments ?? {};

  // Clone and apply mutations to store.event
  const nextEvent = clone(store.event);
  const partiesById = new Map(nextEvent.parties.map((p) => [p.partyId, p]));
  const addedIds = new Set<string>();
  const reasons = new Map<string, string>();

  if (req.addedParties) {
    for (const np of req.addedParties) {
      if (!partiesById.has(np.partyId)) {
        const cloned = clone(np);
        nextEvent.parties.push(cloned);
        partiesById.set(cloned.partyId, cloned);
        addedIds.add(cloned.partyId);
      }
    }
  }

  if (req.updatedParties) {
    for (const patch of req.updatedParties) {
      const existing = partiesById.get(patch.partyId);
      if (existing) {
        const hadWheelchairs = existing.wheelchairs;
        const oldSize = existing.size;
        Object.assign(existing, patch);
        if (existing.wheelchairs > hadWheelchairs) {
          reasons.set(
            existing.partyId,
            "Relocated to wheelchair-accessible wide-aisle table with +1 buffer seat"
          );
        } else if (existing.size !== oldSize) {
          reasons.set(existing.partyId, "Adjusted seating after headcount change");
        }
      }
    }
  }

  if (req.newConflicts) {
    for (const [aId, bId] of req.newConflicts) {
      const a = partiesById.get(aId);
      const b = partiesById.get(bId);
      if (a && b && aId !== bId) {
        if (!a.mustAvoid.includes(bId)) a.mustAvoid.push(bId);
        if (!b.mustAvoid.includes(aId)) b.mustAvoid.push(aId);
        reasons.set(bId, `Separated from ${a.name} due to newly added feud`);
      }
    }
  }

  const { plan: patchPlan, diff } = patchFromBase(
    nextEvent,
    baseAssignments,
    addedIds,
    reasons
  );

  // Also provide BALANCED fallback comparison candidate
  const balancedPlan = greedySolve(
    nextEvent,
    { warmth: 0.4, family: 0.4, vip: 0.2 },
    "BALANCED"
  );

  const jobId = `job-${Date.now()}-rsvp`;
  const executionArn = `arn:aws:states:us-east-1:123456789012:execution:ShaadiSolverSM:${jobId}`;
  const now = new Date().toISOString();
  const patchFailed = patchPlan.hardViolations > 0;

  // Keep event on last valid state if patch cannot satisfy 0 hard violations
  if (!patchFailed) {
    nextEvent.activeJobId = jobId;
    nextEvent.updatedAt = now;
    store.event = nextEvent;
    store.dirty = true;
  }

  const runningJob: SeatingJob = {
    eventId,
    jobId,
    mode: "LATE_RSVP",
    status: "RUNNING",
    executionArn,
    selectedStrategy: patchPlan.strategy,
    createdAt: now,
    completedAt: null,
    timingsMs: { validate: 0, solve: 0, evaluate: 0, total: 0 },
    candidates: {},
    changeDiff: null,
    explanations: [],
    errorMessage: null,
  };

  const finalJob: SeatingJob = {
    eventId,
    jobId,
    mode: "LATE_RSVP",
    status: patchFailed ? "FAILED" : "SUCCEEDED",
    executionArn,
    selectedStrategy: patchPlan.strategy,
    createdAt: now,
    completedAt: new Date(Date.now() + 1550).toISOString(),
    timingsMs: {
      validate: 98,
      solve: patchPlan.strategy === "FULL_MIN_DISRUPTION" ? 1310 : 620,
      evaluate: 142,
      total: patchPlan.strategy === "FULL_MIN_DISRUPTION" ? 1550 : 860,
    },
    candidates: {
      [patchPlan.strategy]: patchPlan,
      BALANCED: balancedPlan,
    },
    changeDiff: diff,
    explanations: patchFailed
      ? [
          `Patch rejected: ${patchPlan.hardViolations} hard constraint violation(s) remain after escalation.`,
        ]
      : [
          `Late RSVP patch applied: seated ${diff.newGuestsSeated} new guest(s) while moving only ${diff.existingPartiesMoved} existing part${diff.existingPartiesMoved === 1 ? "y" : "ies"} (${diff.existingGuestsMoved} guests).`,
          diff.escalationTriggered
            ? "Escalated from FAST_LOCAL_PATCH to FULL_MIN_DISRUPTION to guarantee 0 hard constraint violations."
            : "Resolved via FAST_LOCAL_PATCH without triggering full-hall re-solve escalation.",
          `Wheelchair compliance: ${patchPlan.metrics.wheelchairCompliancePct}% · Feud separation: ${patchPlan.metrics.feudsSeparatedPct}% · Elders in warm zone: ${patchPlan.metrics.eldersInWarmZonePct}%.`,
        ],
    errorMessage: patchFailed
      ? "Cannot fit late RSVP without violating capacity, wheelchair accessibility, pinned table, or feud rules."
      : null,
  };

  store.jobs[jobId] = {
    job: runningJob,
    finalJob,
    readyAtMs: Date.now() + 1450,
  };
  persistStore();

  return {
    eventId,
    jobId,
    status: "RUNNING",
    executionArn,
  };
}

export async function mockGetJob(eventId: string, jobId: string): Promise<SeatingJob> {
  ensureInitialized();
  if (eventId !== store.event.eventId) {
    throw new Error(`EVENT_NOT_FOUND: ${eventId}`);
  }
  const entry = store.jobs[jobId];
  if (!entry) {
    throw new Error(`JOB_NOT_FOUND: ${jobId}`);
  }
  return resolveMockJob(entry);
}
