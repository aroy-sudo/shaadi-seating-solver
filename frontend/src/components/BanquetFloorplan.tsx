"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Accessibility,
  Flame,
  GitCompareArrows,
  Layers,
  Lock,
  Maximize2,
  Snowflake,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { ChangeDiff, ShaadiEvent } from "@/lib/contracts";
import { buildTableSummaries, GROUP_STYLES } from "@/lib/theme";
import { FloorplanTableNode } from "./floorplan/FloorplanTableNode";
import { buildFeudArcs, type FloorplanLens } from "./floorplan/floorplanTypes";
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
  showLensToolbar?: boolean;
}

const LENS_OPTIONS: {
  id: FloorplanLens;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "THERMAL", label: "Thermal Zones", icon: Flame },
  { id: "GROUPS", label: "Family Groups", icon: Layers },
  { id: "ACCESSIBILITY", label: "Wheelchair & Pinned", icon: Accessibility },
  { id: "FEUDS_MOVES", label: "Feuds & Move Diff", icon: GitCompareArrows },
];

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
  showLensToolbar = true,
}: BanquetFloorplanProps) {
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoveredTableId, setHoveredTableId] = useState<string | null>(null);
  const [focusedTableId, setFocusedTableId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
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

  const activeFocusTableId = hoveredTableId ?? focusedTableId ?? selectedTableId;
  const feudArcs = useMemo(
    () =>
      buildFeudArcs(event, assignments, tablesById, lens, activeFocusTableId),
    [event, assignments, tablesById, lens, activeFocusTableId]
  );

  const clampPanForZoom = (
    nextPan: { x: number; y: number },
    targetZoom: number
  ) => {
    const vw = event.venue.width / targetZoom;
    const vh = event.venue.height / targetZoom;
    const maxX = Math.max(0, (event.venue.width - vw) / 2);
    const maxY = Math.max(0, (event.venue.height - vh) / 2);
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

  const vbWidth = event.venue.width / zoom;
  const vbHeight = event.venue.height / zoom;
  const clampedPan = clampPanForZoom(pan, zoom);
  const vbX = (event.venue.width - vbWidth) / 2 + clampedPan.x;
  const vbY = (event.venue.height - vbHeight) / 2 + clampedPan.y;

  const tooltipTableId = hoveredTableId ?? focusedTableId;
  const tooltipSummary = tooltipTableId ? summaries.get(tooltipTableId) : null;
  const tooltipInBottomLeft = Boolean(
    tooltipSummary && tooltipSummary.table.y > 470 && tooltipSummary.table.x < 560
  );

  const hasSpotlight = Boolean(spotlightTableIds && spotlightTableIds.size > 0);

  return (
    <div
      role="region"
      aria-label="Banquet Hall 2D Seating Floorplan"
      className="rounded-2xl border border-[var(--border-subtle)] bg-white overflow-hidden flex flex-col"
    >
      {/* Toolbar */}
      <div className="border-b border-[var(--border-subtle)] px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 bg-stone-50/70">
        {showLensToolbar && onLensChange ? (
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full">
            {LENS_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = lens === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onLensChange(opt.id)}
                  className={`tactile-btn inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                    active
                      ? "bg-amber-600 text-white shadow-sm"
                      : "bg-white text-stone-700 border border-stone-200 hover:bg-stone-100"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="text-xs font-semibold text-stone-700 flex items-center gap-1.5">
            <GitCompareArrows className="h-4 w-4 text-amber-600" />
            <span>Live Move-Diff Hall Overlay</span>
          </div>
        )}

        {/* Zoom Controls */}
        <div className="flex items-center gap-1 ml-auto">
          <button
            type="button"
            onClick={() => applyZoom(-0.25)}
            className="tactile-btn rounded-lg border border-stone-200 bg-white p-1.5 text-stone-600 hover:bg-stone-100"
            aria-label="Zoom out floorplan"
            title="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono tabular-nums text-[11px] text-stone-600 w-10 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => applyZoom(0.25)}
            className="tactile-btn rounded-lg border border-stone-200 bg-white p-1.5 text-stone-600 hover:bg-stone-100"
            aria-label="Zoom in floorplan"
            title="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="tactile-btn rounded-lg border border-stone-200 bg-white p-1.5 text-stone-600 hover:bg-stone-100"
            aria-label="Reset zoom to fit hall"
            title="Fit entire hall"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive SVG Canvas */}
      <div
        className={`relative w-full bg-[#fcfaf6] select-none ${
          zoom > 1 ? "cursor-grab active:cursor-grabbing touch-none" : ""
        }`}
        onPointerDown={(e) => {
          didPanRef.current = false;
          if (zoom <= 1) return;
          setIsDragging(true);
          dragStartRef.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!isDragging || !dragStartRef.current || !svgRef.current) return;
          const rawDx = e.clientX - dragStartRef.current.x;
          const rawDy = e.clientY - dragStartRef.current.y;
          if (Math.hypot(rawDx, rawDy) > 4) {
            didPanRef.current = true;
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
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onPointerCancel={() => {
          setIsDragging(false);
          dragStartRef.current = null;
        }}
      >
        <svg
          ref={svgRef}
          viewBox={`${vbX} ${vbY} ${vbWidth} ${vbHeight}`}
          className="w-full h-auto aspect-[3/2] block"
        >
          <FloorplanVenueLayer
            event={event}
            lens={lens}
            feudArcs={feudArcs}
            changeDiff={changeDiff}
            highlightedMovePartyId={highlightedMovePartyId}
            focusTableId={activeFocusTableId}
            tablesById={tablesById}
          />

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
                isMovedTo={moveToIds.has(table.tableId)}
                isMovedFrom={moveFromIds.has(table.tableId)}
                hasNewParty={addedTableIds.has(table.tableId)}
                isDimmed={hasSpotlight && !isMatch}
                isSpotlighted={hasSpotlight && isMatch}
                onSelect={(tid) => {
                  if (didPanRef.current) return;
                  onSelectTable(tid);
                }}
                onHoverChange={setHoveredTableId}
                onFocusChange={setFocusedTableId}
              />
            );
          })}
        </svg>

        {/* Dynamic Corner-Avoiding Tooltip */}
        {tooltipSummary && (
          <div
            className={`pointer-events-none hidden sm:block absolute z-20 max-w-xs rounded-xl border border-stone-200 bg-white/95 backdrop-blur px-3 py-2 shadow-lg text-xs ${
              tooltipInBottomLeft ? "top-3 right-3" : "bottom-3 left-3"
            }`}
          >
            <div className="flex items-center justify-between gap-3 mb-1">
              <span className="font-bold text-stone-900">
                {tooltipSummary.table.label} ({tooltipSummary.table.tableId})
              </span>
              <span className="font-mono tabular-nums text-[11px] font-semibold text-stone-700">
                {tooltipSummary.seatsUsed}/{tooltipSummary.table.capacity} Seat Cost
              </span>
            </div>
            <div className="flex flex-wrap gap-1 mb-1.5 text-[10px]">
              <span className="rounded bg-stone-100 px-1.5 py-0.5 text-stone-700">
                {tooltipSummary.table.zone.replace(/_/g, " ")} · Warmth{" "}
                {tooltipSummary.table.warmthScore}
              </span>
              {tooltipSummary.table.wheelchairAccessible && (
                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">
                  Wheelchair Accessible
                </span>
              )}
            </div>
            {tooltipSummary.parties.length > 0 ? (
              <ul className="space-y-0.5 text-[11px] text-stone-600">
                {tooltipSummary.parties.map((p) => (
                  <li key={p.partyId} className="truncate">
                    • {p.name} ({p.size}g
                    {p.wheelchairs > 0 ? ` +${p.wheelchairs}w` : ""})
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[11px] text-stone-400">No parties seated yet</p>
            )}
          </div>
        )}
      </div>

      {/* Lens-Aware Legend Footer */}
      <div className="border-t border-[var(--border-subtle)] px-3 sm:px-4 py-2 bg-stone-50/70 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-stone-600">
        {lens === "GROUPS" ? (
          Object.entries(GROUP_STYLES).map(([key, style]) => (
            <span key={key} className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: style.color }}
              />
              {style.short}
            </span>
          ))
        ) : lens === "FEUDS_MOVES" ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border-2 border-emerald-700 bg-emerald-50" />
              Moved To / Newly Seated
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border-2 border-dashed border-amber-600" />
              Moved From
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 border-t-2 border-emerald-700" />
              Relocation Arrow
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 border-t-2 border-dashed border-rose-600" />
              Feud Separated
            </span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              Warm Heater Zone
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Snowflake className="h-3 w-3 text-sky-600" />
              Cold Entrance Draught
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Accessibility className="h-3.5 w-3.5 text-emerald-700" />
              Wide-Aisle Accessible (+1 Buffer)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-amber-600" />
              Pinned VIP
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 border-t-2 border-dashed border-rose-600" />
              Feud Separated
            </span>
          </>
        )}
      </div>
    </div>
  );
}
