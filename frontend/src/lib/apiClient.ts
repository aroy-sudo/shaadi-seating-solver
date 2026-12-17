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

export const DEFAULT_EVENT_ID = "winter-wedding-demo-400";

export class ApiRequestError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status: number, code: string, details?: unknown) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function isMockMode(): boolean {
  const flag = process.env.NEXT_PUBLIC_USE_MOCK;
  if (flag === "false") return false;
  if (flag === "true") return true;
  // Default to mock mode if API URL is not configured
  return !process.env.NEXT_PUBLIC_API_URL;
}

export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new Error(
      "NEXT_PUBLIC_API_URL is not configured while NEXT_PUBLIC_USE_MOCK=false."
    );
  }
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    const errObj = parsed as Partial<ApiError> | null;
    const msg = errObj?.error || `HTTP ${res.status} calling ${path}`;
    const code = errObj?.code || `HTTP_${res.status}`;
    throw new ApiRequestError(
      errObj?.code ? `${msg} [${errObj.code}]` : msg,
      res.status,
      code,
      errObj?.details
    );
  }

  return parsed as T;
}

export async function seedDemoEvent(): Promise<ShaadiEvent> {
  if (isMockMode()) {
    return mockSeedDemo();
  }
  return fetchJson<ShaadiEvent>("/events/seed-demo", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function getEventState(
  eventId: string = DEFAULT_EVENT_ID
): Promise<GetEventResponse> {
  if (isMockMode()) {
    return mockGetEvent(eventId);
  }
  return fetchJson<GetEventResponse>(`/events/${encodeURIComponent(eventId)}`);
}

/**
 * Loads the event state and automatically seeds the canonical demo event once
 * if Live AWS DynamoDB returns 404 EVENT_NOT_FOUND on first boot.
 */
export async function loadEventWithAutoSeed(
  eventId: string = DEFAULT_EVENT_ID
): Promise<GetEventResponse> {
  try {
    return await getEventState(eventId);
  } catch (err) {
    const isNotFound =
      err instanceof ApiRequestError &&
      (err.status === 404 || err.code === "EVENT_NOT_FOUND");
    if (!isNotFound || isMockMode()) {
      throw err;
    }
    const seeded = await seedDemoEvent();
    return { event: seeded, activeJob: null };
  }
}

export async function startSolveJob(
  eventId: string = DEFAULT_EVENT_ID,
  body: SolveRequest = { mode: "INITIAL" }
): Promise<JobAcceptedResponse> {
  if (isMockMode()) {
    return mockTriggerSolve(eventId, body);
  }
  return fetchJson<JobAcceptedResponse>(
    `/events/${encodeURIComponent(eventId)}/solve`,
    {
      method: "POST",
      body: JSON.stringify(body),
    }
  );
}

export async function startRsvpPatchJob(
  eventId: string = DEFAULT_EVENT_ID,
  body: RsvpPatchRequest
): Promise<JobAcceptedResponse> {
  if (isMockMode()) {
    return mockTriggerRsvpPatch(eventId, body);
  }
  return fetchJson<JobAcceptedResponse>(
    `/events/${encodeURIComponent(eventId)}/rsvp-patch`,
    {
      method: "POST",
      body: JSON.stringify(body),
    }
  );
}

export async function getJobStatus(
  eventId: string,
  jobId: string
): Promise<SeatingJob> {
  if (isMockMode()) {
    return mockGetJob(eventId, jobId);
  }
  return fetchJson<SeatingJob>(
    `/events/${encodeURIComponent(eventId)}/jobs/${encodeURIComponent(jobId)}`
  );
}

export async function pollJobUntilDone(
  eventId: string,
  jobId: string,
  onTick?: (job: SeatingJob) => void,
  intervalMs: number = 1500,
  maxAttempts: number = 60
): Promise<SeatingJob> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const job = await getJobStatus(eventId, jobId);
    onTick?.(job);
    if (job.status === "SUCCEEDED" || job.status === "FAILED") {
      return job;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error("Timed out waiting for Step Functions seating job to finish.");
}
