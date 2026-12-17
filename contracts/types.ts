// Frozen data contracts for Shaadi Seating Solver.
// Single source of truth across solver/, infra/, and frontend/.
// Do NOT alter unilaterally; see AGENTS.md.

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
  label?: string;
}

export interface Heater {
  heaterId: string;
  label: string;
  x: number;
  y: number;
  radius: number;
}

export interface DraughtZone {
  zoneId: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface VenueLayout {
  width: number;
  height: number;
  stage: Rect;
  heaters: Heater[];
  draughtZones: DraughtZone[];
}

export type TableZone = "WARM_HEATER" | "NEUTRAL" | "DRAUGHT";

export interface Table {
  tableId: string;
  label: string;
  x: number;
  y: number;
  capacity: number;
  warmthScore: number;
  nearDraught: boolean;
  wheelchairAccessible: boolean;
  zone: TableZone;
}

export interface Party {
  partyId: string;
  name: string;
  size: number;
  elders: number;
  wheelchairs: number;
  group: string;
  vip: boolean;
  mustAvoid: string[];
  pinnedTableId: string | null;
}

export interface ShaadiEvent {
  eventId: string;
  name: string;
  venue: VenueLayout;
  tables: Table[];
  parties: Party[];
  activeJobId: string | null;
  updatedAt: string;
}

export type SolverStrategy =
  | "WARMTH_FIRST"
  | "FAMILY_FIRST"
  | "BALANCED"
  | "FAST_LOCAL_PATCH"
  | "FULL_MIN_DISRUPTION";

export interface CandidateMetrics {
  eldersInWarmZonePct: number;
  wheelchairCompliancePct: number;
  feudsSeparatedPct: number;
  familyCohesionPct: number;
  seatsUsed: number;
  totalCapacity: number;
}

export interface CandidatePlan {
  strategy: SolverStrategy;
  score: number;
  hardViolations: number;
  metrics: CandidateMetrics;
  assignments: Record<string, string>;
}

export interface MoveRecord {
  partyId: string;
  partyName: string;
  size: number;
  fromTableId: string;
  toTableId: string;
  reason: string;
}

export interface ChangeDiff {
  newGuestsSeated: number;
  existingGuestsMoved: number;
  existingPartiesMoved: number;
  escalationTriggered: boolean;
  moves: MoveRecord[];
}

export type JobMode = "INITIAL" | "LATE_RSVP";
export type JobStatus = "RUNNING" | "SUCCEEDED" | "FAILED";

export interface JobTimingsMs {
  validate: number;
  solve: number;
  evaluate: number;
  total: number;
}

export interface SeatingJob {
  eventId: string;
  jobId: string;
  mode: JobMode;
  status: JobStatus;
  executionArn: string;
  selectedStrategy: string;
  createdAt: string;
  completedAt: string | null;
  timingsMs: JobTimingsMs;
  candidates: Record<string, CandidatePlan>;
  changeDiff: ChangeDiff | null;
  explanations: string[];
  errorMessage?: string | null;
}

// --- REST API Request / Response Contracts ---

export interface ApiError {
  error: string;
  code: string;
  details?: unknown;
}

export interface GetEventResponse {
  event: ShaadiEvent;
  activeJob: SeatingJob | null;
}

export interface SolveRequest {
  mode?: "INITIAL";
  customWeights?: {
    warmth: number;
    family: number;
    vip: number;
  };
}

export interface RsvpPatchRequest {
  baseJobId: string;
  addedParties?: Party[];
  updatedParties?: (Partial<Party> & { partyId: string })[];
  newConflicts?: [string, string][];
}

export interface JobAcceptedResponse {
  eventId: string;
  jobId: string;
  status: "RUNNING";
  executionArn: string;
}
