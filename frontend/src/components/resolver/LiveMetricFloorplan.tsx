"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Accessibility,
  AlertTriangle,
  CheckCircle2,
  Eye,
  GitCompareArrows,
  Layers,
  Loader2,
  Move,
  ScanLine,
  ShieldAlert,
  Sparkles,
  ZoomIn,
  ZoomOut,
  Maximize2,
} from "lucide-react";
import type { UploadedScanPreview } from "@/context/ResolverProvider";
import type {
  ConstraintSummaryView,
  FloorplanGeoJSONView,
  HITLApproveRequestPayload,
  SeatAssignmentView,
  SeatingPlanView,
  TableFeature,
  ZoneFeature,
} from "@/lib/resolverTypes";
import {
  buildPlanTableMap,
  computeMetricBounds,
  extractFloorplanParts,
  metricToSvg,
  polygonCentroidMetric,
  resolveGuestSeatMetricXY,
  ringToSvgPoints,
  svgDeltaToMetricDelta,
  translatePolygonRing,
} from "./floorplanGeometry";

export type LiveLens = "CHAIRS" | "SIDES" | "SPATIAL" | "CONSTRAINTS";

export interface LiveMappingRequest {
  label: string;
  partyId?: string;
  guestId?: string;
  seatWeightNeeded: number;
  requiresWheelchair: boolean;
  sourceTableId: string;
}

interface LiveMetricFloorplanProps {
  floorplan: FloorplanGeoJSONView | null;
  seatingPlan: SeatingPlanView | null;
  constraints: ConstraintSummaryView[];
  checkedInGuestIds: Set<string>;
  selectedTableId: string | null;
  onSelectTable: (tableId: string) => void;
  lens: LiveLens;
  onLensChange: (lens: LiveLens) => void;
  editMode: boolean;
  onEditModeChange: (edit: boolean) => void;
  onSaveHitlApprove: (payload: HITLApproveRequestPayload) => Promise<boolean>;
  mappingRequest: LiveMappingRequest | null;
  onCommitMappingTarget: (targetTableId: string) => void;
  onCancelMapping: () => void;
  scanPreview?: UploadedScanPreview | null;
  isBusy?: boolean;
  busyMessage?: string | null;
  lastWalkInGuestId?: string | null;
  canEditFloorplan?: boolean;
}

const LENS_TABS: {
  id: LiveLens;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "CHAIRS", label: "Hall & Chairs", icon: Eye },
  { id: "SIDES", label: "Family Sides", icon: Layers },
  { id: "SPATIAL", label: "Spatial Risks", icon: ShieldAlert },
  { id: "CONSTRAINTS", label: "Rivalries & Live", icon: GitCompareArrows },
];

const SIDE_COLORS: Record<string, string> = {
  BRIDE: "#8e2638",
  GROOM: "#294c7a",
  MUTUAL: "#c27d18",
};

const ZONE_PALETTE: Record<
  string,
  { fill: string; stroke: string; text: string; short: string }
> = {
  STAGE_MANDAP: {
    fill: "#fef3dc",
    stroke: "#c27d18",
    text: "#704004",
    short: "Stage / Mandap",
  },
  BUFFET_COUNTER: {
    fill: "#e6f4ef",
    stroke: "#1b5e50",
    text: "#0d2824",
    short: "Buffet",
  },
  PILLAR_OBSTACLE: {
    fill: "#cbd5e1",
    stroke: "#475569",
    text: "#1e293b",
    short: "Pillar",
  },
  BAR_COUNTER: {
    fill: "#f3e8ff",
    stroke: "#7e22ce",
    text: "#581c87",
    short: "Bar",
  },
  WHEELCHAIR_RAMP: {
    fill: "#e0f2fe",
    stroke: "#0284c7",
    text: "#075985",
    short: "Ramp",
  },
  EXIT_DOOR: {
    fill: "#dcfce7",
    stroke: "#15803d",
    text: "#14532d",
    short: "Exit",
  },
  WASHROOM_ENTRY: {
    fill: "#fae8ff",
    stroke: "#9333ea",
    text: "#6b21a8",
    short: "Restroom",
  },
  DJ_SPEAKER: {
    fill: "#fee2e2",
    stroke: "#b91c1c",
    text: "#7f1d1d",
    short: "DJ Speaker",
  },
  ENTRY_ARCH: {
    fill: "#fef9c3",
    stroke: "#ca8a04",
    text: "#713f12",
    short: "Entry",
  },
};

const SVG_W = 960;
const SVG_H = 660;

export function LiveMetricFloorplan({
  floorplan,
  seatingPlan,
  constraints,
  checkedInGuestIds,
  selectedTableId,
  onSelectTable,
  lens,
  onLensChange,
  editMode,
  onEditModeChange,
  onSaveHitlApprove,
  mappingRequest,
  onCommitMappingTarget,
  onCancelMapping,
  scanPreview = null,
  isBusy = false,
  busyMessage = null,
  lastWalkInGuestId = null,
  canEditFloorplan = true,
}: LiveMetricFloorplanProps) {
  const [zoom, setZoom] = useState(1);
  const [showThreeStage, setShowThreeStage] = useState(false);
  const [hoveredTableId, setHoveredTableId] = useState<string | null>(null);
  const [hoveredGuest, setHoveredGuest] = useState<{
    guest: SeatAssignmentView;
    tableCode: string;
  } | null>(null);

  // Local HITL draft polygons/positions when planner drags tables or zones
  const [draftTables, setDraftTables] = useState<TableFeature[] | null>(null);
  const [draftZones, setDraftZones] = useState<ZoneFeature[] | null>(null);
  const dragRef = useRef<{
    kind: "TABLE" | "ZONE";
    id: string;
    lastClientX: number;
    lastClientY: number;
  } | null>(null);
  const didDragRef = useRef(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const rawParts = useMemo(() => extractFloorplanParts(floorplan), [floorplan]);

  useEffect(() => {
    if (!editMode) {
      setDraftTables(null);
      setDraftZones(null);
    } else {
      setDraftTables(rawParts.tables);
      setDraftZones(rawParts.zones);
    }
  }, [editMode, rawParts.tables, rawParts.zones]);

  const tables = draftTables ?? rawParts.tables;
  const zones = draftZones ?? rawParts.zones;
  const hall = rawParts.hall;

  const bounds = useMemo(
    () => computeMetricBounds(hall, tables, zones, SVG_W, SVG_H, 48),
    [hall, tables, zones]
  );

  const planTableMap = useMemo(() => buildPlanTableMap(seatingPlan), [seatingPlan]);

  // Precompute where every guest currently sits for constraint arcs & hover tooltips
  const guestLocations = useMemo(() => {
    const map = new Map<
      string,
      { guest: SeatAssignmentView; table: TableFeature; xyM: [number, number] }
    >();
    const tablesById = new Map(tables.map((t) => [t.properties.table_id, t]));
    if (!seatingPlan) return map;
    for (const tblSummary of seatingPlan.tables) {
      const tblFeat = tablesById.get(tblSummary.table_id);
      if (!tblFeat) continue;
      for (const g of tblSummary.guests) {
        const xyM = resolveGuestSeatMetricXY(g, tblFeat, tblSummary);
        map.set(g.guest_id, { guest: g, table: tblFeat, xyM });
      }
    }
    return map;
  }, [seatingPlan, tables]);

  const stageCentroid = useMemo(() => {
    const stage = zones.find((z) => z.properties.zone_type === "STAGE_MANDAP");
    if (!stage) return null;
    if (stage.geometry.type === "Polygon") {
      return polygonCentroidMetric(stage.geometry.coordinates[0] ?? []);
    }
    return stage.geometry.coordinates as [number, number];
  }, [zones]);

  // Validity map for click-to-map mode
  const mappingValidity = useMemo(() => {
    if (!mappingRequest) return null;
    const out = new Map<string, { valid: boolean; reason?: string }>();
    for (const t of tables) {
      const tid = t.properties.table_id;
      if (tid === mappingRequest.sourceTableId) {
        out.set(tid, { valid: false, reason: "Current table" });
        continue;
      }
      if (mappingRequest.requiresWheelchair && !t.properties.wheelchair_accessible) {
        out.set(tid, { valid: false, reason: "Needs wheelchair-accessible table" });
        continue;
      }
      const sum = planTableMap.get(tid);
      const used = sum?.used_seat_weight ?? 0;
      if (used + mappingRequest.seatWeightNeeded > t.properties.capacity) {
        out.set(tid, {
          valid: false,
          reason: `Only ${Math.max(0, t.properties.capacity - used)}/${t.properties.capacity} slots open`,
        });
        continue;
      }
      out.set(tid, { valid: true });
    }
    return out;
  }, [mappingRequest, tables, planTableMap]);

  const mappingPreviewArrow = useMemo(() => {
    if (!mappingRequest || !hoveredTableId || !mappingValidity) return null;
    if (!mappingValidity.get(hoveredTableId)?.valid) return null;
    const src = tables.find((t) => t.properties.table_id === mappingRequest.sourceTableId);
    const dst = tables.find((t) => t.properties.table_id === hoveredTableId);
    if (!src || !dst) return null;
    const [sx, sy] = metricToSvg(
      ...polygonCentroidMetric(src.geometry.coordinates[0] ?? []),
      bounds
    );
    const [ex, ey] = metricToSvg(
      ...polygonCentroidMetric(dst.geometry.coordinates[0] ?? []),
      bounds
    );
    const cx = (sx + ex) / 2;
    const cy = (sy + ey) / 2 - 42;
    return {
      pathD: `M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`,
      label: `${src.properties.table_code} → ${dst.properties.table_code}`,
      lx: cx,
      ly: (sy + ey) / 2 - 24,
    };
  }, [mappingRequest, hoveredTableId, mappingValidity, tables, bounds]);

  // Meter grid intervals along X & Y
  const xTicks = useMemo(() => {
    const step = bounds.widthM > 16 ? 4 : 2;
    const start = Math.ceil(bounds.minX / step) * step;
    const list: number[] = [];
    for (let x = start; x <= bounds.maxX + 1e-4; x += step) list.push(x);
    return list;
  }, [bounds]);

  const yTicks = useMemo(() => {
    const step = bounds.heightM > 14 ? 4 : 2;
    const start = Math.ceil(bounds.minY / step) * step;
    const list: number[] = [];
    for (let y = start; y <= bounds.maxY + 1e-4; y += step) list.push(y);
    return list;
  }, [bounds]);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current || !editMode || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const dxPx = ((e.clientX - dragRef.current.lastClientX) * (SVG_W / zoom)) / Math.max(1, rect.width);
    const dyPx = ((e.clientY - dragRef.current.lastClientY) * (SVG_H / zoom)) / Math.max(1, rect.height);
    if (Math.hypot(dxPx, dyPx) < 0.8) return;
    didDragRef.current = true;
    const [dxM, dyM] = svgDeltaToMetricDelta(dxPx, dyPx, bounds);
    const { kind, id } = dragRef.current;
    dragRef.current.lastClientX = e.clientX;
    dragRef.current.lastClientY = e.clientY;

    if (kind === "TABLE") {
      setDraftTables((prev) =>
        (prev ?? []).map((t) =>
          t.properties.table_id === id
            ? {
                ...t,
                geometry: {
                  ...t.geometry,
                  coordinates: [translatePolygonRing(t.geometry.coordinates[0], dxM, dyM)],
                },
                properties: {
                  ...t.properties,
                  chair_positions: t.properties.chair_positions.map(([cx, cy]) => [
                    Number((cx + dxM).toFixed(3)),
                    Number((cy + dyM).toFixed(3)),
                  ]),
                },
              }
            : t
        )
      );
    } else {
      setDraftZones((prev) =>
        (prev ?? []).map((z) => {
          if (z.properties.zone_id !== id) return z;
          if (z.geometry.type === "Polygon") {
            return {
              ...z,
              geometry: {
                ...z.geometry,
                coordinates: [translatePolygonRing(z.geometry.coordinates[0], dxM, dyM)],
              },
            };
          }
          return {
            ...z,
            geometry: {
              ...z.geometry,
              coordinates: [
                Number((z.geometry.coordinates[0] + dxM).toFixed(3)),
                Number((z.geometry.coordinates[1] + dyM).toFixed(3)),
              ],
            },
          };
        })
      );
    }
  };

  const handleSaveHitl = async () => {
    const ok = await onSaveHitlApprove({
      zones: zones.map((z) => ({
        zone_id: z.properties.zone_id,
        zone_type: z.properties.zone_type,
        label: z.properties.label,
        geom: z.geometry,
        ai_confidence: z.properties.ai_confidence ?? 1.0,
        needs_review: false,
      })),
      tables: tables.map((t) => ({
        table_id: t.properties.table_id,
        table_code: t.properties.table_code,
        capacity: t.properties.capacity,
        geom: t.geometry,
        chair_positions: t.properties.chair_positions,
      })),
    });
    if (ok) {
      onEditModeChange(false);
    }
  };

  const vbW = SVG_W / zoom;
  const vbH = SVG_H / zoom;
  const vbX = (SVG_W - vbW) / 2;
  const vbY = (SVG_H - vbH) / 2;

  const hoveredTable = hoveredTableId
    ? tables.find((t) => t.properties.table_id === hoveredTableId)
    : null;
  const hoveredTablePlan = hoveredTable
    ? planTableMap.get(hoveredTable.properties.table_id)
    : null;

  return (
    <div
      role="region"
      aria-label="Dynamic Metric Venue Floorplan"
      className="rounded-xl border border-[var(--border-subtle)] bg-white overflow-hidden flex flex-col"
    >
      {/* Top Toolbar: Lenses / Mapping Strip / HITL Edit Controls + Zoom */}
      <div
        className={`border-b px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 ${
          mappingRequest
            ? "border-[#047857]/30 bg-[#ecfdf5]"
            : editMode
            ? "border-[#c27d18]/35 bg-[#fef5e2]"
            : "border-[var(--border-subtle)] bg-[#f8f5ee]"
        }`}
      >
        {mappingRequest ? (
          <div className="flex-1 min-w-0 flex flex-wrap items-center justify-between gap-2 text-xs text-[#065f46]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="h-2.5 w-2.5 rounded-full bg-[#047857] shrink-0" />
              <span className="truncate">
                Mapping <strong>{mappingRequest.label}</strong> ({mappingRequest.seatWeightNeeded}{" "}
                slots) — click any highlighted green table polygon on the hall
              </span>
            </div>
            <button
              type="button"
              onClick={onCancelMapping}
              className="tactile-btn rounded-md border border-[#047857]/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#065f46] hover:bg-[#d1fae5]"
            >
              Cancel (Esc)
            </button>
          </div>
        ) : editMode ? (
          <div className="flex-1 min-w-0 flex flex-wrap items-center justify-between gap-2 text-xs text-[#704004]">
            <div className="flex items-center gap-2 min-w-0">
              <Move className="h-3.5 w-3.5 text-[#c27d18] shrink-0" />
              <span className="truncate font-semibold">
                HITL Floorplan Edit: Drag tables or obstacles in meters, then approve for spatial check
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onEditModeChange(false)}
                className="tactile-btn rounded-md border border-[#efd29a] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#704004] hover:bg-[#fbe8be]"
              >
                Discard
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleSaveHitl()}
                className="tactile-btn rounded-md bg-[#0d2824] px-3 py-1 text-[11px] font-semibold text-[#e3b65b] hover:bg-[#153933] disabled:opacity-50"
              >
                Approve &amp; Run Spatial Engine
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            {LENS_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = lens === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onLensChange(tab.id)}
                  className={`tactile-btn inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    active
                      ? "bg-[#0d2824] text-[#f6f3ec]"
                      : "bg-white text-[var(--ink-secondary)] border border-[var(--border-subtle)] hover:bg-[#ece6da] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? "text-[#e3b65b]" : ""}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Right Controls: 3-Stage Toggle + HITL Edit + Zoom */}
        {!mappingRequest && (
          <div className="flex items-center gap-1.5 ml-auto">
            {scanPreview && (
              <button
                type="button"
                onClick={() => setShowThreeStage((v) => !v)}
                className={`tactile-btn inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold ${
                  showThreeStage
                    ? "border-[#c27d18] bg-[#fef5e2] text-[#704004]"
                    : "border-[var(--border-subtle)] bg-white text-[var(--ink-secondary)] hover:bg-[#ece6da]"
                }`}
              >
                <ScanLine className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Photo + Detections</span>
              </button>
            )}

            {canEditFloorplan && !editMode && floorplan && (
              <button
                type="button"
                onClick={() => onEditModeChange(true)}
                className="tactile-btn inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#0d2824] hover:bg-[#fef5e2]"
                title="Drag tables/zones and run Pipeline B spatial recalculation"
              >
                <Move className="h-3.5 w-3.5 text-[#c27d18]" />
                <span className="hidden sm:inline">Edit Layout</span>
              </button>
            )}

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={zoom <= 1}
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
                aria-label="Zoom out"
                className="tactile-btn rounded-lg border border-[var(--border-subtle)] bg-white p-1 text-[var(--ink-secondary)] disabled:opacity-40"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono text-[11px] font-semibold w-10 text-center tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                disabled={zoom >= 2}
                onClick={() => setZoom((z) => Math.min(2, Number((z + 0.25).toFixed(2))))}
                aria-label="Zoom in"
                className="tactile-btn rounded-lg border border-[var(--border-subtle)] bg-white p-1 text-[var(--ink-secondary)] disabled:opacity-40"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={zoom === 1}
                onClick={() => setZoom(1)}
                aria-label="Fit view"
                className="tactile-btn rounded-lg border border-[var(--border-subtle)] bg-white p-1 text-[var(--ink-secondary)] disabled:opacity-40"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Optional Interactive Photo + AI Detections Panel beside Live Metric Floorplan */}
      <div
        className={`grid gap-0 ${
          showThreeStage && scanPreview ? "grid-cols-1 lg:grid-cols-12" : "grid-cols-1"
        }`}
      >
        {showThreeStage && scanPreview && (
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)] bg-[#fbf9f4] p-3 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#0d2824] flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#c27d18]" />
                1. Vision Detections ({scanPreview.viewMode})
              </span>
              <span className="rounded-full bg-[#0d2824] px-2 py-0.5 text-[10px] font-semibold text-[#e3b65b]">
                {scanPreview.tablesDetected} tables · {scanPreview.chairsDetected} chairs
              </span>
            </div>

            <div className="relative rounded-lg overflow-hidden border border-[var(--border-subtle)] bg-[#1f1916]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={scanPreview.imageUrl}
                alt={scanPreview.fileName}
                className="block w-full h-auto max-h-[380px] object-contain"
              />
              <svg
                viewBox="0 0 1000 1000"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                {scanPreview.detectionBoxes.map((box, idx) => {
                  const [x1, y1, x2, y2] = box.norm_xyxy;
                  const col =
                    box.cls_name === "dining table"
                      ? "#38bdf8"
                      : box.cls_name === "couch"
                      ? "#f59e0b"
                      : "#34d399";
                  return (
                    <g key={idx}>
                      <rect
                        x={x1 * 1000}
                        y={y1 * 1000}
                        width={Math.max(4, (x2 - x1) * 1000)}
                        height={Math.max(4, (y2 - y1) * 1000)}
                        fill={col}
                        fillOpacity="0.12"
                        stroke={col}
                        strokeWidth={box.cls_name === "chair" ? "1.6" : "2.8"}
                      />
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-secondary)]">
              <span>
                Source:{" "}
                <strong className="text-[#0d2824]">
                  {scanPreview.analysisMode === "YOLO11X_SAHI"
                    ? "YOLO11x + SAHI"
                    : "OpenCV Contour Vision"}
                </strong>
              </span>
              {scanPreview.scaleMPerPx && (
                <span className="font-mono">
                  Scale: {(scanPreview.scaleMPerPx * 100).toFixed(2)} cm/px
                </span>
              )}
            </div>
          </div>
        )}

        {/* Main Interactive Metric SVG Floorplan */}
        <div
          className={`relative bg-[#fffdf9] select-none flex items-center justify-center ${
            showThreeStage && scanPreview ? "lg:col-span-7" : ""
          }`}
        >
          {!floorplan ? (
            <div className="p-10 text-center space-y-2 text-xs text-[var(--ink-secondary)]">
              <ScanLine className="h-8 w-8 mx-auto text-[#c27d18]" />
              <p className="text-sm font-bold text-[#0d2824]">No floorplan scanned yet</p>
              <p>
                Click <strong>Scan Venue Photo</strong> or <strong>Load Demo Hall</strong> to generate an interactive metric GeoJSON hall.
              </p>
            </div>
          ) : (
            <svg
              ref={svgRef}
              viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
              preserveAspectRatio="xMidYMid meet"
              onPointerMove={handlePointerMove}
              onPointerUp={() => {
                dragRef.current = null;
              }}
              onPointerCancel={() => {
                dragRef.current = null;
              }}
              className="block w-full h-auto aspect-[3/2] lg:h-[clamp(350px,calc(100dvh-238px),650px)] lg:aspect-auto"
            >
              {/* Alabaster Architectural Sheet */}
              <rect x="0" y="0" width={SVG_W} height={SVG_H} fill="#fffdf9" />

              {/* Metric Coordinate Grid */}
              <g className="pointer-events-none" aria-hidden="true">
                {xTicks.map((xm) => {
                  const [sx] = metricToSvg(xm, bounds.minY, bounds);
                  return (
                    <g key={`gx-${xm}`}>
                      <line
                        x1={sx}
                        y1={bounds.padPx - 12}
                        x2={sx}
                        y2={SVG_H - bounds.padPx + 12}
                        stroke="#eee7d9"
                        strokeWidth="1"
                      />
                      <text
                        x={sx}
                        y={SVG_H - 12}
                        textAnchor="middle"
                        fontSize="10"
                        className="font-mono"
                        fill="#8b7f6e"
                      >
                        {xm}m
                      </text>
                    </g>
                  );
                })}
                {yTicks.map((ym) => {
                  const [, sy] = metricToSvg(bounds.minX, ym, bounds);
                  return (
                    <g key={`gy-${ym}`}>
                      <line
                        x1={bounds.padPx - 12}
                        y1={sy}
                        x2={SVG_W - bounds.padPx + 12}
                        y2={sy}
                        stroke="#eee7d9"
                        strokeWidth="1"
                      />
                      <text
                        x="16"
                        y={sy + 3}
                        textAnchor="start"
                        fontSize="10"
                        className="font-mono"
                        fill="#8b7f6e"
                      >
                        {ym}m
                      </text>
                    </g>
                  );
                })}
              </g>

              {/* Outer Walkable Hall Boundary */}
              {hall && (
                <polygon
                  points={ringToSvgPoints(hall.geometry.coordinates[0] ?? [], bounds)}
                  fill="#fdfbf6"
                  stroke="#0d2824"
                  strokeWidth="2.2"
                  strokeOpacity="0.45"
                />
              )}

              {/* Zones & Obstacles (STAGE, BUFFET, PILLAR, RAMP, EXIT, SPEAKER, etc.) */}
              {zones.map((z, zoneIdx) => {
                const style =
                  ZONE_PALETTE[z.properties.zone_type] ?? {
                    fill: "#f1ece2",
                    stroke: "#78716c",
                    text: "#292524",
                    short: z.properties.zone_type,
                  };
                const needsReview = z.properties.needs_review;
                const rawLabel = z.properties.label || style.short;
                const labelText = rawLabel
                  .replace(/\s*\(ASSUMED\)/gi, "")
                  .replace("Camera-Side Exit", "Main Exit")
                  .replace("Royal Chaat & Buffet", "Buffet");

                if (z.geometry.type === "Polygon") {
                  const ring = z.geometry.coordinates[0] ?? [];
                  const [cx, cy] = metricToSvg(...polygonCentroidMetric(ring), bounds);
                  return (
                    <g
                      key={z.properties.zone_id}
                      onPointerDown={(e) => {
                        if (!editMode) return;
                        dragRef.current = {
                          kind: "ZONE",
                          id: z.properties.zone_id,
                          lastClientX: e.clientX,
                          lastClientY: e.clientY,
                        };
                        didDragRef.current = false;
                      }}
                      className={editMode ? "cursor-move" : undefined}
                    >
                      <polygon
                        points={ringToSvgPoints(ring, bounds)}
                        fill={style.fill}
                        stroke={needsReview ? "#dc2626" : style.stroke}
                        strokeWidth={needsReview ? "2.4" : "1.8"}
                        strokeDasharray={needsReview ? "5 3" : undefined}
                      />
                      <text
                        x={cx}
                        y={cy + 3.5}
                        textAnchor="middle"
                        fontSize="11.5"
                        fontWeight="700"
                        fill={style.text}
                      >
                        {labelText}
                      </text>
                    </g>
                  );
                }

                const [px, py] = metricToSvg(
                  z.geometry.coordinates[0],
                  z.geometry.coordinates[1],
                  bounds
                );
                const nearBottomWall = z.geometry.coordinates[1] <= bounds.minY + 0.9;
                const labelDy = nearBottomWall
                  ? zoneIdx % 2 === 0
                    ? 19
                    : -16
                  : -16;
                const pillW = Math.max(66, Math.min(118, labelText.length * 6.2 + 16));
                return (
                  <g
                    key={z.properties.zone_id}
                    transform={`translate(${px}, ${py})`}
                    onPointerDown={(e) => {
                      if (!editMode) return;
                      dragRef.current = {
                        kind: "ZONE",
                        id: z.properties.zone_id,
                        lastClientX: e.clientX,
                        lastClientY: e.clientY,
                      };
                      didDragRef.current = false;
                    }}
                    className={editMode ? "cursor-move" : undefined}
                  >
                    <circle
                      cx="0"
                      cy="0"
                      r="9.5"
                      fill={style.fill}
                      stroke={needsReview ? "#dc2626" : style.stroke}
                      strokeWidth="2.2"
                    />
                    <rect
                      x={-pillW / 2}
                      y={labelDy - 10}
                      width={pillW}
                      height="15"
                      rx="7.5"
                      fill="#ffffff"
                      fillOpacity="0.94"
                      stroke={style.stroke}
                      strokeWidth="0.9"
                    />
                    <text
                      x="0"
                      y={labelDy + 0.5}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill={style.text}
                    >
                      {labelText}
                    </text>
                  </g>
                );
              })}

              {/* Stage Sightline Raycasts on Spatial Risks Lens */}
              {lens === "SPATIAL" && stageCentroid && (
                <g className="pointer-events-none">
                  {tables.map((t) => {
                    const tc = polygonCentroidMetric(t.geometry.coordinates[0] ?? []);
                    const [x1, y1] = metricToSvg(tc[0], tc[1], bounds);
                    const [x2, y2] = metricToSvg(stageCentroid[0], stageCentroid[1], bounds);
                    const blocked = t.properties.pillar_blocked_stage;
                    return (
                      <line
                        key={`ray-${t.properties.table_id}`}
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={blocked ? "#dc2626" : "#059669"}
                        strokeWidth={blocked ? "2" : "1.1"}
                        strokeDasharray={blocked ? "5 4" : "2 5"}
                        opacity={blocked ? 0.78 : 0.25}
                      />
                    );
                  })}
                </g>
              )}

              {/* Detected & Metric Table Polygons + Real Chairs + Seated Guests */}
              {tables.map((t) => {
                const tid = t.properties.table_id;
                const summary = planTableMap.get(tid);
                const isSelected = selectedTableId === tid;
                const isHovered = hoveredTableId === tid;
                const ring = t.geometry.coordinates[0] ?? [];
                const [cxM, cyM] = polygonCentroidMetric(ring);
                const [cxPx, cyPx] = metricToSvg(cxM, cyM, bounds);

                // Determine table fill & stroke according to active lens & mapping role
                const mapCheck = mappingValidity?.get(tid);
                const isMappingSource = mappingRequest?.sourceTableId === tid;
                const isMappingValid = Boolean(mappingRequest && mapCheck?.valid);
                const isMappingInvalid = Boolean(
                  mappingRequest && !isMappingSource && !mapCheck?.valid
                );

                let tableFill = "#ffffff";
                let tableStroke = "#6d6356";

                if (lens === "SPATIAL") {
                  if (t.properties.pillar_blocked_stage) {
                    tableFill = "#fee2e2";
                    tableStroke = "#b91c1c";
                  } else if (t.properties.wheelchair_accessible) {
                    tableFill = "#e8f7f0";
                    tableStroke = "#047857";
                  } else {
                    tableFill = "#fef5e2";
                    tableStroke = "#c27d18";
                  }
                } else if (lens === "SIDES" && summary && summary.guests.length > 0) {
                  const counts: Record<string, number> = {};
                  for (const g of summary.guests) {
                    const s = g.side || "MUTUAL";
                    counts[s] = (counts[s] ?? 0) + 1;
                  }
                  const topSide = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
                  tableStroke = SIDE_COLORS[topSide] ?? "#6d6356";
                  tableFill =
                    topSide === "BRIDE"
                      ? "#fdf2f4"
                      : topSide === "GROOM"
                      ? "#eef4fb"
                      : "#fef8ec";
                } else if (t.properties.wheelchair_accessible) {
                  tableStroke = "#047857";
                  tableFill = "#f7fcfa";
                }

                if (isMappingValid) {
                  tableStroke = "#047857";
                  tableFill = isHovered ? "#d1fae5" : "#ecfdf5";
                } else if (isMappingSource) {
                  tableStroke = "#c27d18";
                }

                // Determine chair positions vs seated guest circles
                const chairsMetric = t.properties.chair_positions ?? [];
                const seatedGuests = summary?.guests ?? [];
                const occupiedIndices = new Set(seatedGuests.map((g) => g.seat_index));

                return (
                  <g
                    key={tid}
                    opacity={isMappingInvalid ? 0.28 : 1}
                    onPointerDown={(e) => {
                      didDragRef.current = false;
                      if (!editMode) return;
                      dragRef.current = {
                        kind: "TABLE",
                        id: tid,
                        lastClientX: e.clientX,
                        lastClientY: e.clientY,
                      };
                    }}
                    onClick={() => {
                      if (didDragRef.current) {
                        didDragRef.current = false;
                        return;
                      }
                      if (mappingRequest) {
                        if (isMappingValid) onCommitMappingTarget(tid);
                        return;
                      }
                      onSelectTable(tid);
                    }}
                    onMouseEnter={() => setHoveredTableId(tid)}
                    onMouseLeave={() => setHoveredTableId(null)}
                    className={
                      editMode
                        ? "cursor-move svg-smooth-fill"
                        : "cursor-pointer svg-smooth-fill"
                    }
                  >
                    {/* Mapping or Selection Outer Halo */}
                    {(isSelected || isHovered || isMappingValid || isMappingSource) && (
                      <polygon
                        points={ringToSvgPoints(
                          ring.map(([px, py]) => [
                            cxM + (px - cxM) * 1.18,
                            cyM + (py - cyM) * 1.18,
                          ]),
                          bounds
                        )}
                        fill="none"
                        stroke={
                          isSelected
                            ? "#0d2824"
                            : isMappingValid
                            ? "#047857"
                            : "#c27d18"
                        }
                        strokeWidth={isSelected || isHovered ? "2.6" : "2"}
                        strokeDasharray={isMappingValid || isMappingSource ? "5 3" : undefined}
                      />
                    )}

                    {/* Physical Table Polygon */}
                    <polygon
                      points={ringToSvgPoints(ring, bounds)}
                      fill={tableFill}
                      stroke={tableStroke}
                      strokeWidth={isSelected ? "3" : "2.2"}
                    />

                    {/* Empty Detected Chair Markers */}
                    {chairsMetric.map(([chX, chY], idx) => {
                      if (occupiedIndices.has(idx + 1)) return null;
                      const [sx, sy] = metricToSvg(chX, chY, bounds);
                      return (
                        <circle
                          key={`empty-ch-${tid}-${idx}`}
                          cx={sx}
                          cy={sy}
                          r="5.2"
                          fill="#f6f2ea"
                          stroke="#a89e8c"
                          strokeWidth="1.2"
                        />
                      );
                    })}

                    {/* Seated Guests Rendered on Real Detected Chair [x, y] Coordinates */}
                    {seatedGuests.map((guest) => {
                      const [gxM, gyM] = resolveGuestSeatMetricXY(guest, t, summary);
                      const [gxPx, gyPx] = metricToSvg(gxM, gyM, bounds);
                      const fill = SIDE_COLORS[guest.side ?? "MUTUAL"] ?? "#0d2824";
                      const isCheckedIn = checkedInGuestIds.has(guest.guest_id);
                      const isWalkIn = guest.guest_id === lastWalkInGuestId;
                      return (
                        <g
                          key={guest.guest_id}
                          onMouseEnter={() =>
                            setHoveredGuest({
                              guest,
                              tableCode: t.properties.table_code,
                            })
                          }
                          onMouseLeave={() => setHoveredGuest(null)}
                        >
                          {(guest.is_wheelchair || isWalkIn) && (
                            <circle
                              cx={gxPx}
                              cy={gyPx}
                              r="11.5"
                              fill="none"
                              stroke="#047857"
                              strokeWidth="2"
                              className={isWalkIn ? "svg-pulse-ring" : undefined}
                            />
                          )}
                          <circle
                            cx={gxPx}
                            cy={gyPx}
                            r={guest.is_wheelchair ? "7.5" : "6.2"}
                            fill={fill}
                            stroke={isCheckedIn ? "#10b981" : "#ffffff"}
                            strokeWidth={isCheckedIn ? "2.4" : "1.5"}
                          />
                          {(guest.vip_tier === "V_VIP" || guest.is_wheelchair) && (
                            <text
                              x={gxPx}
                              y={gyPx + 3}
                              textAnchor="middle"
                              fontSize="7"
                              fontWeight="800"
                              fill="#ffffff"
                            >
                              {guest.is_wheelchair ? "W" : "V"}
                            </text>
                          )}
                        </g>
                      );
                    })}

                    {/* Table Code + Usage Label */}
                    <text
                      x={cxPx}
                      y={cyPx - 2}
                      textAnchor="middle"
                      fontSize="12.5"
                      fontWeight="800"
                      fill="#0d2824"
                    >
                      {t.properties.table_code}
                    </text>
                    <text
                      x={cxPx}
                      y={cyPx + 12}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      className="font-mono"
                      fill={t.properties.pillar_blocked_stage ? "#b91c1c" : "#4a534c"}
                    >
                      {summary
                        ? `${summary.used_seat_weight}/${t.properties.capacity}`
                        : `${t.properties.capacity} cap`}
                    </text>
                  </g>
                );
              })}

              {/* Social Constraint Arcs on Rivalries & Live Ops Lens */}
              {lens === "CONSTRAINTS" &&
                constraints.map((c) => {
                  const locA = guestLocations.get(c.guest_a_id);
                  const locB = guestLocations.get(c.guest_b_id);
                  if (!locA || !locB) return null;
                  const [ax, ay] = metricToSvg(...locA.xyM, bounds);
                  const [bx, by] = metricToSvg(...locB.xyM, bounds);
                  const mx = (ax + bx) / 2;
                  const my = (ay + by) / 2 - 28;
                  const isAvoid = c.constraint_type === "DO_NOT_SIT_WITH";
                  return (
                    <g key={c.constraint_id} className="pointer-events-none">
                      <path
                        d={`M ${ax} ${ay} Q ${mx} ${my} ${bx} ${by}`}
                        fill="none"
                        stroke={isAvoid ? "#b91c1c" : "#2563eb"}
                        strokeWidth={isAvoid ? "2.4" : "2"}
                        strokeDasharray={isAvoid ? "6 4" : undefined}
                        opacity="0.82"
                      />
                    </g>
                  );
                })}

              {/* Bottleneck Warnings from Pipeline B Spatial Engine */}
              {floorplan.bottleneck_warnings.map((bn) => {
                const [bx, by] = metricToSvg(
                  bn.location.coordinates[0],
                  bn.location.coordinates[1],
                  bounds
                );
                return (
                  <g
                    key={bn.warning_id}
                    transform={`translate(${bx}, ${by})`}
                    className="pointer-events-none"
                  >
                    <circle cx="0" cy="0" r="14" fill="#dc2626" fillOpacity="0.18" />
                    <circle
                      cx="0"
                      cy="0"
                      r="8.5"
                      fill="#b91c1c"
                      stroke="#ffffff"
                      strokeWidth="1.6"
                    />
                    <text
                      x="0"
                      y="3.5"
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="900"
                      fill="#ffffff"
                    >
                      !
                    </text>
                  </g>
                );
              })}

              {/* Mapping Hover Preview Arc */}
              {mappingPreviewArrow && (
                <g className="pointer-events-none">
                  <path
                    d={mappingPreviewArrow.pathD}
                    fill="none"
                    stroke="#047857"
                    strokeWidth="3.2"
                    strokeDasharray="7 5"
                  />
                  <rect
                    x={mappingPreviewArrow.lx - 36}
                    y={mappingPreviewArrow.ly - 10}
                    width="72"
                    height="19"
                    rx="9.5"
                    fill="#047857"
                  />
                  <text
                    x={mappingPreviewArrow.lx}
                    y={mappingPreviewArrow.ly + 3}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="800"
                    fill="#ffffff"
                  >
                    {mappingPreviewArrow.label}
                  </text>
                </g>
              )}
            </svg>
          )}

          {isBusy && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-2 rounded-full bg-[#0d2824]/95 px-4 py-1.5 text-xs font-semibold text-[#f6f3ec] shadow-lg ring-1 ring-[#e3b65b]/40">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#e3b65b]" />
              <span>{busyMessage ?? "Syncing backend..."}</span>
            </div>
          )}
        </div>
      </div>

      {/* Non-Blocking Bottom Bar: Guest/Table Hover Readout OR Legend */}
      <div className="border-t border-[var(--border-subtle)] px-3 sm:px-4 py-2 bg-[#f8f5ee] min-h-[38px] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--ink-secondary)]">
        {hoveredGuest ? (
          <div className="flex flex-wrap items-center gap-2 text-[#0d2824]">
            <span className="font-bold">
              {hoveredGuest.guest.full_name} ({hoveredGuest.tableCode} · Seat #
              {hoveredGuest.guest.seat_index})
            </span>
            <span className="rounded bg-[#ece6da] px-1.5 py-0.5 text-[10.5px] font-semibold">
              {hoveredGuest.guest.family_name ?? "Solo"} · {hoveredGuest.guest.side}
            </span>
            {hoveredGuest.guest.is_wheelchair && (
              <span className="text-[#047857] font-semibold">Wheelchair (2 slots)</span>
            )}
            {checkedInGuestIds.has(hoveredGuest.guest.guest_id) && (
              <span className="inline-flex items-center gap-1 text-[#047857] font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Checked In
              </span>
            )}
          </div>
        ) : mappingRequest && hoveredTable ? (
          (() => {
            const chk = mappingValidity?.get(hoveredTable.properties.table_id);
            return chk?.valid ? (
              <span className="font-semibold text-[#047857]">
                Click {hoveredTable.properties.table_code} to pin &amp; re-solve{" "}
                {mappingRequest.label} here →
              </span>
            ) : (
              <span className="font-semibold text-[#b91c1c]">
                Cannot assign {hoveredTable.properties.table_code}:{" "}
                {chk?.reason ?? "Unavailable"}
              </span>
            );
          })()
        ) : hoveredTable ? (
          <div className="w-full flex flex-wrap items-center justify-between gap-2 text-[#0d2824]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold">{hoveredTable.properties.table_code}</span>
              <span className="font-mono text-[11px] bg-[#ece6da] px-1.5 py-0.5 rounded">
                {hoveredTablePlan?.used_seat_weight ?? 0}/{hoveredTable.properties.capacity} slots
              </span>
              {hoveredTable.properties.wheelchair_accessible ? (
                <span className="inline-flex items-center gap-1 text-[#047857] font-semibold">
                  <Accessibility className="h-3.5 w-3.5" /> Wheelchair Clear
                </span>
              ) : (
                <span className="text-[#8a5105]">Standard Aisle</span>
              )}
              {hoveredTable.properties.pillar_blocked_stage && (
                <span className="inline-flex items-center gap-1 text-[#b91c1c] font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5" /> Stage Sightline Blocked
                </span>
              )}
            </div>
            <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
              Stage {hoveredTable.properties.dist_stage_m?.toFixed(1) ?? "—"}m · Speaker{" "}
              {hoveredTable.properties.dist_speaker_m?.toFixed(1) ?? "—"}m
            </span>
          </div>
        ) : (
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#0d2824]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#8e2638]" /> Bride Side
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[#0d2824]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#294c7a]" /> Groom Side
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[#0d2824]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#c27d18]" /> Mutual
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border-2 border-[#047857]" />{" "}
                Wheelchair / Checked-In
              </span>
              {lens === "CONSTRAINTS" && (
                <span className="inline-flex items-center gap-1.5 text-[#b91c1c]">
                  <span className="h-0.5 w-4 border-t-2 border-dashed border-[#b91c1c]" />{" "}
                  Do Not Sit With
                </span>
              )}
            </div>
            <span className="hidden md:inline text-[11px]">
              Real metric hall (m) · Hover any chair or click table
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
