"use client";

import React from "react";
import type { Table } from "@/lib/contracts";
import { getMacroSideColor, type TableOccupancySummary } from "@/lib/theme";
import { getTableVisualStyle, type FloorplanLens } from "./floorplanTypes";

interface FloorplanTableNodeProps {
  table: Table;
  summary: TableOccupancySummary | undefined;
  lens: FloorplanLens;
  isSelected: boolean;
  isHovered: boolean;
  isFocused: boolean;
  isMovedTo: boolean;
  isMovedFrom: boolean;
  hasNewParty: boolean;
  isDimmed: boolean;
  isSpotlighted: boolean;
  onSelect: (tableId: string) => void;
  onHoverChange: (tableId: string | null) => void;
  onFocusChange: (tableId: string | null) => void;
}

export function FloorplanTableNode({
  table,
  summary,
  lens,
  isSelected,
  isHovered,
  isFocused,
  isMovedTo,
  isMovedFrom,
  hasNewParty,
  isDimmed,
  isSpotlighted,
  onSelect,
  onHoverChange,
  onFocusChange,
}: FloorplanTableNodeProps) {
  const seatsUsed = summary?.seatsUsed ?? 0;
  const isEmpty = seatsUsed === 0;
  const isOver = seatsUsed > table.capacity;
  const hasOpenSeats = !isOver && seatsUsed < table.capacity;

  const seatSlots: { sideColor: string; isBuffer: boolean }[] = [];
  if (summary) {
    for (const party of summary.parties) {
      const sideColor = getMacroSideColor(party.group);
      for (let i = 0; i < party.size; i++) {
        seatSlots.push({ sideColor, isBuffer: false });
      }
      for (let b = 0; b < party.wheelchairs; b++) {
        seatSlots.push({ sideColor: "#047857", isBuffer: true });
      }
    }
  }

  const slotCount = Math.max(table.capacity, seatSlots.length);
  const { ringStroke, circleFill } = getTableVisualStyle(
    table,
    summary,
    lens,
    isMovedTo,
    isMovedFrom,
    hasNewParty
  );

  const ariaDetails = [
    table.label,
    `${seatsUsed} of ${table.capacity} Seat Cost`,
    table.zone.replace(/_/g, " "),
    table.wheelchairAccessible ? "wheelchair accessible" : null,
    summary?.hasPinned ? "pinned VIP" : null,
  ]
    .filter(Boolean)
    .join(", ");

  const resolveChairFill = (
    slot: { sideColor: string; isBuffer: boolean } | undefined,
    isOverflow: boolean
  ) => {
    if (isOverflow) return "#dc2626";
    if (!slot) return "#f3efe6";
    if (slot.isBuffer) return "#047857";
    if (lens === "GROUPS") return slot.sideColor;
    if (lens === "FEUDS_MOVES") {
      if (isMovedTo || hasNewParty) return "#047857";
      if (isMovedFrom) return "#c27d18";
      return "#526660";
    }
    if (lens === "ACCESSIBILITY") {
      if (table.wheelchairAccessible) return "#047857";
      if (summary?.hasPinned) return "#c27d18";
      return "#939894";
    }
    return "#164e44";
  };

  return (
    <g
      transform={`translate(${table.x}, ${table.y})`}
      opacity={isDimmed ? 0.22 : 1}
      onClick={() => onSelect(table.tableId)}
      onMouseEnter={() => onHoverChange(table.tableId)}
      onMouseLeave={() => onHoverChange(null)}
      onFocus={() => onFocusChange(table.tableId)}
      onBlur={() => onFocusChange(null)}
      className="cursor-pointer outline-none transition-opacity duration-150"
      role="button"
      tabIndex={0}
      aria-pressed={isSelected}
      aria-label={ariaDetails}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(table.tableId);
        }
      }}
    >
      {/* Pulse Ring on Newly Repaired Tables */}
      {lens === "FEUDS_MOVES" && (isMovedTo || hasNewParty) && (
        <circle
          cx="0"
          cy="0"
          r="48"
          fill="none"
          stroke="#047857"
          strokeWidth="2.4"
          className="svg-pulse-ring"
        />
      )}

      {/* Spotlight Search Match Ring */}
      {isSpotlighted && (
        <circle
          cx="0"
          cy="0"
          r="49"
          fill="none"
          stroke="#c27d18"
          strokeWidth="3"
        />
      )}

      {/* Keyboard Focus Ring */}
      {isFocused && (
        <circle
          cx="0"
          cy="0"
          r="50"
          fill="none"
          stroke="#c27d18"
          strokeWidth="3"
        />
      )}

      {/* Selected / Hover / Move Halo */}
      {(isSelected ||
        isHovered ||
        (lens === "FEUDS_MOVES" && (isMovedTo || isMovedFrom || hasNewParty))) && (
        <circle
          cx="0"
          cy="0"
          r="47"
          fill="none"
          stroke={
            isSelected
              ? "#0d2824"
              : isMovedTo || hasNewParty
              ? "#047857"
              : "#c27d18"
          }
          strokeWidth={isSelected ? "3.2" : "2.1"}
          strokeDasharray={isSelected ? undefined : "5 3"}
        />
      )}

      {/* Upscaled Sculpted Radial Banquet Chairs Hugging Perimeter */}
      {Array.from({ length: slotCount }).map((_, idx) => {
        const angleDeg = (idx / slotCount) * 360;
        const slot = seatSlots[idx];
        const isOverflow = idx >= table.capacity;
        const fill = resolveChairFill(slot, isOverflow);
        const w = slot?.isBuffer ? 14.2 : 11.4;
        const h = slot?.isBuffer ? 7 : 6.2;
        return (
          <g key={idx} transform={`rotate(${angleDeg})`}>
            <rect
              x={-w / 2}
              y={-42.6}
              width={w}
              height={h}
              rx={slot?.isBuffer ? 3.2 : 2.5}
              fill={fill}
              stroke={!slot && !isOverflow ? "#c2b6a2" : slot?.isBuffer ? "#fffdf9" : "none"}
              strokeWidth={!slot && !isOverflow ? 1.1 : slot?.isBuffer ? 1 : 0}
            />
          </g>
        );
      })}

      {/* Main Generous Round Banquet Tablecloth */}
      <circle
        cx="0"
        cy="0"
        r="32.5"
        fill={circleFill}
        stroke={isSelected ? "#0d2824" : ringStroke}
        strokeWidth={isSelected ? "3.2" : "2.3"}
      />
      <circle
        cx="0"
        cy="0"
        r="28.5"
        fill="none"
        stroke={ringStroke}
        strokeOpacity="0.22"
        strokeWidth="1"
      />

      {/* High-Readability Centered Table ID & Occupancy */}
      <text
        x="0"
        y="-2"
        textAnchor="middle"
        fontSize="15.5"
        fontWeight="800"
        letterSpacing="-0.02em"
        fill="#0d2824"
      >
        {table.tableId}
      </text>
      <text
        x="0"
        y="14"
        textAnchor="middle"
        fontSize="12.5"
        fontWeight="700"
        className="font-mono tabular-nums"
        fill={
          isEmpty
            ? "#8c8477"
            : isOver
            ? "#b91c1c"
            : hasOpenSeats
            ? "#047857"
            : "#3f4944"
        }
      >
        {seatsUsed}/{table.capacity}
      </text>

      {/* Crisp Wheelchair Seal (Accessible Tables Only) */}
      {table.wheelchairAccessible && (
        <g transform="translate(24, -24)">
          <circle
            cx="0"
            cy="0"
            r="8.6"
            fill="#047857"
            stroke="#fffdf9"
            strokeWidth="1.5"
          />
          <circle cx="0" cy="-3.3" r="1.4" fill="#ffffff" />
          <path
            d="M-0.6 -1.2 V1.8 H2.5 L3.6 4.4 M-1.7 0.6 A3.1 3.1 0 1 0 1.6 4.2"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.45"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Crisp Pinned VIP Seal (Pinned Tables Only) */}
      {summary?.hasPinned && (
        <g transform="translate(-24, -24)">
          <circle
            cx="0"
            cy="0"
            r="8.6"
            fill="#c27d18"
            stroke="#fffdf9"
            strokeWidth="1.5"
          />
          <rect x="-3.4" y="-1" width="6.8" height="5.3" rx="1.2" fill="#ffffff" />
          <path
            d="M-2 -1 V-2.7 A2 2 0 0 1 2 -2.7 V-1"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.5"
          />
        </g>
      )}
    </g>
  );
}
