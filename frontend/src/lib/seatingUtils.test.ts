import { describe, expect, it } from "vitest";
import { SAMPLE_EVENT_400, SAMPLE_JOB_RESULT } from "./contracts";
import {
  buildWhyThisTableReasons,
  canPinPartyToTable,
  computeDisruptionComparison,
  computeEventConstraintStats,
  exportSeatingCsv,
  isDraughtTable,
} from "./seatingUtils";

describe("Seam 2: seatingUtils validation, explanations, CSV & disruption math", () => {
  const balanced = SAMPLE_JOB_RESULT.candidates.BALANCED;
  const tablesById = new Map(SAMPLE_EVENT_400.tables.map((t) => [t.tableId, t]));
  const partiesById = new Map(SAMPLE_EVENT_400.parties.map((p) => [p.partyId, p]));

  it("blocks pinning a wheelchair party onto a non-wheelchairAccessible table", () => {
    const wheelchairParty = partiesById.get("P007")!; // 4 guests + 1 wheelchair = 5 seats
    const nonAccessible = SAMPLE_EVENT_400.tables.find((t) => !t.wheelchairAccessible)!;

    const result = canPinPartyToTable(
      wheelchairParty,
      nonAccessible,
      SAMPLE_EVENT_400.parties,
      balanced.assignments
    );
    expect(result.valid).toBe(false);
    expect(result.reason?.toLowerCase()).toContain("wheelchair");
  });

  it("blocks pinning onto a table where Seat Cost (size + wheelchairs) exceeds remaining capacity", () => {
    const wheelchairParty = partiesById.get("P007")!; // seatCost = 5
    // T01 has capacity 10; find a table with >= 6 seats already used by other parties
    const fullTable = SAMPLE_EVENT_400.tables.find((t) => {
      if (!t.wheelchairAccessible) return false;
      const used = SAMPLE_EVENT_400.parties
        .filter((p) => p.partyId !== wheelchairParty.partyId && balanced.assignments[p.partyId] === t.tableId)
        .reduce((s, p) => s + p.size + p.wheelchairs, 0);
      return used + 5 > t.capacity;
    })!;

    const result = canPinPartyToTable(
      wheelchairParty,
      fullTable,
      SAMPLE_EVENT_400.parties,
      balanced.assignments
    );
    expect(result.valid).toBe(false);
    expect(result.reason?.toLowerCase()).toContain("capacity");
  });

  it("blocks pinning onto a table that holds a bidirectional mustAvoid feud party", () => {
    // P005 (Rajesh Uncle) avoids P006 (Vikram Uncle); check table where P006 sits
    const rajesh = partiesById.get("P005")!;
    const vikramTid = balanced.assignments["P006"];
    const vikramTable = tablesById.get(vikramTid)!;

    const result = canPinPartyToTable(
      rajesh,
      vikramTable,
      SAMPLE_EVENT_400.parties,
      balanced.assignments
    );
    expect(result.valid).toBe(false);
    expect(result.reason?.toLowerCase()).toContain("feud");
  });

  it("builds human-readable reasons for pinned wheelchair elder parties", () => {
    const dada = partiesById.get("P001")!;
    const t05 = tablesById.get("T05")!;
    const members = SAMPLE_EVENT_400.parties.filter(
      (p) => balanced.assignments[p.partyId] === "T05"
    );

    const reasons = buildWhyThisTableReasons(
      dada,
      t05,
      members,
      partiesById,
      balanced.assignments
    );
    expect(reasons.some((r) => r.toLowerCase().includes("pinned"))).toBe(true);
    expect(reasons.some((r) => r.toLowerCase().includes("wheelchair"))).toBe(true);
    expect(reasons.some((r) => r.toLowerCase().includes("warm"))).toBe(true);
  });

  it("exports CSV with header plus one row per seated party totaling 400 guests", () => {
    const csv = exportSeatingCsv(SAMPLE_EVENT_400, balanced);
    const lines = csv.trim().split("\n");
    expect(lines).toHaveLength(1 + SAMPLE_EVENT_400.parties.length);
    expect(lines[0]).toContain("Seat Cost");
    expect(csv).toContain("P001");
    expect(csv).toContain("Dada & Dadi");
  });

  it("computes moves saved between minimal patch and full BALANCED re-solve", () => {
    const base = { P001: "T01", P002: "T02", P003: "T03" };
    const patch = { P001: "T01", P002: "T04", P003: "T03", P999: "T05" };
    const full = { P001: "T02", P002: "T04", P003: "T01", P999: "T05" };
    const parties = [
      { ...partiesById.get("P001")!, size: 2 },
      { ...partiesById.get("P002")!, size: 4 },
      { ...partiesById.get("P003")!, size: 3 },
      { ...partiesById.get("P003")!, partyId: "P999", size: 5 },
    ];

    const diff = computeDisruptionComparison(
      patch,
      full,
      base,
      parties,
      new Set(["P999"])
    );
    expect(diff.patchPartiesMoved).toBe(1);
    expect(diff.fullResolvePartiesMoved).toBe(3);
    expect(diff.partiesSaved).toBe(2);
    expect(diff.patchGuestsMoved).toBe(4);
    expect(diff.guestsSaved).toBe(5);
  });

  it("supports Live AWS LATE_RSVP responses where counterfactual BALANCED assignments are absent", () => {
    const base = { P001: "T01", P002: "T02", P003: "T03" };
    const patch = { P001: "T01", P002: "T04", P003: "T03", P999: "T05" };
    const parties = [
      { ...partiesById.get("P001")!, size: 2 },
      { ...partiesById.get("P002")!, size: 4 },
      { ...partiesById.get("P003")!, size: 3 },
      { ...partiesById.get("P003")!, partyId: "P999", size: 5 },
    ];

    const diff = computeDisruptionComparison(
      patch,
      null,
      base,
      parties,
      new Set(["P999"])
    );
    expect(diff.patchPartiesMoved).toBe(1);
    expect(diff.patchGuestsMoved).toBe(4);
    expect(diff.fullResolvePartiesMoved).toBeNull();
    expect(diff.partiesSaved).toBeNull();
    expect(diff.guestsSaved).toBeNull();
  });

  it("computes accurate thermal scarcity (180 warm seats vs 229 elder seat cost) and draught elder count", () => {
    const stats = computeEventConstraintStats(SAMPLE_EVENT_400, balanced);
    expect(stats.totalGuests).toBe(400);
    expect(stats.totalWheelchairs).toBe(8);
    expect(stats.warmSeatsCapacity).toBe(180);
    expect(stats.elderSeatCost).toBe(229);
    expect(stats.warmDeficit).toBe(49);
    expect(stats.totalFeudPairs).toBe(8);
    expect(stats.eldersInDraughtCount).toBe(1);
    expect(stats.firstDraughtElderTableId).toBe("T38");
    expect(isDraughtTable(tablesById.get("T38")!)).toBe(true);
    expect(isDraughtTable(tablesById.get("T05")!)).toBe(false);
  });
});
