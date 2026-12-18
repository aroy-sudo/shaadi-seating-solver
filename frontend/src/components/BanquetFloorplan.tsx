"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Accessibility,
  AlertCircle,
  Flame,
  GitCompareArrows,
  Layers,
  Loader2,
  Lock,
  Maximize2,
  Snowflake,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { ChangeDiff, Party, ShaadiEvent } from "@/lib/contracts";
import {
  buildTableSummaries,
  formatPartyCounts,
  partySeatCost,
  type PinValidationResult,
} from "@/lib/seatingUtils";
import { ZONE_STYLES } from "@/lib/theme";
import { FloorplanOverlayLayer } from "./floorplan/FloorplanOverlayLayer";
import { FloorplanTableNode } from "./floorplan/FloorplanTableNode";
import {
  buildCompanionArcs,
  buildFeudArcs,
  buildMappingPreviewArrow,
  buildMoveArcs,
  type FloorplanLens,
  type MappingRole,
} from "./floorplan/floorplanTypes";
import { FloorplanVenueLayer } from "./floorplan/FloorplanVenueLayer";

export type { FloorplanLens };

interface BanquetFloorplanProps {
  event: ShaadiEvent;
  assignments: Record<string, string>;
  lens: FloorplanLens;
  onLensChange?: (lens: FloorplanLens) => void;
  selectedTableId: string | null;
  onSelectTable: (tableId: string) => void;
  changeDiff?: ChangeDiff | null;
  highlightedMovePartyId?: string | null;
  addedPartyIds?: string[];
  spotlightTableIds?: Set<string> | null;
  changedTableIds?: Set<string> | null;
  showLensToolbar?: boolean;
  isSolving?: boolean;
  solvingMessage?: string | null;
  mappingParty?: {
    party: Party;
    sourceTableId: string;
  } | null;
  mappingValidationByTableId?: Map<string, PinValidationResult> | null;
  onSelectMappingTarget?: (targetTableId: string) => void;
  onCancelMapping?: () => void;
}

const LENS_OPTIONS: {
  id: FloorplanLens;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: "THERMAL",
    label: "Heat & Cold",
    description: "Warm tables sit near heaters (top); cold tables sit by doors (bottom).",
    icon: Flame,
  },
  {
    id: "GROUPS",
    label: "Family Sides",
    description: "Colors show which wedding side sits at each table.",
    icon: Layers,
  },
  {
    id: "ACCESSIBILITY",
    label: "Wheelchairs & VIP",
    description: "Green circles have wide aisles for wheelchairs; lock badges are fixed VIPs.",
    icon: Accessibility,
  },
  {
    id: "FEUDS_MOVES",
    label: "Moves & Rivalries",
    description: "Red dashed arcs show feuds kept apart; green arrows show recent moves.",
    icon: GitCompareArrows,
  },
];

const SIDE_LEGEND = [
  { label: "VIP", color: "#c27d18" },
  { label: "Groom Side", color: "#294c7a" },
  { label: "Bride Side", color: "#8e2638" },
  { label: "Friends", color: "#1b5e50" },
  { label: "Colleagues", color: "#5e6862" },
];

// Tighter crop inside the 1200x800 venue to maximize table readability while keeping Row 1–Row 5 labels
const FIT_MARGIN_X = 6;
const FIT_MARGIN_Y = 10;

export function BanquetFloorplan({
  event,
  assignments,
  lens,
  onLensChange,
  selectedTableId,
  onSelectTable,
  changeDiff,
  highlightedMovePartyId,
  addedPartyIds = [],
  spotlightTableIds = null,
  changedTableIds = null,
  showLensToolbar = true,
  isSolving = false,
  solvingMessage = null,
  mappingParty = null,
  mappingValidationByTableId = null,
  onSelectMappingTarget,
  onCancelMapping,
}: BanquetFloorplanProps) {
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoveredTableId, setHoveredTableId] = useState<string | null>(null);
  const [focusedTableId, setFocusedTableId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const didPanRef = useRef(false);

  const tablesById = useMemo(
    () => new Map(event.tables.map((t) => [t.tableId, t])),
    [event.tables]
  );

  const summaries = useMemo(
    () => buildTableSummaries(event.tables, event.parties, assignments),
    [event.tables, event.parties, assignments]
  );

  const moveFromIds = useMemo(
    () => new Set(changeDiff?.moves.map((m) => m.fromTableId) ?? []),
    [changeDiff]
  );
  const moveToIds = useMemo(
    () => new Set(changeDiff?.moves.map((m) => m.toTableId) ?? []),
    [changeDiff]
  );
  const addedTableIds = useMemo(() => {
    const ids = new Set<string>();
    for (const pid of addedPartyIds) {
      const tid = assignments[pid];
      if (tid) ids.add(tid);
    }
    return ids;
  }, [addedPartyIds, assignments]);

  const spotlightFeudPartyIds = useMemo(() => {
    const ids = new Set<string>(addedPartyIds);
    const firstFeud = event.parties.find((p) => p.mustAvoid.length > 0);
    if (firstFeud) {
      ids.add(firstFeud.partyId);
      firstFeud.mustAvoid.forEach((enemyId) => ids.add(enemyId));
    }
    return ids;
  }, [event.parties, addedPartyIds]);

  const activeFocusTableId = hoveredTableId ?? focusedTableId ?? selectedTableId;
  const feudArcs = useMemo(
    () =>
      buildFeudArcs(
        event,
        assignments,
        tablesById,
        lens,
        activeFocusTableId,
        spotlightFeudPartyIds
      ),
    [
      event,
      assignments,
      tablesById,
      lens,
      activeFocusTableId,
      spotlightFeudPartyIds,
    ]
  );

  const moveArcs = useMemo(
    () => buildMoveArcs(changeDiff, tablesById),
    [changeDiff, tablesById]
  );

  const companionArcs = useMemo(() => {
    if (mappingParty || lens !== "GROUPS") return [];
    return buildCompanionArcs(event.tables, summaries, activeFocusTableId, 4);
  }, [mappingParty, lens, event.tables, summaries, activeFocusTableId]);

  const validMappingTargetCount = useMemo(() => {
    if (!mappingParty || !mappingValidationByTableId) return 0;
    let count = 0;
    for (const [tid, res] of mappingValidationByTableId.entries()) {
      if (tid !== mappingParty.sourceTableId && res.valid) count++;
    }
    return count;
  }, [mappingParty, mappingValidationByTableId]);

  const mappingCandidateId = hoveredTableId ?? focusedTableId;
  const mappingPreview = useMemo(() => {
    if (!mappingParty || !mappingCandidateId || !mappingValidationByTableId) {
      return null;
    }
    const check = mappingValidationByTableId.get(mappingCandidateId);
    if (!check?.valid) return null;
    const arrow = buildMappingPreviewArrow(
      tablesById.get(mappingParty.sourceTableId),
      tablesById.get(mappingCandidateId)
    );
    if (!arrow) return null;
    return {
      fromTableId: mappingParty.sourceTableId,
      toTableId: mappingCandidateId,
      arrow,
    };
  }, [mappingParty, mappingCandidateId, mappingValidationByTableId, tablesById]);

  const accessibleTableCount = useMemo(
    () => event.tables.filter((t) => t.wheelchairAccessible).length,
    [event.tables]
  );

  const fitWidth = Math.max(400, event.venue.width - FIT_MARGIN_X * 2);
  const fitHeight = Math.max(300, event.venue.height - FIT_MARGIN_Y * 2);

  const clampPanForZoom = (
    nextPan: { x: number; y: number },
    targetZoom: number
  ) => {
    const vw = fitWidth / targetZoom;
    const vh = fitHeight / targetZoom;
    const maxX = Math.max(0, (fitWidth - vw) / 2);
    const maxY = Math.max(0, (fitHeight - vh) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nextPan.x)),
      y: Math.max(-maxY, Math.min(maxY, nextPan.y)),
    };
  };

  const applyZoom = (delta: number) => {
    setZoom((prevZoom) => {
      const nextZoom = Math.max(
        1,
        Math.min(2.25, Number((prevZoom + delta).toFixed(2)))
      );
      setPan((prevPan) => clampPanForZoom(prevPan, nextZoom));
      return nextZoom;
    });
  };

  const vbWidth = fitWidth / zoom;
  const vbHeight = fitHeight / zoom;
  const clampedPan = clampPanForZoom(pan, zoom);
  const vbX = FIT_MARGIN_X + (fitWidth - vbWidth) / 2 + clampedPan.x;
  const vbY = FIT_MARGIN_Y + (fitHeight - vbHeight) / 2 + clampedPan.y;

  const tooltipTableId = hoveredTableId ?? focusedTableId;
  const tooltipSummary = tooltipTableId ? summaries.get(tooltipTableId) : null;
  const activeLensInfo =
    LENS_OPTIONS.find((opt) => opt.id === lens) ?? LENS_OPTIONS[0];

  const hasSpotlight = Boolean(spotlightTableIds && spotlightTableIds.size > 0);
  const eldersInDraughtTables = useMemo(
    () =>
      Array.from(summaries.values()).filter((s) => s.hasElderInDraught).length,
    [summaries]
  );

  return (
    <div
      role="region"
      aria-label="Banquet Hall 2D Seating Floorplan"
      className="rounded-xl border border-[var(--border-subtle)] bg-white overflow-hidden flex flex-col"
    >
      {/* Clean Lens / Active Mapping & Zoom Bar (constant height, zero layout shift) */}
      <div
        className={`border-b px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 ${
          mappingParty
            ? "border-[#047857]/25 bg-[#ecfdf5]"
            : "border-[var(--border-subtle)] bg-[#f8f5ee]"
        }`}
      >
        {mappingParty ? (
          <div className="flex-1 min-w-0 flex flex-wrap items-center justify-between gap-2 text-xs text-[#065f46]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="h-2 w-2 rounded-full bg-[#047857] shrink-0" />
              <span className="truncate">
                Mapping <strong className="font-bold">{mappingParty.party.name}</strong> (
                {partySeatCost(mappingParty.party)} seats) from{" "}
                <strong className="font-mono">{mappingParty.sourceTableId}</strong> — click a green table (
                <strong className="tabular-nums">{validMappingTargetCount}</strong> compatible)
              </span>
            </div>
            {onCancelMapping && (
              <button
                type="button"
                onClick={onCancelMapping}
                className="tactile-btn rounded-md border border-[#047857]/30 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#065f46] hover:bg-[#d1fae5] shrink-0"
              >
                Cancel (Esc)
              </button>
            )}
          </div>
        ) : showLensToolbar && onLensChange ? (
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-1.5 w-full sm:w-auto">
            <span className="hidden md:inline text-xs font-semibold text-[var(--ink-secondary)] mr-0.5">
              Show:
            </span>
            {LENS_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = lens === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.description}
                  aria-pressed={active}
                  onClick={() => onLensChange(opt.id)}
                  className={`tactile-btn inline-flex items-center justify-center sm:justify-start gap-1.5 rounded-lg px-2.5 sm:px-3 py-1 text-[12.5px] font-semibold ${
                    active
                      ? "bg-[#0d2824] text-[#f6f3ec]"
                      : "bg-white text-[var(--ink-secondary)] border border-[var(--border-subtle)] hover:bg-[#ece6da] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      active ? "text-[#e3b65b]" : ""
                    }`}
                  />
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="text-[13px] font-semibold text-[#0d2824] flex items-center gap-1.5">
            <GitCompareArrows className="h-4 w-4 text-[#047857]" />
            <span>Live Move-Diff Hall Overlay</span>
          </div>
        )}

        {/* Zoom Controls */}
        <div className="flex items-center gap-1 ml-auto">
          {zoom > 1 && (
            <span className="hidden sm:inline-flex items-center rounded-md bg-[#fef5e2] border border-[#efd29a] px-2 py-0.5 text-[11px] font-medium text-[#8a5105] mr-1">
              Drag canvas to pan · Click table
            </span>
          )}
          <button
            type="button"
            disabled={zoom <= 1}
            onClick={() => applyZoom(-0.25)}
            className="tactile-btn rounded-lg border border-[var(--border-subtle)] bg-white p-1.5 text-[var(--ink-secondary)] hover:bg-[#ece6da] hover:text-[var(--ink-primary)] disabled:opacity-40 disabled:cursor-not-allowed"
            aria-label="Zoom out floorplan"
            title="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="font-mono tabular-nums text-xs font-semibold text-[var(--ink-primary)] w-11 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            disabled={zoom >= 2.25}
            onClick={() => applyZoom(0.25)}
            className="tactile-btn rounded-lg border border-[var(--border-subtle)] bg-white p-1.5 text-[var(--ink-secondary)] hover:bg-[#ece6da] hover:text-[var(--ink-primary)] disabled:opacity-40 disabled:cursor-not-allowed"
            aria-label="Zoom in floorplan"
            title="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={zoom === 1 && pan.x === 0 && pan.y === 0}
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="tactile-btn rounded-lg border border-[var(--border-subtle)] bg-white p-1.5 text-[var(--ink-secondary)] hover:bg-[#ece6da] hover:text-[var(--ink-primary)] disabled:opacity-40 disabled:cursor-not-allowed"
            aria-label="Reset zoom to fit hall"
            title="Fit entire hall"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Top-View Architectural Banquet SVG Canvas (Viewport-fitted so entire hall + bottom status fit inside laptop fold) */}
      <div
        className={`relative w-full bg-[#fffdf9] select-none flex items-center justify-center ${
          zoom > 1 ? (isDragging ? "cursor-grabbing touch-none" : "cursor-grab touch-none") : ""
        }`}
        onPointerDown={(e) => {
          didPanRef.current = false;
          if (zoom <= 1) return;
          // Wait until pointer actually drags >4px before capturing so simple clicks/taps still reach child tables
          dragStartRef.current = { x: e.clientX, y: e.clientY };
          pointerIdRef.current = e.pointerId;
        }}
        onPointerMove={(e) => {
          if (!dragStartRef.current || !svgRef.current) return;
          const rawDx = e.clientX - dragStartRef.current.x;
          const rawDy = e.clientY - dragStartRef.current.y;
          if (!didPanRef.current) {
            if (Math.hypot(rawDx, rawDy) <= 4) return;
            didPanRef.current = true;
            setIsDragging(true);
            if (
              pointerIdRef.current !== null &&
              !e.currentTarget.hasPointerCapture(pointerIdRef.current)
            ) {
              try {
                e.currentTarget.setPointerCapture(pointerIdRef.current);
              } catch {
                // Ignore if pointer already released
              }
            }
          }
          const rect = svgRef.current.getBoundingClientRect();
          const scaleX = rect.width > 0 ? vbWidth / rect.width : 1 / zoom;
          const scaleY = rect.height > 0 ? vbHeight / rect.height : 1 / zoom;
          setPan((prev) =>
            clampPanForZoom(
              { x: prev.x - rawDx * scaleX, y: prev.y - rawDy * scaleY },
              zoom
            )
          );
          dragStartRef.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          setIsDragging(false);
          dragStartRef.current = null;
          pointerIdRef.current = null;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onPointerCancel={() => {
          setIsDragging(false);
          dragStartRef.current = null;
          pointerIdRef.current = null;
        }}
      >
        <svg
          ref={svgRef}
          viewBox={`${vbX} ${vbY} ${vbWidth} ${vbHeight}`}
          preserveAspectRatio="xMidYMid meet"
          className="block w-full h-auto aspect-[3/2] lg:h-[clamp(350px,calc(100dvh-238px),660px)] lg:aspect-auto"
        >
          <FloorplanVenueLayer event={event} lens={lens} />

          {event.tables.map((table) => {
            const isMatch = spotlightTableIds?.has(table.tableId) ?? false;
            let mappingRole: MappingRole | null = null;
            if (mappingParty) {
              if (table.tableId === mappingParty.sourceTableId) {
                mappingRole = "SOURCE";
              } else {
                const check = mappingValidationByTableId?.get(table.tableId);
                mappingRole = check?.valid ? "VALID_TARGET" : "INVALID_TARGET";
              }
            }
            return (
              <FloorplanTableNode
                key={table.tableId}
                table={table}
                summary={summaries.get(table.tableId)}
                lens={lens}
                isSelected={selectedTableId === table.tableId}
                isHovered={hoveredTableId === table.tableId}
                isFocused={focusedTableId === table.tableId}
                repair={{
                  isMovedTo: moveToIds.has(table.tableId),
                  isMovedFrom: moveFromIds.has(table.tableId),
                  hasNewParty: addedTableIds.has(table.tableId),
                }}
                isDimmed={hasSpotlight && !isMatch}
                isSpotlighted={hasSpotlight && isMatch}
                isStrategyChanged={changedTableIds?.has(table.tableId) ?? false}
                mappingRole={mappingRole}
                onSelect={(tid) => {
                  if (didPanRef.current) {
                    didPanRef.current = false;
                    return;
                  }
                  if (mappingParty && onSelectMappingTarget) {
                    onSelectMappingTarget(tid);
                    return;
                  }
                  onSelectTable(tid);
                }}
                onHoverChange={setHoveredTableId}
                onFocusChange={setFocusedTableId}
              />
            );
          })}

          <FloorplanOverlayLayer
            lens={lens}
            feudArcs={feudArcs}
            moveArcs={moveArcs}
            companionArcs={companionArcs}
            mappingPreview={mappingPreview}
            highlightedMovePartyId={highlightedMovePartyId}
            focusTableId={activeFocusTableId}
            addedTableIds={addedTableIds}
            tablesById={tablesById}
          />
        </svg>

        {/* Live Solver Overlay Pill while Calculating */}
        {isSolving && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-2 rounded-full bg-[#0d2824]/95 px-4 py-1.5 text-xs font-semibold text-[#f6f3ec] shadow-[0_12px_28px_-6px_rgba(13,40,36,0.4)] ring-1 ring-[#e3b65b]/40">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#e3b65b]" />
            <span>{solvingMessage ?? "Updating seating plan..."}</span>
          </div>
        )}
      </div>

      {/* Non-Blocking Bottom Bar: Live Table Hover Summary OR Plain-English Legend */}
      <div className="border-t border-[var(--border-subtle)] px-3 sm:px-4 py-2 bg-[#f8f5ee] min-h-[38px] flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11.5px] text-[var(--ink-secondary)]">
        {mappingParty && tooltipSummary && tooltipTableId ? (
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            {tooltipTableId === mappingParty.sourceTableId ? (
              <span className="font-semibold text-[#8a5105]">
                {tooltipTableId} is {mappingParty.party.name}&apos;s current table — click any green table on the hall to reassign.
              </span>
            ) : mappingValidationByTableId?.get(tooltipTableId)?.valid ? (
              <span className="font-semibold text-[#047857]">
                Click {tooltipSummary.table.tableId} ({tooltipSummary.table.capacity - tooltipSummary.seatsUsed} open chairs) to move & pin {mappingParty.party.name} here →
              </span>
            ) : (
              <span className="font-semibold text-[#b91c1c]">
                Cannot move to {tooltipSummary.table.tableId}:{" "}
                {mappingValidationByTableId?.get(tooltipTableId)?.reason ?? "Constraint conflict"}
              </span>
            )}
          </div>
        ) : tooltipSummary ? (
          <div className="w-full flex flex-wrap items-center justify-between gap-2 text-[var(--ink-primary)]">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="font-bold text-[#0d2824]">
                {tooltipSummary.table.label} ({tooltipSummary.table.tableId})
              </span>
              <span className="rounded bg-[#ece6da] px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                {tooltipSummary.seatsUsed}/{tooltipSummary.table.capacity} chairs
              </span>
              <span className="text-[var(--ink-secondary)]">
                {ZONE_STYLES[tooltipSummary.table.zone]?.label ??
                  tooltipSummary.table.zone.replace(/_/g, " ")}
              </span>
              {tooltipSummary.parties.length > 0 ? (
                <span className="truncate text-[var(--ink-primary)]">
                  ·{" "}
                  {tooltipSummary.parties
                    .map((p) => `${p.name} (${formatPartyCounts(p)})`)
                    .join(" • ")}
                </span>
              ) : (
                <span className="text-[var(--ink-secondary)]">· Empty table</span>
              )}
            </div>
            <span className="hidden md:inline text-[11px] font-semibold text-[#8a5105] shrink-0">
              {lens === "GROUPS" && companionArcs.length > 0
                ? `${companionArcs.length} nearby same-side links shown`
                : "Click table to inspect or map →"}
            </span>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {lens === "GROUPS" ? (
                <>
                  {SIDE_LEGEND.map((item) => (
                    <span
                      key={item.label}
                      className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.label}
                    </span>
                  ))}
                  <span className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)]">
                    <span className="h-0.5 w-4 border-t-2 border-dashed border-[#5d5246]" />
                    Dotted links: nearby same-side tables
                  </span>
                </>
              ) : lens === "FEUDS_MOVES" ? (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
                    <span className="h-2.5 w-2.5 rounded-full border-2 border-[#047857] bg-[#e6f8ef]" />
                    Moved / Added Here
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
                    <span className="h-2.5 w-2.5 rounded-full border-2 border-dashed border-[#c27d18]" />
                    Moved From
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
                    <span className="h-0.5 w-4 border-t-2 border-[#047857]" />
                    Move Path
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-4 border-t-2 border-dashed border-[#b91c1c]" />
                    Rivals Kept Apart
                  </span>
                </>
              ) : lens === "ACCESSIBILITY" ? (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
                    <Accessibility className="h-3.5 w-3.5 text-[#047857]" />
                    Wheelchair Wide-Aisle ({accessibleTableCount})
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
                    <Lock className="h-3.5 w-3.5 text-[#c27d18]" />
                    Fixed VIP Table
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#e3b65b] border border-[#0d2824]" />
                    Unfixed VIP
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#e3a83b]" />
                    Heated Area
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
                    <Snowflake className="h-3.5 w-3.5 text-[#195978]" />
                    Cold Door Area
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
                    <span className="h-2.5 w-2.5 rounded-full border-2 border-[#047857]" />
                    Has Open Seats
                  </span>
                  {eldersInDraughtTables > 0 && (
                    <span className="inline-flex items-center gap-1 text-[#b91c1c] font-semibold">
                      <AlertCircle className="h-3.5 w-3.5" />
                      {eldersInDraughtTables} Cold Elder Table
                      {eldersInDraughtTables > 1 ? "s" : ""}
                    </span>
                  )}
                </>
              )}
            </div>
            <span className="hidden xl:inline text-[11px] text-[var(--ink-secondary)]">
              {activeLensInfo.description}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
