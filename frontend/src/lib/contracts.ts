export type {
  ApiError,
  CandidateMetrics,
  CandidatePlan,
  ChangeDiff,
  DraughtZone,
  GetEventResponse,
  Heater,
  JobAcceptedResponse,
  JobMode,
  JobStatus,
  JobTimingsMs,
  MoveRecord,
  Party,
  Rect,
  RsvpPatchRequest,
  SeatingJob,
  ShaadiEvent,
  SolveRequest,
  SolverStrategy,
  Table,
  TableZone,
  VenueLayout,
} from "@contracts/types";

import rawSampleEvent from "@contracts/sample-event-400.json";
import rawSampleJob from "@contracts/sample-job-result.json";
import type { SeatingJob, ShaadiEvent } from "@contracts/types";

export const SAMPLE_EVENT_400 = rawSampleEvent as ShaadiEvent;
export const SAMPLE_JOB_RESULT = rawSampleJob as SeatingJob;
