import { describe, expect, it } from "vitest";
import { CHAOS_PRESETS } from "./chaosPresets";
import { SAMPLE_EVENT_400, SAMPLE_JOB_RESULT } from "./contracts";
import { mockGetEvent, mockGetJob, mockTriggerRsvpPatch, resetMockStoreForTests } from "./mockSolver";

describe("Seam 3: Chaos Simulator presets", () => {
  it("exposes 3 distinct hackathon presets generating valid RsvpPatchRequest payloads", () => {
    expect(CHAOS_PRESETS).toHaveLength(3);

    for (const preset of CHAOS_PRESETS) {
      const payload = preset.buildPayload(SAMPLE_EVENT_400, SAMPLE_JOB_RESULT);
      expect(payload.baseJobId).toBe(SAMPLE_JOB_RESULT.jobId);
      const ids = [...SAMPLE_EVENT_400.parties, ...(payload.addedParties ?? [])].map(p => p.partyId);
      expect(new Set(ids).size).toBe(ids.length);
      const hasMutation =
        (payload.addedParties?.length ?? 0) > 0 ||
        (payload.updatedParties?.length ?? 0) > 0 ||
        (payload.newConflicts?.length ?? 0) > 0;
      expect(hasMutation).toBe(true);
    }
  });

  it("Sudden Wheelchair preset targets an existing party seated at a non-accessible table for the viewed strategy", () => {
    const wheelchairPreset = CHAOS_PRESETS.find((p) => p.id === "sudden-wheelchair")!;
    const payload = wheelchairPreset.buildPayload(SAMPLE_EVENT_400, SAMPLE_JOB_RESULT, "WARMTH_FIRST");
    const patched = payload.updatedParties?.[0];
    expect(patched).toBeDefined();

    const assignedTid =
      SAMPLE_JOB_RESULT.candidates.WARMTH_FIRST.assignments[patched!.partyId];
    const table = SAMPLE_EVENT_400.tables.find((t) => t.tableId === assignedTid)!;
    expect(table.wheelchairAccessible).toBe(false);
    expect(patched!.wheelchairs).toBeGreaterThan(0);
  });

  it("Multi-Family Overflow preset triggers FULL_MIN_DISRUPTION escalation with 0 violations", async () => {
    resetMockStoreForTests();
    const { event, activeJob } = await mockGetEvent("winter-wedding-demo-400");
    const escPreset = CHAOS_PRESETS.find((p) => p.id === "multi-family-escalation")!;
    const payload = escPreset.buildPayload(event, activeJob!);

    const accepted = await mockTriggerRsvpPatch(event.eventId, payload);
    // Advance past mock readyAtMs by checking directly after mocking Date.now
    const realNow = Date.now;
    Date.now = () => realNow() + 3000;
    try {
      const result = await mockGetJob(event.eventId, accepted.jobId);
      expect(result.status).toBe("SUCCEEDED");
      expect(result.selectedStrategy).toBe("FULL_MIN_DISRUPTION");
      expect(result.changeDiff?.escalationTriggered).toBe(true);
      expect(result.candidates.FULL_MIN_DISRUPTION.hardViolations).toBe(0);
    } finally {
      Date.now = realNow;
    }
  });
});
