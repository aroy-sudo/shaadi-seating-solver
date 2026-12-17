"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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

export interface ShaadiContextValue {
  event: ShaadiEvent | null;
  activeJob: SeatingJob | null;
  lastJob: SeatingJob | null;
  baselineAssignments: Record<string, string> | null;
  lastAddedPartyIds: string[];
  selectedStrategy: string;
  activePlan: CandidatePlan | null;
  isBooting: boolean;
  isPolling: boolean;
  pollingMessage: string | null;
  error: string | null;
  mockMode: boolean;
  setSelectedStrategy: (strategy: string) => void;
  clearError: () => void;
  refreshEvent: () => Promise<void>;
  resetDemo: () => Promise<void>;
  runSolve: (customWeights?: SolveRequest["customWeights"]) => Promise<SeatingJob | null>;
  runRsvpPatch: (payload: RsvpPatchRequest) => Promise<SeatingJob | null>;
}

const ShaadiContext = createContext<ShaadiContextValue | null>(null);
const SIM_BASELINE_KEY = "shaadi-sim-baseline-v1";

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
    // Ignore storage quota errors
  }
}

function pickDefaultStrategy(job: SeatingJob | null): string {
  if (!job) return "BALANCED";
  if (job.selectedStrategy && job.candidates[job.selectedStrategy]) {
    return job.selectedStrategy;
  }
  if (job.candidates.BALANCED) return "BALANCED";
  return Object.keys(job.candidates)[0] ?? "BALANCED";
}

export function ShaadiProvider({ children }: { children: React.ReactNode }) {
  const [event, setEvent] = useState<ShaadiEvent | null>(null);
  const [activeJob, setActiveJob] = useState<SeatingJob | null>(null);
  const [lastJob, setLastJob] = useState<SeatingJob | null>(null);
  const [baselineAssignments, setBaselineAssignments] = useState<Record<string, string> | null>(null);
  const [lastAddedPartyIds, setLastAddedPartyIds] = useState<string[]>([]);
  const [selectedStrategy, setSelectedStrategy] = useState<string>("BALANCED");
  const [isBooting, setIsBooting] = useState<boolean>(true);
  const [isPolling, setIsPolling] = useState<boolean>(false);
  const [pollingMessage, setPollingMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mockMode] = useState<boolean>(() => isMockMode());

  const refreshEvent = useCallback(async () => {
    setError(null);
    try {
      const data = await loadEventWithAutoSeed(DEFAULT_EVENT_ID);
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
          }
        );
        const refreshedAfterPoll = await getEventState(data.event.eventId);
        setEvent(refreshedAfterPoll.event);
        resolvedJob = refreshedAfterPoll.activeJob ?? resolvedJob;
      }

      setActiveJob(resolvedJob);
      if (resolvedJob) {
        setLastJob(resolvedJob);
        if (resolvedJob.status === "FAILED") {
          setError(
            resolvedJob.errorMessage ??
              "Active solver job failed to satisfy hard constraints."
          );
        }
        setSelectedStrategy((prev) =>
          resolvedJob?.candidates[prev] ? prev : pickDefaultStrategy(resolvedJob)
        );
      }
      const savedBaseline = readSimBaseline();
      setBaselineAssignments(savedBaseline.baselineAssignments);
      setLastAddedPartyIds(savedBaseline.lastAddedPartyIds);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load wedding event state."
      );
    } finally {
      setIsBooting(false);
      setIsPolling(false);
      setPollingMessage(null);
    }
  }, []);

  useEffect(() => {
    void refreshEvent();
  }, [refreshEvent]);

  const resetDemo = useCallback(async () => {
    setError(null);
    setIsPolling(true);
    setPollingMessage("Resetting 400-guest winter wedding fixture...");
    try {
      const seeded = await seedDemoEvent();
      setEvent(seeded);
      setActiveJob(null);
      setLastJob(null);
      setBaselineAssignments(null);
      setLastAddedPartyIds([]);
      writeSimBaseline(null, []);
      setSelectedStrategy("BALANCED");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reset demo event.");
    } finally {
      setIsPolling(false);
      setPollingMessage(null);
    }
  }, []);

  const runSolve = useCallback(
    async (customWeights?: SolveRequest["customWeights"]) => {
      const targetEventId = event?.eventId ?? DEFAULT_EVENT_ID;
      setError(null);
      setIsPolling(true);
      setPollingMessage("Starting Step Functions multi-strategy solve...");
      try {
        const accepted = await startSolveJob(targetEventId, {
          mode: "INITIAL",
          ...(customWeights ? { customWeights } : {}),
        });
        const finalJob = await pollJobUntilDone(
          targetEventId,
          accepted.jobId,
          (tick) => {
            if (tick.status === "RUNNING") {
              setPollingMessage(
                `Step Functions ${tick.jobId.slice(-8)} RUNNING — polling every 1.5s...`
              );
            }
          }
        );

        setLastJob(finalJob);
        if (finalJob.status === "FAILED") {
          setActiveJob(finalJob);
          setError(
            finalJob.errorMessage ?? "Solver job failed to satisfy hard constraints."
          );
          return finalJob;
        }

        const refreshed = await getEventState(targetEventId);
        setEvent(refreshed.event);
        const resolvedJob = refreshed.activeJob ?? finalJob;
        setActiveJob(resolvedJob);
        setBaselineAssignments(null);
        setLastAddedPartyIds([]);
        writeSimBaseline(null, []);
        setSelectedStrategy(pickDefaultStrategy(resolvedJob));
        return resolvedJob;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Solve execution failed.");
        return null;
      } finally {
        setIsPolling(false);
        setPollingMessage(null);
      }
    },
    [event?.eventId]
  );

  const runRsvpPatch = useCallback(
    async (payload: RsvpPatchRequest) => {
      const targetEventId = event?.eventId ?? DEFAULT_EVENT_ID;
      setError(null);
      setIsPolling(true);
      setPollingMessage("Dispatching Late-RSVP Patch to Step Functions...");

      const currentPlan =
        activeJob?.candidates[selectedStrategy] ??
        (activeJob ? Object.values(activeJob.candidates)[0] : undefined);
      const snapshotBase = currentPlan?.assignments
        ? { ...currentPlan.assignments }
        : null;

      try {
        const accepted = await startRsvpPatchJob(targetEventId, payload);
        const finalJob = await pollJobUntilDone(
          targetEventId,
          accepted.jobId,
          (tick) => {
            if (tick.status === "RUNNING") {
              setPollingMessage(
                `Step Functions Late-RSVP patch RUNNING — evaluating minimal moves...`
              );
            }
          }
        );

        setLastJob(finalJob);
        if (finalJob.status === "FAILED") {
          setError(
            finalJob.errorMessage ??
              "Late-RSVP patch could not satisfy all hard seating constraints."
          );
          return finalJob;
        }

        const refreshed = await getEventState(targetEventId);
        setEvent(refreshed.event);
        const resolvedJob = refreshed.activeJob ?? finalJob;
        setActiveJob(resolvedJob);
        const nextAdded = (payload.addedParties ?? []).map((p) => p.partyId);
        if (snapshotBase) {
          setBaselineAssignments(snapshotBase);
          setLastAddedPartyIds(nextAdded);
          writeSimBaseline(snapshotBase, nextAdded);
        }
        setSelectedStrategy(pickDefaultStrategy(resolvedJob));
        return resolvedJob;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Late-RSVP patch failed.");
        return null;
      } finally {
        setIsPolling(false);
        setPollingMessage(null);
      }
    },
    [activeJob, event?.eventId, selectedStrategy]
  );

  const activePlan = useMemo(() => {
    if (!activeJob) return null;
    return (
      activeJob.candidates[selectedStrategy] ??
      activeJob.candidates[activeJob.selectedStrategy] ??
      Object.values(activeJob.candidates)[0] ??
      null
    );
  }, [activeJob, selectedStrategy]);

  const value = useMemo<ShaadiContextValue>(
    () => ({
      event,
      activeJob,
      lastJob,
      baselineAssignments,
      lastAddedPartyIds,
      selectedStrategy,
      activePlan,
      isBooting,
      isPolling,
      pollingMessage,
      error,
      mockMode,
      setSelectedStrategy,
      clearError: () => setError(null),
      refreshEvent,
      resetDemo,
      runSolve,
      runRsvpPatch,
    }),
    [
      event,
      activeJob,
      lastJob,
      baselineAssignments,
      lastAddedPartyIds,
      selectedStrategy,
      activePlan,
      isBooting,
      isPolling,
      pollingMessage,
      error,
      mockMode,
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
    throw new Error("useShaadi must be used inside <ShaadiProvider>.");
  }
  return ctx;
}
