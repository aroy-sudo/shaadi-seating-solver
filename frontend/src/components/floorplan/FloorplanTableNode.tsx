"use client";

import React, { useRef } from "react";
import type { Table } from "@/lib/contracts";
import type { TableOccupancySummary } from "@/lib/seatingUtils";
import { getMacroSideColor, ZONE_STYLES } from "@/lib/theme";
import {
  getTableVisualStyle,
  type FloorplanLens,
  type RepairFlags,
} from "./floorplanTypes";

interface FloorplanTableNodeProps {
  table: Table;
  summary: TableOccupancySummary | undefined;
  lens: FloorplanLens;
  isSelected: boolean;
  isHovered: boolean;
  isFocused: boolean;
  repair: RepairFlags;
  isDimmed: boolean;
  isSpotlighted: boolean;
  isStrategyChanged?: boolean;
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
  repair,
  isDimmed,
  isSpotlighted,
  isStrategyChanged = false,
  onSelect,
  onHoverChange,
  onFocusChange,
}: FloorplanTableNodeProps) {
  const pointerDownRef = useRef(false);
  const { isMovedTo, isMovedFrom, hasNewParty } = repair;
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
    repair
  );

  const ariaDetails = [
    table.label,
    `${seatsUsed} of ${table.capacity} Seat Cost`,
    ZONE_STYLES[table.zone]?.label ?? table.zone,
    table.wheelchairAccessible ? "wheelchair accessible" : null,
    summary?.hasPinned ? "pinned VIP" : null,
    summary?.hasElderInDraught ? "elder in doorway draught" : null,
  ]
    .filter(Boolean)
    .join(", ");

  const resolveChairFill = (
    slot: { sideColor: string; isBuffer: boolean } | undefined,
    isOverflow: boolean
  ) => {
    if (isOverflow) return "#dc2626";
    if (!slot) return "#f3efe6";
    // Keep Wheelchair Buffer bays unmistakably distinct from regular guest chairs across ALL lenses
    if (slot.isBuffer) return "#10b981";
    if (lens === "GROUPS") return slot.sideColor;
    if (lens === "FEUDS_MOVES") {
      if (isMovedTo || hasNewParty) return "#047857";
      if (isMovedFrom) return "#c27d18";
      return summary?.hasFeudMember ? "#8e2638" : "#5a6b65";
    }
    if (lens === "ACCESSIBILITY") {
      if (table.wheelchairAccessible) return "#27574c";
      if (summary?.hasPinned || summary?.hasVip) return "#8a5105";
      return "#8d9590";
    }
    return "#164e44";
  };

  return (
    <g
      transform={`translate(${table.x}, ${table.y})`}
      opacity={isDimmed ? 0.22 : 1}
      onPointerDown={() => {
        pointerDownRef.current = true;
      }}
      onClick={() => onSelect(table.tableId)}
      onMouseEnter={() => onHoverChange(table.tableId)}
      onMouseLeave={() => onHoverChange(null)}
      onFocus={(e) => {
        const isKeyboard = !pointerDownRef.current;
        pointerDownRef.current = false;
        let visibleMatch = false;
        try {
          visibleMatch = e.currentTarget.matches(":focus-visible");
        } catch {
          visibleMatch = isKeyboard;
        }
        if (isKeyboard || visibleMatch) {
          onFocusChange(table.tableId);
        }
      }}
      onBlur={() => {
        pointerDownRef.current = false;
        onFocusChange(null);
      }}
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
      {(hasNewParty || (lens === "FEUDS_MOVES" && isMovedTo)) && (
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

      {/* Strategy-Shift Transient Halo */}
      {isStrategyChanged && !isSelected && (
        <circle
          cx="0"
          cy="0"
          r="46"
          fill="none"
          stroke="#c27d18"
          strokeWidth="2.4"
          className="svg-shift-halo"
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
        hasNewParty ||
        (lens === "FEUDS_MOVES" && (isMovedTo || isMovedFrom))) && (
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

      {/* Sculpted Radial Banquet Chairs Hugging Perimeter */}
      {Array.from({ length: slotCount }).map((_, idx) => {
        const angleDeg = (idx / slotCount) * 360;
        const slot = seatSlots[idx];
        const isOverflow = idx >= table.capacity;
        const fill = resolveChairFill(slot, isOverflow);
        const w = slot?.isBuffer ? 14.8 : 11.4;
        const h = slot?.isBuffer ? 7.4 : 6.2;
        return (
          <g key={idx} transform={`rotate(${angleDeg})`}>
            <rect
              x={-w / 2}
              y={-42.6}
              width={w}
              height={h}
              rx={slot?.isBuffer ? 3.5 : 2.5}
              fill={fill}
              stroke={
                !slot && !isOverflow
                  ? "#c2b6a2"
                  : slot?.isBuffer
                  ? "#0d2824"
                  : "none"
              }
              strokeWidth={!slot && !isOverflow ? 1.1 : slot?.isBuffer ? 1 : 0}
              className="svg-smooth-fill"
            />
          </g>
        );
      })}

      {/* Main Round Banquet Tablecloth */}
      <circle
        cx="0"
        cy="0"
        r="32.5"
        fill={circleFill}
        stroke={isSelected ? "#0d2824" : ringStroke}
        strokeWidth={isSelected ? "3.2" : "2.3"}
        className="svg-smooth-fill"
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
            ? "#5f584d"
            : isOver
            ? "#b91c1c"
            : hasOpenSeats
            ? "#047857"
            : "#3f4944"
        }
      >
        {seatsUsed}/{table.capacity}
      </text>

      {/* Wheelchair Seal (Accessible Tables) */}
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

      {/* Pinned VIP Lock Seal */}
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

      {/* Unpinned VIP Star Seal (Visible on Access & VIP lens so all 14 VIP tables stand out) */}
      {lens === "ACCESSIBILITY" && summary?.hasVip && !summary.hasPinned && (
        <g transform="translate(-24, -24)">
          <circle
            cx="0"
            cy="0"
            r="8"
            fill="#e3b65b"
            stroke="#0d2824"
            strokeWidth="1.2"
          />
          <path
            d="M0 -4.2 L1.2 -1.4 L4.2 -1.1 L1.9 0.9 L2.6 3.9 L0 2.3 L-2.6 3.9 L-1.9 0.9 L-4.2 -1.1 L-1.2 -1.4 Z"
            fill="#0d2824"
          />
        </g>
      )}

      {/* Draught-Exposed Elder Warning Seal + Micro Label */}
      {summary?.hasElderInDraught && (
        <g transform="translate(0, 45)">
          <rect
            x="-26"
            y="-8"
            width="52"
            height="16"
            rx="8"
            fill="#b91c1c"
            stroke="#fffdf9"
            strokeWidth="1.3"
          />
          <text
            x="0"
            y="3"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="800"
            fill="#ffffff"
          >
            COLD ELDER
          </text>
        </g>
      )}
    </g>
  );
}
