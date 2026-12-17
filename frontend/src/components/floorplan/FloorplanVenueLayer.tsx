"use client";

import React from "react";
import type { ChangeDiff, ShaadiEvent, Table } from "@/lib/contracts";
import type { FeudArc, FloorplanLens } from "./floorplanTypes";

interface FloorplanVenueLayerProps {
  event: ShaadiEvent;
  lens: FloorplanLens;
  feudArcs: FeudArc[];
  changeDiff?: ChangeDiff | null;
  highlightedMovePartyId?: string | null;
  focusTableId?: string | null;
  tablesById: Map<string, Table>;
}

export function FloorplanVenueLayer({
  event,
  lens,
  feudArcs,
  changeDiff,
  highlightedMovePartyId,
  focusTableId,
  tablesById,
}: FloorplanVenueLayerProps) {
  const routeCounts = new Map<string, number>();
  const stage = event.venue.stage;

  return (
    <>
      <defs>
        <radialGradient id="heaterGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.28" />
          <stop offset="65%" stopColor="#fbbf24" stopOpacity="0.10" />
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
            stroke="#e8e1d7"
            strokeWidth="0.6"
          />
        </pattern>
        {[
          { id: "move-arrow", color: "#047857", size: 6 },
          { id: "move-arrow-active", color: "#d97706", size: 7 },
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

      {/* Architectural Hall Floor & Perimeter Wall */}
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
          opacity={lens === "THERMAL" ? 1 : 0.3}
          className="pointer-events-none"
        >
          <circle cx={h.x} cy={h.y} r={h.radius} fill="url(#heaterGlow)" />
          <circle
            cx={h.x}
            cy={h.y}
            r={h.radius}
            fill="none"
            stroke="#f59e0b"
            strokeWidth="1"
            strokeDasharray="4 4"
            opacity="0.4"
          />
          <circle cx={h.x} cy={h.y} r="9.5" fill="#d97706" opacity="0.9" />
          <text
            x={h.x}
            y={h.y + 3.2}
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="700"
            fill="#ffffff"
          >
            {h.heaterId}
          </text>
        </g>
      ))}

      {/* Cold Entrance Draught Zones + Architectural Entrance Doors */}
      {event.venue.draughtZones.map((dz) => (
        <g
          key={dz.zoneId}
          opacity={lens === "THERMAL" ? 0.95 : 0.42}
          className="pointer-events-none"
        >
          <rect
            x={dz.x}
            y={dz.y}
            width={dz.width}
            height={dz.height}
            rx="14"
            fill="#e0f2fe"
            fillOpacity="0.42"
            stroke="#0284c7"
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />
          {/* Double-door architectural gap on bottom wall */}
          <line
            x1={dz.x + dz.width / 2 - 42}
            y1={event.venue.height - 16}
            x2={dz.x + dz.width / 2 + 42}
            y2={event.venue.height - 16}
            stroke="#0284c7"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <g
            transform={`translate(${dz.x + dz.width / 2 - 90}, ${
              dz.y + dz.height - 18
            })`}
          >
            <path
              d="M0 -5 V5 M-4.3 -2.5 L4.3 2.5 M-4.3 2.5 L4.3 -2.5"
              stroke="#0369a1"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </g>
          <text
            x={dz.x + dz.width / 2 + 4}
            y={dz.y + dz.height - 14}
            textAnchor="middle"
            fontSize="11"
            fontWeight="600"
            fill="#0369a1"
          >
            {dz.label}
          </text>
        </g>
      ))}

      {/* Architectural Mandap & Stage */}
      <g className="pointer-events-none">
        <rect
          x={stage.x}
          y={stage.y}
          width={stage.width}
          height={stage.height}
          rx="16"
          fill="#fff7ed"
          stroke="#d97706"
          strokeWidth="2.5"
        />
        <rect
          x={stage.x + 10}
          y={stage.y + 10}
          width={stage.width - 20}
          height={stage.height - 20}
          rx="10"
          fill="none"
          stroke="#b91c1c"
          strokeWidth="1"
          strokeDasharray="4 4"
          opacity="0.45"
        />
        {/* 4 Mandap Corner Pillars */}
        {[
          [stage.x + 18, stage.y + 18],
          [stage.x + stage.width - 18, stage.y + 18],
          [stage.x + 18, stage.y + stage.height - 18],
          [stage.x + stage.width - 18, stage.y + stage.height - 18],
        ].map(([px, py], idx) => (
          <circle
            key={idx}
            cx={px}
            cy={py}
            r="5"
            fill="#d97706"
            stroke="#9a3412"
            strokeWidth="1.5"
          />
        ))}
        <text
          x={stage.x + stage.width / 2}
          y={stage.y + stage.height / 2 + 1}
          textAnchor="middle"
          fontSize="17"
          fontWeight="700"
          fill="#9a3412"
        >
          {stage.label ?? "Mandap & Stage"}
        </text>
        <text
          x={stage.x + stage.width / 2}
          y={stage.y + stage.height / 2 + 19}
          textAnchor="middle"
          fontSize="10"
          fontWeight="600"
          fill="#b45309"
        >
          VIP Front Row Orientation
        </text>
      </g>

      {/* Feud Arcs & Collision Indicators */}
      <g className="pointer-events-none">
        {feudArcs.map((arc) => {
          if (arc.sameTableCollision) {
            return (
              <circle
                key={arc.key}
                cx={arc.from.x}
                cy={arc.from.y}
                r="45"
                fill="none"
                stroke="#dc2626"
                strokeWidth="3"
              />
            );
          }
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

      {/* Move Diff Arrows (dimmed unless focused when many moves exist) */}
      {lens === "FEUDS_MOVES" && changeDiff && (
        <g className="pointer-events-none">
          {changeDiff.moves.map((move) => {
            const fromT = tablesById.get(move.fromTableId);
            const toT = tablesById.get(move.toTableId);
            if (!fromT || !toT) return null;

            const routeKey = `${move.fromTableId}->${move.toTableId}`;
            const count = routeCounts.get(routeKey) ?? 0;
            routeCounts.set(routeKey, count + 1);
            const arcOffset = 36 + count * 22;

            const isEmphasized =
              highlightedMovePartyId === move.partyId ||
              focusTableId === move.fromTableId ||
              focusTableId === move.toTableId;
            const hasFocusFilter = Boolean(
              highlightedMovePartyId || focusTableId
            );
            const manyMoves = changeDiff.moves.length > 6;
            const baseOpacity = isEmphasized
              ? 0.95
              : hasFocusFilter
              ? 0.14
              : manyMoves
              ? 0.38
              : 0.85;

            const mx = (fromT.x + toT.x) / 2;
            const my = (fromT.y + toT.y) / 2 - arcOffset;

            return (
              <path
                key={`${move.partyId}-${move.fromTableId}-${move.toTableId}`}
                d={`M ${fromT.x} ${fromT.y} Q ${mx} ${my} ${toT.x} ${toT.y}`}
                fill="none"
                stroke={isEmphasized ? "#d97706" : "#047857"}
                strokeWidth={isEmphasized ? "3.25" : "2"}
                markerEnd={
                  isEmphasized ? "url(#move-arrow-active)" : "url(#move-arrow)"
                }
                opacity={baseOpacity}
              />
            );
          })}
        </g>
      )}
    </>
  );
}
