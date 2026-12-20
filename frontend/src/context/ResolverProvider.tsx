"use client";

import { isMockMode } from "@/lib/apiClient";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  addWalkInGuest,
  analyzeMediaScan,
  approveFloorplan,
  bulkImportRsvps,
  checkBackendHealth,
  checkInGuest,
  createEvent,
  fetchCurrentUser,
  getActiveSeatingPlan,
  getEventDetail,
  getEventRoster,
  getFloorplan,
  listEvents,
  loginUser,
  pinPartyOrGuestAndSolve,
  registerUser,
  ResolverApiError,
  seedDemoEventBackend,
  solveSeating,
  subscribeEventWebSocket,
} from "@/lib/resolverClient";
import type {
  BulkRSVPRequestPayload,
  DetectionBoxView,
  EventRosterView,
  FloorplanGeoJSONView,
  HITLApproveRequestPayload,
  InfeasibilityDiagnosticView,
  MediaAnalysisResponseView,
  ResolverEventView,
  SeatingPlanView,
  SolveMode,
  UserRole,
  UserView,
  WalkInRequestPayload,
  WalkInView,
  WSMessageEnvelope,
} from "@/lib/resolverTypes";

export type WorkspaceMode = "live" | "showcase";

export interface WSEventLogItem {
  id: string;
  timestamp: string;
  type: WSMessageEnvelope["type"] | "INFO";
  summary: string;
}

export interface UploadedScanPreview {
  imageUrl: string;
  fileName: string;
  analysisMode: string;
  mediaKind: string;
  viewMode: "overhead" | "perspective";
  scaleMPerPx: number | null;
  tablesDetected: number;
  chairsDetected: number;
  yoloCounts: Record<string, number>;
  detectionBoxes: DetectionBoxView[];
}

interface RoleCredentials {
  email: string;
  password: string;
  full_name: string;
  role: UserRole;
}

const DEMO_USERS: Record<UserRole, RoleCredentials> = {
  PLANNER: {
    email: "planner@shadi.local",
    password: "StrongPassword#2026",
    full_name: "Priya Planner",
    role: "PLANNER",
  },
  HOST: {
    email: "host@shadi.local",
    password: "HostPassword#2026",
    full_name: "Vikram Host",
    role: "HOST",
  },
  CHECKIN_STAFF: {
    email: "gate@shadi.local",
    password: "StaffPassword#2026",
    full_name: "Gate Check-In Staff",
    role: "CHECKIN_STAFF",
  },
};

const STORAGE_MODE_KEY = "shaadi-workspace-mode-v1";
const STORAGE_ROLE_KEY = "shaadi-demo-role-v1";
const STORAGE_EVENT_KEY = "shaadi-live-event-id-v1";

export interface ResolverContextValue {
  workspaceMode: WorkspaceMode;
  setWorkspaceMode: (mode: WorkspaceMode) => void;
  backendOnline: boolean;
  isBooting: boolean;
  isBusy: boolean;
  busyMessage: string | null;
  wsConnected: boolean;
  token: string | null;
  currentUser: UserView | null;
  currentRole: UserRole;
  switchRole: (role: UserRole) => Promise<void>;
  events: ResolverEventView[];
  activeEvent: ResolverEventView | null;
  floorplan: FloorplanGeoJSONView | null;
  seatingPlan: SeatingPlanView | null;
  roster: EventRosterView | null;
  lastScanPreview: UploadedScanPreview | null;
  lastWalkIn: WalkInView | null;
  error: string | null;
  infeasibility: InfeasibilityDiagnosticView | null;
  wsFeed: WSEventLogItem[];
  clearError: () => void;
  refreshActiveEvent: (eventIdOverride?: string) => Promise<void>;
  selectEvent: (eventId: string) => Promise<void>;
  createNewEvent: (payload: {
    name: string;
    event_type: string;
    event_date: string;
  }) => Promise<ResolverEventView | null>;
  seedNewDemoEvent: () => Promise<ResolverEventView | null>;
  runMediaScan: (
    file: File | Blob,
    options?: {
      filename?: string;
      previewUrl?: string;
      view?: "auto" | "overhead" | "perspective";
      conf?: number;
      autoApprove?: boolean;
      geminiApiKey?: string | null;
    }
  ) => Promise<MediaAnalysisResponseView | null>;
  submitHitlApprove: (payload?: HITLApproveRequestPayload) => Promise<boolean>;
  importBulkRsvps: (payload: BulkRSVPRequestPayload) => Promise<boolean>;
  runSolve: (options?: {
    mode?: SolveMode;
    buffer_seats_per_table?: number;
  }) => Promise<SeatingPlanView | null>;
  pinAndSolve: (payload: {
    party_id?: string;
    guest_id?: string;
    target_table_id: string | null;
  }) => Promise<SeatingPlanView | null>;
  performCheckIn: (guestId: string) => Promise<boolean>;
  performWalkIn: (payload: WalkInRequestPayload) => Promise<WalkInView | null>;
}

const ResolverContext = createContext<ResolverContextValue | null>(null);

async function ensureRoleToken(role: UserRole): Promise<{ token: string; user: UserView }> {
  const creds = DEMO_USERS[role];
  try {
    const logged = await loginUser({
      email: creds.email,
      password: creds.password,
    });
    return { token: logged.access_token, user: logged.user };
  } catch {
    const created = await registerUser(creds);
    return { token: created.access_token, user: created.user };
  }
}

export function ResolverProvider({ children }: { children: React.ReactNode }) {
  const [workspaceMode, setWorkspaceModeState] = useState<WorkspaceMode>(isMockMode() ? "live" : "showcase");
  const [backendOnline, setBackendOnline] = useState(false);
  const [isBooting, setIsBooting] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserView | null>(null);
  const [currentRole, setCurrentRole] = useState<UserRole>("PLANNER");

  const [events, setEvents] = useState<ResolverEventView[]>([]);
  const [activeEvent, setActiveEvent] = useState<ResolverEventView | null>(null);
  const [floorplan, setFloorplan] = useState<FloorplanGeoJSONView | null>(null);
  const [seatingPlan, setSeatingPlan] = useState<SeatingPlanView | null>(null);
  const [roster, setRoster] = useState<EventRosterView | null>(null);
  const [lastScanPreview, setLastScanPreview] = useState<UploadedScanPreview | null>(null);
  const [lastWalkIn, setLastWalkIn] = useState<WalkInView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [infeasibility, setInfeasibility] =
    useState<InfeasibilityDiagnosticView | null>(null);
  const [wsFeed, setWsFeed] = useState<WSEventLogItem[]>([]);

  const mountedRef = useRef(true);
  const tokenRef = useRef<string | null>(null);
  tokenRef.current = token;
  const activeEventIdRef = useRef<string | null>(null);
  activeEventIdRef.current = activeEvent?.event_id ?? null;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const setWorkspaceMode = useCallback((mode: WorkspaceMode) => {
    setWorkspaceModeState(mode);
    try {
      window.sessionStorage?.setItem(STORAGE_MODE_KEY, mode);
    } catch {
      // ignore storage failure
    }
  }, []);

  const pushFeed = useCallback(
    (type: WSEventLogItem["type"], summary: string) => {
      const now = new Date();
      const timestamp = now.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      setWsFeed((prev) => [
        {
          id: `${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp,
          type,
          summary,
        },
        ...prev.slice(0, 19),
      ]);
    },
    []
  );

  const handleApiError = useCallback((err: unknown) => {
    if (!mountedRef.current) return;
    if (err instanceof ResolverApiError) {
      setError(err.message);
      setInfeasibility(err.diagnostic);
      return;
    }
    setError(err instanceof Error ? err.message : "Backend request failed");
    setInfeasibility(null);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
    setInfeasibility(null);
  }, []);

  const loadEventBundle = useCallback(
    async (authToken: string, eventId: string) => {
      const [ev, fpRes, rosterRes, planRes] = await Promise.allSettled([
        getEventDetail(authToken, eventId),
        getFloorplan(authToken, eventId),
        getEventRoster(authToken, eventId),
        getActiveSeatingPlan(authToken, eventId),
      ]);

      if (!mountedRef.current) return;
      if (ev.status === "fulfilled") {
        setActiveEvent(ev.value);
        try {
          window.sessionStorage?.setItem(STORAGE_EVENT_KEY, ev.value.event_id);
        } catch {
          // ignore
        }
      }
      setFloorplan(fpRes.status === "fulfilled" ? fpRes.value : null);
      setRoster(rosterRes.status === "fulfilled" ? rosterRes.value : null);
      setSeatingPlan(planRes.status === "fulfilled" ? planRes.value : null);
    },
    []
  );

  const refreshActiveEvent = useCallback(
    async (eventIdOverride?: string) => {
      const tok = tokenRef.current;
      const eid = eventIdOverride ?? activeEventIdRef.current;
      if (!tok || !eid) return;
      await loadEventBundle(tok, eid);
    },
    [loadEventBundle]
  );

  useEffect(() => {
    if (!isMockMode()) {
      setIsBooting(false);
      return;
    }
    let cancelled = false;

    async function boot() {
      let initialMode: WorkspaceMode = "live";
      let initialRole: UserRole = "PLANNER";
      let preferredEventId: string | null = null;
      try {
        const storedMode = window.sessionStorage?.getItem(STORAGE_MODE_KEY);
        if (storedMode === "showcase" || storedMode === "live") {
          initialMode = storedMode;
        }
        const storedRole = window.sessionStorage?.getItem(STORAGE_ROLE_KEY);
        if (
          storedRole === "PLANNER" ||
          storedRole === "HOST" ||
          storedRole === "CHECKIN_STAFF"
        ) {
          initialRole = storedRole;
        }
        preferredEventId = window.sessionStorage?.getItem(STORAGE_EVENT_KEY);
      } catch {
        // ignore storage errors
      }
      if (!cancelled) {
        setWorkspaceModeState(initialMode);
        setCurrentRole(initialRole);
      }

      try {
        await checkBackendHealth();
        if (cancelled) return;
        setBackendOnline(true);

        const { token: tok, user } = await ensureRoleToken(initialRole);
        if (cancelled) return;
        setToken(tok);
        setCurrentUser(user);

        let evList = await listEvents(tok);
        if (evList.length === 0) {
          const seedAuth =
            initialRole === "CHECKIN_STAFF"
              ? await ensureRoleToken("PLANNER")
              : { token: tok };
          const seeded = await seedDemoEventBackend(seedAuth.token);
          evList = [seeded];
        }
        if (cancelled) return;
        setEvents(evList);

        const chosen =
          evList.find((e) => e.event_id === preferredEventId) ?? evList[0];
        if (chosen) {
          await loadEventBundle(tok, chosen.event_id);
        }
      } catch {
        if (!cancelled) {
          setBackendOnline(false);
          // Gracefully let showcase work when local FastAPI backend isn't running
          if (initialMode === "live") {
            setWorkspaceModeState("showcase");
          }
        }
      } finally {
        if (!cancelled) setIsBooting(false);
      }
    }

    void boot();
    return () => {
      cancelled = true;
    };
  }, [loadEventBundle]);

  // Live WebSocket subscription for real-time floorplan/solver/walk-in/check-in events
  useEffect(() => {
    const eid = activeEvent?.event_id;
    if (!token || !eid || !backendOnline) {
      setWsConnected(false);
      return;
    }

    const unsubscribe = subscribeEventWebSocket(
      eid,
      token,
      (msg) => {
        if (msg.type === "FLOORPLAN_APPROVED") {
          pushFeed("FLOORPLAN_APPROVED", "Updated walkways, aisles & accessibility checks");
        } else if (msg.type === "SEATING_PLAN_SOLVED") {
          const ms = msg.payload?.solver_time_ms ?? "";
          pushFeed(
            "SEATING_PLAN_SOLVED",
            `CP-SAT solved v${String(msg.payload?.version ?? "?")} in ${String(ms)}ms`
          );
        } else if (msg.type === "WALK_IN_ASSIGNED") {
          pushFeed(
            "WALK_IN_ASSIGNED",
            `${String(msg.payload?.full_name ?? "Walk-in")} seated at ${String(
              msg.payload?.assigned_table_code ?? "table"
            )} #${String(msg.payload?.seat_index ?? "")}`
          );
        } else if (msg.type === "GUEST_CHECKED_IN") {
          pushFeed(
            "GUEST_CHECKED_IN",
            `${String(msg.payload?.full_name ?? "Guest")} checked in (${String(
              msg.payload?.assigned_table_code ?? "Locked"
            )})`
          );
        }
        void refreshActiveEvent(eid);
      },
      setWsConnected
    );

    return () => {
      unsubscribe();
    };
  }, [activeEvent?.event_id, token, backendOnline, pushFeed, refreshActiveEvent]);

  const switchRole = useCallback(
    async (role: UserRole) => {
      clearError();
      setIsBusy(true);
      setBusyMessage(`Switching RBAC identity to ${role}...`);
      try {
        const { token: tok, user } = await ensureRoleToken(role);
        await fetchCurrentUser(tok);
        if (!mountedRef.current) return;
        setToken(tok);
        setCurrentUser(user);
        setCurrentRole(role);
        try {
          window.sessionStorage?.setItem(STORAGE_ROLE_KEY, role);
        } catch {
          // ignore
        }
        pushFeed("INFO", `Authenticated as ${user.full_name} (${user.role})`);
      } catch (err) {
        handleApiError(err);
      } finally {
        if (mountedRef.current) {
          setIsBusy(false);
          setBusyMessage(null);
        }
      }
    },
    [clearError, handleApiError, pushFeed]
  );

  const selectEvent = useCallback(
    async (eventId: string) => {
      if (!token) return;
      clearError();
      setIsBusy(true);
      setBusyMessage("Loading event floorplan & active seating...");
      try {
        setLastWalkIn(null);
        await loadEventBundle(token, eventId);
      } catch (err) {
        handleApiError(err);
      } finally {
        if (mountedRef.current) {
          setIsBusy(false);
          setBusyMessage(null);
        }
      }
    },
    [token, clearError, handleApiError, loadEventBundle]
  );

  const createNewEvent = useCallback(
    async (payload: { name: string; event_type: string; event_date: string }) => {
      if (!token) return null;
      clearError();
      setIsBusy(true);
      setBusyMessage("Creating wedding event...");
      try {
        const created = await createEvent(token, payload);
        const list = await listEvents(token);
        if (!mountedRef.current) return created;
        setEvents(list);
        setLastScanPreview(null);
        setLastWalkIn(null);
        await loadEventBundle(token, created.event_id);
        return created;
      } catch (err) {
        handleApiError(err);
        return null;
      } finally {
        if (mountedRef.current) {
          setIsBusy(false);
          setBusyMessage(null);
        }
      }
    },
    [token, clearError, handleApiError, loadEventBundle]
  );

  const seedNewDemoEvent = useCallback(async () => {
    if (!token) return null;
    clearError();
    setIsBusy(true);
    setBusyMessage("Seeding Grand Ballroom Reception + Spatial + CP-SAT...");
    try {
      const seeded = await seedDemoEventBackend(token);
      const list = await listEvents(token);
      if (!mountedRef.current) return seeded;
      setEvents(list);
      setLastScanPreview(null);
      setLastWalkIn(null);
      await loadEventBundle(token, seeded.event_id);
      pushFeed("INFO", `Loaded seeded ballroom: ${seeded.name}`);
      return seeded;
    } catch (err) {
      handleApiError(err);
      return null;
    } finally {
      if (mountedRef.current) {
        setIsBusy(false);
        setBusyMessage(null);
      }
    }
  }, [token, clearError, handleApiError, loadEventBundle, pushFeed]);

  const runMediaScan = useCallback(
    async (
      file: File | Blob,
      options: {
        filename?: string;
        previewUrl?: string;
        view?: "auto" | "overhead" | "perspective";
        conf?: number;
        autoApprove?: boolean;
        geminiApiKey?: string | null;
      } = {}
    ) => {
      if (!token || !activeEvent) return null;
      clearError();
      setIsBusy(true);
      setBusyMessage("Scanning venue media -> extracting tables, chairs & spatial metrics...");
      try {
        const res = await analyzeMediaScan(token, activeEvent.event_id, file, options);
        const imageUrl =
          options.previewUrl ||
          (typeof URL !== "undefined" ? URL.createObjectURL(file) : "");
        if (!mountedRef.current) return res;
        setLastScanPreview({
          imageUrl,
          fileName:
            options.filename || (file instanceof File ? file.name : "uploaded-venue.png"),
          analysisMode: res.analysis_mode ?? "PERCEPTION",
          mediaKind: res.media_kind,
          viewMode: res.view_mode,
          scaleMPerPx: res.scale_m_per_px,
          tablesDetected: res.tables_detected,
          chairsDetected: res.chairs_detected,
          yoloCounts: res.yolo_counts,
          detectionBoxes: res.detection_boxes ?? [],
        });
        if (options.autoApprove !== false && (roster?.guests.length ?? 0) > 0) {
          try {
            await solveSeating(token, activeEvent.event_id, { mode: "FULL" });
          } catch {
            // Keep floorplan loaded cleanly even if new scan capacity triggers 422 diagnostic
          }
        }
        await loadEventBundle(token, activeEvent.event_id);
        pushFeed(
          "INFO",
          `Scanned ${res.tables_detected} tables & ${res.chairs_detected} chairs (${res.view_mode})`
        );
        return res;
      } catch (err) {
        handleApiError(err);
        return null;
      } finally {
        if (mountedRef.current) {
          setIsBusy(false);
          setBusyMessage(null);
        }
      }
    },
    [token, activeEvent, roster?.guests.length, clearError, handleApiError, loadEventBundle, pushFeed]
  );

  const submitHitlApprove = useCallback(
    async (payload: HITLApproveRequestPayload = {}) => {
      if (!token || !activeEvent) return false;
      clearError();
      setIsBusy(true);
      setBusyMessage("Checking wheelchair aisles, stage views & walkways...");
      try {
        await approveFloorplan(token, activeEvent.event_id, payload);
        await loadEventBundle(token, activeEvent.event_id);
        return true;
      } catch (err) {
        handleApiError(err);
        return false;
      } finally {
        if (mountedRef.current) {
          setIsBusy(false);
          setBusyMessage(null);
        }
      }
    },
    [token, activeEvent, clearError, handleApiError, loadEventBundle]
  );

  const importBulkRsvps = useCallback(
    async (payload: BulkRSVPRequestPayload) => {
      if (!token || !activeEvent) return false;
      clearError();
      setIsBusy(true);
      setBusyMessage("Importing families, guests & constraints...");
      try {
        await bulkImportRsvps(token, activeEvent.event_id, payload);
        await loadEventBundle(token, activeEvent.event_id);
        pushFeed("INFO", `Imported ${payload.guests.length} RSVPs`);
        return true;
      } catch (err) {
        handleApiError(err);
        return false;
      } finally {
        if (mountedRef.current) {
          setIsBusy(false);
          setBusyMessage(null);
        }
      }
    },
    [token, activeEvent, roster?.guests.length, clearError, handleApiError, loadEventBundle, pushFeed]
  );

  const runSolve = useCallback(
    async (options: { mode?: SolveMode; buffer_seats_per_table?: number } = {}) => {
      if (!token || !activeEvent) return null;
      clearError();
      setIsBusy(true);
      setBusyMessage("Running OR-Tools CP-SAT optimization...");
      try {
        const plan = await solveSeating(token, activeEvent.event_id, options);
        await loadEventBundle(token, activeEvent.event_id);
        return plan;
      } catch (err) {
        handleApiError(err);
        return null;
      } finally {
        if (mountedRef.current) {
          setIsBusy(false);
          setBusyMessage(null);
        }
      }
    },
    [token, activeEvent, clearError, handleApiError, loadEventBundle]
  );

  const pinAndSolve = useCallback(
    async (payload: {
      party_id?: string;
      guest_id?: string;
      target_table_id: string | null;
    }) => {
      if (!token || !activeEvent) return null;
      clearError();
      setIsBusy(true);
      setBusyMessage("Updating pin & re-solving hall with OR-Tools CP-SAT...");
      try {
        const plan = await pinPartyOrGuestAndSolve(token, activeEvent.event_id, {
          ...payload,
          resolve_now: true,
        });
        await loadEventBundle(token, activeEvent.event_id);
        return plan;
      } catch (err) {
        handleApiError(err);
        return null;
      } finally {
        if (mountedRef.current) {
          setIsBusy(false);
          setBusyMessage(null);
        }
      }
    },
    [token, activeEvent, clearError, handleApiError, loadEventBundle]
  );

  const performCheckIn = useCallback(
    async (guestId: string) => {
      if (!token || !activeEvent) return false;
      clearError();
      setIsBusy(true);
      setBusyMessage("Locking seat via QR Check-In...");
      try {
        await checkInGuest(token, activeEvent.event_id, guestId);
        await loadEventBundle(token, activeEvent.event_id);
        return true;
      } catch (err) {
        handleApiError(err);
        return false;
      } finally {
        if (mountedRef.current) {
          setIsBusy(false);
          setBusyMessage(null);
        }
      }
    },
    [token, activeEvent, clearError, handleApiError, loadEventBundle]
  );

  const performWalkIn = useCallback(
    async (payload: WalkInRequestPayload) => {
      if (!token || !activeEvent) return null;
      clearError();
      setIsBusy(true);
      setBusyMessage(
        payload.allow_reshuffle
          ? "Revising seating plan (minimal reshuffle, keeping checked-in guests locked)..."
          : "Running <2s zero-displacement Walk-In solver..."
      );
      try {
        const res = await addWalkInGuest(token, activeEvent.event_id, payload);
        if (mountedRef.current) {
          setLastWalkIn(res);
        }
        await loadEventBundle(token, activeEvent.event_id);
        return res;
      } catch (err) {
        handleApiError(err);
        return null;
      } finally {
        if (mountedRef.current) {
          setIsBusy(false);
          setBusyMessage(null);
        }
      }
    },
    [token, activeEvent, clearError, handleApiError, loadEventBundle]
  );

  const value = useMemo<ResolverContextValue>(
    () => ({
      workspaceMode,
      setWorkspaceMode,
      backendOnline,
      isBooting,
      isBusy,
      busyMessage,
      wsConnected,
      token,
      currentUser,
      currentRole,
      switchRole,
      events,
      activeEvent,
      floorplan,
      seatingPlan,
      roster,
      lastScanPreview,
      lastWalkIn,
      error,
      infeasibility,
      wsFeed,
      clearError,
      refreshActiveEvent,
      selectEvent,
      createNewEvent,
      seedNewDemoEvent,
      runMediaScan,
      submitHitlApprove,
      importBulkRsvps,
      runSolve,
      pinAndSolve,
      performCheckIn,
      performWalkIn,
    }),
    [
      workspaceMode,
      setWorkspaceMode,
      backendOnline,
      isBooting,
      isBusy,
      busyMessage,
      wsConnected,
      token,
      currentUser,
      currentRole,
      switchRole,
      events,
      activeEvent,
      floorplan,
      seatingPlan,
      roster,
      lastScanPreview,
      lastWalkIn,
      error,
      infeasibility,
      wsFeed,
      clearError,
      refreshActiveEvent,
      selectEvent,
      createNewEvent,
      seedNewDemoEvent,
      runMediaScan,
      submitHitlApprove,
      importBulkRsvps,
      runSolve,
      pinAndSolve,
      performCheckIn,
      performWalkIn,
    ]
  );

  return (
    <ResolverContext.Provider value={value}>{children}</ResolverContext.Provider>
  );
}

export function useResolver() {
  const ctx = useContext(ResolverContext);
  if (!ctx) {
    throw new Error("useResolver must be used inside <ResolverProvider>");
  }
  return ctx;
}
