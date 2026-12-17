"use client";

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
  DEFAULT_EVENT_ID,
  getEventState,
  isMockMode,
  loadEventWithAutoSeed,
  pollJobUntilDone,
  seedDemoEvent,
  startRsvpPatchJob,
  startSolveJob,
} from "@/lib/apiClient";
import type {
  CandidatePlan,
  RsvpPatchRequest,
  SeatingJob,
  ShaadiEvent,
  SolveRequest,
} from "@/lib/contracts";
import {
  computeDisruptionComparison,
  computeEventConstraintStats,
  resolveCandidatePlan,
  type DisruptionComparison,
  type EventConstraintStats,
} from "@/lib/seatingUtils";

export interface ShaadiContextValue {
  event: ShaadiEvent | null;
  activeJob: SeatingJob | null;
  lastJob: SeatingJob | null;
  dismissedFailedJobId: string | null;
  baselineAssignments: Record<string, string> | null;
  lastAddedPartyIds: string[];
  addedIdSet: Set<string>;
  selectedStrategy: string;
  activePlan: CandidatePlan | null;
  disruptionComparison: DisruptionComparison | null;
  constraintStats: EventConstraintStats | null;
  isBooting: boolean;
  isPolling: boolean;
  pollingMessage: string | null;
  error: string | null;
  mockMode: boolean;
  setSelectedStrategy: (strategy: string) => void;
  clearError: () => void;
  refreshEvent: () => Promise<void>;
  resetDemo: () => Promise<void>;
  runSolve: (
    customWeights?: SolveRequest["customWeights"]
  ) => Promise<SeatingJob | null>;
  runRsvpPatch: (payload: RsvpPatchRequest) => Promise<SeatingJob | null>;
}

const ShaadiContext = createContext<ShaadiContextValue | null>(null);
const SIM_BASELINE_KEY = "shaadi-sim-baseline-v1";

function pickDefaultStrategy(job: SeatingJob | null): string {
  return resolveCandidatePlan(job)?.strategy ?? "BALANCED";
}

function readSimBaseline(): {
  baselineAssignments: Record<string, string> | null;
  lastAddedPartyIds: string[];
} {
  if (typeof window === "undefined") {
    return { baselineAssignments: null, lastAddedPartyIds: [] };
  }
  try {
    const raw = window.sessionStorage?.getItem(SIM_BASELINE_KEY);
    if (!raw) return { baselineAssignments: null, lastAddedPartyIds: [] };
    const parsed = JSON.parse(raw) as {
      baselineAssignments?: Record<string, string> | null;
      lastAddedPartyIds?: string[];
    };
    return {
      baselineAssignments: parsed.baselineAssignments ?? null,
      lastAddedPartyIds: parsed.lastAddedPartyIds ?? [],
    };
  } catch {
    return { baselineAssignments: null, lastAddedPartyIds: [] };
  }
}

function writeSimBaseline(
  baselineAssignments: Record<string, string> | null,
  lastAddedPartyIds: string[]
) {
  if (typeof window === "undefined") return;
  try {
    if (!baselineAssignments) {
      window.sessionStorage?.removeItem(SIM_BASELINE_KEY);
      return;
    }
    window.sessionStorage?.setItem(
      SIM_BASELINE_KEY,
      JSON.stringify({ baselineAssignments, lastAddedPartyIds })
    );
  } catch {
    // Ignore restricted sessionStorage errors
  }
}

export function ShaadiProvider({ children }: { children: React.ReactNode }) {
  const [event, setEvent] = useState<ShaadiEvent | null>(null);
  const [activeJob, setActiveJob] = useState<SeatingJob | null>(null);
  const [lastJob, setLastJob] = useState<SeatingJob | null>(null);
  const [dismissedFailedJobId, setDismissedFailedJobId] = useState<
    string | null
  >(null);
  const [baselineAssignments, setBaselineAssignments] = useState<Record<
    string,
    string
  > | null>(null);
  const [lastAddedPartyIds, setLastAddedPartyIds] = useState<string[]>([]);
  const [selectedStrategy, setSelectedStrategy] = useState<string>("BALANCED");
  const [isBooting, setIsBooting] = useState<boolean>(true);
  const [isPolling, setIsPolling] = useState<boolean>(false);
  const [pollingMessage, setPollingMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mockMode] = useState<boolean>(() => isMockMode());

  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const beginRequest = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++requestSeqRef.current;
    return { seq, signal: controller.signal };
  }, []);

  const refreshEvent = useCallback(async () => {
    const { seq, signal } = beginRequest();
    setError(null);
    setDismissedFailedJobId(null);
    try {
      const data = await loadEventWithAutoSeed(DEFAULT_EVENT_ID, signal);
      if (seq !== requestSeqRef.current || signal.aborted) return;

      setEvent(data.event);
      let resolvedJob = data.activeJob;

      if (resolvedJob?.status === "RUNNING") {
        setIsPolling(true);
        setPollingMessage(
          `Resuming Step Functions job ${resolvedJob.jobId.slice(-8)}...`
        );
        resolvedJob = await pollJobUntilDone(
          data.event.eventId,
          resolvedJob.jobId,
          (tick) => {
            if (tick.status === "RUNNING") {
              setPollingMessage(
                `Step Functions ${tick.jobId.slice(-8)} RUNNING — polling every 1.5s...`
              );
            }
          },
          1500,
          60,
          signal
        );
        if (seq !== requestSeqRef.current || signal.aborted) return;
        const refreshedAfterPoll = await getEventState(
          data.event.eventId,
          signal
        );
        if (seq !== requestSeqRef.current || signal.aborted) return;
        setEvent(refreshedAfterPoll.event);
        resolvedJob = refreshedAfterPoll.activeJob ?? resolvedJob;
      }

      if (resolvedJob?.status === "FAILED") {
        setLastJob(resolvedJob);
        setError(
          resolvedJob.errorMessage ??
            "Active solver job failed to satisfy hard constraints."
        );
      } else {
        setActiveJob(resolvedJob);
        if (resolvedJob) {
          setLastJob(resolvedJob);
          setSelectedStrategy((prev) =>
            resolvedJob?.candidates[prev]
              ? prev
              : pickDefaultStrategy(resolvedJob)
          );
        }
      }

      if (resolvedJob?.mode === "LATE_RSVP") {
        const saved = readSimBaseline();
        setBaselineAssignments(saved.baselineAssignments);
        setLastAddedPartyIds(saved.lastAddedPartyIds);
      } else {
        setBaselineAssignments(null);
        setLastAddedPartyIds([]);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (seq === requestSeqRef.current) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load wedding event state."
        );
      }
    } finally {
      if (seq === requestSeqRef.current && !signal.aborted) {
        setIsBooting(false);
        setIsPolling(false);
        setPollingMessage(null);
      }
    }
  }, [beginRequest]);

  useEffect(() => {
    void refreshEvent();
    return () => {
      abortRef.current?.abort();
    };
  }, [refreshEvent]);

  const resetDemo = useCallback(async () => {
    const { seq } = beginRequest();
    setError(null);
    setDismissedFailedJobId(null);
    setIsPolling(true);
    setPollingMessage("Resetting 400-guest winter wedding fixture...");
    try {
      const seeded = await seedDemoEvent();
      if (seq !== requestSeqRef.current) return;
      setEvent(seeded);
      setActiveJob(null);
      setLastJob(null);
      setBaselineAssignments(null);
      setLastAddedPartyIds([]);
      writeSimBaseline(null, []);
      setSelectedStrategy("BALANCED");
    } catch (err) {
      if (seq === requestSeqRef.current) {
        setError(
          err instanceof Error ? err.message : "Failed to reset demo event."
        );
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setIsPolling(false);
        setPollingMessage(null);
      }
    }
  }, [beginRequest]);

  const executeAndPollJob = useCallback(
    async (
      mode: "INITIAL" | "LATE_RSVP",
      startMessage: string,
      tickMessage: (job: SeatingJob) => string,
      starter: (eventId: string) => Promise<{ jobId: string }>,
      addedIds: string[] = [],
      snapshotBaseline: Record<string, string> | null = null
    ): Promise<SeatingJob | null> => {
      const targetEventId = event?.eventId ?? DEFAULT_EVENT_ID;
      const { seq, signal } = beginRequest();
      setError(null);
      setDismissedFailedJobId(null);
      setIsPolling(true);
      setPollingMessage(startMessage);

      try {
        const accepted = await starter(targetEventId);
        if (seq !== requestSeqRef.current || signal.aborted) return null;

        const finalJob = await pollJobUntilDone(
          targetEventId,
          accepted.jobId,
          (tick) => {
            if (tick.status === "RUNNING") {
              setPollingMessage(tickMessage(tick));
            }
          },
          1500,
          60,
          signal
        );
        if (seq !== requestSeqRef.current || signal.aborted) return null;

        setLastJob(finalJob);
        if (finalJob.status === "FAILED") {
          setError(
            finalJob.errorMessage ??
              "Solver job could not satisfy all hard seating constraints."
          );
          return finalJob;
        }

        const refreshed = await getEventState(targetEventId, signal);
        if (seq !== requestSeqRef.current || signal.aborted) return null;
        setEvent(refreshed.event);
        const resolvedJob = refreshed.activeJob ?? finalJob;
        setActiveJob(resolvedJob);

        if (mode === "LATE_RSVP" && snapshotBaseline) {
          setBaselineAssignments(snapshotBaseline);
          setLastAddedPartyIds(addedIds);
          writeSimBaseline(snapshotBaseline, addedIds);
        } else {
          setBaselineAssignments(null);
          setLastAddedPartyIds([]);
          writeSimBaseline(null, []);
        }

        setSelectedStrategy(pickDefaultStrategy(resolvedJob));
        return resolvedJob;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return null;
        }
        if (seq === requestSeqRef.current) {
          setError(
            err instanceof Error ? err.message : "Solver execution failed."
          );
        }
        return null;
      } finally {
        if (seq === requestSeqRef.current) {
          setIsPolling(false);
          setPollingMessage(null);
        }
      }
    },
    [beginRequest, event?.eventId]
  );

  const runSolve = useCallback(
    async (customWeights?: SolveRequest["customWeights"]) => {
      return executeAndPollJob(
        "INITIAL",
        "Starting Step Functions multi-strategy solve...",
        (tick) =>
          `Step Functions ${tick.jobId.slice(-8)} RUNNING — polling every 1.5s...`,
        (targetEventId) =>
          startSolveJob(targetEventId, {
            mode: "INITIAL",
            ...(customWeights ? { customWeights } : {}),
          })
      );
    },
    [executeAndPollJob]
  );

  const activePlan = useMemo(
    () => resolveCandidatePlan(activeJob, selectedStrategy),
    [activeJob, selectedStrategy]
  );

  const runRsvpPatch = useCallback(
    async (payload: RsvpPatchRequest) => {
      // Snapshot the currently viewed plan so pins/chaos reflect what the user sees
      const snapshot = activePlan?.assignments
        ? { ...activePlan.assignments }
        : null;
      const addedIds = (payload.addedParties ?? []).map((p) => p.partyId);

      return executeAndPollJob(
        "LATE_RSVP",
        "Dispatching Late-RSVP Patch to Step Functions...",
        () =>
          "Step Functions Late-RSVP Patch RUNNING — evaluating minimal moves...",
        (targetEventId) => startRsvpPatchJob(targetEventId, payload),
        addedIds,
        snapshot
      );
    },
    [activePlan, executeAndPollJob]
  );

  const addedIdSet = useMemo(
    () => new Set(lastAddedPartyIds),
    [lastAddedPartyIds]
  );

  const disruptionComparison = useMemo(() => {
    if (
      !event ||
      !activeJob ||
      activeJob.mode !== "LATE_RSVP" ||
      !baselineAssignments
    ) {
      return null;
    }
    const patchPlan = activeJob.candidates[activeJob.selectedStrategy];
    if (!patchPlan) return null;
    const fullBalanced = activeJob.candidates.BALANCED;

    return computeDisruptionComparison(
      patchPlan.assignments,
      fullBalanced?.assignments ?? null,
      baselineAssignments,
      event.parties,
      addedIdSet
    );
  }, [event, activeJob, baselineAssignments, addedIdSet]);

  const constraintStats = useMemo(() => {
    if (!event) return null;
    return computeEventConstraintStats(event, activePlan);
  }, [event, activePlan]);

  const clearError = useCallback(() => {
    setError(null);
    if (lastJob?.status === "FAILED") {
      setDismissedFailedJobId(lastJob.jobId);
    }
  }, [lastJob]);

  const value = useMemo<ShaadiContextValue>(
    () => ({
      event,
      activeJob,
      lastJob,
      dismissedFailedJobId,
      baselineAssignments,
      lastAddedPartyIds,
      addedIdSet,
      selectedStrategy,
      activePlan,
      disruptionComparison,
      constraintStats,
      isBooting,
      isPolling,
      pollingMessage,
      error,
      mockMode,
      setSelectedStrategy,
      clearError,
      refreshEvent,
      resetDemo,
      runSolve,
      runRsvpPatch,
    }),
    [
      event,
      activeJob,
      lastJob,
      dismissedFailedJobId,
      baselineAssignments,
      lastAddedPartyIds,
      addedIdSet,
      selectedStrategy,
      activePlan,
      disruptionComparison,
      constraintStats,
      isBooting,
      isPolling,
      pollingMessage,
      error,
      mockMode,
      clearError,
      refreshEvent,
      resetDemo,
      runSolve,
      runRsvpPatch,
    ]
  );

  return (
    <ShaadiContext.Provider value={value}>{children}</ShaadiContext.Provider>
  );
}

export function useShaadi(): ShaadiContextValue {
  const ctx = useContext(ShaadiContext);
  if (!ctx) {
    throw new Error("useShaadi must be used within a ShaadiProvider");
  }
  return ctx;
}
