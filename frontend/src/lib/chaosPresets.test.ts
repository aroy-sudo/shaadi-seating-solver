import { describe, expect, it } from "vitest";
import { CHAOS_PRESETS } from "./chaosPresets";
import { SAMPLE_EVENT_400, SAMPLE_JOB_RESULT } from "./contracts";

describe("Seam 3: Chaos Simulator presets", () => {
  it("exposes 3 distinct hackathon presets generating valid RsvpPatchRequest payloads", () => {
    expect(CHAOS_PRESETS).toHaveLength(3);

    for (const preset of CHAOS_PRESETS) {
      const payload = preset.buildPayload(SAMPLE_EVENT_400, SAMPLE_JOB_RESULT);
      expect(payload.baseJobId).toBe(SAMPLE_JOB_RESULT.jobId);
      const hasMutation =
        (payload.addedParties?.length ?? 0) > 0 ||
        (payload.updatedParties?.length ?? 0) > 0 ||
        (payload.newConflicts?.length ?? 0) > 0;
      expect(hasMutation).toBe(true);
    }
  });

  it("Sudden Wheelchair preset targets an existing party seated at a non-accessible table", () => {
    const wheelchairPreset = CHAOS_PRESETS.find((p) => p.id === "sudden-wheelchair")!;
    const payload = wheelchairPreset.buildPayload(SAMPLE_EVENT_400, SAMPLE_JOB_RESULT);
    const patched = payload.updatedParties?.[0];
    expect(patched).toBeDefined();

    const assignedTid =
      SAMPLE_JOB_RESULT.candidates[SAMPLE_JOB_RESULT.selectedStrategy].assignments[
        patched!.partyId
      ];
    const table = SAMPLE_EVENT_400.tables.find((t) => t.tableId === assignedTid)!;
    expect(table.wheelchairAccessible).toBe(false);
    expect(patched!.wheelchairs).toBeGreaterThan(0);
  });
});
