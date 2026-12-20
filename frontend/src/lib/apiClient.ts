import type {
  ApiError,
  GetEventResponse,
  JobAcceptedResponse,
  RsvpPatchRequest,
  SeatingJob,
  ShaadiEvent,
  SolveRequest,
} from "./contracts";
import {
  mockGetEvent,
  mockGetJob,
  mockSeedDemo,
  mockTriggerRsvpPatch,
  mockTriggerSolve,
} from "./mockSolver";

import { ApiRequestError } from "./errors";
export { ApiRequestError };

export const DEFAULT_EVENT_ID = "winter-wedding-demo-400";

export function isMockMode(): boolean {
  const flag = process.env.NEXT_PUBLIC_USE_MOCK;
  if (flag === "false") return false;
  if (flag === "true") return true;
  return !process.env.NEXT_PUBLIC_API_URL;
}

export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");
}

let pageSession: string | undefined;

function demoSession(): string {
  const key = "shaadi.demoSession.v1";
  try {
    const saved = window.localStorage.getItem(key);
    if (saved && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(saved)) {
      return saved;
    }
    pageSession ??= crypto.randomUUID();
    window.localStorage.setItem(key, pageSession);
    return pageSession;
  } catch {
    // Private browsing may block storage. Keep the session until reload.
    return (pageSession ??= crypto.randomUUID());
  }
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new Error(
      "NEXT_PUBLIC_API_URL is not configured while NEXT_PUBLIC_USE_MOCK=false."
    );
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${demoSession()}`,
  };
  if (init?.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      ...headers,
      ...(init?.headers ?? {}),
    },
  });

  const text = await res.text();
  if (!res.ok) {
    let errObj: Partial<ApiError> | null = null;
    try {
      errObj = text ? (JSON.parse(text) as Partial<ApiError>) : null;
    } catch {
      errObj = null;
    }
    const msg = errObj?.error || `HTTP ${res.status} calling ${path}`;
    const code = errObj?.code || `HTTP_${res.status}`;
    throw new ApiRequestError(
      errObj?.code ? `${msg} [${errObj.code}]` : msg,
      res.status,
      code,
      errObj?.details
    );
  }

  return (text ? JSON.parse(text) : null) as T;
}

export async function seedDemoEvent(signal?: AbortSignal): Promise<ShaadiEvent> {
  if (isMockMode()) {
    return mockSeedDemo();
  }
  return fetchJson<ShaadiEvent>("/events/seed-demo", {
    method: "POST",
    body: JSON.stringify({}),
    ...(signal ? { signal } : {}),
  });
}

export async function getEventState(
  eventId: string = DEFAULT_EVENT_ID,
  signal?: AbortSignal
): Promise<GetEventResponse> {
  if (isMockMode()) {
    return mockGetEvent(eventId);
  }
  return fetchJson<GetEventResponse>(
    `/events/${encodeURIComponent(eventId)}`,
    signal ? { signal } : undefined
  );
}

/**
 * Loads the event state and automatically seeds the canonical demo event once
 * if Live AWS DynamoDB returns 404 EVENT_NOT_FOUND on first boot.
 */
export async function loadEventWithAutoSeed(
  eventId: string = DEFAULT_EVENT_ID,
  signal?: AbortSignal
): Promise<GetEventResponse> {
  try {
    return await getEventState(eventId, signal);
  } catch (err) {
    const isMissingEvent =
      err instanceof ApiRequestError && err.code === "EVENT_NOT_FOUND";
    if (!isMissingEvent || isMockMode()) {
      throw err;
    }
    const seeded = await seedDemoEvent(signal);
    return { event: seeded, activeJob: null };
  }
}

export async function startSolveJob(
  eventId: string = DEFAULT_EVENT_ID,
  body: SolveRequest = { mode: "INITIAL" },
  signal?: AbortSignal
): Promise<JobAcceptedResponse> {
  if (isMockMode()) {
    return mockTriggerSolve(eventId, body);
  }
  return fetchJson<JobAcceptedResponse>(
    `/events/${encodeURIComponent(eventId)}/solve`,
    {
      method: "POST",
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    }
  );
}

export async function startRsvpPatchJob(
  eventId: string = DEFAULT_EVENT_ID,
  body: RsvpPatchRequest,
  signal?: AbortSignal
): Promise<JobAcceptedResponse> {
  if (isMockMode()) {
    return mockTriggerRsvpPatch(eventId, body);
  }
  return fetchJson<JobAcceptedResponse>(
    `/events/${encodeURIComponent(eventId)}/rsvp-patch`,
    {
      method: "POST",
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    }
  );
}

export async function getJobStatus(
  eventId: string,
  jobId: string,
  signal?: AbortSignal
): Promise<SeatingJob> {
  if (isMockMode()) {
    return mockGetJob(eventId, jobId);
  }
  return fetchJson<SeatingJob>(
    `/events/${encodeURIComponent(eventId)}/jobs/${encodeURIComponent(jobId)}`,
    signal ? { signal } : undefined
  );
}

function isTransientPollError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === "AbortError") return false;
  if (err instanceof ApiRequestError) {
    return err.status >= 500 || err.status === 429;
  }
  // Network offline / TypeError fetch error
  return err instanceof Error;
}

export async function pollJobUntilDone(
  eventId: string,
  jobId: string,
  onTick?: (job: SeatingJob) => void,
  intervalMs: number = 1500,
  maxAttempts: number = 120,
  signal?: AbortSignal
): Promise<SeatingJob> {
  let transientErrors = 0;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (signal?.aborted) {
      throw new DOMException("Polling aborted", "AbortError");
    }

    try {
      const job = await getJobStatus(eventId, jobId, signal);
      transientErrors = 0;
      if (signal?.aborted) {
        throw new DOMException("Polling aborted", "AbortError");
      }
      onTick?.(job);
      if (job.status === "SUCCEEDED" || job.status === "FAILED") {
        return job;
      }
    } catch (err) {
      if (!isTransientPollError(err) || transientErrors >= 2) {
        throw err;
      }
      transientErrors += 1;
    }

    await new Promise<void>((resolve, reject) => {
      const abort = () => {
        clearTimeout(timer);
        reject(new DOMException("Polling aborted", "AbortError"));
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", abort);
        resolve();
      }, intervalMs);
      signal?.addEventListener("abort", abort, { once: true });
    });
  }
  throw new Error("Timed out waiting for Step Functions seating job to finish.");
}
