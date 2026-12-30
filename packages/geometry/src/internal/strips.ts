import type { MeridianEdge } from "../types.js";
import { TURN } from "./turns.js";

/**
 * How far a position can be from the edge of the map to be on it, in degrees:
 * a tenth of a meter. Files with shapes that are cut at 180 degrees can have
 * the cut a tiny bit beside it, such as at -179.99999999999991.
 */
const TOLERANCE = 1e-6;

/** The longitude in the east where the map ends, from 0 to 360. In the west it ends one turn before. */
export function eastOf({ longitude }: MeridianEdge): number {
  if (!Number.isFinite(longitude)) {
    throw new RangeError(`edge.longitude must be a finite number, got ${longitude}`);
  }
  return longitude - TURN * (Math.ceil(longitude / TURN) - 1);
}

/** A longitude, or that of the edge of the map if it is on it. */
export function snapped(lng: number, east: number): number {
  const edge = east + TURN * Math.round((lng - east) / TURN);
  return Math.abs(lng - edge) < TOLERANCE ? edge : lng;
}

/** Whether a longitude is one where the map ends. */
export const isEdge = (lng: number, east: number): boolean =>
  east + TURN * Math.round((lng - east) / TURN) === lng;

/**
 * The copy of the world that a longitude is in: `0` for that which ends at
 * `east`, and `1` for the next one. An edge is in the copy to the west of it.
 */
export const stripOf = (lng: number, east: number): number => Math.ceil((lng - east) / TURN) + 0;

/** A longitude in a copy of the world, moved to the first one. Its edges are exactly those of the map. */
export function inFirstStrip(lng: number, strip: number, east: number): number {
  const moved = lng - TURN * strip;
  if (moved > east - TOLERANCE / 2) {
    return east;
  }
  return moved < east - TURN + TOLERANCE / 2 ? east - TURN : moved;
}

type Position = readonly [lng: number, lat: number];

/** Visits both ends of each part of an edge between two positions, which is cut where the map ends. */
export function splitEdge(
  [fromLng, fromLat]: Position,
  [toLng, toLat]: Position,
  east: number,
  visit: (fromLng: number, fromLat: number, toLng: number, toLat: number) => void,
): void {
  const direction = Math.sign(toLng - fromLng);
  // Edges are counted from that at `east`. This is the first after the start, in the direction of the line.
  let count = direction * (Math.floor((direction * (fromLng - east)) / TURN) + 1);
  let [lastLng, lastLat] = [fromLng, fromLat];
  for (let lng = east + TURN * count; direction * (toLng - lng) > 0; lng = east + TURN * count) {
    const lat = fromLat + ((toLat - fromLat) * (lng - fromLng)) / (toLng - fromLng);
    visit(lastLng, lastLat, lng, lat);
    [lastLng, lastLat] = [lng, lat];
    count += direction;
  }
  visit(lastLng, lastLat, toLng, toLat);
}
