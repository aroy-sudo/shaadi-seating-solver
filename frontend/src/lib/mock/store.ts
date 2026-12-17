import {
  SAMPLE_EVENT_400,
  SAMPLE_JOB_RESULT,
  type JobAcceptedResponse,
  type SeatingJob,
  type ShaadiEvent,
} from "../contracts";

export interface MockJobEntry {
  job: SeatingJob;
  readyAtMs: number;
  finalJob: SeatingJob;
}

export interface MockStore {
  event: ShaadiEvent;
  jobs: Record<string, MockJobEntry>;
  initialized: boolean;
  dirty: boolean;
}

const SESSION_STORAGE_KEY = "shaadi-mock-store-v1";

export const clone = <T>(val: T): T => JSON.parse(JSON.stringify(val)) as T;

export const mockStore: MockStore = {
  event: clone(SAMPLE_EVENT_400),
  jobs: {},
  initialized: false,
  dirty: false,
};

function withSessionStorage<T>(fn: (storage: Storage) => T): T | null {
  if (typeof window === "undefined") return null;
  try {
    const storage = window.sessionStorage;
    return storage ? fn(storage) : null;
  } catch {
    return null;
  }
}

export function persistMockStore() {
  withSessionStorage((storage) => {
    storage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({
        event: mockStore.event,
        jobs: mockStore.jobs,
        initialized: mockStore.initialized,
        dirty: mockStore.dirty,
      })
    );
  });
}

function hydrateFromSession(): boolean {
  return (
    withSessionStorage((storage) => {
      const raw = storage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as Partial<MockStore>;
      if (!parsed.event || !parsed.jobs) return false;
      mockStore.event = parsed.event;
      mockStore.jobs = parsed.jobs;
      mockStore.initialized = true;
      mockStore.dirty = Boolean(parsed.dirty);
      return true;
    }) ?? false
  );
}

export function ensureMockInitialized() {
  if (mockStore.initialized) return;
  if (hydrateFromSession()) return;
  const initialEvent = clone(SAMPLE_EVENT_400);
  const initialJob = clone(SAMPLE_JOB_RESULT);
  initialEvent.activeJobId = initialJob.jobId;
  mockStore.event = initialEvent;
  mockStore.jobs[initialJob.jobId] = {
    job: initialJob,
    finalJob: clone(initialJob),
    readyAtMs: 0,
  };
  mockStore.initialized = true;
  mockStore.dirty = false;
  persistMockStore();
}

export function resetMockStoreForTests(opts?: { clearStorage?: boolean }) {
  mockStore.event = clone(SAMPLE_EVENT_400);
  mockStore.jobs = {};
  mockStore.initialized = false;
  mockStore.dirty = false;
  if (opts?.clearStorage !== false) {
    withSessionStorage((storage) => storage.removeItem(SESSION_STORAGE_KEY));
  }
}

export function resolveMockJob(entry: MockJobEntry): SeatingJob {
  if (Date.now() >= entry.readyAtMs) {
    return clone(entry.finalJob);
  }
  return clone(entry.job);
}

export function enqueueMockJob(
  eventId: string,
  runningJob: SeatingJob,
  finalJob: SeatingJob,
  delayMs: number = 1350
): JobAcceptedResponse {
  mockStore.jobs[runningJob.jobId] = {
    job: runningJob,
    finalJob,
    readyAtMs: Date.now() + delayMs,
  };
  persistMockStore();

  return {
    eventId,
    jobId: runningJob.jobId,
    status: "RUNNING",
    executionArn: runningJob.executionArn,
  };
}
