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
import type { ChangeDiff, ShaadiEvent } from "@/lib/contracts";
import { buildTableSummaries } from "@/lib/seatingUtils";
import { ZONE_STYLES } from "@/lib/theme";
import { FloorplanOverlayLayer } from "./floorplan/FloorplanOverlayLayer";
import { FloorplanTableNode } from "./floorplan/FloorplanTableNode";
import {
  buildFeudArcs,
  buildMoveArcs,
  type FloorplanLens,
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
}

const LENS_OPTIONS: {
  id: FloorplanLens;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "THERMAL", label: "Comfort", icon: Flame },
  { id: "GROUPS", label: "Families", icon: Layers },
  { id: "ACCESSIBILITY", label: "Wheelchairs", icon: Accessibility },
  { id: "FEUDS_MOVES", label: "Moves & Feuds", icon: GitCompareArrows },
];

const SIDE_LEGEND = [
  { label: "VIP", color: "#c27d18" },
  { label: "Groom Side", color: "#294c7a" },
  { label: "Bride Side", color: "#8e2638" },
  { label: "Friends", color: "#1b5e50" },
  { label: "Colleagues", color: "#5e6862" },
];

// Tighter crop inside the 1200x800 venue to maximize table readability at 100% zoom
const FIT_MARGIN_X = 18;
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
  const tooltipInBottomLeft = Boolean(
    tooltipSummary && tooltipSummary.table.y > 470 && tooltipSummary.table.x < 560
  );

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
      {/* Clean Lens & Zoom Bar */}
      <div className="border-b border-[var(--border-subtle)] px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 bg-[#f8f5ee]">
        {showLensToolbar && onLensChange ? (
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-1.5 w-full sm:w-auto">
            {LENS_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = lens === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onLensChange(opt.id)}
                  className={`tactile-btn inline-flex items-center justify-center sm:justify-start gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-[12.5px] sm:text-[13px] font-semibold ${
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

      {/* Top-View Architectural Banquet SVG Canvas (Viewport-fitted so entire hall stays in view on laptops) */}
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
          className="block w-full h-auto aspect-[3/2] lg:h-[clamp(370px,calc(100dvh-210px),680px)] lg:aspect-auto"
        >
          <FloorplanVenueLayer event={event} lens={lens} />

          {event.tables.map((table) => {
            const isMatch = spotlightTableIds?.has(table.tableId) ?? false;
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
                onSelect={(tid) => {
                  if (didPanRef.current) {
                    didPanRef.current = false;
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
            <span>{solvingMessage ?? "Optimizing banquet seating..."}</span>
          </div>
        )}

        {/* Sleek Emerald Floating Hover Tooltip */}
        {tooltipSummary && (
          <div
            className={`pointer-events-none hidden sm:block absolute z-20 max-w-xs rounded-xl border border-[#1f4d45] bg-[#0d2824]/95 backdrop-blur px-3.5 py-2.5 shadow-[0_12px_28px_-6px_rgba(13,40,36,0.35)] text-xs text-[#f6f3ec] ${
              tooltipInBottomLeft ? "top-3 right-3" : "bottom-3 left-3"
            }`}
          >
            <div className="flex items-center justify-between gap-4 mb-1">
              <span className="text-[13px] font-bold text-[#f6f3ec]">
                {tooltipSummary.table.label} ({tooltipSummary.table.tableId})
              </span>
              <span className="font-mono tabular-nums text-xs font-bold text-[#e3b65b]">
                {tooltipSummary.seatsUsed}/{tooltipSummary.table.capacity}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 mb-2 text-[11px]">
              <span className="rounded bg-[#173e37] px-2 py-0.5 text-[#d6e4e0]">
                {ZONE_STYLES[tooltipSummary.table.zone]?.label ??
                  tooltipSummary.table.zone.replace(/_/g, " ")}{" "}
                · Warmth {tooltipSummary.table.warmthScore}
              </span>
              {tooltipSummary.table.wheelchairAccessible && (
                <span className="rounded bg-[#064e3b] px-2 py-0.5 text-[#a7f3d0]">
                  Wheelchair Accessible
                </span>
              )}
              {tooltipSummary.hasElderInDraught && (
                <span className="rounded bg-[#7f1d1d] px-2 py-0.5 text-[#fecaca] font-semibold">
                  {tooltipSummary.eldersCount} Elder in Draught
                </span>
              )}
            </div>
            {tooltipSummary.parties.length > 0 ? (
              <ul className="space-y-0.5 text-xs text-[#d6e4e0]">
                {tooltipSummary.parties.map((p) => (
                  <li key={p.partyId} className="truncate">
                    • {p.name} ({p.size}g
                    {p.wheelchairs > 0 ? ` +${p.wheelchairs}w` : ""}
                    {p.elders > 0 ? `, ${p.elders}e` : ""})
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[#8ca8a1]">No parties seated</p>
            )}
          </div>
        )}
      </div>

      {/* Concise Calm Legend Footer */}
      <div className="border-t border-[var(--border-subtle)] px-3 sm:px-4 py-2 bg-[#f8f5ee] flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-[var(--ink-secondary)]">
        {lens === "GROUPS" ? (
          SIDE_LEGEND.map((item) => (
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
          ))
        ) : lens === "FEUDS_MOVES" ? (
          <>
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
              <span className="h-2.5 w-2.5 rounded-full border-2 border-[#047857] bg-[#e6f8ef]" />
              Moved / +NEW
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
              <span className="h-2.5 w-2.5 rounded-full border-2 border-dashed border-[#c27d18]" />
              Vacated
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
              <span className="h-0.5 w-4 border-t-2 border-[#047857]" />
              Repair Move
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 border-t-2 border-dashed border-[#b91c1c]" />
              Feud Kept Apart
            </span>
          </>
        ) : lens === "ACCESSIBILITY" ? (
          <>
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
              <Accessibility className="h-3.5 w-3.5 text-[#047857]" />
              Wide-Aisle Accessible ({accessibleTableCount})
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
              <Lock className="h-3.5 w-3.5 text-[#c27d18]" />
              Pinned VIP Table
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#e3b65b] border border-[#0d2824]" />
              Unpinned VIP
            </span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#e3a83b]" />
              Heated Zone
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
              <Snowflake className="h-3.5 w-3.5 text-[#195978]" />
              Cold Entrance
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
              <span className="h-2.5 w-2.5 rounded-full border-2 border-[#047857]" />
              Open Seats
            </span>
            <span className="inline-flex items-center gap-1.5">
              Outer ring = filled seats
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
    </div>
  );
}
