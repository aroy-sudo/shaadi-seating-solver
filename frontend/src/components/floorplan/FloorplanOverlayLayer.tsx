"use client";

import React from "react";
import type { Table } from "@/lib/contracts";
import type {
  CompanionArc,
  FeudArc,
  FloorplanLens,
  MoveArc,
  TrimmedMoveArrow,
} from "./floorplanTypes";

interface FloorplanOverlayLayerProps {
  lens: FloorplanLens;
  feudArcs: FeudArc[];
  moveArcs: MoveArc[];
  companionArcs?: CompanionArc[];
  mappingPreview?: {
    fromTableId: string;
    toTableId: string;
    arrow: TrimmedMoveArrow;
  } | null;
  highlightedMovePartyId?: string | null;
  focusTableId?: string | null;
  addedTableIds: Set<string>;
  tablesById: Map<string, Table>;
}

/**
 * Topmost SVG vector layer rendered AFTER FloorplanTableNode items so curved
 * feud separations, animated move trails, and +NEW beacons never occlude
 * behind opaque table circles.
 */
export function FloorplanOverlayLayer({
  lens,
  feudArcs,
  moveArcs,
  companionArcs = [],
  mappingPreview = null,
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
      {/* Companion Same-Family Table Node Network (Family Sides lens on hover/selection) */}
      {!mappingPreview &&
        lens === "GROUPS" &&
        companionArcs.map((arc) => (
          <g key={arc.key} className="svg-smooth-fill" opacity="0.68">
            <path
              d={arc.arrow.pathD}
              fill="none"
              stroke={arc.color}
              strokeWidth="2.1"
              strokeDasharray="4 4"
              strokeLinecap="round"
            />
            <circle cx={arc.arrow.startX} cy={arc.arrow.startY} r="3" fill={arc.color} />
            <circle cx={arc.arrow.endX} cy={arc.arrow.endY} r="3.5" fill={arc.color} />
          </g>
        ))}

      {/* Interactive Click-to-Map Family Target Preview Arc */}
      {mappingPreview && (() => {
        const { arrow, fromTableId, toTableId } = mappingPreview;
        const mx = (arrow.startX + arrow.endX) / 2;
        const my = (arrow.startY + arrow.endY) / 2;
        const labelX = (mx + arrow.ctrlX) / 2;
        const labelY = (my + arrow.ctrlY) / 2;
        return (
          <g>
            <path
              d={arrow.pathD}
              fill="none"
              stroke="#047857"
              strokeWidth="7"
              strokeLinecap="round"
              opacity="0.18"
            />
            <path
              d={arrow.pathD}
              fill="none"
              stroke="#047857"
              strokeWidth="3.2"
              strokeLinecap="round"
              className="svg-move-flow"
              markerEnd="url(#move-arrow)"
            />
            <g transform={`translate(${labelX}, ${labelY})`}>
              <rect
                x="-38"
                y="-10"
                width="76"
                height="20"
                rx="10"
                fill="#047857"
                stroke="#fffdf9"
                strokeWidth="1.4"
              />
              <text
                x="0"
                y="3.5"
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="800"
                fill="#ffffff"
              >
                {fromTableId} → {toTableId}
              </text>
            </g>
          </g>
        );
      })()}

      {/* Calm Feud Separation Arcs (glow vibrantly when a feud table is hovered/selected) */}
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
        const quietOpacity = hasActiveMoves ? 0.1 : 0.18;

        return (
          <g key={arc.key}>
            <path
              d={arrow.pathD}
              fill="none"
              stroke="#b91c1c"
              strokeWidth={arc.emphasized ? "2.8" : "1.25"}
              strokeDasharray="6 4"
              opacity={arc.emphasized ? 0.92 : quietOpacity}
              className="svg-smooth-fill"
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

      {/* Live Animated Move Trails during Late-RSVP Chaos Repairs */}
      {lens === "FEUDS_MOVES" &&
        moveArcs.map(({ key, move, arrow }) => {
          const isEmphasized =
            highlightedMovePartyId === move.partyId ||
            focusTableId === move.fromTableId ||
            focusTableId === move.toTableId;
          const baseOpacity = isEmphasized
            ? 1
            : hasFocusFilter
            ? 0.16
            : manyMoves
            ? 0.62
            : 0.95;

          const strokeColor = isEmphasized ? "#c27d18" : "#047857";

          return (
            <g key={key} opacity={baseOpacity} className="svg-smooth-fill">
              {/* Soft guide path underneath */}
              <path
                d={arrow.pathD}
                fill="none"
                stroke={strokeColor}
                strokeWidth={isEmphasized ? "7" : "5.5"}
                strokeLinecap="round"
                opacity="0.16"
              />
              {/* Animated directional energy flow + arrowhead */}
              <path
                d={arrow.pathD}
                fill="none"
                stroke={strokeColor}
                strokeWidth={isEmphasized ? "3.8" : "2.9"}
                strokeLinecap="round"
                className="svg-move-flow"
                markerEnd={
                  isEmphasized ? "url(#move-arrow-active)" : "url(#move-arrow)"
                }
              />
            </g>
          );
        })}

      {/* Newly Seated Late-RSVP Beacons */}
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
