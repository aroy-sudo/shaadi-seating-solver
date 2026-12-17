"use client";

import React from "react";
import type { ShaadiEvent } from "@/lib/contracts";
import type { FloorplanLens } from "./floorplanTypes";

interface FloorplanVenueLayerProps {
  event: ShaadiEvent;
  lens: FloorplanLens;
}

/**
 * Calm architectural venue base: warm alabaster sheet, animated Patio Heaters (H1-H4)
 * radiating warmth over Rows 1-2, chilled entrance double-door air pockets, and
 * ceremonial Mandap & Stage at top center.
 */
export function FloorplanVenueLayer({ event, lens }: FloorplanVenueLayerProps) {
  const stage = event.venue.stage;
  const isThermal = lens === "THERMAL";
  const rowCoords = Array.from(new Set(event.tables.map((t) => t.y))).sort((a, b) => a - b);

  return (
    <>
      <defs>
        <radialGradient id="heaterGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#e5a229" stopOpacity="0.34" />
          <stop offset="65%" stopColor="#ecc36a" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#fffdf9" stopOpacity="0" />
        </radialGradient>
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

      {/* Clean Alabaster Drafting Paper */}
      <rect
        x="0"
        y="0"
        width={event.venue.width}
        height={event.venue.height}
        fill="#fffdf9"
      />

      {/* Architectural Left-Margin Row Coordinates (Row 1–Row 5) */}
      <g className="pointer-events-none" aria-hidden="true">
        {rowCoords.map((ry, index) => (
          <g key={`row-${ry}`} transform={`translate(34, ${ry})`}>
            <rect
              x="-22"
              y="-11"
              width="44"
              height="22"
              rx="11"
              fill="#f8f3e8"
              stroke="#e0d6c5"
              strokeWidth="1"
            />
            <text
              x="0"
              y="3.5"
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#5d5246"
            >
              Row {index + 1}
            </text>
          </g>
        ))}
      </g>

      {/* Soft Heated Canopy Wash & Living Patio Heaters (Rows 1–2) */}
      <g opacity={isThermal ? 1 : 0.25} className="pointer-events-none svg-smooth-fill">
        <rect
          x="64"
          y="134"
          width={event.venue.width - 108}
          height="228"
          rx="18"
          fill="#fef5df"
          fillOpacity="0.56"
        />
        {event.venue.heaters.map((h) => (
          <g key={h.heaterId}>
            <circle
              cx={h.x}
              cy={h.y + 12}
              r={h.radius * 0.88}
              fill="url(#heaterGlow)"
              className={isThermal ? "svg-heater-breathe" : undefined}
            />
            {/* Compact Patio Heater Emblem Between Row 1 & Row 2 */}
            <circle
              cx={h.x}
              cy={h.y + 13}
              r="11"
              fill="#0d2824"
              stroke="#e3b65b"
              strokeWidth="1.5"
            />
            <text
              x={h.x}
              y={h.y + 16.5}
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="800"
              fill="#f8e8c3"
            >
              {h.heaterId}
            </text>
          </g>
        ))}
        <text
          x="74"
          y="124"
          fontSize="11.5"
          fontWeight="700"
          fill="#9b6209"
          opacity="0.92"
        >
          Heated Zone · 4 Patio Heaters (Rows 1–2)
        </text>
      </g>

      {/* Frosted Entrance Cold Air Pockets + Architectural Doorway Frames */}
      {event.venue.draughtZones.map((dz) => {
        const boxX = dz.x < 80 ? Math.max(dz.x, 64) : dz.x;
        const boxWidth = Math.max(120, dz.width - (boxX - dz.x));
        const centerX = boxX + boxWidth / 2;
        const bottomY = dz.y + dz.height;
        return (
          <g
            key={dz.zoneId}
            opacity={isThermal ? 1 : 0.3}
            className="pointer-events-none svg-smooth-fill"
          >
            <rect
              x={boxX}
              y={dz.y}
              width={boxWidth}
              height={dz.height}
              rx="16"
              fill="#e7f3fa"
              fillOpacity="0.72"
              stroke="#8ec2da"
              strokeWidth="1.25"
            />
            {/* Gentle Draft Breeze Arcs & Architectural Door Threshold Bar */}
            {isThermal && (
              <g
                fill="none"
                stroke="#3895bd"
                strokeWidth="1.5"
                strokeLinecap="round"
                opacity="0.45"
                className="svg-heater-breathe"
              >
                <path d={`M ${centerX - 46} ${bottomY - 7} Q ${centerX - 38} ${bottomY - 14} ${centerX - 30} ${bottomY - 7}`} />
                <path d={`M ${centerX + 30} ${bottomY - 7} Q ${centerX + 38} ${bottomY - 14} ${centerX + 46} ${bottomY - 7}`} />
              </g>
            )}
            <line
              x1={centerX - 42}
              y1={bottomY}
              x2={centerX + 42}
              y2={bottomY}
              stroke="#195978"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <text
              x={centerX}
              y={bottomY - 19}
              textAnchor="middle"
              fontSize="12"
              fontWeight="700"
              fill="#195978"
            >
              ❄ {dz.label.replace(" Entrance Cold Draught", " Door (Cold Draft)")}
            </text>
          </g>
        );
      })}

      {/* Ceremonial Mandap & Stage */}
      <g className="pointer-events-none">
        <rect
          x={stage.x}
          y={stage.y}
          width={stage.width}
          height={stage.height}
          rx="14"
          fill="#fdf6e7"
          stroke="#d19a38"
          strokeWidth="2"
        />
        <text
          x={stage.x + stage.width / 2}
          y={stage.y + stage.height / 2 + 2}
          textAnchor="middle"
          fontSize="20"
          fontWeight="800"
          letterSpacing="-0.015em"
          fill="#0d2824"
        >
          {stage.label ?? "Mandap & Stage"}
        </text>
        <text
          x={stage.x + stage.width / 2}
          y={stage.y + stage.height / 2 + 21}
          textAnchor="middle"
          fontSize="12"
          fontWeight="600"
          fill="#8e2638"
        >
          VIP Front View
        </text>
      </g>
    </>
  );
}
