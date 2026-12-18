import { describe, expect, it } from "vitest";
import {
  computeMetricBounds,
  metricToSvg,
  polygonCentroidMetric,
  resolveGuestSeatMetricXY,
  svgDeltaToMetricDelta,
  translatePolygonRing,
} from "./floorplanGeometry";
import type { HallBoundaryFeature, SeatAssignmentView, TableFeature } from "@/lib/resolverTypes";

describe("floorplanGeometry metric projection", () => {
  const hall: HallBoundaryFeature = {
    type: "Feature",
    id: "hall-1",
    geometry: {
      type: "Polygon",
      coordinates: [[[0, 0], [14, 0], [14, 12], [0, 12], [0, 0]]],
    },
    properties: { feature_kind: "HALL_BOUNDARY", event_id: "ev-1" },
  };

  const table: TableFeature = {
    type: "Feature",
    id: "t1",
    geometry: {
      type: "Polygon",
      coordinates: [[[2, 2], [4, 2], [4, 4], [2, 4], [2, 2]]],
    },
    properties: {
      feature_kind: "TABLE",
      table_id: "t1",
      table_code: "T01",
      capacity: 6,
      wheelchair_accessible: true,
      pillar_blocked_stage: false,
      dist_stage_m: 4,
      dist_buffet_m: 6,
      dist_exit_m: 5,
      dist_washroom_m: 7,
      dist_speaker_m: 9,
      crowd_congestion_score: 0.2,
      chair_positions: [
        [4.2, 3.0],
        [3.0, 4.2],
      ],
    },
  };

  it("flips metric Y-up coordinates into SVG Y-down consistently", () => {
    const bounds = computeMetricBounds(hall, [table], []);
    const [, yBottom] = metricToSvg(0, 0, bounds);
    const [, yTop] = metricToSvg(0, 12, bounds);
    expect(yBottom).toBeGreaterThan(yTop);

    const [dxM, dyM] = svgDeltaToMetricDelta(bounds.scalePxPerM, -bounds.scalePxPerM, bounds);
    expect(dxM).toBeCloseTo(1, 3);
    expect(dyM).toBeCloseTo(1, 3);
  });

  it("resolves exact seat_xy when present and perimeter fallback when missing", () => {
    const guestWithXY: SeatAssignmentView = {
      guest_id: "g1",
      full_name: "Meera",
      party_id: "p1",
      family_name: "Kapoor",
      side: "BRIDE",
      vip_tier: "V_VIP",
      is_wheelchair: false,
      is_elderly: false,
      seat_weight: 1,
      seat_index: 1,
      seat_xy: [4.2, 3.0],
    };
    expect(resolveGuestSeatMetricXY(guestWithXY, table, undefined)).toEqual([4.2, 3.0]);

    const guestFallback: SeatAssignmentView = {
      ...guestWithXY,
      guest_id: "g2",
      seat_index: 4,
      seat_xy: null,
    };
    const [fx, fy] = resolveGuestSeatMetricXY(guestFallback, table, undefined);
    const centroid = polygonCentroidMetric(table.geometry.coordinates[0]);
    expect(centroid).toEqual([3, 3]);
    expect(Math.hypot(fx - centroid[0], fy - centroid[1])).toBeGreaterThan(1.1);
  });

  it("translates polygon vertices by metric offset", () => {
    const moved = translatePolygonRing(table.geometry.coordinates[0], 1.5, -0.5);
    expect(moved[0]).toEqual([3.5, 1.5]);
    expect(moved[2]).toEqual([5.5, 3.5]);
  });
});
