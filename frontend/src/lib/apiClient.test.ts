import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_EVENT_ID,
  getEventState,
  getJobStatus,
  loadEventWithAutoSeed,
  pollJobUntilDone,
  seedDemoEvent,
  startRsvpPatchJob,
  startSolveJob,
} from "./apiClient";
import { resetMockStoreForTests } from "./mockSolver";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

describe("Seam 1: apiClient + mockSolver lifecycle", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK", "true");
    vi.stubEnv("NEXT_PUBLIC_API_URL", "");
    vi.stubGlobal("window", { sessionStorage: createMemoryStorage(), localStorage: createMemoryStorage() });
    resetMockStoreForTests();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("seedDemoEvent resets activeJob to null while preserving 400 guests across 45 tables", async () => {
    const seeded = await seedDemoEvent();
    expect(seeded.activeJobId).toBeNull();
    expect(seeded.tables).toHaveLength(45);

    const state = await getEventState(DEFAULT_EVENT_ID);
    expect(state.activeJob).toBeNull();
    expect(state.event.parties.reduce((sum, p) => sum + p.size, 0)).toBe(400);
  });

  it("re-solves mutated existing parties instead of returning stale SAMPLE_JOB_RESULT", async () => {
    vi.useFakeTimers();
    const initial = await getEventState(DEFAULT_EVENT_ID);
    const baseJobId = initial.activeJob!.jobId;

    // Pin P015 (currently at T02 in SAMPLE_JOB_RESULT) to T10
    const patchAccepted = await startRsvpPatchJob(DEFAULT_EVENT_ID, {
      baseJobId,
      updatedParties: [{ partyId: "P015", pinnedTableId: "T10" }],
    });
    vi.advanceTimersByTime(2000);
    await getJobStatus(DEFAULT_EVENT_ID, patchAccepted.jobId);

    // Trigger INITIAL solve without customWeights — must honor P015 pinnedTableId = T10
    const solveAccepted = await startSolveJob(DEFAULT_EVENT_ID, { mode: "INITIAL" });
    vi.advanceTimersByTime(2000);
    const solvedJob = await getJobStatus(DEFAULT_EVENT_ID, solveAccepted.jobId);

    expect(solvedJob.status).toBe("SUCCEEDED");
    expect(solvedJob.candidates.BALANCED.assignments["P015"]).toBe("T10");
  });

  it("transitions impossible over-capacity rsvp-patch jobs to FAILED with errorMessage", async () => {
    vi.useFakeTimers();
    const initial = await getEventState(DEFAULT_EVENT_ID);
    const baseJobId = initial.activeJob!.jobId;

    const patchAccepted = await startRsvpPatchJob(DEFAULT_EVENT_ID, {
      baseJobId,
      addedParties: [
        {
          partyId: "P999",
          name: "Giant Impossible Wedding Bus",
          size: 60,
          elders: 0,
          wheelchairs: 0,
          group: "COLLEAGUES",
          vip: false,
          mustAvoid: [],
          pinnedTableId: null,
        },
      ],
    });

    vi.advanceTimersByTime(2000);
    const failedJob = await getJobStatus(DEFAULT_EVENT_ID, patchAccepted.jobId);

    expect(failedJob.status).toBe("FAILED");
    expect(failedJob.errorMessage).toBeTruthy();

    // Verify event activeJobId remains on the prior SUCCEEDED baseline job
    const afterFailed = await getEventState(DEFAULT_EVENT_ID);
    expect(afterFailed.activeJob?.jobId).toBe(baseJobId);
    expect(afterFailed.activeJob?.status).toBe("SUCCEEDED");
  });

  it("persists mock mutations in sessionStorage across in-memory cache resets", async () => {
    vi.useFakeTimers();
    const initial = await getEventState(DEFAULT_EVENT_ID);

    const patchAccepted = await startRsvpPatchJob(DEFAULT_EVENT_ID, {
      baseJobId: initial.activeJob!.jobId,
      addedParties: [
        {
          partyId: "P901",
          name: "Session Persisted Family",
          size: 3,
          elders: 1,
          wheelchairs: 0,
          group: "GROOM_EXTENDED",
          vip: false,
          mustAvoid: [],
          pinnedTableId: null,
        },
      ],
    });
    vi.advanceTimersByTime(2000);
    await getJobStatus(DEFAULT_EVENT_ID, patchAccepted.jobId);

    // Simulate page reload wiping JS memory while keeping sessionStorage
    resetMockStoreForTests({ clearStorage: false });
    const reloaded = await getEventState(DEFAULT_EVENT_ID);

    expect(reloaded.event.parties.some((p) => p.partyId === "P901")).toBe(true);
    expect(reloaded.activeJob?.jobId).toBe(patchAccepted.jobId);
  });

  it("loadEventWithAutoSeed auto-seeds once when live API returns 404 EVENT_NOT_FOUND", async () => {
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK", "false");
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.com");

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: "Event not found", code: "EVENT_NOT_FOUND" }),
          { status: 404, headers: { "Content-Type": "application/json" } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            eventId: DEFAULT_EVENT_ID,
            name: "Rohan & Meera's Winter Wedding",
            venue: { width: 1200, height: 800, stage: { x: 0, y: 0, width: 1, height: 1 }, heaters: [], draughtZones: [] },
            tables: [],
            parties: [],
            activeJobId: null,
            updatedAt: "2026-12-17T12:00:00Z",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    const res = await loadEventWithAutoSeed(DEFAULT_EVENT_ID);
    const session = window.localStorage.getItem("shaadi.demoSession.v1");
    expect(session).toMatch(/^[0-9a-f-]{36}$/);
    for (const [, init] of fetchMock.mock.calls) {
      expect(init.headers.Authorization).toBe(`Bearer ${session}`);
    }
    expect(res.event.eventId).toBe(DEFAULT_EVENT_ID);
    expect(res.activeJob).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("loadEventWithAutoSeed does not auto-seed on generic 404 without EVENT_NOT_FOUND code", async () => {
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK", "false");
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.com");

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "Not Found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(loadEventWithAutoSeed(DEFAULT_EVENT_ID)).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid wheelchair counts and self/unknown feud conflicts with 400 VALIDATION_ERROR in mock rsvp-patch", async () => {
    const initial = await getEventState(DEFAULT_EVENT_ID);
    const baseJobId = initial.activeJob!.jobId;

    await expect(
      startRsvpPatchJob(DEFAULT_EVENT_ID, {
        baseJobId,
        addedParties: [
          {
            partyId: "P950",
            name: "Invalid Buffer Party",
            size: 2,
            elders: 0,
            wheelchairs: 3,
            group: "COLLEAGUES",
            vip: false,
            mustAvoid: [],
            pinnedTableId: null,
          },
        ],
      })
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    await expect(
      startRsvpPatchJob(DEFAULT_EVENT_ID, {
        baseJobId,
        newConflicts: [["P001", "P999999"]],
      })
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    await expect(
      startRsvpPatchJob(DEFAULT_EVENT_ID, {
        baseJobId,
        newConflicts: [["P001", "P001"]],
      })
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
  });

  it("forwards AbortSignal into live fetchJson inside getJobStatus", async () => {
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK", "false");
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.com");

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          eventId: DEFAULT_EVENT_ID,
          jobId: "job-1",
          mode: "INITIAL",
          status: "SUCCEEDED",
          executionArn: "arn:aws:states:us-east-1:123:execution:x",
          selectedStrategy: "BALANCED",
          createdAt: "2026-12-17T12:00:00Z",
          completedAt: "2026-12-17T12:00:03Z",
          timingsMs: { validate: 100, solve: 500, evaluate: 100, total: 700 },
          candidates: {},
          changeDiff: null,
          explanations: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const ac = new AbortController();
    await getJobStatus(DEFAULT_EVENT_ID, "job-1", ac.signal);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.com/events/winter-wedding-demo-400/jobs/job-1",
      expect.objectContaining({ signal: ac.signal })
    );
  });

  it("retries once cleanly when pollJobUntilDone encounters a transient 5xx poll error", async () => {
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK", "false");
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.com");

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: "Transient 503", code: "STEP_FUNCTIONS_ERROR" }),
          { status: 503, headers: { "Content-Type": "application/json" } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            eventId: DEFAULT_EVENT_ID,
            jobId: "job-retry",
            mode: "INITIAL",
            status: "SUCCEEDED",
            executionArn: "arn:aws:states:us-east-1:123:execution:x",
            selectedStrategy: "BALANCED",
            createdAt: "2026-12-17T12:00:00Z",
            completedAt: "2026-12-17T12:00:03Z",
            timingsMs: { validate: 100, solve: 500, evaluate: 100, total: 700 },
            candidates: {},
            changeDiff: null,
            explanations: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    const job = await pollJobUntilDone(DEFAULT_EVENT_ID, "job-retry", undefined, 1, 5);
    expect(job.status).toBe("SUCCEEDED");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("assigns symmetric move reasons to both sides of a new conflict and generates distinct jobIds within 1ms", async () => {
    vi.useFakeTimers();
    const initial = await getEventState(DEFAULT_EVENT_ID);
    const a1 = await startSolveJob(DEFAULT_EVENT_ID, { mode: "INITIAL" });
    const a2 = await startSolveJob(DEFAULT_EVENT_ID, { mode: "INITIAL" });
    expect(a1.jobId).not.toBe(a2.jobId);

    // Trigger conflict between P003 (pinned T04) and P008 (co-seated at T04) -> P008 must move with reason
    const patchAccepted = await startRsvpPatchJob(DEFAULT_EVENT_ID, {
      baseJobId: initial.activeJob!.jobId,
      newConflicts: [["P008", "P003"]],
    });
    vi.advanceTimersByTime(2000);
    const job = await getJobStatus(DEFAULT_EVENT_ID, patchAccepted.jobId);
    expect(job.status).toBe("SUCCEEDED");
    const move = job.changeDiff?.moves.find((m) => m.partyId === "P008");
    expect(move).toBeDefined();
    expect(move?.reason.toLowerCase()).toContain("feud");
  });
});
