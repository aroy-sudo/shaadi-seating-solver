"use client";

import React from "react";
import type { Table } from "@/lib/contracts";
import type { FeudArc, FloorplanLens, MoveArc } from "./floorplanTypes";

interface FloorplanOverlayLayerProps {
  lens: FloorplanLens;
  feudArcs: FeudArc[];
  moveArcs: MoveArc[];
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
  moveArcs,
  highlightedMovePartyId,
  focusTableId,
  addedTableIds,
  tablesById,
}: FloorplanOverlayLayerProps) {
  const hasActiveMoves = moveArcs.length > 0;
  const manyMoves = moveArcs.length > 6;
  const hasFocusFilter = Boolean(highlightedMovePartyId || focusTableId);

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

        const { arrow } = arc;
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
              strokeWidth={arc.emphasized ? "2.8" : hasActiveMoves ? "1.2" : "1.7"}
              strokeDasharray="6 4"
              opacity={arc.emphasized ? 0.9 : hasActiveMoves ? 0.16 : 0.36}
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
        moveArcs.map(({ key, move, arrow }) => {
          const isEmphasized =
            highlightedMovePartyId === move.partyId ||
            focusTableId === move.fromTableId ||
            focusTableId === move.toTableId;
          const baseOpacity = isEmphasized
            ? 1
            : hasFocusFilter
            ? 0.2
            : manyMoves
            ? 0.54
            : 0.94;

          return (
            <path
              key={key}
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
