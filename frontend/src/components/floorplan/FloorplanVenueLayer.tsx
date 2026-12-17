"use client";

import React from "react";
import type { ChangeDiff, ShaadiEvent, Table } from "@/lib/contracts";
import {
  computeTrimmedMoveArrow,
  type FeudArc,
  type FloorplanLens,
} from "./floorplanTypes";

interface FloorplanVenueLayerProps {
  event: ShaadiEvent;
  lens: FloorplanLens;
}

export function FloorplanVenueLayer({ event, lens }: FloorplanVenueLayerProps) {
  const stage = event.venue.stage;

  return (
    <>
      <defs>
        <radialGradient id="heaterGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#e5a229" stopOpacity="0.34" />
          <stop offset="55%" stopColor="#ecc36a" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#fffdf9" stopOpacity="0" />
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
            stroke="#eae3d6"
            strokeWidth="0.7"
          />
        </pattern>
        {[
          { id: "move-arrow", color: "#047857", size: 7.5 },
          { id: "move-arrow-active", color: "#c27d18", size: 8.5 },
        ].map((marker) => (
          <marker
            key={marker.id}
            id={marker.id}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth={marker.size}
            markerHeight={marker.size}
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill={marker.color} />
          </marker>
        ))}
      </defs>

      {/* Ivory Drafting Sheet & Architectural Perimeter */}
      <rect
        x="0"
        y="0"
        width={event.venue.width}
        height={event.venue.height}
        fill="#fffdf9"
      />
      <rect
        x="0"
        y="0"
        width={event.venue.width}
        height={event.venue.height}
        fill="url(#hallGrid)"
      />
      <rect
        x="24"
        y="16"
        width={event.venue.width - 48}
        height={event.venue.height - 32}
        rx="16"
        fill="none"
        stroke="#cec3b1"
        strokeWidth="2.2"
      />

      {/* Patio Heater Radiant Zones */}
      {event.venue.heaters.map((h) => {
        const badgeY = h.y + 13;
        return (
          <g
            key={h.heaterId}
            opacity={lens === "THERMAL" ? 1 : 0.34}
            className="pointer-events-none"
          >
            <circle cx={h.x} cy={h.y} r={h.radius} fill="url(#heaterGlow)" />
            <circle
              cx={h.x}
              cy={h.y}
              r={h.radius}
              fill="none"
              stroke="#c27d18"
              strokeWidth="1.4"
              strokeDasharray="6 5"
              opacity="0.52"
            />
            <rect
              x={h.x - 21}
              y={badgeY - 11}
              width="42"
              height="22"
              rx="11"
              fill="#0d2824"
              stroke="#e3b65b"
              strokeWidth="1.6"
            />
            <text
              x={h.x}
              y={badgeY + 4}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="800"
              fill="#f8e8c3"
            >
              {h.heaterId}
            </text>
          </g>
        );
      })}

      {/* Cold Entrance Draught Zones + Double-Door Swing Thresholds */}
      {event.venue.draughtZones.map((dz) => {
        const centerX = dz.x + dz.width / 2;
        const doorY = event.venue.height - 16;
        return (
          <g
            key={dz.zoneId}
            opacity={lens === "THERMAL" ? 1 : 0.42}
            className="pointer-events-none"
          >
            <rect
              x={dz.x}
              y={dz.y}
              width={dz.width}
              height={dz.height}
              rx="14"
              fill="#e2f2fa"
              fillOpacity="0.62"
              stroke="#2c7596"
              strokeWidth="1.75"
              strokeDasharray="6 4"
            />
            <rect
              x={centerX - 38}
              y={doorY - 3}
              width="76"
              height="6"
              fill="#fffdf9"
            />
            <path
              d={`M ${centerX - 34} ${doorY} A 34 34 0 0 1 ${centerX} ${
                doorY - 34
              } M ${centerX + 34} ${doorY} A 34 34 0 0 0 ${centerX} ${
                doorY - 34
              }`}
              fill="none"
              stroke="#2c7596"
              strokeWidth="1.35"
              strokeDasharray="3 2"
            />
            <line
              x1={centerX - 34}
              y1={doorY}
              x2={centerX - 34}
              y2={doorY - 22}
              stroke="#195978"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <line
              x1={centerX + 34}
              y1={doorY}
              x2={centerX + 34}
              y2={doorY - 22}
              stroke="#195978"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <g transform={`translate(${centerX - 118}, ${dz.y + dz.height - 25})`}>
              <path
                d="M0 -5.5 V5.5 M-4.8 -2.8 L4.8 2.8 M-4.8 2.8 L4.8 -2.8"
                stroke="#0c4a6e"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </g>
            <text
              x={centerX + 6}
              y={dz.y + dz.height - 20}
              textAnchor="middle"
              fontSize="14"
              fontWeight="700"
              fill="#0c4a6e"
            >
              {dz.label}
            </text>
          </g>
        );
      })}

      {/* Ceremonial Mandap & Stage Pavilion */}
      <g className="pointer-events-none">
        <rect
          x={stage.x + stage.width / 2 - 38}
          y={stage.y + stage.height}
          width="76"
          height="19"
          fill="#8e2638"
          fillOpacity="0.22"
        />
        <line
          x1={stage.x + stage.width / 2 - 38}
          y1={stage.y + stage.height}
          x2={stage.x + stage.width / 2 - 38}
          y2={stage.y + stage.height + 19}
          stroke="#c27d18"
          strokeWidth="1.5"
        />
        <line
          x1={stage.x + stage.width / 2 + 38}
          y1={stage.y + stage.height}
          x2={stage.x + stage.width / 2 + 38}
          y2={stage.y + stage.height + 19}
          stroke="#c27d18"
          strokeWidth="1.5"
        />

        <rect
          x={stage.x}
          y={stage.y}
          width={stage.width}
          height={stage.height}
          rx="14"
          fill="#fdf6e7"
          stroke="#c27d18"
          strokeWidth="2.5"
        />
        <rect
          x={stage.x + 11}
          y={stage.y + 11}
          width={stage.width - 22}
          height={stage.height - 22}
          rx="9"
          fill="none"
          stroke="#8e2638"
          strokeWidth="1.2"
          strokeDasharray="5 4"
          opacity="0.52"
        />
        {[
          [stage.x + 20, stage.y + 20],
          [stage.x + stage.width - 20, stage.y + 20],
          [stage.x + 20, stage.y + stage.height - 20],
          [stage.x + stage.width - 20, stage.y + stage.height - 20],
        ].map(([px, py], idx) => (
          <g key={idx}>
            <circle
              cx={px}
              cy={py}
              r="7"
              fill="#0d2824"
              stroke="#c27d18"
              strokeWidth="1.6"
            />
            <circle cx={px} cy={py} r="2.5" fill="#e3b65b" />
          </g>
        ))}
        <text
          x={stage.x + stage.width / 2}
          y={stage.y + stage.height / 2 + 1}
          textAnchor="middle"
          fontSize="22"
          fontWeight="800"
          letterSpacing="-0.015em"
          fill="#0d2824"
        >
          {stage.label ?? "Mandap & Stage"}
        </text>
        <text
          x={stage.x + stage.width / 2}
          y={stage.y + stage.height / 2 + 23}
          textAnchor="middle"
          fontSize="13"
          fontWeight="700"
          fill="#8e2638"
        >
          Ceremonial Vedi · VIP Front Row Orientation
        </text>
      </g>
    </>
  );
}

interface FloorplanOverlayLayerProps {
  lens: FloorplanLens;
  feudArcs: FeudArc[];
  changeDiff?: ChangeDiff | null;
  highlightedMovePartyId?: string | null;
  focusTableId?: string | null;
  addedTableIds: Set<string>;
  tablesById: Map<string, Table>;
}

/**
 * Topmost SVG vector layer rendered AFTER FloorplanTableNode items so curved
 * feud separations, trimmed move arrowheads, and +NEW badges never occlude
 * behind opaque table circles.
 */
export function FloorplanOverlayLayer({
  lens,
  feudArcs,
  changeDiff,
  highlightedMovePartyId,
  focusTableId,
  addedTableIds,
  tablesById,
}: FloorplanOverlayLayerProps) {
  const routeCounts = new Map<string, number>();
  const moveDirectionSet = new Set(
    changeDiff?.moves.map((m) => `${m.fromTableId}->${m.toTableId}`) ?? []
  );

  return (
    <g className="pointer-events-none">
      {/* Feud Separation & Collision Arcs */}
      {feudArcs.map((arc) => {
        if (arc.sameTableCollision) {
          return (
            <circle
              key={arc.key}
              cx={arc.from.x}
              cy={arc.from.y}
              r="50"
              fill="none"
              stroke="#b91c1c"
              strokeWidth="3.5"
            />
          );
        }

        const arrow = computeTrimmedMoveArrow(arc.from, arc.to, 0, false);
        const mx = (arrow.startX + arrow.endX) / 2;
        const my = (arrow.startY + arrow.endY) / 2;
        const labelX = (mx + arrow.ctrlX) / 2;
        const labelY = (my + arrow.ctrlY) / 2;

        return (
          <g key={arc.key}>
            <path
              d={arrow.pathD}
              fill="none"
              stroke="#b91c1c"
              strokeWidth={arc.emphasized ? "2.8" : "1.6"}
              strokeDasharray="6 4"
              opacity={arc.emphasized ? 0.88 : 0.3}
            />
            {arc.emphasized && focusTableId && (
              <g transform={`translate(${labelX}, ${labelY})`}>
                <rect
                  x="-54"
                  y="-10"
                  width="108"
                  height="20"
                  rx="10"
                  fill="#8e2638"
                  stroke="#fffdf9"
                  strokeWidth="1.2"
                />
                <text
                  x="0"
                  y="3.5"
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  fill="#fffdf9"
                >
                  {arc.from.tableId} ≠ {arc.to.tableId} Feud
                </text>
              </g>
            )}
          </g>
        );
      })}

      {/* Un-occluded Live Late-RSVP Repair Move Arrows */}
      {lens === "FEUDS_MOVES" &&
        changeDiff &&
        changeDiff.moves.map((move) => {
          const fromT = tablesById.get(move.fromTableId);
          const toT = tablesById.get(move.toTableId);
          if (!fromT || !toT) return null;

          const routeKey = `${move.fromTableId}->${move.toTableId}`;
          const count = routeCounts.get(routeKey) ?? 0;
          routeCounts.set(routeKey, count + 1);
          const isSwap = moveDirectionSet.has(
            `${move.toTableId}->${move.fromTableId}`
          );

          const arrow = computeTrimmedMoveArrow(fromT, toT, count, isSwap);

          const isEmphasized =
            highlightedMovePartyId === move.partyId ||
            focusTableId === move.fromTableId ||
            focusTableId === move.toTableId;
          const hasFocusFilter = Boolean(
            highlightedMovePartyId || focusTableId
          );
          const manyMoves = changeDiff.moves.length > 6;
          const baseOpacity = isEmphasized
            ? 1
            : hasFocusFilter
            ? 0.2
            : manyMoves
            ? 0.52
            : 0.94;

          return (
            <path
              key={`${move.partyId}-${move.fromTableId}-${move.toTableId}`}
              d={arrow.pathD}
              fill="none"
              stroke={isEmphasized ? "#c27d18" : "#047857"}
              strokeWidth={isEmphasized ? "3.6" : "2.8"}
              strokeLinecap="round"
              markerEnd={
                isEmphasized ? "url(#move-arrow-active)" : "url(#move-arrow)"
              }
              opacity={baseOpacity}
            />
          );
        })}

      {/* Newly Seated Late-RSVP Pill Badges (Ensures Preset #1 destination pops unmistakably) */}
      {Array.from(addedTableIds).map((tid) => {
        const table = tablesById.get(tid);
        if (!table) return null;
        return (
          <g key={`new-${tid}`} transform={`translate(${table.x}, ${table.y - 48})`}>
            <rect
              x="-24"
              y="-10"
              width="48"
              height="18"
              rx="9"
              fill="#047857"
              stroke="#fffdf9"
              strokeWidth="1.5"
            />
            <text
              x="0"
              y="2.5"
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="800"
              fill="#ffffff"
            >
              +NEW
            </text>
          </g>
        );
      })}
    </g>
  );
}
