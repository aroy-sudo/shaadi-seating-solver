import { SAMPLE_EVENT_400 } from "./contracts";
import type {
  GetEventResponse,
  JobAcceptedResponse,
  Party,
  RsvpPatchRequest,
  SeatingJob,
  ShaadiEvent,
  SolveRequest,
} from "./contracts";
import { ApiRequestError } from "./errors";
import { greedySolve, patchFromBase } from "./mock/solverEngine";
import {
  clone,
  enqueueMockJob,
  ensureMockInitialized,
  mockStore,
  nextMockJobId,
  persistMockStore,
  resolveMockJob,
} from "./mock/store";
import { resolveCandidatePlan } from "./seatingUtils";

export { resetMockStoreForTests } from "./mock/store";

function assertMockEvent(eventId: string): void {
  if (eventId !== mockStore.event.eventId) {
    throw new ApiRequestError(
      `Event ${eventId} not found`,
      404,
      "EVENT_NOT_FOUND"
    );
  }
}

function assertValidPartyCounts(
  party: Pick<Party, "partyId" | "size" | "elders" | "wheelchairs">
): void {
  if (
    party.size < 1 ||
    party.elders < 0 ||
    party.wheelchairs < 0 ||
    party.elders > party.size ||
    party.wheelchairs > party.size
  ) {
    throw new ApiRequestError(
      `Invalid guest/elder/wheelchair counts on ${party.partyId}`,
      400,
      "VALIDATION_ERROR"
    );
  }
}

export async function mockSeedDemo(): Promise<ShaadiEvent> {
  const seeded = clone(SAMPLE_EVENT_400);
  seeded.activeJobId = null;
  seeded.updatedAt = new Date().toISOString();
  mockStore.event = seeded;
  mockStore.jobs = {};
  mockStore.initialized = true;
  persistMockStore();
  return clone(mockStore.event);
}

export async function mockGetEvent(eventId: string): Promise<GetEventResponse> {
  ensureMockInitialized();
  assertMockEvent(eventId);
  const activeId = mockStore.event.activeJobId;
  const activeJob =
    activeId && mockStore.jobs[activeId]
      ? resolveMockJob(mockStore.jobs[activeId])
      : null;
  return {
    event: clone(mockStore.event),
    activeJob,
  };
}

export async function mockTriggerSolve(
  eventId: string,
  req: SolveRequest = {}
): Promise<JobAcceptedResponse> {
  ensureMockInitialized();
  assertMockEvent(eventId);

  const jobId = nextMockJobId("mock");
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

  const weights = req.customWeights ?? { warmth: 0.4, family: 0.4, vip: 0.2 };
  const warmthPlan = greedySolve(
    mockStore.event,
    { warmth: 0.7, family: 0.2, vip: 0.1 },
    "WARMTH_FIRST"
  );
  const familyPlan = greedySolve(
    mockStore.event,
    { warmth: 0.2, family: 0.7, vip: 0.1 },
    "FAMILY_FIRST"
  );
  const balancedPlan = greedySolve(mockStore.event, weights, "BALANCED");

  const candidates = {
    WARMTH_FIRST: warmthPlan,
    FAMILY_FIRST: familyPlan,
    BALANCED: balancedPlan,
  };

  const preferredBest = req.customWeights
    ? balancedPlan
    : balancedPlan.hardViolations === 0
    ? balancedPlan
    : [balancedPlan, warmthPlan, familyPlan].sort((a, b) => {
        if (a.hardViolations !== b.hardViolations) {
          return a.hardViolations - b.hardViolations;
        }
        return b.score - a.score;
      })[0];

  const anyViolation = Object.values(candidates).some(
    (plan) => plan.hardViolations > 0
  );
  const failed = anyViolation || preferredBest.hardViolations > 0;
  const maxViolations = Math.max(
    ...Object.values(candidates).map((c) => c.hardViolations)
  );

  const finalJob: SeatingJob = {
    eventId,
    jobId,
    mode: "INITIAL",
    status: failed ? "FAILED" : "SUCCEEDED",
    executionArn,
    selectedStrategy: preferredBest.strategy,
    createdAt: now,
    completedAt: new Date(Date.now() + 1450).toISOString(),
    timingsMs: { validate: 112, solve: 1180, evaluate: 158, total: 1450 },
    candidates,
    changeDiff: null,
    explanations: [
      `Solved ${mockStore.event.parties.reduce((s, p) => s + p.size, 0)} guests across ${mockStore.event.parties.length} parties with ${preferredBest.hardViolations} hard constraint violations.`,
      `Weights applied: Warmth ${Math.round(weights.warmth * 100)}% / Family ${Math.round(weights.family * 100)}% / VIP ${Math.round(weights.vip * 100)}%.`,
      `${preferredBest.strategy} achieved ${preferredBest.metrics.eldersInWarmZonePct}% elders in warm zones and ${preferredBest.metrics.familyCohesionPct}% family cohesion.`,
    ],
    errorMessage: failed
      ? `Solver finished with ${maxViolations} hard constraint violation(s). Reset demo or adjust pins/capacity.`
      : null,
  };

  if (!failed) {
    mockStore.event.activeJobId = jobId;
    mockStore.event.updatedAt = now;
  }

  return enqueueMockJob(eventId, runningJob, finalJob, 1350);
}

export async function mockTriggerRsvpPatch(
  eventId: string,
  req: RsvpPatchRequest
): Promise<JobAcceptedResponse> {
  ensureMockInitialized();
  assertMockEvent(eventId);

  const baseEntry = mockStore.jobs[req.baseJobId];
  if (!baseEntry) {
    throw new ApiRequestError(
      `Base job ${req.baseJobId} not found`,
      404,
      "BASE_JOB_NOT_FOUND"
    );
  }
  const baseJob = resolveMockJob(baseEntry);
  if (baseJob.status !== "SUCCEEDED") {
    throw new ApiRequestError(
      `Base job ${req.baseJobId} is in ${baseJob.status} state`,
      409,
      "INVALID_JOB_STATE"
    );
  }

  const basePlan = resolveCandidatePlan(baseJob);
  const baseAssignments = basePlan?.assignments ?? {};

  const nextEvent = clone(mockStore.event);
  const partiesById = new Map(nextEvent.parties.map((p) => [p.partyId, p]));
  const tablesById = new Map(nextEvent.tables.map((t) => [t.tableId, t]));
  const addedIds = new Set<string>();
  const reasons = new Map<string, string>();

  if (req.addedParties) {
    for (const np of req.addedParties) {
      if (partiesById.has(np.partyId)) {
        throw new ApiRequestError(
          `Duplicate partyId ${np.partyId}`,
          400,
          "VALIDATION_ERROR"
        );
      }
      assertValidPartyCounts(np);
      const cloned = clone(np);
      nextEvent.parties.push(cloned);
      partiesById.set(cloned.partyId, cloned);
      addedIds.add(cloned.partyId);
    }
  }

  if (req.updatedParties) {
    for (const patch of req.updatedParties) {
      const existing = partiesById.get(patch.partyId);
      if (!existing) {
        throw new ApiRequestError(
          `Unknown partyId ${patch.partyId}`,
          400,
          "VALIDATION_ERROR"
        );
      }
      if (
        patch.pinnedTableId !== undefined &&
        patch.pinnedTableId !== null &&
        !tablesById.has(patch.pinnedTableId)
      ) {
        throw new ApiRequestError(
          `Unknown pinnedTableId ${patch.pinnedTableId}`,
          400,
          "VALIDATION_ERROR"
        );
      }
      const hadWheelchairs = existing.wheelchairs;
      const oldSize = existing.size;
      const oldPin = existing.pinnedTableId;
      Object.assign(existing, patch);
      assertValidPartyCounts(existing);
      if (existing.pinnedTableId && existing.pinnedTableId !== oldPin) {
        reasons.set(
          existing.partyId,
          `Pinned to ${existing.pinnedTableId} via inspector`
        );
      } else if (existing.wheelchairs > hadWheelchairs) {
        reasons.set(
          existing.partyId,
          "Relocated to wheelchair-accessible wide-aisle table with +1 Wheelchair Buffer"
        );
      } else if (existing.size !== oldSize) {
        reasons.set(existing.partyId, "Adjusted seating after guest count change");
      }
    }
  }

  if (req.newConflicts) {
    for (const [aId, bId] of req.newConflicts) {
      if (aId === bId) {
        throw new ApiRequestError(
          `Cannot add self-referencing feud on ${aId}`,
          400,
          "VALIDATION_ERROR"
        );
      }
      const a = partiesById.get(aId);
      const b = partiesById.get(bId);
      if (!a || !b) {
        throw new ApiRequestError(
          `Unknown partyId in newConflicts: [${aId}, ${bId}]`,
          400,
          "VALIDATION_ERROR"
        );
      }
      if (!a.mustAvoid.includes(bId)) a.mustAvoid.push(bId);
      if (!b.mustAvoid.includes(aId)) b.mustAvoid.push(aId);
      if (!reasons.has(aId)) {
        reasons.set(aId, `Separated from ${b.name} due to newly added feud`);
      }
      if (!reasons.has(bId)) {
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

  const balancedPlan = greedySolve(
    nextEvent,
    { warmth: 0.4, family: 0.4, vip: 0.2 },
    "BALANCED"
  );

  const jobId = nextMockJobId("rsvp");
  const executionArn = `arn:aws:states:us-east-1:123456789012:execution:ShaadiSolverSM:${jobId}`;
  const now = new Date().toISOString();
  const patchFailed = patchPlan.hardViolations > 0;

  if (!patchFailed) {
    nextEvent.activeJobId = jobId;
    nextEvent.updatedAt = now;
    mockStore.event = nextEvent;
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
          `Late-RSVP Patch rejected: ${patchPlan.hardViolations} hard constraint violation(s) remain after escalation.`,
        ]
      : [
          `Late-RSVP Patch applied: seated ${diff.newGuestsSeated} new guest(s) while moving only ${diff.existingPartiesMoved} existing part${diff.existingPartiesMoved === 1 ? "y" : "ies"} (${diff.existingGuestsMoved} guests).`,
          diff.escalationTriggered
            ? "Escalated from FAST_LOCAL_PATCH to FULL_MIN_DISRUPTION to guarantee 0 hard constraint violations."
            : "Resolved via FAST_LOCAL_PATCH without triggering an Initial Solve across the full hall.",
          `Wheelchair Compliance: ${patchPlan.metrics.wheelchairCompliancePct}% · Feud separation: ${patchPlan.metrics.feudsSeparatedPct}% · Elders in warm zone: ${patchPlan.metrics.eldersInWarmZonePct}%.`,
        ],
    errorMessage: patchFailed
      ? "Cannot fit Late-RSVP Patch without violating capacity, wheelchair accessibility, pinned table, or feud rules."
      : null,
  };

  return enqueueMockJob(eventId, runningJob, finalJob, 1450);
}

export async function mockGetJob(
  eventId: string,
  jobId: string
): Promise<SeatingJob> {
  ensureMockInitialized();
  assertMockEvent(eventId);
  const entry = mockStore.jobs[jobId];
  if (!entry) {
    throw new ApiRequestError(`Job ${jobId} not found`, 404, "JOB_NOT_FOUND");
  }
  return resolveMockJob(entry);
}
