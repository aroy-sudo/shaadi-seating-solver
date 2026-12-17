"use client";

import React from "react";
import type { Table } from "@/lib/contracts";
import { getGroupStyle, type TableOccupancySummary } from "@/lib/theme";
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
  onSelect,
  onHoverChange,
  onFocusChange,
}: FloorplanTableNodeProps) {
  const seatsUsed = summary?.seatsUsed ?? 0;
  const isEmpty = seatsUsed === 0;
  const isOver = seatsUsed > table.capacity;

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

  const pipTotal = Math.max(table.capacity, seatColors.length);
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

  return (
    <g
      transform={`translate(${table.x}, ${table.y})`}
      onClick={() => onSelect(table.tableId)}
      onMouseEnter={() => onHoverChange(table.tableId)}
      onMouseLeave={() => onHoverChange(null)}
      onFocus={() => onFocusChange(table.tableId)}
      onBlur={() => onFocusChange(null)}
      className="cursor-pointer outline-none"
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
      {/* Pulse Ring on Moved-To or Newly Seated Table */}
      {lens === "FEUDS_MOVES" && (isMovedTo || hasNewParty) && (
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

      {/* Keyboard Focus Ring */}
      {isFocused && (
        <circle
          cx="0"
          cy="0"
          r="46"
          fill="none"
          stroke="#d97706"
          strokeWidth="2.5"
        />
      )}

      {/* Selection / Hover / Move Halo */}
      {(isSelected ||
        isHovered ||
        (lens === "FEUDS_MOVES" && (isMovedTo || isMovedFrom || hasNewParty))) && (
        <circle
          cx="0"
          cy="0"
          r="42"
          fill="none"
          stroke={
            isSelected
              ? "#1c1917"
              : isMovedTo || hasNewParty
              ? "#047857"
              : "#d97706"
          }
          strokeWidth={isSelected ? "2.5" : "1.8"}
          strokeDasharray={isSelected ? undefined : "4 3"}
        />
      )}

      {/* Perimeter Seat Pips (renders overflow pips if over capacity) */}
      {Array.from({ length: pipTotal }).map((_, idx) => {
        const angle = (idx / pipTotal) * Math.PI * 2 - Math.PI / 2;
        const px = Math.cos(angle) * 34;
        const py = Math.sin(angle) * 34;
        const slot = seatColors[idx];
        const isOverflowSlot = idx >= table.capacity;
        return (
          <circle
            key={idx}
            cx={px}
            cy={py}
            r={slot?.isBuffer ? 4.2 : 3.5}
            fill={isOverflowSlot ? "#dc2626" : slot ? slot.color : "#e7e5e4"}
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

      {/* Table ID & Occupancy */}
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

      {/* Crisp Vector Wheelchair Badge */}
      {table.wheelchairAccessible && (
        <g transform="translate(18, -19)">
          <circle cx="0" cy="0" r="7.5" fill="#047857" />
          <circle cx="0" cy="-3" r="1.3" fill="#ffffff" />
          <path
            d="M-0.5 -1 V1.6 H2.2 L3.2 4 M-1.5 0.5 A2.8 2.8 0 1 0 1.4 3.8"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Crisp Vector Pinned VIP Lock Badge */}
      {summary?.hasPinned && (
        <g transform="translate(-18, -19)">
          <circle cx="0" cy="0" r="7.5" fill="#d97706" />
          <rect
            x="-3"
            y="-1"
            width="6"
            height="4.8"
            rx="1"
            fill="#ffffff"
          />
          <path
            d="M-1.8 -1 V-2.4 A1.8 1.8 0 0 1 1.8 -2.4 V-1"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.3"
          />
        </g>
      )}
    </g>
  );
}
