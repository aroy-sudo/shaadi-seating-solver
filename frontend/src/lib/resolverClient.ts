import type {
  AuthTokenView,
  BulkRSVPRequestPayload,
  CheckInView,
  EventRosterView,
  FloorplanApproveResponseView,
  FloorplanGeoJSONView,
  HITLApproveRequestPayload,
  InfeasibilityDiagnosticView,
  MediaAnalysisResponseView,
  ResolverEventView,
  RosterGuestView,
  SeatingPlanView,
  SolveMode,
  UserRole,
  UserView,
  WalkInRequestPayload,
  WalkInView,
  WSMessageEnvelope,
} from "./resolverTypes";

export function getResolverApiBaseUrl(): string {
  const configured =
    process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "";
  if (configured.trim()) {
    return configured.trim().replace(/\/+$/, "");
  }
  return "http://127.0.0.1:8000";
}

export function getResolverWsBaseUrl(): string {
  const httpUrl = getResolverApiBaseUrl();
  if (httpUrl.startsWith("https://")) {
    return `wss://${httpUrl.slice("https://".length)}`;
  }
  if (httpUrl.startsWith("http://")) {
    return `ws://${httpUrl.slice("http://".length)}`;
  }
  return httpUrl;
}

export class ResolverApiError extends Error {
  status: number;
  diagnostic: InfeasibilityDiagnosticView | null;

  constructor(
    message: string,
    status: number,
    diagnostic: InfeasibilityDiagnosticView | null = null
  ) {
    super(message);
    this.name = "ResolverApiError";
    this.status = status;
    this.diagnostic = diagnostic;
  }
}

async function requestJson<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {}
): Promise<T> {
  const baseUrl = getResolverApiBaseUrl();
  const headers = new Headers(options.headers);
  if (options.token) {
    headers.set("Authorization", `Bearer ${options.token}`);
  }
  if (
    options.body !== undefined &&
    !(options.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  if (!res.ok) {
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    } catch {
      parsed = null;
    }

    if (res.status === 422 && parsed && typeof parsed.reason === "string") {
      const diag = parsed as unknown as InfeasibilityDiagnosticView;
      throw new ResolverApiError(diag.detail || diag.reason, 422, diag);
    }

    const detail =
      typeof parsed?.detail === "string"
        ? parsed.detail
        : `Request failed (HTTP ${res.status}) for ${path}`;
    throw new ResolverApiError(detail, res.status, null);
  }

  return (text ? JSON.parse(text) : null) as T;
}

export async function checkBackendHealth(): Promise<{ status: string; service: string }> {
  return requestJson<{ status: string; service: string }>("/health");
}

export async function registerUser(payload: {
  email: string;
  password: string;
  full_name: string;
  role: UserRole;
}): Promise<AuthTokenView> {
  return requestJson<AuthTokenView>("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthTokenView> {
  return requestJson<AuthTokenView>("/v1/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchCurrentUser(token: string): Promise<UserView> {
  return requestJson<UserView>("/v1/auth/me", { token });
}

export async function listEvents(token: string): Promise<ResolverEventView[]> {
  return requestJson<ResolverEventView[]>("/v1/events", { token });
}

export async function seedDemoEventBackend(token: string): Promise<ResolverEventView> {
  return requestJson<ResolverEventView>("/v1/events/seed-demo", {
    method: "POST",
    token,
  });
}

export async function createEvent(
  token: string,
  payload: { name: string; event_type: string; event_date: string }
): Promise<ResolverEventView> {
  return requestJson<ResolverEventView>("/v1/events", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export async function getEventDetail(
  token: string,
  eventId: string
): Promise<ResolverEventView> {
  return requestJson<ResolverEventView>(
    `/v1/events/${encodeURIComponent(eventId)}`,
    { token }
  );
}

export async function analyzeMediaScan(
  token: string,
  eventId: string,
  file: File | Blob,
  options: {
    filename?: string;
    view?: "auto" | "overhead" | "perspective";
    conf?: number;
    autoApprove?: boolean;
    geminiApiKey?: string | null;
  } = {}
): Promise<MediaAnalysisResponseView> {
  const form = new FormData();
  const fname =
    options.filename ||
    (file instanceof File ? file.name : "venue-hall.png");
  form.append("file", file, fname);

  const params = new URLSearchParams({
    view: options.view ?? "auto",
    conf: String(options.conf ?? 0.25),
    auto_approve: String(options.autoApprove ?? true),
  });

  const headers: Record<string, string> = {};
  if (options.geminiApiKey?.trim()) {
    headers["X-Gemini-Api-Key"] = options.geminiApiKey.trim();
  }

  return requestJson<MediaAnalysisResponseView>(
    `/v1/events/${encodeURIComponent(eventId)}/scan/analyze-media?${params.toString()}`,
    {
      method: "POST",
      token,
      headers,
      body: form,
    }
  );
}

export async function getFloorplan(
  token: string,
  eventId: string
): Promise<FloorplanGeoJSONView> {
  return requestJson<FloorplanGeoJSONView>(
    `/v1/events/${encodeURIComponent(eventId)}/floorplan`,
    { token }
  );
}

export async function approveFloorplan(
  token: string,
  eventId: string,
  payload: HITLApproveRequestPayload = {}
): Promise<FloorplanApproveResponseView> {
  return requestJson<FloorplanApproveResponseView>(
    `/v1/events/${encodeURIComponent(eventId)}/floorplan/approve`,
    {
      method: "POST",
      token,
      body: JSON.stringify(payload),
    }
  );
}

export async function bulkImportRsvps(
  token: string,
  eventId: string,
  payload: BulkRSVPRequestPayload
): Promise<{
  event_id: string;
  parties_created: number;
  guests_created: number;
  constraints_created: number;
}> {
  const idempotencyKey =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `rsvp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return requestJson(
    `/v1/events/${encodeURIComponent(eventId)}/rsvps/bulk`,
    {
      method: "POST",
      token,
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(payload),
    }
  );
}

export async function getEventRoster(
  token: string,
  eventId: string
): Promise<EventRosterView> {
  return requestJson<EventRosterView>(
    `/v1/events/${encodeURIComponent(eventId)}/roster`,
    { token }
  );
}

export async function patchGuest(
  token: string,
  eventId: string,
  guestId: string,
  payload: {
    pinned_table_id?: string | null;
    clear_pin?: boolean;
    is_wheelchair?: boolean;
    is_elderly?: boolean;
  }
): Promise<RosterGuestView> {
  return requestJson<RosterGuestView>(
    `/v1/events/${encodeURIComponent(eventId)}/guests/${encodeURIComponent(guestId)}`,
    {
      method: "PATCH",
      token,
      body: JSON.stringify(payload),
    }
  );
}

export async function pinPartyOrGuestAndSolve(
  token: string,
  eventId: string,
  payload: {
    party_id?: string;
    guest_id?: string;
    target_table_id: string | null;
    resolve_now?: boolean;
  }
): Promise<SeatingPlanView> {
  return requestJson<SeatingPlanView>(
    `/v1/events/${encodeURIComponent(eventId)}/pin-party`,
    {
      method: "POST",
      token,
      body: JSON.stringify(payload),
    }
  );
}

export async function solveSeating(
  token: string,
  eventId: string,
  options: {
    mode?: SolveMode;
    buffer_seats_per_table?: number;
    max_time_seconds?: number;
  } = {}
): Promise<SeatingPlanView> {
  return requestJson<SeatingPlanView>(
    `/v1/events/${encodeURIComponent(eventId)}/solve`,
    {
      method: "POST",
      token,
      body: JSON.stringify({
        mode: options.mode ?? "FULL",
        buffer_seats_per_table: options.buffer_seats_per_table ?? 0,
        ...(options.max_time_seconds
          ? { max_time_seconds: options.max_time_seconds }
          : {}),
      }),
    }
  );
}

export async function getActiveSeatingPlan(
  token: string,
  eventId: string
): Promise<SeatingPlanView> {
  return requestJson<SeatingPlanView>(
    `/v1/events/${encodeURIComponent(eventId)}/seating-plans/active`,
    { token }
  );
}

export async function checkInGuest(
  token: string,
  eventId: string,
  guestId: string
): Promise<CheckInView> {
  return requestJson<CheckInView>(
    `/v1/events/${encodeURIComponent(eventId)}/check-in`,
    {
      method: "POST",
      token,
      body: JSON.stringify({ guest_id: guestId }),
    }
  );
}

export async function addWalkInGuest(
  token: string,
  eventId: string,
  payload: WalkInRequestPayload
): Promise<WalkInView> {
  return requestJson<WalkInView>(
    `/v1/events/${encodeURIComponent(eventId)}/walk-in`,
    {
      method: "POST",
      token,
      body: JSON.stringify(payload),
    }
  );
}

export function subscribeEventWebSocket(
  eventId: string,
  token: string,
  onEvent: (msg: WSMessageEnvelope) => void,
  onStatusChange?: (connected: boolean) => void
): () => void {
  if (typeof WebSocket === "undefined") {
    return () => {};
  }

  let closed = false;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  const wsUrl = `${getResolverWsBaseUrl()}/v1/ws/events/${encodeURIComponent(
    eventId
  )}?token=${encodeURIComponent(token)}`;
  const ws = new WebSocket(wsUrl);

  ws.onopen = () => {
    onStatusChange?.(true);
    pingTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send("ping");
      }
    }, 25000);
  };

  ws.onmessage = (evt) => {
    try {
      const data = JSON.parse(String(evt.data)) as WSMessageEnvelope;
      if (data.type !== "PONG") {
        onEvent(data);
      }
    } catch {
      // Ignore malformed frames
    }
  };

  ws.onerror = () => {
    onStatusChange?.(false);
  };

  ws.onclose = () => {
    onStatusChange?.(false);
    if (pingTimer) clearInterval(pingTimer);
  };

  return () => {
    if (closed) return;
    closed = true;
    if (pingTimer) clearInterval(pingTimer);
    if (
      ws.readyState === WebSocket.OPEN ||
      ws.readyState === WebSocket.CONNECTING
    ) {
      ws.close();
    }
  };
}
