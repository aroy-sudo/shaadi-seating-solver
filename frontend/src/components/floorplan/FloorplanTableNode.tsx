"use client";

import React, { useRef } from "react";
import type { Table } from "@/lib/contracts";
import type { TableOccupancySummary } from "@/lib/seatingUtils";
import { ZONE_STYLES } from "@/lib/theme";
import {
  getTableVisualStyle,
  type FloorplanLens,
  type MappingRole,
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
  mappingRole?: MappingRole | null;
  onSelect: (tableId: string) => void;
  onHoverChange: (tableId: string | null) => void;
  onFocusChange: (tableId: string | null) => void;
}

const ARC_RADIUS = 38;
const ARC_CIRCUMFERENCE = 2 * Math.PI * ARC_RADIUS;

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
  mappingRole = null,
  onSelect,
  onHoverChange,
  onFocusChange,
}: FloorplanTableNodeProps) {
  const pointerDownRef = useRef(false);
  const { isMovedTo, isMovedFrom, hasNewParty } = repair;
  const seatsUsed = summary?.seatsUsed ?? 0;
  const capacity = Math.max(1, table.capacity);
  const openSeats = Math.max(0, capacity - seatsUsed);
  const isOver = seatsUsed > capacity;
  const fillFraction = Math.min(1, seatsUsed / capacity);
  const arcDashOffset = ARC_CIRCUMFERENCE * (1 - fillFraction);

  const { ringStroke, circleFill } = getTableVisualStyle(
    table,
    summary,
    lens,
    repair
  );

  const showWheelchairSeal =
    lens === "ACCESSIBILITY"
      ? table.wheelchairAccessible
      : (summary?.wheelchairsCount ?? 0) > 0;

  const ariaDetails = [
    table.label,
    `${seatsUsed} of ${capacity} chairs filled`,
    ZONE_STYLES[table.zone]?.label ?? table.zone,
    table.wheelchairAccessible ? "wheelchair accessible" : null,
    summary?.hasPinned ? "pinned VIP" : null,
    summary?.hasElderInDraught ? "elder near cold entrance" : null,
    mappingRole === "VALID_TARGET" ? "valid drop target for mapping family" : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <g
      transform={`translate(${table.x}, ${table.y})`}
      opacity={isDimmed || mappingRole === "INVALID_TARGET" ? 0.24 : 1}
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
      className="cursor-pointer outline-none svg-smooth-fill"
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
      {/* Pulse Beacon on Newly Seated / Moved Destination */}
      {(hasNewParty || (lens === "FEUDS_MOVES" && isMovedTo)) && (
        <circle
          cx="0"
          cy="0"
          r="46"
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
          r="45"
          fill="none"
          stroke="#c27d18"
          strokeWidth="2.2"
          className="svg-shift-halo"
        />
      )}

      {/* Spotlight Search Match Ring */}
      {isSpotlighted && (
        <circle
          cx="0"
          cy="0"
          r="47"
          fill="none"
          stroke="#c27d18"
          strokeWidth="3"
        />
      )}

      {/* Interactive Click-to-Map Family Target / Source Halo */}
      {mappingRole === "VALID_TARGET" && (
        <>
          {isHovered && (
            <circle cx="0" cy="0" r="43" fill="#047857" fillOpacity="0.14" />
          )}
          <circle
            cx="0"
            cy="0"
            r="46"
            fill="none"
            stroke="#047857"
            strokeWidth={isHovered ? "3.4" : "2.4"}
            strokeDasharray={isHovered ? undefined : "5 3"}
          />
        </>
      )}

      {mappingRole === "SOURCE" && (
        <circle
          cx="0"
          cy="0"
          r="46"
          fill="none"
          stroke="#c27d18"
          strokeWidth="2.8"
          strokeDasharray="5 3"
        />
      )}

      {/* Keyboard Focus Ring */}
      {isFocused && (
        <circle
          cx="0"
          cy="0"
          r="48"
          fill="none"
          stroke="#c27d18"
          strokeWidth="3"
        />
      )}

      {/* Selected / Hover / Move Perimeter Halo */}
      {(isSelected ||
        isHovered ||
        hasNewParty ||
        (lens === "FEUDS_MOVES" && (isMovedTo || isMovedFrom))) && (
        <circle
          cx="0"
          cy="0"
          r="44.5"
          fill="none"
          stroke={
            isSelected
              ? "#0d2824"
              : isMovedTo || hasNewParty
              ? "#047857"
              : "#c27d18"
          }
          strokeWidth={isSelected ? "3" : "2"}
          strokeDasharray={isSelected ? undefined : "5 3"}
        />
      )}

      {/* Smooth Occupancy Gauge Track + Fill Arc */}
      <circle
        cx="0"
        cy="0"
        r={ARC_RADIUS}
        fill="none"
        stroke="#e8e2d7"
        strokeWidth="4.2"
      />
      {seatsUsed > 0 && (
        <circle
          cx="0"
          cy="0"
          r={ARC_RADIUS}
          fill="none"
          stroke={isSelected ? "#0d2824" : ringStroke}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={ARC_CIRCUMFERENCE}
          strokeDashoffset={arcDashOffset}
          transform="rotate(-90)"
          className="svg-smooth-fill"
        />
      )}

      {/* Clean Calm Tabletop Disc */}
      <circle
        cx="0"
        cy="0"
        r="32"
        fill={circleFill}
        stroke={isSelected ? "#0d2824" : "#ded7ca"}
        strokeWidth={isSelected ? "2" : "1"}
        className="svg-smooth-fill"
      />

      {/* Centered Table ID & Calm Exception/Capacity Text */}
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
        fontSize={openSeats > 0 || isOver ? "11.5" : "11"}
        fontWeight={openSeats > 0 || isOver ? "700" : "600"}
        className="font-mono tabular-nums"
        fill={
          seatsUsed === 0
            ? "#5f584d"
            : isOver
            ? "#b91c1c"
            : openSeats > 0
            ? "#047857"
            : "#6a645a"
        }
      >
        {seatsUsed === 0
          ? "empty"
          : isOver
          ? `${seatsUsed}/${capacity}!`
          : openSeats > 0
          ? `${openSeats} open`
          : "full"}
      </text>

      {/* Wheelchair Seal (shown on active WC tables, or all 17 in Access & VIP view) */}
      {showWheelchairSeal && (
        <g transform="translate(26, -26)">
          <circle
            cx="0"
            cy="0"
            r="8"
            fill="#047857"
            stroke="#fffdf9"
            strokeWidth="1.4"
          />
          <circle cx="0" cy="-3" r="1.3" fill="#ffffff" />
          <path
            d="M-0.5 -1 V1.6 H2.2 L3.2 4 M-1.5 0.5 A2.8 2.8 0 1 0 1.5 3.8"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Pinned VIP Seal */}
      {summary?.hasPinned && (
        <g transform="translate(-26, -26)">
          <circle
            cx="0"
            cy="0"
            r="8"
            fill="#c27d18"
            stroke="#fffdf9"
            strokeWidth="1.4"
          />
          <rect x="-3" y="-1" width="6" height="4.8" rx="1" fill="#ffffff" />
          <path
            d="M-1.8 -1 V-2.5 A1.8 1.8 0 0 1 1.8 -2.5 V-1"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.35"
          />
        </g>
      )}

      {/* Unpinned VIP Star (shown in Access & VIP view) */}
      {lens === "ACCESSIBILITY" && summary?.hasVip && !summary.hasPinned && (
        <g transform="translate(-26, -26)">
          <circle
            cx="0"
            cy="0"
            r="7.5"
            fill="#e3b65b"
            stroke="#0d2824"
            strokeWidth="1.1"
          />
          <path
            d="M0 -3.8 L1.1 -1.3 L3.8 -1 L1.7 0.8 L2.4 3.5 L0 2.1 L-2.4 3.5 L-1.7 0.8 L-3.8 -1 L-1.1 -1.3 Z"
            fill="#0d2824"
          />
        </g>
      )}

      {/* Draught-Exposed Elder Warning Pill */}
      {summary?.hasElderInDraught && (
        <g transform="translate(0, 51)">
          <rect
            x="-24"
            y="-7.5"
            width="48"
            height="15"
            rx="7.5"
            fill="#b91c1c"
            stroke="#fffdf9"
            strokeWidth="1.3"
          />
          <text
            x="0"
            y="2.8"
            textAnchor="middle"
            fontSize="8"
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
