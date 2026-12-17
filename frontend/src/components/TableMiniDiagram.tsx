"use client";

import React from "react";
import type { Party, Table } from "@/lib/contracts";
import { getMacroSideColor } from "@/lib/theme";

interface TableMiniDiagramProps {
  table: Table;
  parties: Party[];
  seatsUsed: number;
  hoveredPartyId: string | null;
  onHoverParty: (partyId: string | null) => void;
}

/**
 * Interactive top-down closeup of the selected round table showing individual
 * guests and wheelchair bays colored by family party.
 */
export function TableMiniDiagram({
  table,
  parties,
  seatsUsed,
  hoveredPartyId,
  onHoverParty,
}: TableMiniDiagramProps) {
  const slots: {
    partyId: string;
    partyName: string;
    color: string;
    isBuffer: boolean;
  }[] = [];

  for (const party of parties) {
    const color = getMacroSideColor(party.group);
    for (let i = 0; i < party.size; i++) {
      slots.push({
        partyId: party.partyId,
        partyName: party.name,
        color,
        isBuffer: false,
      });
    }
    for (let b = 0; b < party.wheelchairs; b++) {
      slots.push({
        partyId: party.partyId,
        partyName: `${party.name} (Wheelchair space)`,
        color: "#047857",
        isBuffer: true,
      });
    }
  }

  const totalSlots = Math.max(table.capacity, slots.length);
  const openCount = Math.max(0, table.capacity - seatsUsed);
  const tableTint =
    table.zone === "WARM_HEATER"
      ? "#fff9ea"
      : table.zone === "DRAUGHT" || table.nearDraught
      ? "#ebf6fc"
      : "#ffffff";
  const ringColor =
    table.zone === "WARM_HEATER"
      ? "#c27d18"
      : table.zone === "DRAUGHT" || table.nearDraught
      ? "#256d8c"
      : "#7a7367";

  return (
    <div className="flex items-center gap-4 rounded-xl border border-[var(--border-subtle)] bg-[#fbf9f4] p-3">
      <svg
        viewBox="-64 -64 128 128"
        className="h-28 w-28 shrink-0 select-none"
        role="img"
        aria-label={`Seat layout preview for ${table.label}`}
      >
        {table.zone === "WARM_HEATER" && (
          <circle cx="0" cy="0" r="60" fill="#e5a229" fillOpacity="0.12" />
        )}
        {(table.zone === "DRAUGHT" || table.nearDraught) && (
          <circle cx="0" cy="0" r="60" fill="#3895bd" fillOpacity="0.12" />
        )}

        {Array.from({ length: totalSlots }).map((_, idx) => {
          const angleDeg = (idx / totalSlots) * 360;
          const slot = slots[idx];
          const isOverflow = idx >= table.capacity;
          const isHighlighted =
            hoveredPartyId !== null && slot?.partyId === hoveredPartyId;
          const isDimmed =
            hoveredPartyId !== null && slot && slot.partyId !== hoveredPartyId;

          const fill = isOverflow
            ? "#dc2626"
            : !slot
            ? "#f1ece2"
            : slot.isBuffer
            ? "#10b981"
            : slot.color;
          const w = slot?.isBuffer ? 18 : 13.5;
          const h = slot?.isBuffer ? 9.5 : 8;

          return (
            <g
              key={idx}
              transform={`rotate(${angleDeg})`}
              onMouseEnter={() => {
                if (slot) onHoverParty(slot.partyId);
              }}
              onMouseLeave={() => onHoverParty(null)}
              className={slot ? "cursor-pointer" : undefined}
            >
              <rect
                x={-w / 2}
                y={-51}
                width={w}
                height={h}
                rx={slot?.isBuffer ? 4.5 : 3}
                fill={fill}
                opacity={isDimmed ? 0.35 : 1}
                stroke={
                  isHighlighted
                    ? "#0d2824"
                    : slot?.isBuffer
                    ? "#064e3b"
                    : !slot
                    ? "#c7bba7"
                    : "none"
                }
                strokeWidth={isHighlighted ? 2 : slot?.isBuffer ? 1 : 1}
                style={{
                  transition: "fill 220ms ease, opacity 160ms ease, stroke 160ms ease",
                }}
              />
            </g>
          );
        })}

        <circle
          cx="0"
          cy="0"
          r="35"
          fill={tableTint}
          stroke={ringColor}
          strokeWidth="2.4"
        />
        <text
          x="0"
          y="-3"
          textAnchor="middle"
          fontSize="14.5"
          fontWeight="800"
          fill="#0d2824"
        >
          {table.tableId}
        </text>
        <text
          x="0"
          y="13"
          textAnchor="middle"
          fontSize="11.5"
          fontWeight="700"
          className="font-mono tabular-nums"
          fill={
            seatsUsed > table.capacity
              ? "#b91c1c"
              : openCount > 0
              ? "#047857"
              : "#4b5563"
          }
        >
          {seatsUsed}/{table.capacity}
        </text>
      </svg>

      <div className="min-w-0 flex-1 space-y-2 text-xs">
        <div className="font-semibold text-[#0d2824]">
          {openCount > 0 ? (
            <span className="text-[#047857]">
              {openCount} open chair{openCount === 1 ? "" : "s"} available
            </span>
          ) : seatsUsed > table.capacity ? (
            <span className="text-[#b91c1c]">
              Over capacity by {seatsUsed - table.capacity}
            </span>
          ) : (
            <span>Table full ({table.capacity} of {table.capacity} filled)</span>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5 text-[11px] text-[var(--ink-secondary)]">
          <span className="inline-flex items-center gap-1 rounded bg-white border border-[var(--border-subtle)] px-1.5 py-0.5">
            <span className="h-2 w-2 rounded-sm bg-[#294c7a]" />
            Family color = chair
          </span>
          <span className="inline-flex items-center gap-1 rounded bg-white border border-[var(--border-subtle)] px-1.5 py-0.5">
            <span className="h-2 w-3 rounded-sm bg-[#10b981]" />
            Green = Wheelchair Bay
          </span>
          {openCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded bg-white border border-[var(--border-subtle)] px-1.5 py-0.5">
              <span className="h-2 w-2 rounded-sm bg-[#f1ece2] border border-[#c7bba7]" />
              Empty
            </span>
          )}
        </div>

        <p className="text-[11px] text-[var(--ink-secondary)] leading-snug">
          Hover any family below to highlight their chairs around this table.
        </p>
      </div>
    </div>
  );
}
