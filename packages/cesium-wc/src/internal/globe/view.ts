import type { Box, PerspectiveView } from "@mapez/client-core";
import { Cartesian3 } from "cesium";
import type { Ground } from "./ground.js";
import { horizonOf, sidesOf } from "./projector.js";
import { edgesOf, pixelAt, type Sight } from "./sight.js";
import { type Plane, sideOf } from "./tracks.js";

const RADIANS = Math.PI / 180;
/** How many meters a degree has at the equator. */
const DEGREE = 6_378_137 * RADIANS;
/** What is this far beyond the canvas is loaded too, as a part of it. */
const MARGIN = 0.1;
/** Places of a box, in a grid. */
const PARTS = [0, 0.25, 0.5, 0.75, 1];
/** Around a pole, a degree of longitude has no length. */
const NARROWEST = 0.05;

const clamp = (value: number, from: number, to: number): number =>
  Math.min(to, Math.max(from, value));

/** The place in a box of a globe that is the closest to another place. All are in degrees. */
function closestIn(
  [west, south, east, north]: Box,
  lng: number,
  lat: number,
): readonly [lng: number, lat: number] {
  const turnsTo = (meridian: number): number => {
    const turn = Math.abs(meridian - lng) % 360;
    return Math.min(turn, 360 - turn);
  };
  const isBetween = [0, 360, -360].some((turn) => lng + turn >= west && lng + turn <= east);
  if (isBetween) {
    return [lng, clamp(lat, south, north)];
  }
  const meridian = turnsTo(west) < turnsTo(east) ? west : east;
  const turn = turnsTo(meridian) * RADIANS;
  // The great circle that meets the meridian at a right angle does so further to the pole.
  const closest = Math.atan2(Math.sin(lat * RADIANS), Math.cos(lat * RADIANS) * Math.cos(turn));
  return [meridian, clamp(closest / RADIANS, south, north)];
}

/** Says how large the world is where the camera of a scene sees it. */
export function viewOf(
  sight: Sight,
  ground: Ground,
  base: number,
  isShownAt: PerspectiveView["isShownAt"],
): PerspectiveView {
  const edges = edgesOf(sight, MARGIN);
  const sides = sidesOf(sight, ground);
  const horizon = ground.isRound ? horizonOf(sight, ground, base).plane : undefined;
  const { maximumRadius } = ground.ellipsoid;
  const placeOf = (lng: number, lat: number): Cartesian3 =>
    ground.placeOf(lng, lat, base, new Cartesian3());

  /** The size of a pixel at the closest place of a box, in meters. */
  const pixelOn = (box: Box, side: number): number | undefined => {
    const { eye, place } = sight;
    if (!ground.isRound) {
      const [west, south, east, north] = box;
      const from = placeOf(west, south);
      const to = placeOf(east, north);
      const closest = new Cartesian3(
        from.x,
        clamp(eye.y, from.y + side, to.y + side),
        clamp(eye.z, from.z, to.z),
      );
      return pixelAt(sight, Cartesian3.distance(closest, eye));
    }
    const closest = placeOf(...closestIn(box, place.longitude / RADIANS, place.latitude / RADIANS));
    return horizon && sideOf(horizon, closest.x, closest.y, closest.z) < 0
      ? undefined
      : pixelAt(sight, Cartesian3.distance(closest, eye));
  };

  /** Whether the canvas can have some of a box. */
  const isSeen = ([west, south, east, north]: Box, side: number): boolean => {
    const places = PARTS.flatMap((x) =>
      PARTS.map((y) => placeOf(west + (east - west) * x, south + (north - south) * y)),
    );
    // Between the places of the grid, a globe is higher than they are.
    const step = (Math.max(east - west, north - south) * RADIANS) / (PARTS.length - 1);
    const bulge = ground.isRound ? maximumRadius * (1 - Math.cos(step / Math.SQRT2)) : 0;
    const reach = ([a, b, c]: Plane): number => -bulge * Math.hypot(a, b, c);
    return edges.every((plane) => {
      const limit = reach(plane);
      return places.some(({ x, y, z }) => sideOf(plane, x, y + side, z) >= limit);
    });
  };

  return {
    resolutionIn: (box) => {
      const pixels = sides.flatMap((side) => {
        const pixel = pixelOn(box, side);
        return pixel !== undefined && isSeen(box, side) ? [pixel] : [];
      });
      if (pixels.length === 0) {
        return undefined;
      }
      const narrow = ground.isRound ? Math.cos(((box[1] + box[3]) / 2) * RADIANS) : 1;
      return Math.min(...pixels) / (DEGREE * Math.max(NARROWEST, narrow));
    },
    isShownAt,
  };
}
