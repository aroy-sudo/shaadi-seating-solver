"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Accessibility,
  Flame,
  GitCompareArrows,
  Layers,
  Maximize2,
  Snowflake,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { ChangeDiff, ShaadiEvent, Table } from "@/lib/contracts";
import { buildTableSummaries, getGroupStyle } from "@/lib/theme";

export type FloorplanLens =
  | "THERMAL"
  | "GROUPS"
  | "ACCESSIBILITY"
  | "FEUDS_MOVES";

interface BanquetFloorplanProps {
  event: ShaadiEvent;
  assignments: Record<string, string>;
  lens: FloorplanLens;
  onLensChange?: (lens: FloorplanLens) => void;
  selectedTableId: string | null;
  onSelectTable: (tableId: string) => void;
  changeDiff?: ChangeDiff | null;
  highlightedMovePartyId?: string | null;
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

function getWarmthStroke(table: Table): string {
  if (table.zone === "WARM_HEATER") return "#d97706";
  if (table.zone === "DRAUGHT" || table.nearDraught) return "#0284c7";
  return "#78716c";
}

function getWarmthFill(table: Table): string {
  if (table.zone === "WARM_HEATER") return "#fffbeb";
  if (table.zone === "DRAUGHT" || table.nearDraught) return "#f0f9ff";
  return "#ffffff";
}

export function BanquetFloorplan({
  event,
  assignments,
  lens,
  onLensChange,
  selectedTableId,
  onSelectTable,
  changeDiff,
  highlightedMovePartyId,
  showLensToolbar = true,
}: BanquetFloorplanProps) {
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoveredTableId, setHoveredTableId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(
    null
  );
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

  // Deduplicated separated feud arcs between tables
  const feudArcs = useMemo(() => {
    const seen = new Set<string>();
    const arcs: {
      key: string;
      from: Table;
      to: Table;
      partyAName: string;
      partyBName: string;
    }[] = [];
    const partiesById = new Map(event.parties.map((p) => [p.partyId, p]));

    for (const party of event.parties) {
      const tidA = assignments[party.partyId];
      const tableA = tidA ? tablesById.get(tidA) : undefined;
      if (!tableA) continue;

      for (const enemyId of party.mustAvoid) {
        const key = [party.partyId, enemyId].sort().join("|");
        if (seen.has(key)) continue;
        seen.add(key);

        const enemy = partiesById.get(enemyId);
        const tidB = assignments[enemyId];
        const tableB = tidB ? tablesById.get(tidB) : undefined;
        if (!enemy || !tableB || tableA.tableId === tableB.tableId) continue;

        const focusTableId = hoveredTableId ?? selectedTableId;
        const shouldShow =
          lens === "FEUDS_MOVES" ||
          focusTableId === tableA.tableId ||
          focusTableId === tableB.tableId;
        if (!shouldShow) continue;

        arcs.push({
          key,
          from: tableA,
          to: tableB,
          partyAName: party.name,
          partyBName: enemy.name,
        });
      }
    }
    return arcs;
  }, [
    event.parties,
    assignments,
    tablesById,
    lens,
    hoveredTableId,
    selectedTableId,
  ]);

  const vbWidth = event.venue.width / zoom;
  const vbHeight = event.venue.height / zoom;
  const maxPanX = Math.max(0, (event.venue.width - vbWidth) / 2);
  const maxPanY = Math.max(0, (event.venue.height - vbHeight) / 2);
  const clampedPanX = Math.max(-maxPanX, Math.min(maxPanX, pan.x));
  const clampedPanY = Math.max(-maxPanY, Math.min(maxPanY, pan.y));
  const vbX = (event.venue.width - vbWidth) / 2 + clampedPanX;
  const vbY = (event.venue.height - vbHeight) / 2 + clampedPanY;

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const hoveredSummary = hoveredTableId ? summaries.get(hoveredTableId) : null;

  return (
    <div className="rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden flex flex-col">
      {/* Toolbar */}
      <div className="border-b border-stone-200/80 px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-stone-50/70">
        {showLensToolbar && onLensChange ? (
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full">
            {LENS_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = lens === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onLensChange(opt.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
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
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
            className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-600 hover:bg-stone-100"
            title="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono text-[11px] text-stone-600 w-10 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.25, Number((z + 0.25).toFixed(2))))}
            className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-600 hover:bg-stone-100"
            title="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetView}
            className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-600 hover:bg-stone-100"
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
          setDragStart({ x: e.clientX, y: e.clientY });
        }}
        onPointerMove={(e) => {
          if (!isDragging || !dragStart) return;
          const rawDx = e.clientX - dragStart.x;
          const rawDy = e.clientY - dragStart.y;
          if (Math.hypot(rawDx, rawDy) > 4) {
            didPanRef.current = true;
          }
          const dx = -rawDx / zoom;
          const dy = -rawDy / zoom;
          setPan((prev) => ({
            x: Math.max(-maxPanX, Math.min(maxPanX, prev.x + dx)),
            y: Math.max(-maxPanY, Math.min(maxPanY, prev.y + dy)),
          }));
          setDragStart({ x: e.clientX, y: e.clientY });
        }}
        onPointerUp={() => {
          setIsDragging(false);
          setDragStart(null);
        }}
        onPointerCancel={() => {
          setIsDragging(false);
          setDragStart(null);
        }}
        onPointerLeave={() => {
          setIsDragging(false);
          setDragStart(null);
        }}
      >
        <svg
          viewBox={`${vbX} ${vbY} ${vbWidth} ${vbHeight}`}
          className="w-full h-auto aspect-[3/2] block"
          role="img"
          aria-label="Banquet Hall 2D Seating Floorplan"
        >
          <defs>
            <radialGradient id="heaterGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.30" />
              <stop offset="65%" stopColor="#fbbf24" stopOpacity="0.11" />
              <stop offset="100%" stopColor="#fef3c7" stopOpacity="0" />
            </radialGradient>
            <pattern
              id="hallGrid"
              width="40"
              height="40"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="#e7e0d6"
                strokeWidth="0.6"
              />
            </pattern>
            <marker
              id="move-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#047857" />
            </marker>
            <marker
              id="move-arrow-active"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#d97706" />
            </marker>
          </defs>

          {/* Floorplan Grid */}
          <rect
            x="0"
            y="0"
            width={event.venue.width}
            height={event.venue.height}
            fill="url(#hallGrid)"
          />
          <rect
            x="16"
            y="16"
            width={event.venue.width - 32}
            height={event.venue.height - 32}
            rx="20"
            fill="none"
            stroke="#d6cfc4"
            strokeWidth="2"
          />

          {/* Patio Heaters */}
          {event.venue.heaters.map((h) => (
            <g
              key={h.heaterId}
              opacity={lens === "THERMAL" ? 1 : 0.35}
              className="pointer-events-none"
            >
              <circle
                cx={h.x}
                cy={h.y}
                r={h.radius}
                fill="url(#heaterGlow)"
              />
              <circle
                cx={h.x}
                cy={h.y}
                r={h.radius}
                fill="none"
                stroke="#f59e0b"
                strokeWidth="1"
                strokeDasharray="4 4"
                opacity="0.45"
              />
              <circle cx={h.x} cy={h.y} r="9" fill="#d97706" opacity="0.85" />
              <text
                x={h.x}
                y={h.y + 3.5}
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fill="#ffffff"
              >
                {h.heaterId}
              </text>
            </g>
          ))}

          {/* Cold Entrance Draught Zones */}
          {event.venue.draughtZones.map((dz) => (
            <g
              key={dz.zoneId}
              opacity={lens === "THERMAL" ? 0.95 : 0.45}
              className="pointer-events-none"
            >
              <rect
                x={dz.x}
                y={dz.y}
                width={dz.width}
                height={dz.height}
                rx="14"
                fill="#e0f2fe"
                fillOpacity="0.45"
                stroke="#0284c7"
                strokeWidth="1.5"
                strokeDasharray="6 4"
              />
              <text
                x={dz.x + dz.width / 2}
                y={dz.y + dz.height - 14}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill="#0369a1"
              >
                ❄ {dz.label}
              </text>
            </g>
          ))}

          {/* Mandap & Stage */}
          <g className="pointer-events-none">
            <rect
              x={event.venue.stage.x}
              y={event.venue.stage.y}
              width={event.venue.stage.width}
              height={event.venue.stage.height}
              rx="16"
              fill="#fff7ed"
              stroke="#d97706"
              strokeWidth="2.5"
            />
            <rect
              x={event.venue.stage.x + 8}
              y={event.venue.stage.y + 8}
              width={event.venue.stage.width - 16}
              height={event.venue.stage.height - 16}
              rx="10"
              fill="none"
              stroke="#b91c1c"
              strokeWidth="1"
              strokeDasharray="4 4"
              opacity="0.5"
            />
            <text
              x={event.venue.stage.x + event.venue.stage.width / 2}
              y={event.venue.stage.y + event.venue.stage.height / 2 + 5}
              textAnchor="middle"
              fontSize="18"
              fontWeight="700"
              fill="#9a3412"
            >
              {event.venue.stage.label ?? "Mandap & Stage"}
            </text>
          </g>

          {/* Feud Separation Arcs */}
          <g className="pointer-events-none">
            {feudArcs.map((arc) => {
              const mx = (arc.from.x + arc.to.x) / 2;
              const my = (arc.from.y + arc.to.y) / 2 - 42;
              return (
                <path
                  key={arc.key}
                  d={`M ${arc.from.x} ${arc.from.y} Q ${mx} ${my} ${arc.to.x} ${arc.to.y}`}
                  fill="none"
                  stroke="#dc2626"
                  strokeWidth="1.75"
                  strokeDasharray="5 4"
                  opacity="0.65"
                />
              );
            })}
          </g>

          {/* Move Diff Arrows */}
          {lens === "FEUDS_MOVES" && changeDiff && (
            <g className="pointer-events-none">
              {changeDiff.moves.map((move) => {
                const fromT = tablesById.get(move.fromTableId);
                const toT = tablesById.get(move.toTableId);
                if (!fromT || !toT) return null;
                const isEmphasized = highlightedMovePartyId === move.partyId;
                const mx = (fromT.x + toT.x) / 2;
                const my = (fromT.y + toT.y) / 2 - 36;
                return (
                  <path
                    key={`${move.partyId}-${move.fromTableId}-${move.toTableId}`}
                    d={`M ${fromT.x} ${fromT.y} Q ${mx} ${my} ${toT.x} ${toT.y}`}
                    fill="none"
                    stroke={isEmphasized ? "#d97706" : "#047857"}
                    strokeWidth={isEmphasized ? "3.5" : "2.25"}
                    markerEnd={
                      isEmphasized ? "url(#move-arrow-active)" : "url(#move-arrow)"
                    }
                    opacity={
                      highlightedMovePartyId && !isEmphasized ? 0.3 : 0.9
                    }
                  />
                );
              })}
            </g>
          )}

          {/* 45 Banquet Tables */}
          {event.tables.map((table) => {
            const summary = summaries.get(table.tableId);
            const isSelected = selectedTableId === table.tableId;
            const isHovered = hoveredTableId === table.tableId;
            const seatsUsed = summary?.seatsUsed ?? 0;
            const isEmpty = seatsUsed === 0;
            const isOver = seatsUsed > table.capacity;
            const isMovedTo = moveToIds.has(table.tableId);
            const isMovedFrom = moveFromIds.has(table.tableId);

            // Build per-seat color slots around circumference
            const seatColors: { color: string; isBuffer: boolean }[] = [];
            if (summary) {
              for (const party of summary.parties) {
                const style = getGroupStyle(party.group);
                for (let i = 0; i < party.size; i++) {
                  seatColors.push({ color: style.color, isBuffer: false });
                }
                for (let b = 0; b < party.wheelchairs; b++) {
                  seatColors.push({ color: "#059669", isBuffer: true });
                }
              }
            }

            let ringStroke = "#78716c";
            let circleFill = "#ffffff";
            if (lens === "THERMAL") {
              ringStroke = getWarmthStroke(table);
              circleFill = getWarmthFill(table);
            } else if (lens === "GROUPS" && summary?.dominantGroup) {
              ringStroke = getGroupStyle(summary.dominantGroup).color;
              circleFill = "#ffffff";
            } else if (lens === "ACCESSIBILITY") {
              ringStroke = table.wheelchairAccessible
                ? "#047857"
                : summary?.hasPinned
                ? "#d97706"
                : "#a8a29e";
              circleFill = table.wheelchairAccessible ? "#ecfdf5" : "#fafaf9";
            } else if (lens === "FEUDS_MOVES") {
              ringStroke = isMovedTo
                ? "#047857"
                : isMovedFrom
                ? "#d97706"
                : summary?.hasFeudMember
                ? "#dc2626"
                : "#a8a29e";
              circleFill = isMovedTo ? "#ecfdf5" : "#ffffff";
            }
            if (isOver) {
              ringStroke = "#dc2626";
              circleFill = "#fef2f2";
            }

            return (
              <g
                key={table.tableId}
                transform={`translate(${table.x}, ${table.y})`}
                onClick={() => {
                  if (didPanRef.current) return;
                  onSelectTable(table.tableId);
                }}
                onMouseEnter={() => setHoveredTableId(table.tableId)}
                onMouseLeave={() => setHoveredTableId(null)}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`${table.label}, ${seatsUsed} of ${table.capacity} seats`}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectTable(table.tableId);
                  }
                }}
              >
                {/* Selection / Move Diff Pulse Halo */}
                {lens === "FEUDS_MOVES" && isMovedTo && (
                  <circle
                    cx="0"
                    cy="0"
                    r="42"
                    fill="none"
                    stroke="#047857"
                    strokeWidth="2"
                    opacity="0.5"
                  >
                    <animate
                      attributeName="r"
                      values="36;48;36"
                      dur="1.8s"
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      values="0.85;0.1;0.85"
                      dur="1.8s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}
                {(isSelected ||
                  isHovered ||
                  (lens === "FEUDS_MOVES" && (isMovedTo || isMovedFrom))) && (
                  <circle
                    cx="0"
                    cy="0"
                    r="42"
                    fill="none"
                    stroke={
                      isSelected
                        ? "#1c1917"
                        : isMovedTo
                        ? "#047857"
                        : "#d97706"
                    }
                    strokeWidth={isSelected ? "2.5" : "1.8"}
                    strokeDasharray={isSelected ? undefined : "4 3"}
                  />
                )}

                {/* Perimeter Seat Pips */}
                {Array.from({ length: table.capacity }).map((_, idx) => {
                  const angle = (idx / table.capacity) * Math.PI * 2 - Math.PI / 2;
                  const px = Math.cos(angle) * 34;
                  const py = Math.sin(angle) * 34;
                  const slot = seatColors[idx];
                  return (
                    <circle
                      key={idx}
                      cx={px}
                      cy={py}
                      r={slot?.isBuffer ? 4.2 : 3.6}
                      fill={slot ? slot.color : "#e7e5e4"}
                      stroke={slot?.isBuffer ? "#ffffff" : "none"}
                      strokeWidth={slot?.isBuffer ? 1 : 0}
                    />
                  );
                })}

                {/* Main Table Circle */}
                <circle
                  cx="0"
                  cy="0"
                  r="25"
                  fill={circleFill}
                  stroke={ringStroke}
                  strokeWidth={isSelected ? "3" : "2.2"}
                />

                {/* Table ID & Seat Count */}
                <text
                  x="0"
                  y="-2"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="#1c1917"
                >
                  {table.tableId}
                </text>
                <text
                  x="0"
                  y="11"
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="600"
                  fill={isEmpty ? "#a8a29e" : isOver ? "#b91c1c" : "#57534e"}
                >
                  {seatsUsed}/{table.capacity}
                </text>

                {/* Wheelchair Accessible Micro-Badge */}
                {table.wheelchairAccessible && (
                  <g transform="translate(18, -19)">
                    <circle cx="0" cy="0" r="7.5" fill="#047857" />
                    <text
                      x="0"
                      y="3"
                      textAnchor="middle"
                      fontSize="8.5"
                      fill="#ffffff"
                      fontWeight="700"
                    >
                      ♿
                    </text>
                  </g>
                )}

                {/* Pinned VIP Lock Micro-Badge */}
                {summary?.hasPinned && (
                  <g transform="translate(-18, -19)">
                    <circle cx="0" cy="0" r="7.5" fill="#d97706" />
                    <text
                      x="0"
                      y="3"
                      textAnchor="middle"
                      fontSize="8"
                      fill="#ffffff"
                    >
                      🔒
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>

        {/* Hover Tooltip */}
        {hoveredSummary && (
          <div className="pointer-events-none hidden sm:block absolute bottom-3 left-3 z-20 max-w-xs rounded-xl border border-stone-200 bg-white/95 backdrop-blur px-3 py-2 shadow-lg text-xs">
            <div className="flex items-center justify-between gap-3 mb-1">
              <span className="font-bold text-stone-900">
                {hoveredSummary.table.label} ({hoveredSummary.table.tableId})
              </span>
              <span className="font-mono text-[11px] font-semibold text-stone-700">
                {hoveredSummary.seatsUsed}/{hoveredSummary.table.capacity} seats
              </span>
            </div>
            <div className="flex flex-wrap gap-1 mb-1.5 text-[10px]">
              <span className="rounded bg-stone-100 px-1.5 py-0.5 text-stone-700">
                {hoveredSummary.table.zone.replace(/_/g, " ")} · Warmth{" "}
                {hoveredSummary.table.warmthScore}
              </span>
              {hoveredSummary.table.wheelchairAccessible && (
                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">
                  Wheelchair OK
                </span>
              )}
            </div>
            {hoveredSummary.parties.length > 0 ? (
              <ul className="space-y-0.5 text-[11px] text-stone-600">
                {hoveredSummary.parties.map((p) => (
                  <li key={p.partyId} className="truncate">
                    • {p.name} ({p.size}g{p.wheelchairs > 0 ? ` +${p.wheelchairs}w` : ""})
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[11px] text-stone-400">No parties seated yet</p>
            )}
          </div>
        )}
      </div>

      {/* Compact Legend Footer */}
      <div className="border-t border-stone-200/80 px-3 sm:px-4 py-2 bg-stone-50/70 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-stone-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
          Warm Heater Zone
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Snowflake className="h-3 w-3 text-sky-600" />
          Cold Entrance Draught
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-700 text-[9px] text-white">
            ♿
          </span>
          Wide-Aisle Accessible (+1 Buffer)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-amber-600 text-[9px] text-white">
            🔒
          </span>
          Pinned VIP
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 border-t-2 border-dashed border-rose-600" />
          Feud Separated
        </span>
      </div>
    </div>
  );
}
