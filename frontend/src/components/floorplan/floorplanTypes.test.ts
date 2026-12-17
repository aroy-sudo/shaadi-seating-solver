import { describe, expect, it } from "vitest";
import { SAMPLE_EVENT_400, SAMPLE_JOB_RESULT } from "@/lib/contracts";
import { buildFeudArcs, computeTrimmedMoveArrow } from "./floorplanTypes";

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
});
