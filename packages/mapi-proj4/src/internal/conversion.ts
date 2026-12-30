/**
 * Converts positions with proj4, from WGS 84 and back.
 *
 * For each position, proj4 looks at the datum, the units and the prime meridian
 * again, and makes several objects. That takes longer than the formula of most
 * projections. Without a datum shift, it is all the same for every position, so
 * it is done once here, and only the formula is that of proj4.
 */
import proj4 from "proj4";
import { numberOf } from "./definition.js";
import { type Conversion, NOWHERE, type Pair } from "./one-sided.js";

type Projection = InstanceType<typeof proj4.Proj>;

const WGS84 = "EPSG:4326";

const RADIANS = Math.PI / 180;
const DEGREES = 180 / Math.PI;

/** The type of a datum in proj4 that is never shifted, since it is not known. */
const NO_DATUM = 5;

/** Up to this difference in the square of the eccentricity, proj4 takes ellipsoids as the same. */
const SAME_ELLIPSOID = 5e-11;

/** Places, as latitude and longitude, where the short way is compared with that of proj4. */
const COMPARED: readonly Pair[] = [
  [0, 0],
  [51, 7],
  [38, -97],
  [-33, 151],
  [84, 200],
  [-71, -190],
];

const pair = ([a = Number.NaN, b = Number.NaN]: readonly number[]): Pair => [a, b];

/**
 * For some places without a point, and points without a place, proj4 throws. An
 * error about numbers that are not finite is for the caller.
 */
function nowhere(a: number, b: number, error: unknown): Pair {
  if (Number.isFinite(a) && Number.isFinite(b)) {
    return NOWHERE;
  }
  throw error;
}

/** All of the way through proj4. */
function throughProj4(source: Projection, projection: Projection): Conversion {
  const converter = proj4(source, projection);
  return {
    forward: (lat, lng) => {
      try {
        return pair(converter.forward([lng, lat]));
      } catch (error) {
        return nowhere(lat, lng, error);
      }
    },
    inverse: (x, y) => {
      try {
        return pair(converter.inverse([x, y]));
      } catch (error) {
        return nowhere(x, y, error);
      }
    },
  };
}

/** Whether proj4 changes positions between the datum of WGS 84 and that of a projection. */
function isShifted(source: Projection, projection: Projection): boolean {
  const [from, to] = [source, projection].map((of) => {
    const datum: unknown = Reflect.get(of, "datum");
    return typeof datum === "object" && datum !== null ? datum : {};
  });
  if (!from || !to || numberOf(to, "datum_type") === NO_DATUM) {
    return false;
  }
  const isSameSize = ["datum_type", "a"].every((key) => numberOf(from, key) === numberOf(to, key));
  const eccentricity = Math.abs((numberOf(from, "es") ?? 0) - (numberOf(to, "es") ?? 0));
  return !isSameSize || eccentricity > SAME_ELLIPSOID;
}

/** Only the formula of a projection, its units and its prime meridian. */
function direct(projection: Projection, whole: Conversion): Conversion {
  const greenwich = numberOf(projection, "from_greenwich") ?? 0;
  if (Reflect.get(projection, "projName") === "longlat") {
    return {
      forward: (lat, lng) =>
        Number.isFinite(lat) && Number.isFinite(lng)
          ? [(lng * RADIANS - greenwich) * DEGREES, lat * RADIANS * DEGREES]
          : whole.forward(lat, lng),
      inverse: (x, y) =>
        Number.isFinite(x) && Number.isFinite(y)
          ? [(x * RADIANS + greenwich) * DEGREES, y * RADIANS * DEGREES]
          : whole.inverse(x, y),
    };
  }
  // proj4 leaves out a unit of 0.
  const unit = numberOf(projection, "to_meter") || 1;
  // Formulas write into the object that they get, so one is enough.
  const point = { x: 0, y: 0, z: 0 };
  return {
    forward: (lat, lng) => {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return whole.forward(lat, lng);
      }
      point.x = lng * RADIANS - greenwich;
      point.y = lat * RADIANS;
      point.z = 0;
      try {
        const { x, y } = projection.forward(point);
        return [x / unit, y / unit];
      } catch {
        return NOWHERE;
      }
    },
    inverse: (x, y) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        return whole.inverse(x, y);
      }
      point.x = x * unit;
      point.y = y * unit;
      point.z = 0;
      try {
        const place = projection.inverse(point);
        return [(place.x + greenwich) * DEGREES, place.y * DEGREES];
      } catch {
        return NOWHERE;
      }
    },
  };
}

const isSame = (a: Pair, b: Pair): boolean =>
  (a[0] === b[0] || (Number.isNaN(a[0]) && Number.isNaN(b[0]))) &&
  (a[1] === b[1] || (Number.isNaN(a[1]) && Number.isNaN(b[1])));

/** Whether two ways give the same numbers, to the last digit. */
const areSame = (a: Conversion, b: Conversion): boolean =>
  COMPARED.every(([lat, lng]) => {
    const point = a.forward(lat, lng);
    return (
      isSame(point, b.forward(lat, lng)) &&
      (!Number.isFinite(point[0]) ||
        !Number.isFinite(point[1]) ||
        isSame(a.inverse(...point), b.inverse(...point)))
    );
  });

/**
 * Converts with a projection, from WGS 84 and back. It takes the short way where
 * that gives the same as proj4. What else proj4 does for a definition, now or in
 * a later version, is found by comparing the two.
 */
export function conversionOf(projection: Projection): Conversion {
  const source = new proj4.Proj(WGS84);
  const whole = throughProj4(source, projection);
  if (isShifted(source, projection)) {
    return whole;
  }
  const short = direct(projection, whole);
  return areSame(short, whole) ? short : whole;
}
