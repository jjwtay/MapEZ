import type { Converter } from "proj4";

/** The two directions of a projection. A result that is not finite means that there is none. */
export interface Conversion {
  readonly forward: (lngLat: [number, number]) => number[];
  readonly inverse: (point: [number, number]) => number[];
}

const RADIANS = Math.PI / 180;

/** The cosine of 90 degrees, with what rounding does to it. */
const QUARTER_TURN = 1e-10;

/** How close to the middle of the map proj4 does not find a place, in parts of the earth's radius. */
const MIDDLE = 2e-10;

/** What proj4 needs help with for a projection, in units of the projection. */
interface View {
  /** The cosine of the angle from the middle of the map to the horizon, if there is one. */
  readonly horizon?: number;
  /** Where the sky begins on a tilted map. */
  readonly skyY: number;
  readonly middle: readonly [x: number, y: number];
}

/** Reads a number that proj4 sets for a projection, but does not type. */
function reader(projection: object): (key: string) => number | undefined {
  return (key) => {
    const value: unknown = Reflect.get(projection, key);
    return typeof value === "number" ? value : undefined;
  };
}

function viewOf(projection: object, unit: number): View | undefined {
  const read = reader(projection);
  const names: unknown = Reflect.get(projection, "names");
  if (!Array.isArray(names)) {
    return undefined;
  }
  const middle = [(read("x0") ?? 0) / unit, (read("y0") ?? 0) / unit] as const;
  if (names.includes("gnom")) {
    return { horizon: QUARTER_TURN, skyY: Infinity, middle };
  }
  if (names.includes("vandg")) {
    return { skyY: Infinity, middle };
  }
  if (names.includes("tpers")) {
    // rp is the radius of the earth as a part of the distance from its middle to the camera, and sw
    // the sine of the tilt. proj4 does not use x_0 and y_0 here.
    const sine = read("sw") ?? 0;
    const skyY = sine > 0 ? (read("h") ?? 0) / sine / unit : Infinity;
    return { horizon: read("rp") ?? 0, skyY, middle: [0, 0] };
  }
  return undefined;
}

/**
 * Corrects proj4 for the gnomonic projection and the tilted perspective of a
 * satellite. In them, it also gives a point to what is behind the horizon or
 * behind the camera, and does not find the place in the middle of the map. It
 * does not find that in Van der Grinten either. All other projections stay as
 * they are.
 *
 * `@mapez/mapi-proj4` has the same in its `one-sided.ts`: change both.
 */
export function correctOneSided(converter: Converter): Conversion {
  const { oProj: projection } = converter;
  const read = reader(projection ?? {});
  const unit = read("to_meter") ?? 1;
  const view = projection && viewOf(projection, unit);
  if (!view) {
    return converter;
  }
  const {
    horizon,
    skyY,
    middle: [middleX, middleY],
  } = view;
  const lat0 = read("lat0") ?? 0;
  const [sin0, cos0] = [Math.sin(lat0), Math.cos(lat0)];
  const lng0 = (read("long0") ?? 0) + (read("from_greenwich") ?? 0);
  const beside = (MIDDLE * (read("a") ?? 6378137)) / unit;
  const inverse = ([x, y]: [number, number]): number[] => {
    if (!(y < skyY)) {
      return [];
    }
    const isMiddle = Math.hypot(x - middleX, y - middleY) < beside;
    return converter.inverse(isMiddle ? [middleX + beside, middleY] : [x, y]);
  };
  if (horizon === undefined) {
    return { forward: converter.forward, inverse };
  }
  return {
    forward: ([lng, lat]) => {
      const [sin, cos] = [Math.sin(lat * RADIANS), Math.cos(lat * RADIANS)];
      if (!(sin0 * sin + cos0 * cos * Math.cos(lng * RADIANS - lng0) > horizon)) {
        return [];
      }
      const [x = Number.NaN, y = Number.NaN] = converter.forward([lng, lat]);
      return y < skyY ? [x, y] : [];
    },
    inverse,
  };
}
