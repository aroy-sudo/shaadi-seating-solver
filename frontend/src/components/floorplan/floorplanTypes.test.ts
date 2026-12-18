import { describe, expect, it } from "vitest";
import { SAMPLE_EVENT_400, SAMPLE_JOB_RESULT } from "@/lib/contracts";
import { buildTableSummaries } from "@/lib/seatingUtils";
import {
  buildCompanionArcs,
  buildFeudArcs,
  buildMappingPreviewArrow,
  buildMoveArcs,
  computeTrimmedMoveArrow,
} from "./floorplanTypes";

describe("Floorplan geometry & feud arc visibility", () => {
  const tablesById = new Map(SAMPLE_EVENT_400.tables.map((t) => [t.tableId, t]));
  const balanced = SAMPLE_JOB_RESULT.candidates.BALANCED.assignments;

  it("trims repair arrows to start and end at table perimeter rim instead of table centers", () => {
    const fromT = tablesById.get("T08")!;
    const toT = tablesById.get("T23")!;
    const arrow = computeTrimmedMoveArrow(fromT, toT, 0, false);

    const startDist = Math.hypot(arrow.startX - fromT.x, arrow.startY - fromT.y);
    const endDist = Math.hypot(arrow.endX - toT.x, arrow.endY - toT.y);
    expect(startDist).toBeGreaterThanOrEqual(38);
    expect(startDist).toBeLessThanOrEqual(45);
    expect(endDist).toBeGreaterThanOrEqual(38);
    expect(endDist).toBeLessThanOrEqual(45);
  });

  it("separates reciprocal swap arrows onto opposite arcs instead of overlapping", () => {
    const t08 = tablesById.get("T08")!;
    const t23 = tablesById.get("T23")!;
    const forward = computeTrimmedMoveArrow(t08, t23, 0, true);
    const reverse = computeTrimmedMoveArrow(t23, t08, 0, true);

    const distCtrl = Math.hypot(
      forward.ctrlX - reverse.ctrlX,
      forward.ctrlY - reverse.ctrlY
    );
    expect(distCtrl).toBeGreaterThan(40);
  });

  it("includes all 8 separated feud pairs on FEUDS_MOVES lens while emphasizing focused pair", () => {
    const arcs = buildFeudArcs(
      SAMPLE_EVENT_400,
      balanced,
      tablesById,
      "FEUDS_MOVES",
      null,
      new Set(["P005", "P006"])
    );
    expect(arcs).toHaveLength(8);
    expect(arcs.some((a) => a.emphasized)).toBe(true);
    expect(arcs.some((a) => !a.emphasized)).toBe(true);
  });

  it("offsets multiple feud arcs sharing the same two tables so lines do not overlap", () => {
    const customEvent = {
      ...SAMPLE_EVENT_400,
      parties: [
        { ...SAMPLE_EVENT_400.parties[0], partyId: "P1", mustAvoid: ["P2"] },
        { ...SAMPLE_EVENT_400.parties[1], partyId: "P2", mustAvoid: ["P1"] },
        { ...SAMPLE_EVENT_400.parties[2], partyId: "P3", mustAvoid: ["P4"] },
        { ...SAMPLE_EVENT_400.parties[3], partyId: "P4", mustAvoid: ["P3"] },
      ],
    };
    const arcs = buildFeudArcs(
      customEvent,
      { P1: "T01", P3: "T01", P2: "T05", P4: "T05" },
      tablesById,
      "FEUDS_MOVES",
      null
    );
    expect(arcs).toHaveLength(2);
    expect(arcs[0].arrow.pathD).not.toBe(arcs[1].arrow.pathD);
  });

  it("precomputes distinct move arcs for reciprocal table swaps cleanly outside render", () => {
    const moveArcs = buildMoveArcs(
      {
        newGuestsSeated: 0,
        existingGuestsMoved: 10,
        existingPartiesMoved: 2,
        escalationTriggered: false,
        moves: [
          {
            partyId: "P005",
            partyName: "Rajesh",
            size: 5,
            fromTableId: "T08",
            toTableId: "T23",
            reason: "Wheelchair",
          },
          {
            partyId: "P082",
            partyName: "Ashok",
            size: 5,
            fromTableId: "T23",
            toTableId: "T08",
            reason: "Swap",
          },
        ],
      },
      tablesById
    );
    expect(moveArcs).toHaveLength(2);
    expect(moveArcs[0].arrow.pathD).not.toBe(moveArcs[1].arrow.pathD);
  });

  it("links a focused table to nearest same-family-side tables up to the cap", () => {
    const summaries = buildTableSummaries(
      SAMPLE_EVENT_400.tables,
      SAMPLE_EVENT_400.parties,
      balanced
    );
    const arcs = buildCompanionArcs(SAMPLE_EVENT_400.tables, summaries, "T08", 4);
    expect(arcs.length).toBeGreaterThan(0);
    expect(arcs.length).toBeLessThanOrEqual(4);
    const focusGroup = summaries.get("T08")?.dominantGroup;
    for (const arc of arcs) {
      expect(arc.to.tableId).not.toBe("T08");
      expect(summaries.get(arc.to.tableId)?.dominantGroup).toBe(focusGroup);
    }
    for (let i = 1; i < arcs.length; i++) {
      expect(arcs[i].distance).toBeGreaterThanOrEqual(arcs[i - 1].distance);
    }
  });

  it("builds a mapping preview arrow only when source and destination differ", () => {
    const t05 = tablesById.get("T05")!;
    const t23 = tablesById.get("T23")!;
    expect(buildMappingPreviewArrow(t05, t05)).toBeNull();
    const preview = buildMappingPreviewArrow(t05, t23);
    expect(preview).not.toBeNull();
    expect(preview!.pathD).toContain("M ");
  });
});
