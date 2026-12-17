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
      setActiveJob(data.activeJob);
      if (data.activeJob) {
        setLastJob(data.activeJob);
        setSelectedStrategy((prev) =>
          data.activeJob?.candidates[prev]
            ? prev
            : pickDefaultStrategy(data.activeJob)
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load wedding event state."
      );
    } finally {
      setIsBooting(false);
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
        if (snapshotBase) {
          setBaselineAssignments(snapshotBase);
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
