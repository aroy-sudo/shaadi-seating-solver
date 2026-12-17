"use client";

import React from "react";
import type { ShaadiEvent } from "@/lib/contracts";
import type { FloorplanLens } from "./floorplanTypes";

interface FloorplanVenueLayerProps {
  event: ShaadiEvent;
  lens: FloorplanLens;
}

/**
 * Calm architectural venue base: warm alabaster paper, subtle zone washes
 * (Heated Sanctuary rows 1-2 vs frosted doorway draft pockets), and Mandap stage
 * without distracting grid lines or intersecting dashed circles.
 */
export function FloorplanVenueLayer({ event, lens }: FloorplanVenueLayerProps) {
  const stage = event.venue.stage;
  const isThermal = lens === "THERMAL";

  return (
    <>
      <defs>
        <radialGradient id="heaterGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#e5a229" stopOpacity="0.28" />
          <stop offset="65%" stopColor="#ecc36a" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#fbf9f4" stopOpacity="0" />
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
        fill="#fbf9f4"
      />
      <rect
        x="24"
        y="16"
        width={event.venue.width - 48}
        height={event.venue.height - 32}
        rx="18"
        fill="#fffdf9"
        stroke="#e2dacb"
        strokeWidth="1.6"
      />

      {/* Soft Heated Canopy Wash (Rows 1–2) */}
      <g opacity={isThermal ? 1 : 0.28} className="pointer-events-none svg-smooth-fill">
        <rect
          x="44"
          y="134"
          width={event.venue.width - 88}
          height="228"
          rx="18"
          fill="#fef5df"
          fillOpacity="0.58"
        />
        {event.venue.heaters.map((h) => (
          <circle
            key={h.heaterId}
            cx={h.x}
            cy={h.y}
            r={h.radius * 0.9}
            fill="url(#heaterGlow)"
          />
        ))}
        <text
          x="52"
          y="124"
          fontSize="11.5"
          fontWeight="700"
          fill="#9b6209"
          opacity="0.9"
        >
          Warm Heated Zone (Rows 1–2)
        </text>
      </g>

      {/* Frosted Entrance Cold Draft Pockets */}
      {event.venue.draughtZones.map((dz) => {
        const centerX = dz.x + dz.width / 2;
        return (
          <g
            key={dz.zoneId}
            opacity={isThermal ? 1 : 0.32}
            className="pointer-events-none svg-smooth-fill"
          >
            <rect
              x={dz.x}
              y={dz.y}
              width={dz.width}
              height={dz.height}
              rx="16"
              fill="#e7f3fa"
              fillOpacity="0.72"
              stroke="#8ec2da"
              strokeWidth="1.2"
            />
            <text
              x={centerX}
              y={dz.y + dz.height - 20}
              textAnchor="middle"
              fontSize="12.5"
              fontWeight="600"
              fill="#195978"
            >
              ❄ {dz.label.replace(" Entrance Cold Draught", " Entrance (Cold Air)")}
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
