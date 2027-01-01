import type { FeatureGeometry, GeometryPosition } from "@mapez/client-core";
import type { ArcGISFeatureLayer } from "../types.js";
import type { Values } from "./values.js";

type Ring = readonly GeometryPosition[];

const isPosition = (value: unknown): value is GeometryPosition =>
  Array.isArray(value) && typeof value[0] === "number" && typeof value[1] === "number";

const isPath = (value: unknown): value is Ring =>
  Array.isArray(value) && value.length > 0 && value.every(isPosition);

const pathsOf = (value: unknown): readonly Ring[] =>
  Array.isArray(value) ? value.filter(isPath) : [];

/** Whether a ring goes to the left, as the holes of ArcGIS do. */
function isHole(ring: Ring): boolean {
  let area = 0;
  for (const [index, [x, y]] of ring.entries()) {
    const [nextX, nextY] = ring[index + 1] ?? [x, y];
    area += x * nextY - nextX * y;
  }
  return area > 0;
}

function isInside([x, y]: GeometryPosition, ring: Ring): boolean {
  let result = false;
  for (const [index, [x1, y1]] of ring.entries()) {
    const [x2, y2] = ring[index + 1] ?? [x1, y1];
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) {
      result = !result;
    }
  }
  return result;
}

/** Puts each hole to the ring around it. ArcGIS has them in one list. */
function areaOf(rings: readonly Ring[]): FeatureGeometry | undefined {
  const areas: Ring[][] = [];
  const holes: Ring[] = [];
  for (const ring of rings) {
    if (isHole(ring)) {
      holes.push(ring);
    } else {
      areas.push([ring]);
    }
  }
  for (const hole of holes) {
    const around = areas.find(([ring]) => hole[0] && ring && isInside(hole[0], ring));
    if (around) {
      around.push(hole);
    } else {
      areas.push([hole]);
    }
  }
  const [first, ...others] = areas;
  if (!first) {
    return undefined;
  }
  return others.length === 0
    ? { type: "Polygon", coordinates: first }
    : { type: "MultiPolygon", coordinates: areas };
}

/** What the kinds of geometry of ArcGIS are. */
export const SHAPES: Readonly<Record<string, ArcGISFeatureLayer["shapes"]>> = {
  esriGeometryPoint: "points",
  esriGeometryMultipoint: "points",
  esriGeometryPolyline: "lines",
  esriGeometryPolygon: "areas",
};

/** The shape of a feature as GeoJSON, or `undefined` for one that has none. */
export function geometryOf({ x, y, points, paths, rings }: Values): FeatureGeometry | undefined {
  if (typeof x === "number" && typeof y === "number") {
    return { type: "Point", coordinates: [x, y] };
  }
  if (isPath(points)) {
    return { type: "MultiPoint", coordinates: points };
  }
  const lines = pathsOf(paths);
  return lines.length > 0
    ? { type: "MultiLineString", coordinates: lines }
    : areaOf(pathsOf(rings));
}
