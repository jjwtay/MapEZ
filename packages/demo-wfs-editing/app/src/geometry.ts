/** Corners of shapes in degrees, longitude first, as GeoJSON and WFS have them. */
import type { WfsFeature } from "@map-worker/wfs";

export type Geometry = NonNullable<WfsFeature["geometry"]>;
export type Position = readonly number[];
export type Box = readonly [west: number, south: number, east: number, north: number];

const isSame = (a: Position, b: Position): boolean => a[0] === b[0] && a[1] === b[1];

/** All positions, one after the other. A ring has its first one at the end again. */
function positionsOf(geometry: Geometry): readonly Position[] {
  switch (geometry.type) {
    case "Point":
      return [geometry.coordinates];
    case "MultiPoint":
    case "LineString":
      return geometry.coordinates;
    case "MultiLineString":
    case "Polygon":
      return geometry.coordinates.flat();
    case "MultiPolygon":
      return geometry.coordinates.flat(2);
  }
}

/** The corners in a box, each of them once. */
export function cornersIn(
  geometry: Geometry,
  [west, south, east, north]: Box,
): readonly Position[] {
  const found = new Map<string, Position>();
  for (const position of positionsOf(geometry)) {
    const [x = Number.NaN, y = Number.NaN] = position;
    if (west <= x && x <= east && south <= y && y <= north) {
      found.set(`${x},${y}`, position);
    }
  }
  return [...found.values()];
}

/** Whether a shape has a corner at exactly this place. */
export function hasCorner(geometry: Geometry, corner: Position): boolean {
  return positionsOf(geometry).some((position) => isSame(position, corner));
}

/** The shape with a corner at another place. */
export function moveCorner(geometry: Geometry, from: Position, to: Position): Geometry {
  const point = (position: Position): Position => (isSame(position, from) ? to : position);
  const line = (positions: readonly Position[]): readonly Position[] => positions.map(point);
  switch (geometry.type) {
    case "Point":
      return { ...geometry, coordinates: point(geometry.coordinates) };
    case "MultiPoint":
    case "LineString":
      return { ...geometry, coordinates: line(geometry.coordinates) };
    case "MultiLineString":
    case "Polygon":
      return { ...geometry, coordinates: geometry.coordinates.map(line) };
    case "MultiPolygon":
      return { ...geometry, coordinates: geometry.coordinates.map((part) => part.map(line)) };
  }
}

type LatLng = [latitude: number, longitude: number];
type Lines = readonly (readonly Position[])[];

/** The rings of polygons as Leaflet has them, which is latitude first. */
export function toLatLngs(polygons: readonly Lines[]): LatLng[][][] {
  return polygons.map((rings) => rings.map((ring) => ring.map(([x = 0, y = 0]): LatLng => [y, x])));
}
