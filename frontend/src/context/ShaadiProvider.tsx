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
  SolverStrategy,
} from "@/lib/contracts";
import {
  computeDisruptionComparison,
  computeEventConstraintStats,
  resolveCandidatePlan,
  type DisruptionComparison,
  type EventConstraintStats,
} from "@/lib/seatingUtils";
import { DEFAULT_STRATEGY } from "@/lib/theme";

export interface CustomWeightDraft {
  warmth: number;
  family: number;
  vip: number;
}

export interface ShaadiContextValue {
  event: ShaadiEvent | null;
  activeJob: SeatingJob | null;
  lastJob: SeatingJob | null;
  dismissedFailedJobId: string | null;
  baselineAssignments: Record<string, string> | null;
  lastAddedPartyIds: string[];
  addedIdSet: Set<string>;
  selectedStrategy: SolverStrategy | string;
  canonicalStrategy: SolverStrategy | string;
  activePlan: CandidatePlan | null;
  canonicalPlan: CandidatePlan | null;
  disruptionComparison: DisruptionComparison | null;
  constraintStats: EventConstraintStats | null;
  customWeightsDraft: CustomWeightDraft;
  customWeightsApplied: {
    jobId: string;
    weights: NonNullable<SolveRequest["customWeights"]>;
  } | null;
  isBooting: boolean;
  isPolling: boolean;
  pollingMessage: string | null;
  error: string | null;
  mockMode: boolean;
  setSelectedStrategy: (strategy: SolverStrategy | string) => void;
  setCustomWeightsDraft: React.Dispatch<
    React.SetStateAction<CustomWeightDraft>
  >;
  clearError: () => void;
  resetDemo: () => Promise<void>;
  runSolve: (
    customWeights?: SolveRequest["customWeights"]
  ) => Promise<SeatingJob | null>;
  runRsvpPatch: (payload: RsvpPatchRequest) => Promise<SeatingJob | null>;
}

const ShaadiContext = createContext<ShaadiContextValue | null>(null);
const SIM_BASELINE_KEY = "shaadi-sim-baseline-v2";

function pickDefaultStrategy(job: SeatingJob | null): string {
  return resolveCandidatePlan(job)?.strategy ?? DEFAULT_STRATEGY;
}

interface StoredBaseline {
  eventId: string;
  jobId: string;
  baselineAssignments: Record<string, string>;
  lastAddedPartyIds: string[];
}

function readSimBaseline(
  eventId: string,
  jobId: string
): {
  baselineAssignments: Record<string, string> | null;
  lastAddedPartyIds: string[];
} {
  if (typeof window === "undefined") {
    return { baselineAssignments: null, lastAddedPartyIds: [] };
  }
  try {
    const raw = window.sessionStorage?.getItem(SIM_BASELINE_KEY);
    if (!raw) return { baselineAssignments: null, lastAddedPartyIds: [] };
    const parsed = JSON.parse(raw) as Partial<StoredBaseline>;
    if (
      parsed.eventId !== eventId ||
      parsed.jobId !== jobId ||
      !parsed.baselineAssignments
    ) {
      return { baselineAssignments: null, lastAddedPartyIds: [] };
    }
    return {
      baselineAssignments: parsed.baselineAssignments,
      lastAddedPartyIds: parsed.lastAddedPartyIds ?? [],
    };
  } catch {
    return { baselineAssignments: null, lastAddedPartyIds: [] };
  }
}

function writeSimBaseline(payload: StoredBaseline | null) {
  if (typeof window === "undefined") return;
  try {
    if (!payload) {
      window.sessionStorage?.removeItem(SIM_BASELINE_KEY);
      return;
    }
    window.sessionStorage?.setItem(SIM_BASELINE_KEY, JSON.stringify(payload));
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
  const [selectedStrategy, setSelectedStrategy] = useState<
    SolverStrategy | string
  >(DEFAULT_STRATEGY);
  const [customWeightsDraft, setCustomWeightsDraft] =
    useState<CustomWeightDraft>({
      warmth: 40,
      family: 40,
      vip: 20,
    });
  const [customWeightsApplied, setCustomWeightsApplied] = useState<{
    jobId: string;
    weights: NonNullable<SolveRequest["customWeights"]>;
  } | null>(null);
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
      setIsBooting(false);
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
          undefined,
          undefined,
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
        const saved = readSimBaseline(data.event.eventId, resolvedJob.jobId);
        setBaselineAssignments(saved.baselineAssignments);
        setLastAddedPartyIds(saved.lastAddedPartyIds);
      } else {
        setBaselineAssignments(null);
        setLastAddedPartyIds([]);
        writeSimBaseline(null);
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
    const { seq, signal } = beginRequest();
    setError(null);
    setDismissedFailedJobId(null);
    setCustomWeightsApplied(null);
    setIsPolling(true);
    setPollingMessage("Resetting 400-guest winter wedding fixture...");
    try {
      const seeded = await seedDemoEvent(signal);
      if (seq !== requestSeqRef.current || signal.aborted) return;
      setEvent(seeded);
      setActiveJob(null);
      setLastJob(null);
      setBaselineAssignments(null);
      setLastAddedPartyIds([]);
      writeSimBaseline(null);
      setSelectedStrategy(DEFAULT_STRATEGY);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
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
      starter: (
        eventId: string,
        signal: AbortSignal
      ) => Promise<{ jobId: string }>,
      addedIds: string[] = [],
      snapshotBaseline: Record<string, string> | null = null,
      submittedCustomWeights: SolveRequest["customWeights"] | null = null
    ): Promise<SeatingJob | null> => {
      const targetEventId = event?.eventId ?? DEFAULT_EVENT_ID;
      const { seq, signal } = beginRequest();
      setError(null);
      setDismissedFailedJobId(null);
      setIsPolling(true);
      setPollingMessage(startMessage);

      try {
        const accepted = await starter(targetEventId, signal);
        if (seq !== requestSeqRef.current || signal.aborted) return null;

        const finalJob = await pollJobUntilDone(
          targetEventId,
          accepted.jobId,
          (tick) => {
            if (tick.status === "RUNNING") {
              setPollingMessage(tickMessage(tick));
            }
          },
          undefined,
          undefined,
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

        if (submittedCustomWeights) {
          setCustomWeightsApplied({
            jobId: resolvedJob.jobId,
            weights: submittedCustomWeights,
          });
        } else if (mode === "INITIAL") {
          setCustomWeightsApplied(null);
        }

        if (mode === "LATE_RSVP" && snapshotBaseline) {
          setBaselineAssignments(snapshotBaseline);
          setLastAddedPartyIds(addedIds);
          writeSimBaseline({
            eventId: refreshed.event.eventId,
            jobId: resolvedJob.jobId,
            baselineAssignments: snapshotBaseline,
            lastAddedPartyIds: addedIds,
          });
        } else {
          setBaselineAssignments(null);
          setLastAddedPartyIds([]);
          writeSimBaseline(null);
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
        (targetEventId, signal) =>
          startSolveJob(
            targetEventId,
            {
              mode: "INITIAL",
              ...(customWeights ? { customWeights } : {}),
            },
            signal
          ),
        [],
        null,
        customWeights ?? null
      );
    },
    [executeAndPollJob]
  );

  const canonicalPlan = useMemo(
    () => resolveCandidatePlan(activeJob),
    [activeJob]
  );

  const canonicalStrategy = canonicalPlan?.strategy ?? DEFAULT_STRATEGY;

  const activePlan = useMemo(
    () => resolveCandidatePlan(activeJob, selectedStrategy),
    [activeJob, selectedStrategy]
  );

  const runRsvpPatch = useCallback(
    async (payload: RsvpPatchRequest) => {
      // Backend POST /rsvp-patch always patches baseJob's canonical strategy,
      // so snapshot canonicalPlan to prevent false diff inflation across preview tabs.
      const snapshot = canonicalPlan?.assignments
        ? { ...canonicalPlan.assignments }
        : null;
      const addedIds = (payload.addedParties ?? []).map((p) => p.partyId);

      return executeAndPollJob(
        "LATE_RSVP",
        "Dispatching Late-RSVP Patch to Step Functions...",
        () =>
          "Step Functions Late-RSVP Patch RUNNING — evaluating minimal moves...",
        (targetEventId, signal) =>
          startRsvpPatchJob(targetEventId, payload, signal),
        addedIds,
        snapshot
      );
    },
    [canonicalPlan, executeAndPollJob]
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

  const activeCustomWeights =
    activeJob && customWeightsApplied?.jobId === activeJob.jobId
      ? customWeightsApplied
      : null;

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
      canonicalStrategy,
      activePlan,
      canonicalPlan,
      disruptionComparison,
      constraintStats,
      customWeightsDraft,
      customWeightsApplied: activeCustomWeights,
      isBooting,
      isPolling,
      pollingMessage,
      error,
      mockMode,
      setSelectedStrategy,
      setCustomWeightsDraft,
      clearError,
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
      canonicalStrategy,
      activePlan,
      canonicalPlan,
      disruptionComparison,
      constraintStats,
      customWeightsDraft,
      activeCustomWeights,
      isBooting,
      isPolling,
      pollingMessage,
      error,
      mockMode,
      clearError,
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
