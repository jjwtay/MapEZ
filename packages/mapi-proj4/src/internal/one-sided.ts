import { centralMeridian, numberOf } from "./definition.js";

const RADIANS = Math.PI / 180;

/** Two numbers: x and y, or longitude and latitude. */
export type Pair = readonly [number, number];

/** What there is no place or no point for. */
export const NOWHERE: Pair = [Number.NaN, Number.NaN];

/** The two directions of a projection. A result that is not finite means that there is none. */
export interface Conversion {
  readonly forward: (lat: number, lng: number) => Pair;
  readonly inverse: (x: number, y: number) => Pair;
}

/** The cosine of 90 degrees, with what rounding does to it. */
const QUARTER_TURN = 1e-10;

/**
 * How close to the middle of the map proj4 does not find a place, in parts of
 * the radius of the earth: a millimeter.
 */
const MIDDLE = 2e-10;

/** What proj4 needs help with for a projection, in units of the projection. */
interface View {
  /** The cosine of the angle from the middle of the map to the horizon, if there is one. */
  readonly horizon?: number;
  /** Where the sky begins on a tilted map. */
  readonly skyY: number;
  readonly middle: Pair;
}

function viewOf(projection: object, unit: number): View | undefined {
  const names: unknown = Reflect.get(projection, "names");
  const read = (key: string) => numberOf(projection, key) ?? 0;
  if (!Array.isArray(names)) {
    return undefined;
  }
  if (names.includes("gnom")) {
    return {
      horizon: QUARTER_TURN,
      skyY: Infinity,
      middle: [read("x0") / unit, read("y0") / unit],
    };
  }
  if (names.includes("vandg")) {
    return { skyY: Infinity, middle: [read("x0") / unit, read("y0") / unit] };
  }
  if (names.includes("tpers")) {
    // proj4 has the sine of the tilt as sw, and the radius of the earth as a part of the distance
    // from its middle to the camera as rp. It does not use x_0 and y_0.
    const sine = read("sw");
    return {
      horizon: read("rp"),
      skyY: sine > 0 ? read("h") / sine / unit : Infinity,
      middle: [0, 0],
    };
  }
  return undefined;
}

/**
 * Corrects proj4 for the projections that show one side of the earth and have
 * no check for it: the gnomonic one, and the tilted perspective of a satellite.
 * In them, proj4 also gives a point to what is behind the horizon or behind the
 * camera, and does not find the place in the middle of the map. It does not find
 * that in Van der Grinten either. All other projections stay as they are, also
 * the orthographic and the geostationary one, which have such a check.
 *
 * `@mapez/leaflet-proj4` has the same in its `one-sided.ts`: change both.
 */
export function correctOneSided(projection: object, conversion: Conversion): Conversion {
  const unit = numberOf(projection, "to_meter") ?? 1;
  const view = viewOf(projection, unit);
  if (view === undefined) {
    return conversion;
  }
  const { horizon, skyY, middle } = view;
  const lat0 = numberOf(projection, "lat0") ?? 0;
  const [sin0, cos0] = [Math.sin(lat0), Math.cos(lat0)];
  const lng0 = centralMeridian(projection);
  const beside = (MIDDLE * (numberOf(projection, "a") ?? 6378137)) / unit;
  const inverse = (x: number, y: number): Pair => {
    const isMiddle = Math.hypot(x - middle[0], y - middle[1]) < beside;
    return isMiddle ? conversion.inverse(middle[0] + beside, middle[1]) : conversion.inverse(x, y);
  };
  if (horizon === undefined) {
    return { forward: conversion.forward, inverse };
  }
  return {
    forward: (lat, lng) => {
      const [sin, cos] = [Math.sin(lat * RADIANS), Math.cos(lat * RADIANS)];
      if (!(sin0 * sin + cos0 * cos * Math.cos((lng - lng0) * RADIANS) > horizon)) {
        return NOWHERE;
      }
      const point = conversion.forward(lat, lng);
      return point[1] < skyY ? point : NOWHERE;
    },
    inverse,
  };
}
