import type { Box } from "@mapez/client-core";
import { Math as CesiumMath, Rectangle } from "cesium";

/** The south-west and the north-east corner of an area, each as `[lat, lng]` in degrees. */
export type Bounds = readonly [
  southWest: readonly [lat: number, lng: number, ...more: readonly unknown[]],
  northEast: readonly [lat: number, lng: number, ...more: readonly unknown[]],
];

const inWorld = (lng: number): number =>
  CesiumMath.toDegrees(CesiumMath.negativePiToPi(CesiumMath.toRadians(lng)));

/**
 * Makes a rectangle for the tiles of CesiumJS, with longitudes from -180 to 180. One that goes across
 * 180 degrees has all longitudes, since CesiumJS would leave out what is on the other side.
 */
export function rectangleOf([[south, west], [north, east]]: Bounds): Rectangle {
  const [from, to] = [inWorld(west), inWorld(east)];
  return east - west >= 360 || from > to
    ? Rectangle.fromDegrees(-180, south, 180, north)
    : Rectangle.fromDegrees(from, south, to, north);
}

/** The corners of an area that a server says, if it does. */
export const boundsOf = (box: Box | undefined): Bounds | undefined =>
  box && [
    [box[1], box[0]],
    [box[3], box[2]],
  ];
