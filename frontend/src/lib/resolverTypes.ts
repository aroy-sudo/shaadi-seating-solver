export type UserRole = "HOST" | "PLANNER" | "CHECKIN_STAFF";
export type EventType = "RECEPTION" | "SANGEET" | "HALDI" | "WEDDING";
export type FloorplanStatus = "PENDING_SCAN" | "SCANNING" | "AWAITING_HITL" | "APPROVED";
export type SideType = "BRIDE" | "GROOM" | "MUTUAL";
export type VIPTier = "V_VIP" | "VIP" | "STANDARD";
export type RSVPStatus = "CONFIRMED" | "DECLINED" | "PENDING" | "WALK_IN";
export type ConstraintType = "MUST_SIT_WITH" | "PREFER_NEAR" | "DO_NOT_SIT_WITH";
export type SolveMode = "FULL" | "INCREMENTAL_DELTA";

export type ZoneType =
  | "STAGE_MANDAP"
  | "BUFFET_COUNTER"
  | "EXIT_DOOR"
  | "WHEELCHAIR_RAMP"
  | "WASHROOM_ENTRY"
  | "PILLAR_OBSTACLE"
  | "DJ_SPEAKER"
  | "BAR_COUNTER"
  | "ENTRY_ARCH";

export interface UserView {
  user_id: string;
  email: string;
  full_name: string;
  role: UserRole | string;
  is_active: boolean;
  created_at: string;
}

export interface AuthTokenView {
  access_token: string;
  token_type: "bearer";
  expires_in_seconds: number;
  user: UserView;
}

export interface ResolverEventView {
  event_id: string;
  host_user_id: string;
  name: string;
  event_type: EventType | string;
  event_date: string;
  scale_meters_per_pixel: number | null;
  hall_boundary: GeoJSONPolygon | null;
  floorplan_status: FloorplanStatus | string;
  created_at: string;
}

export interface GeoJSONPolygon {
  type: "Polygon";
  coordinates: number[][][];
}

export interface GeoJSONPoint {
  type: "Point";
  coordinates: [number, number];
}

export interface BottleneckWarningView {
  warning_id: string;
  severity: "HIGH" | "MEDIUM";
  corridor_width_m: number;
  flow_share_pct: number;
  location: GeoJSONPoint;
  message: string;
}

export interface HallBoundaryFeature {
  type: "Feature";
  id: string;
  geometry: GeoJSONPolygon;
  properties: {
    feature_kind: "HALL_BOUNDARY";
    event_id: string;
  };
}

export interface ZoneFeature {
  type: "Feature";
  id: string;
  geometry: GeoJSONPolygon | GeoJSONPoint;
  properties: {
    feature_kind: "ZONE";
    zone_id: string;
    zone_type: ZoneType | string;
    label: string | null;
    ai_confidence: number | null;
    needs_review: boolean;
    metadata?: Record<string, unknown>;
  };
}

export interface TableFeature {
  type: "Feature";
  id: string;
  geometry: GeoJSONPolygon;
  properties: {
    feature_kind: "TABLE";
    table_id: string;
    table_code: string;
    capacity: number;
    wheelchair_accessible: boolean;
    pillar_blocked_stage: boolean;
    dist_stage_m: number | null;
    dist_buffet_m: number | null;
    dist_exit_m: number | null;
    dist_washroom_m: number | null;
    dist_speaker_m: number | null;
    crowd_congestion_score: number;
    chair_positions: [number, number][];
  };
}

export type FloorplanFeature = HallBoundaryFeature | ZoneFeature | TableFeature;

export interface FloorplanGeoJSONView {
  type: "FeatureCollection";
  event_id: string;
  floorplan_status: FloorplanStatus | string;
  features: FloorplanFeature[];
  bottleneck_warnings: BottleneckWarningView[];
  tagging_source?: string | null;
  degraded_fallback_used?: boolean;
}

export interface FloorplanApproveResponseView {
  event_id: string;
  floorplan_status: FloorplanStatus | string;
  tables_evaluated: number;
  wheelchair_accessible_tables: number;
  pillar_blocked_tables: number;
  bottleneck_warnings: BottleneckWarningView[];
  step_functions_resumed: boolean;
}

export interface DetectionBoxView {
  cls_name: string;
  conf: number;
  norm_xyxy: [number, number, number, number];
}

export interface MediaAnalysisResponseView {
  event_id: string;
  floorplan_status: FloorplanStatus | string;
  media_kind: string;
  view_mode: "overhead" | "perspective";
  view_ratio: number | null;
  scale_m_per_px: number | null;
  yolo_counts: Record<string, number>;
  bytetrack_unique_counts: Record<string, number> | null;
  tables_detected: number;
  chairs_detected: number;
  assumed_pois: string[];
  auto_approved: boolean;
  analysis_mode?: string;
  detection_boxes?: DetectionBoxView[];
  floorplan: FloorplanGeoJSONView;
}

export interface ExplainabilityMetricsView {
  total_confirmed_guests: number;
  total_seat_weight_used: number;
  total_table_capacity: number;
  families_kept_together_pct: number;
  wheelchair_compliance_pct: number;
  vip_unobstructed_stage_pct: number;
  elderly_away_from_speaker_pct: number;
  conflict_violations: number;
}

export interface SeatAssignmentView {
  guest_id: string;
  full_name: string;
  party_id: string | null;
  family_name: string | null;
  side: SideType | string | null;
  vip_tier: VIPTier | string | null;
  is_wheelchair: boolean;
  is_elderly: boolean;
  rsvp_status?: string;
  age?: number | null;
  description?: string | null;
  seat_weight: number;
  seat_index: number;
  seat_xy: [number, number] | null;
}

export interface TableAssignmentSummaryView {
  table_id: string;
  table_code: string;
  capacity: number;
  used_seat_weight: number;
  wheelchair_accessible: boolean;
  pillar_blocked_stage: boolean;
  chair_positions: [number, number][];
  guests: SeatAssignmentView[];
}

export interface SeatingPlanView {
  plan_id: string;
  event_id: string;
  version: number;
  status: string;
  objective_score: number | null;
  solver_time_ms: number | null;
  is_active: boolean;
  explainability: ExplainabilityMetricsView;
  tables: TableAssignmentSummaryView[];
}

export interface InfeasibilityDiagnosticView {
  reason: string;
  detail: string;
  required?: number | null;
  available?: number | null;
  conflicting_guest_ids: string[];
  suggested_tables_to_clear: string[];
}

export interface PartySummaryView {
  party_id: string;
  family_name: string;
  side: SideType | string;
  vip_tier: VIPTier | string;
}

export interface RosterGuestView {
  guest_id: string;
  event_id: string;
  party_id: string | null;
  full_name: string;
  rsvp_status: RSVPStatus | string;
  is_wheelchair: boolean;
  is_elderly: boolean;
  needs_highchair: boolean;
  age?: number | null;
  description?: string | null;
  seat_weight: number;
  pinned_table_id: string | null;
}

export interface ConstraintSummaryView {
  constraint_id: string;
  guest_a_id: string;
  guest_b_id: string;
  constraint_type: ConstraintType | string;
  weight: number;
}

export interface EventRosterView {
  event_id: string;
  parties: PartySummaryView[];
  guests: RosterGuestView[];
  constraints: ConstraintSummaryView[];
  checked_in_guest_ids: string[];
}

export interface BulkRSVPRequestPayload {
  parties: {
    party_key: string;
    family_name: string;
    side: SideType;
    vip_tier: VIPTier;
  }[];
  guests: {
    guest_key: string;
    party_key?: string | null;
    full_name: string;
    rsvp_status?: RSVPStatus;
    is_wheelchair?: boolean;
    is_elderly?: boolean;
    needs_highchair?: boolean;
    pinned_table_code?: string | null;
  }[];
  constraints: {
    guest_a_key: string;
    guest_b_key: string;
    constraint_type: ConstraintType;
    weight?: number;
  }[];
}

export interface CheckInView {
  event_id: string;
  guest_id: string;
  full_name: string;
  assigned_table_id: string | null;
  assigned_table_code: string | null;
  seat_index: number | null;
  checked_in_at: string;
}

export interface WalkInRequestPayload {
  full_name: string;
  family_name: string;
  side: SideType;
  vip_tier: VIPTier;
  is_wheelchair: boolean;
  is_elderly: boolean;
  needs_highchair: boolean;
  age?: number | null;
  description?: string | null;
  avoid_guest_ids?: string[];
  allow_reshuffle?: boolean;
  prefer_party_id?: string | null;
}

export interface WalkInView {
  event_id: string;
  plan_id: string;
  guest_id: string;
  full_name: string;
  assigned_table_id: string;
  assigned_table_code: string;
  seat_index: number;
  solver_time_ms: number;
  displaced_guests: number;
  is_wheelchair?: boolean;
  is_elderly?: boolean;
  age?: number | null;
  description?: string | null;
  avoided_guest_names?: string[];
}

export interface HITLApproveRequestPayload {
  hall_boundary?: GeoJSONPolygon;
  scale_meters_per_pixel?: number;
  zones?: {
    zone_id?: string | null;
    zone_type: string;
    label?: string | null;
    geom: GeoJSONPolygon | GeoJSONPoint;
    ai_confidence?: number | null;
    needs_review?: boolean;
    metadata?: Record<string, unknown>;
  }[];
  tables?: {
    table_id?: string | null;
    table_code: string;
    capacity: number;
    geom: GeoJSONPolygon;
    chair_positions?: [number, number][] | null;
  }[];
}

export interface WSMessageEnvelope {
  type:
    | "FLOORPLAN_APPROVED"
    | "SEATING_PLAN_SOLVED"
    | "WALK_IN_ASSIGNED"
    | "GUEST_CHECKED_IN"
    | "PONG";
  event_id: string;
  payload?: Record<string, unknown>;
}
