/**
 * Finds where the map of a projection ends.
 *
 * It is measured with the projection itself: which places it finds again, how
 * much it stretches them, and where places beside each other are far apart on
 * the map. So it is also right for projections that an application has added to
 * proj4, and for what proj4 calculates less exactly than it could.
 */
import type { MapEdge } from "@mapez/geometry";
import { centralMeridian, numberOf } from "./definition.js";
import type { Conversion, Pair } from "./one-sided.js";

const RADIANS = Math.PI / 180;

/** A map that stretches a place this many times more than its middle has come to its edge. */
const MOST_STRETCHED = 30;

/** How far apart two places can be on the map, in parts of what the stretch between them allows. */
const TORN = 4;

/**
 * How close a place has to be found again, in degrees. Oblique projections of an
 * ellipsoid have a small tear on the other side of the earth, which needs no
 * cut: there, two places up to about 100 kilometers apart have the same point.
 */
const FOUND = 1;

/** The distance in which it is measured how much the map stretches a place, in degrees. */
const NEAR = 1e-3;

/** Directions in which it is looked, so close that what is stretched without end is not missed. */
const DIRECTIONS = 180;

/** Steps to the outside, in degrees, and how often the last one is halved. */
const STEP = 5;
const HALVINGS = 7;

/** A circle that is smaller than this, in degrees, shows no map. */
const SMALLEST = 1;

/**
 * Transverse Mercator works up to the same distance from its central meridian
 * everywhere, so the middle of the circle can be any place on it. From 30
 * degrees north, the circle reaches far over the north pole, which UTM is used
 * close to, and to more than 45 degrees south.
 */
const TRANSVERSE_MIDDLE = 30;
/** With less than this, in degrees, it only works in a strip, which is no circle. */
const TRANSVERSE_SMALLEST = 60;
const TRANSVERSE = ["tmerc", "etmerc", "utm", "Fast_Transverse_Mercator"];
/** The northing of the equator in systems for the south is more than this, in meters. */
const SOUTHERN = 5e6;

/**
 * Where a projection is looked at to see if it is only torn opposite of its
 * middle. That itself is not one of them: proj4 does not find it in Van der Grinten.
 */
const PARALLELS = [-75, -60, -45, -30, -15, 5, 15, 30, 45, 60, 75];
const BESIDE_EDGE = 179.9;
const MERIDIANS = [
  -BESIDE_EDGE,
  ...Array.from({ length: 23 }, (_, i) => 15 * i - 165),
  BESIDE_EDGE,
];

interface Place {
  readonly lng: number;
  readonly lat: number;
}

/** What the map has at a place. */
interface Spot {
  readonly point: Pair;
  /** The units that a degree has there. */
  readonly stretch: number;
  /** The side on which the second of two others is, as seen from the first. It changes where a map is folded. */
  readonly side: number;
}

const apart = ([ax, ay]: Pair, [bx, by]: Pair): number => Math.hypot(bx - ax, by - ay);

/** Removes what the way over radians does to a number of degrees. */
const rounded = (degrees: number): number => Math.round(degrees * 1e12) / 1e12;

/** The degrees between two places. */
function distance(a: Place, b: Place): number {
  const [lat, lng] = [((b.lat - a.lat) * RADIANS) / 2, ((b.lng - a.lng) * RADIANS) / 2];
  const square =
    Math.sin(lat) ** 2 + Math.cos(a.lat * RADIANS) * Math.cos(b.lat * RADIANS) * Math.sin(lng) ** 2;
  return (2 * Math.asin(Math.min(1, Math.sqrt(square)))) / RADIANS;
}

/** The place that is so many degrees away from another one. */
function placeFrom({ lng, lat }: Place, radius: number, direction: number): Place {
  const [sin0, cos0] = [Math.sin(lat * RADIANS), Math.cos(lat * RADIANS)];
  const [beside, up] = [Math.sin(radius * RADIANS), Math.cos(radius * RADIANS)];
  const [x, y] = [beside * Math.sin(direction * RADIANS), beside * Math.cos(direction * RADIANS)];
  const along = cos0 * up - sin0 * y;
  return {
    lng: lng + Math.atan2(x, along) / RADIANS,
    lat: Math.atan2(sin0 * up + cos0 * y, Math.hypot(x, along)) / RADIANS,
  };
}

/** A projection, and how far a point can be from that of the place that is found for it. */
interface Measured extends Conversion {
  readonly tolerance: number;
}

/** Looks at a place, with two others that are {@link NEAR} it. It gives nothing if the map does not show it. */
function spotAt(
  { forward, inverse, tolerance }: Measured,
  place: Place,
  others: readonly [Place, Place],
): Spot | undefined {
  const point = forward(place.lat, place.lng);
  if (!Number.isFinite(point[0]) || !Number.isFinite(point[1])) {
    return undefined;
  }
  const [lng, lat] = inverse(...point);
  if (
    !(distance({ lng, lat }, place) <= FOUND) ||
    !(apart(point, forward(lat, lng)) <= tolerance)
  ) {
    return undefined;
  }
  const [first, second] = others.map((other): Pair => {
    const [x, y] = forward(other.lat, other.lng);
    return [x - point[0], y - point[1]];
  });
  if (!first || !second) {
    return undefined;
  }
  const stretch = Math.max(Math.hypot(...first), Math.hypot(...second)) / NEAR;
  const side = Math.sign(first[0] * second[1] - first[1] * second[0]);
  return Number.isFinite(stretch) ? { point, stretch, side } : undefined;
}

/** Whether two places that are so many degrees apart are too far from each other on the map. */
const isTorn = (a: Spot, b: Spot, degrees: number): boolean =>
  apart(a.point, b.point) > TORN * Math.max(a.stretch, b.stretch) * degrees;

/** Whether a projection shows all of the earth, and is torn at the meridian opposite of its middle only. */
function isCutAtMeridian(conversion: Measured, lng0: number): boolean {
  let isCut = false;
  for (const lat of PARALLELS) {
    const cos = Math.cos(lat * RADIANS);
    const spots = MERIDIANS.map((beside) => {
      const lng = lng0 + beside;
      return spotAt(conversion, { lng, lat }, [
        { lng, lat: lat + NEAR },
        { lng: lng - (Math.sign(beside) * NEAR) / cos, lat },
      ]);
    });
    for (const [i, spot] of spots.entries()) {
      const before = spots[i - 1];
      const degrees = ((MERIDIANS[i] ?? 0) - (MERIDIANS[i - 1] ?? 0)) * cos;
      if (!spot || (before && isTorn(before, spot, degrees))) {
        return false;
      }
    }
    const [west, east] = [spots[0], spots.at(-1)];
    isCut ||=
      west !== undefined && east !== undefined && isTorn(west, east, 2 * (180 - BESIDE_EDGE) * cos);
  }
  return isCut;
}

/** The names of a projection in proj4. */
function isNamed(projection: object, ...names: readonly string[]): boolean {
  const own: unknown = Reflect.get(projection, "names");
  return Array.isArray(own) && names.some((name) => own.includes(name));
}

/** The place in the middle of the map. */
function middleOf(projection: object, { inverse }: Conversion): Place {
  const read = (key: string): number | undefined => numberOf(projection, key);
  if (isNamed(projection, "ob_tran")) {
    const unit = read("to_meter") ?? 1;
    const [lng, lat] = inverse((read("x0") ?? 0) / unit, (read("y0") ?? 0) / unit);
    return { lng: rounded(lng), lat: rounded(lat) };
  }
  const lat = rounded((read("lat0") ?? 0) / RADIANS);
  if (isNamed(projection, ...TRANSVERSE)) {
    const isSouthern = lat === 0 ? (read("y0") ?? 0) > SOUTHERN : lat < 0;
    return {
      lng: rounded(centralMeridian(projection)),
      lat: isSouthern ? -TRANSVERSE_MIDDLE : TRANSVERSE_MIDDLE,
    };
  }
  // Oblique Mercator replaces its central meridian by that where its middle line is at the equator.
  const own = isNamed(projection, "omerc") ? read("longc") : undefined;
  const lng =
    own === undefined
      ? centralMeridian(projection)
      : (own + (read("from_greenwich") ?? 0)) / RADIANS;
  return { lng: rounded(lng), lat };
}

/** How far around a place the map shows everything in one piece, in degrees. */
function radiusAround(conversion: Measured, middle: Place): number {
  const spotTo = (radius: number, direction: number): Spot | undefined =>
    spotAt(conversion, placeFrom(middle, radius, direction), [
      placeFrom(middle, radius + NEAR, direction),
      placeFrom(middle, radius, direction + NEAR / Math.sin(radius * RADIANS)),
    ]);
  const [middleSpot, beside] = [spotTo(SMALLEST, 0), spotTo(SMALLEST, 90)];
  if (!middleSpot || !beside) {
    return 0;
  }
  const most = MOST_STRETCHED * Math.max(middleSpot.stretch, beside.stretch);
  const isRight = ({ stretch, side }: Spot): boolean => stretch <= most && side === middleSpot.side;
  const isShown = (radius: number): boolean => {
    const degrees = (Math.sin(radius * RADIANS) * 360) / DIRECTIONS;
    // From half a step on, so that no direction is that of a small tear.
    const first = spotTo(radius, 180 / DIRECTIONS);
    let last = first;
    for (let i = 1; last && isRight(last) && i <= DIRECTIONS; i += 1) {
      const spot = i === DIRECTIONS ? first : spotTo(radius, ((i + 0.5) * 360) / DIRECTIONS);
      last = spot && !isTorn(last, spot, degrees) ? spot : undefined;
    }
    return last !== undefined && isRight(last);
  };
  let [shown, beyond] = [0, STEP];
  while (beyond < 180 && isShown(beyond)) {
    [shown, beyond] = [beyond, beyond + STEP];
  }
  for (let i = 0; i < HALVINGS; i += 1) {
    const radius = (shown + beyond) / 2;
    [shown, beyond] = isShown(radius) ? [radius, beyond] : [shown, radius];
  }
  return Math.floor(shown * 10) / 10;
}

/**
 * Where the map of a projection ends, or `undefined` if that is no meridian and no circle.
 *
 * @param conversion - The projection in both directions, and the tolerance with
 * which a point has its place.
 */
export function edgeOf(
  projection: object,
  conversion: Measured,
  isRepeating: boolean,
): MapEdge | undefined {
  const lng0 = centralMeridian(projection);
  if (isRepeating || isCutAtMeridian(conversion, lng0)) {
    const longitude = rounded(lng0 + 180);
    return { type: "meridian", longitude: longitude > 180 ? longitude - 360 : longitude };
  }
  const center = middleOf(projection, conversion);
  if (!Number.isFinite(center.lng) || !(Math.abs(center.lat) <= 90)) {
    return undefined;
  }
  const radius = radiusAround(conversion, center);
  const least = isNamed(projection, ...TRANSVERSE) ? TRANSVERSE_SMALLEST : SMALLEST;
  return radius >= least ? { type: "circle", center, radius } : undefined;
}
