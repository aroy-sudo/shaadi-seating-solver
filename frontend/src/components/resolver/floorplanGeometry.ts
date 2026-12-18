import type {
  FloorplanGeoJSONView,
  HallBoundaryFeature,
  SeatingPlanView,
  SeatAssignmentView,
  TableAssignmentSummaryView,
  TableFeature,
  ZoneFeature,
} from "@/lib/resolverTypes";

export interface MetricBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  widthM: number;
  heightM: number;
  svgWidth: number;
  svgHeight: number;
  padPx: number;
  scalePxPerM: number;
}

export function computeMetricBounds(
  hall: HallBoundaryFeature | undefined,
  tables: TableFeature[],
  zones: ZoneFeature[],
  svgWidth = 960,
  svgHeight = 680,
  padPx = 46
): MetricBounds {
  const xs: number[] = [];
  const ys: number[] = [];

  if (hall) {
    for (const [x, y] of hall.geometry.coordinates[0] ?? []) {
      xs.push(x);
      ys.push(y);
    }
  }
  for (const t of tables) {
    for (const [x, y] of t.geometry.coordinates[0] ?? []) {
      xs.push(x);
      ys.push(y);
    }
  }
  for (const z of zones) {
    if (z.geometry.type === "Polygon") {
      for (const [x, y] of z.geometry.coordinates[0] ?? []) {
        xs.push(x);
        ys.push(y);
      }
    } else {
      xs.push(z.geometry.coordinates[0]);
      ys.push(z.geometry.coordinates[1]);
    }
  }

  const minX = xs.length ? Math.min(...xs) : 0;
  const maxX = xs.length ? Math.max(...xs) : 14;
  const minY = ys.length ? Math.min(...ys) : 0;
  const maxY = ys.length ? Math.max(...ys) : 12;

  const widthM = Math.max(2, maxX - minX);
  const heightM = Math.max(2, maxY - minY);
  const usableW = Math.max(100, svgWidth - padPx * 2);
  const usableH = Math.max(100, svgHeight - padPx * 2);
  const scalePxPerM = Math.min(usableW / widthM, usableH / heightM);

  return {
    minX,
    maxX,
    minY,
    maxY,
    widthM,
    heightM,
    svgWidth,
    svgHeight,
    padPx,
    scalePxPerM,
  };
}

/** Projects metric hall coordinates [x_m, y_m] (Y-up SRID=0) to centered SVG [px, py] (Y-down). */
export function metricToSvg(
  xM: number,
  yM: number,
  bounds: MetricBounds
): [number, number] {
  const contentW = bounds.widthM * bounds.scalePxPerM;
  const contentH = bounds.heightM * bounds.scalePxPerM;
  const offsetX = (bounds.svgWidth - contentW) / 2;
  const offsetY = (bounds.svgHeight - contentH) / 2;

  const sx = offsetX + (xM - bounds.minX) * bounds.scalePxPerM;
  const sy = offsetY + (bounds.maxY - yM) * bounds.scalePxPerM;
  return [Number(sx.toFixed(2)), Number(sy.toFixed(2))];
}

/** Inverse projection for interactive pointer dragging in metric meters. */
export function svgDeltaToMetricDelta(
  dxPx: number,
  dyPx: number,
  bounds: MetricBounds
): [number, number] {
  return [
    dxPx / Math.max(bounds.scalePxPerM, 1e-6),
    -dyPx / Math.max(bounds.scalePxPerM, 1e-6),
  ];
}

export function polygonCentroidMetric(coords: number[][]): [number, number] {
  const ring =
    coords.length > 1 &&
    coords[0][0] === coords[coords.length - 1][0] &&
    coords[0][1] === coords[coords.length - 1][1]
      ? coords.slice(0, -1)
      : coords;
  if (ring.length === 0) return [0, 0];
  let sx = 0;
  let sy = 0;
  for (const [x, y] of ring) {
    sx += x;
    sy += y;
  }
  return [sx / ring.length, sy / ring.length];
}

export function polygonRadiusMetric(coords: number[][], center: [number, number]): number {
  let maxR = 0.65;
  for (const [x, y] of coords) {
    const d = Math.hypot(x - center[0], y - center[1]);
    if (d > maxR) maxR = d;
  }
  return maxR;
}

export function ringToSvgPoints(ring: number[][], bounds: MetricBounds): string {
  return ring
    .map(([x, y]) => {
      const [sx, sy] = metricToSvg(x, y, bounds);
      return `${sx},${sy}`;
    })
    .join(" ");
}

export function resolveGuestSeatMetricXY(
  guest: SeatAssignmentView,
  table: TableFeature,
  tableSummary: TableAssignmentSummaryView | undefined
): [number, number] {
  if (guest.seat_xy && guest.seat_xy.length >= 2) {
    return [guest.seat_xy[0], guest.seat_xy[1]];
  }
  const positions =
    tableSummary?.chair_positions?.length
      ? tableSummary.chair_positions
      : table.properties.chair_positions;
  if (positions && guest.seat_index >= 1 && guest.seat_index <= positions.length) {
    return positions[guest.seat_index - 1];
  }
  const ring = table.geometry.coordinates[0] ?? [];
  const [cx, cy] = polygonCentroidMetric(ring);
  const r = polygonRadiusMetric(ring, [cx, cy]);
  const cap = Math.max(1, table.properties.capacity);
  const angle = (2 * Math.PI * (guest.seat_index - 1)) / cap;
  return [cx + (r + 0.38) * Math.cos(angle), cy + (r + 0.38) * Math.sin(angle)];
}

export function translatePolygonRing(
  ring: number[][],
  dxM: number,
  dyM: number
): number[][] {
  return ring.map(([x, y]) => [
    Number((x + dxM).toFixed(3)),
    Number((y + dyM).toFixed(3)),
  ]);
}

export function extractFloorplanParts(fp: FloorplanGeoJSONView | null) {
  if (!fp) {
    return {
      hall: undefined as HallBoundaryFeature | undefined,
      zones: [] as ZoneFeature[],
      tables: [] as TableFeature[],
    };
  }
  let hall: HallBoundaryFeature | undefined;
  const zones: ZoneFeature[] = [];
  const tables: TableFeature[] = [];
  for (const feat of fp.features) {
    const kind = feat.properties?.feature_kind;
    if (kind === "HALL_BOUNDARY") hall = feat as HallBoundaryFeature;
    else if (kind === "ZONE") zones.push(feat as ZoneFeature);
    else if (kind === "TABLE") tables.push(feat as TableFeature);
  }
  return { hall, zones, tables };
}

export function buildPlanTableMap(plan: SeatingPlanView | null) {
  const map = new Map<string, TableAssignmentSummaryView>();
  if (!plan) return map;
  for (const tbl of plan.tables) {
    map.set(tbl.table_id, tbl);
  }
  return map;
}
