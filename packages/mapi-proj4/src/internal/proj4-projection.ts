import { aroundPoles, type MapEdge, type Rings, unwrapRings } from "@mapez/geometry";
import type { ContainerPoint, LatLngAlt } from "@mapez/mapi";
import proj4 from "proj4";
import type { ProjectedShape, ProjectShapeOptions, UnprojectOptions } from "../types.js";
import { conversionOf } from "./conversion.js";
import { centralMeridian, metersPerUnit, numberOf } from "./definition.js";
import { edgeOf } from "./edge.js";
import { definitionFor } from "./known-systems.js";
import { type Conversion, correctOneSided, NOWHERE, type Pair } from "./one-sided.js";

const RADIANS = Math.PI / 180;

/** Where a repeating projection puts a pole that is infinitely far away: well off the map. */
const NEARLY_A_POLE = 89.9;

/** Where a conic one puts it. There, the way to the pole is much longer. */
const NEARLY_A_FAR_POLE = 85;

/**
 * How far from the edge of the map another datum can move a position to the
 * other side of it, in degrees at the equator: 2 kilometers.
 */
const DATUM_SHIFT = 0.02;
/** The same close to a pole, where longitudes are close to each other. */
const FURTHEST_SHIFT = 10;

/** Further away than this, in any unit, is the far side of the earth on a map that cannot show it. */
const TOO_FAR = 1e9;

/**
 * How far from a point its place can be when it is projected again, in parts of
 * the radius of the earth: 10 meters. The two directions of Robinson, which
 * proj4 reads from a table, are up to 2.4 meters apart.
 */
const CHECK_TOLERANCE = 1.6e-6;

/** The same for a projection in degrees. */
const CHECK_TOLERANCE_DEGREES = 1e-4;

/** What rounding does to a longitude or latitude at its limit, in degrees. */
const ROUNDING = 1e-9;

/** Parses a projection, turning the bare strings proj4 throws into `Error`s. */
function parseProjection(projection: string): InstanceType<typeof proj4.Proj> {
  try {
    return new proj4.Proj(definitionFor(projection));
  } catch (cause) {
    throw new Error(`Unknown projection "${projection}"`, { cause });
  }
}

/** {@link CHECK_TOLERANCE} in the units of the projection. */
function checkTolerance(projection: object): number {
  if (Reflect.get(projection, "projName") === "longlat") {
    return CHECK_TOLERANCE_DEGREES;
  }
  const radius = numberOf(projection, "a") ?? 6378137;
  return (CHECK_TOLERANCE * radius) / (numberOf(projection, "to_meter") ?? 1);
}

/** Brings a longitude within 180 degrees. One at the 180° line stays on its side. */
function within180(lng: number): number {
  if (Math.abs(lng) <= 180) {
    return lng;
  }
  return Math.abs(lng) <= 180 + ROUNDING ? Math.sign(lng) * 180 : lng - 360 * Math.round(lng / 360);
}

/** The longitude in the middle of a shape. */
function middleLongitude(lngLats: ArrayLike<number>): number {
  let [min, max] = [Infinity, -Infinity];
  for (let i = 0; i < lngLats.length; i += 2) {
    const lng = lngLats[i] ?? 0;
    if (lng < min) min = lng;
    if (lng > max) max = lng;
  }
  return (min + max) / 2;
}

/** Where a projection is looked at to see if it repeats: degrees from its central meridian. */
const MERIDIANS = [-150, -90, -30, 30, 60, 90, 150];
const PARALLELS = [-60, -30, 0, 30, 60];

/**
 * Measures how far apart two copies of the world sit along x. A projection
 * wraps when it maps the equator to a line with x proportional to longitude,
 * and all parallels to horizontal lines, as cylindrical and pseudo-cylindrical
 * projections do (Web Mercator, plate carrée, Mollweide, Robinson). Other
 * projections, such as polar, conic and transverse ones, do not wrap and give
 * `undefined`. Some of them have such an equator, but no other such parallel.
 */
function measureWorldWidth({ forward }: Conversion, lng0: number): number | undefined {
  const [centerX] = forward(0, lng0);
  const step = (forward(0, lng0 + 90)[0] - centerX) / 90;
  const tolerance = Math.abs(step) * 1e-7;
  if (!(step > 0 && step < Infinity)) {
    return undefined;
  }
  const wraps = PARALLELS.every((lat) => {
    const [, centerY] = forward(lat, lng0);
    return MERIDIANS.every((lng) => {
      const [x, y] = forward(lat, lng0 + lng);
      const isProportional = lat !== 0 || Math.abs(x - centerX - step * lng) <= tolerance;
      return isProportional && Math.abs(y - centerY) <= tolerance;
    });
  });
  return wraps ? step * 360 : undefined;
}

/**
 * A map projection of proj4js, to project positions and shapes with once and
 * show them on any number of viewports. Give it to {@link Proj4Mapi} as the
 * `projection` of a viewport.
 *
 * @example
 * ```ts
 * import { Proj4Mapi, Proj4Projection } from "@mapez/mapi-proj4";
 *
 * const projection = new Proj4Projection("EPSG:3857");
 * const shape = projection.projectShape([170, -10, -170, -10, -170, -20, 170, -20, 170, -10]);
 *
 * // For each tile, such as one that a WMS server is asked for:
 * const mapi = new Proj4Mapi({ projectedBounds: bbox, width: 256, height: 256, projection });
 * for (const { scaleX, offsetX, scaleY, offsetY } of shape ? mapi.placementsOf(shape.bounds) : []) {
 *   for (let i = 0; i < shape.points.length; i += 2) {
 *     context.lineTo(
 *       shape.points[i] * scaleX + offsetX,
 *       shape.points[i + 1] * scaleY + offsetY,
 *     );
 *   }
 * }
 * ```
 */
export class Proj4Projection {
  /** The definition that it was made with. */
  readonly definition: string;
  /**
   * The width of the world in the units of the projection, if the projection
   * repeats it to the left and right. Otherwise `undefined`.
   */
  readonly worldWidth: number | undefined;
  /**
   * How many meters a unit of the projection has, such as for the scale of a
   * map: `1` for meters, and `0.3048…` for feet. For degrees, it is that of one
   * at the equator, `111319.49…`, as OGC defines it.
   *
   * It is the size on the map. How much the map itself stretches the earth, as
   * Web Mercator does far from the equator, is not in it.
   */
  readonly metersPerUnit: number;
  readonly #parsed: InstanceType<typeof proj4.Proj>;
  readonly #conversion: Conversion;
  /** The edge, once it was asked for. */
  #edge: { readonly found: MapEdge | undefined } | undefined;
  readonly #lng0: number;
  /** The x of the central meridian, in the middle of the world. */
  readonly #centerX: number;
  readonly #checkTolerance: number;
  /** Positions before they are written as a shape. Grows with the largest shape. */
  #scratch = new Float64Array(1024);

  /**
   * @param definition - Any definition proj4 accepts: a registered code
   * (`"EPSG:3857"`), a PROJ string or WKT. Some more systems are known by their
   * code: `CRS:84`, `EPSG:102100`, `EPSG:3395`, `EPSG:3832`, `EPSG:32661`,
   * `EPSG:32761`, `EPSG:3413`, `EPSG:3031`, `EPSG:3995`, `EPSG:5070`,
   * `EPSG:3978` and `EPSG:3035`. They are not registered with proj4, and what
   * you register for such a code goes first.
   * @throws Error if proj4 does not recognise it.
   */
  constructor(definition: string) {
    const parsed = parseProjection(definition);
    this.definition = definition;
    this.#parsed = parsed;
    this.#conversion = correctOneSided(parsed, conversionOf(parsed));
    this.metersPerUnit = metersPerUnit(parsed);
    this.#lng0 = centralMeridian(parsed);
    this.worldWidth = measureWorldWidth(this.#conversion, this.#lng0);
    [this.#centerX] = this.#conversion.forward(0, this.#lng0);
    this.#checkTolerance = checkTolerance(parsed);
  }

  /**
   * Where the map ends. A shape has to be cut there, or it is torn, or covers
   * all of the map: with `cutArea` or `cutLines` of `@mapez/geometry`.
   *
   * - **A meridian,** opposite of the middle of the map, for projections that
   *   show all of the earth: those that repeat it, conic ones, and some others.
   *   If {@link Proj4Projection.worldWidth} has a number, only a map that shows
   *   the world once needs to be cut.
   * - **A circle** for all others. It is around what they show, such as half of
   *   the earth in an orthographic one, and leaves out what is stretched more
   *   than 30 times as much as the middle, or what proj4 does not calculate
   *   right. For a rotated pole, it is about half of the earth.
   * - **`undefined`** if neither fits, such as for `+proj=tmerc +approx`, which
   *   only works in a narrow strip.
   *
   * It is measured when it is asked for the first time, which takes up to about
   * 30 milliseconds.
   *
   * @example
   * ```ts
   * import { cutArea } from "@mapez/geometry";
   *
   * const projection = new Proj4Projection("EPSG:3413");
   * const parts = projection.edge ? cutArea(area, projection.edge) : [area];
   * const shapes = parts.map(({ lngLats, ringEnds }) => projection.projectShape(lngLats, ringEnds));
   * ```
   */
  get edge(): MapEdge | undefined {
    this.#edge ??= {
      found: edgeOf(
        this.#parsed,
        { ...this.#conversion, tolerance: this.#checkTolerance },
        this.worldWidth !== undefined,
      ),
    };
    return this.#edge.found;
  }

  /**
   * Projects a position, as proj4 does. The far side of the earth has no point
   * in a projection that does not show it, such as a gnomonic one.
   *
   * @param latLngAlt - The position. `alt` is ignored.
   * @returns The point in the units of the projection, with `y` growing
   * upwards. Not finite if the projection has no place for the position.
   */
  project({ lat, lng }: LatLngAlt): ContainerPoint {
    const [x, y] = this.#conversion.forward(lat, lng);
    return { x, y };
  }

  /**
   * Projects many positions, as {@link Proj4Projection.project} does for one.
   * Each is on its own: to keep the parts of a line or an area together, there
   * is {@link Proj4Projection.projectShape}.
   *
   * @param lngLats - The positions: longitude, latitude, longitude, latitude and
   * so on.
   * @param out - An array to write the points into, as long as `lngLats`. It can
   * be `lngLats` itself. Without it, a new one is made.
   * @returns `out`, with x, y, x, y and so on in the units of the projection.
   * Not finite for a position that the projection has no place for, or that is
   * not finite itself.
   *
   * @example
   * ```ts
   * const projection = new Proj4Projection("EPSG:3413");
   * projection.projectPositions([-45, 80, 0, 75]); // Float64Array: x, y, x, y
   * ```
   */
  projectPositions(
    lngLats: ArrayLike<number>,
    out: Float64Array = new Float64Array(lngLats.length),
  ): Float64Array {
    const { forward } = this.#conversion;
    for (let i = 0; i < lngLats.length; i += 2) {
      const [lng, lat] = [lngLats[i] ?? Number.NaN, lngLats[i + 1] ?? Number.NaN];
      // proj4 throws for these.
      const point = Number.isFinite(lng) && Number.isFinite(lat) ? forward(lat, lng) : NOWHERE;
      out[i] = point[0];
      out[i + 1] = point[1];
    }
    return out;
  }

  /**
   * Finds the place of a point: the other direction of {@link Proj4Projection.project}.
   *
   * In a projection that repeats the world, a point in another copy of it has
   * the same place as in the first one. So the longitude is always from -180 to
   * 180: a little to the east of the 180° line it is -170, and not 190. Where
   * 180 and -180 are the same point, such as in polar and conic projections, it
   * can be either of them.
   *
   * @param point - The point in the units of the projection, with `y` growing
   * upwards.
   * @returns The place, or `undefined` if the point is nowhere on the earth,
   * such as in the corner of a map in Mollweide.
   *
   * @example
   * ```ts
   * const projection = new Proj4Projection("EPSG:5041");
   * projection.unproject({ x: 2_000_000, y: 1_000_000 }); // { lat: 81.0…, lng: 0 }
   * ```
   */
  unproject({ x, y }: ContainerPoint): LatLngAlt | undefined {
    const [lng, lat] = this.#placeOf(x, y, true);
    return Number.isNaN(lat) ? undefined : { lat, lng };
  }

  /**
   * Finds the places of many points, as {@link Proj4Projection.unproject} does
   * for one.
   *
   * @param points - The points: x, y, x, y and so on.
   * @param out - An array to write the places into, as long as `points`. It can
   * be `points` itself. Without it, a new one is made.
   * @param options - Whether to check that the points are on the map.
   * @returns `out`, with longitude, latitude, longitude, latitude and so on.
   * Both are `NaN` for a point that is nowhere on the earth.
   *
   * @example
   * The positions of a shapefile, whose `.prj` has the definition:
   * ```ts
   * const projection = new Proj4Projection(prj);
   * projection.unprojectPositions(points, points, { check: false });
   * ```
   */
  unprojectPositions(
    points: ArrayLike<number>,
    out: Float64Array = new Float64Array(points.length),
    { check = true }: UnprojectOptions = {},
  ): Float64Array {
    for (let i = 0; i < points.length; i += 2) {
      const [lng, lat] = this.#placeOf(points[i] ?? Number.NaN, points[i + 1] ?? Number.NaN, check);
      out[i] = lng;
      out[i + 1] = lat;
    }
    return out;
  }

  /** The longitude and latitude of a point, or `NOWHERE`. */
  #placeOf(x: number, y: number, check: boolean): Pair {
    // proj4 throws for these.
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return NOWHERE;
    }
    const inWorld = this.#inFirstWorld(x);
    const [lng, lat] = this.#conversion.inverse(inWorld, y);
    if (!Number.isFinite(lng) || !(Math.abs(lat) <= 90 + ROUNDING)) {
      return NOWHERE;
    }
    const place = [within180(lng), Math.max(-90, Math.min(90, lat))] as const;
    if (check) {
      // proj4 gives a place at the edge of the map for many points that are beside it.
      const [againX, againY] = this.#conversion.forward(place[1], lng);
      if (!(Math.hypot(this.#apart(againX, inWorld), againY - y) <= this.#checkTolerance)) {
        return NOWHERE;
      }
    }
    return place;
  }

  /**
   * How far apart two x are. In a projection that repeats the world, the two
   * edges of the map are the same meridian, and proj4 projects it to one of
   * them. So the x on the opposite side counts too. It is not one `worldWidth`
   * away where the edge is a curve, such as in Mollweide.
   */
  #apart(again: number, x: number): number {
    const apart = Math.abs(again - x);
    return this.worldWidth === undefined
      ? apart
      : Math.min(apart, Math.abs(2 * this.#centerX - again - x));
  }

  /** Moves the x of a point in another copy of the world to the first one. */
  #inFirstWorld(x: number): number {
    const { worldWidth } = this;
    if (worldWidth === undefined) {
      return x;
    }
    const worlds = (x - this.#centerX) / worldWidth;
    if (Math.abs(worlds) <= 0.5) {
      return x;
    }
    // Rounding must not move the edge of the world to the other side.
    return Math.abs(worlds) <= 0.5 + ROUNDING
      ? this.#centerX + (Math.sign(worlds) * worldWidth) / 2
      : x - Math.round(worlds) * worldWidth;
  }

  /**
   * Projects a shape as one piece, also across the 180° line. In a projection
   * that repeats the world, each position is placed the short way from the one
   * before it, so 170 to -170 and 170 to 190 are the same 20 degrees. A step
   * along a pole is taken as it is written, which lets data go around a pole
   * along the edge of the map. In a ring that only goes around the earth by
   * that, it is the short way too, such as in a sector that ends at the pole.
   * For data without the way along the edge, there is
   * {@link ProjectShapeOptions.isArea}.
   *
   * In a projection that does not repeat the world, cut the shape at
   * {@link Proj4Projection.edge} first. What is at the edge then stays on its
   * side. On a conic map with a pole that is infinitely far away, a shape with
   * that pole ends 5 degrees before it.
   *
   * @param lngLats - The positions of all rings after each other: longitude,
   * latitude, longitude, latitude and so on. The first ring is the outline.
   * @param ringEnds - The number of positions up to the end of each ring.
   * Without it, there is one ring.
   * @param out - An array to write the points into, as long as `lngLats`.
   * Without it, a new one is made.
   * @param options - Whether the shape is an area.
   * @returns The shape, or `undefined` if the projection cannot show all of it.
   * @throws RangeError if `out` is too short for the way along a pole.
   */
  projectShape(
    lngLats: ArrayLike<number>,
    ringEnds: ArrayLike<number> = [lngLats.length / 2],
    out?: Float32Array,
    { isArea = false }: ProjectShapeOptions = {},
  ): ProjectedShape | undefined {
    const points = this.#scratchFor(lngLats.length);
    if (this.worldWidth === undefined) {
      points.set(lngLats);
      const positions = points.subarray(0, lngLats.length);
      const shape = this.#projectPositions({ lngLats: positions, ringEnds }, out);
      if (shape) {
        return shape;
      }
      points.set(lngLats);
      let isFar = false;
      for (let i = 1; i < lngLats.length; i += 2) {
        const lat = points[i] ?? 0;
        if (Math.abs(lat) > NEARLY_A_FAR_POLE) {
          points[i] = Math.sign(lat) * NEARLY_A_FAR_POLE;
          isFar = true;
        }
      }
      if (!isFar || this.edge?.type !== "meridian") {
        return undefined;
      }
    } else {
      unwrapRings({ lngLats, ringEnds }, points);
      const filled = isArea
        ? this.#aroundPoles({ lngLats: points.subarray(0, lngLats.length), ringEnds })
        : undefined;
      if (filled) {
        if (out && out.length < filled.lngLats.length) {
          throw new RangeError(
            `out needs ${filled.lngLats.length} numbers with the way along the pole, got ${out.length}`,
          );
        }
        return this.#projectPositions(filled, out);
      }
    }
    return this.#projectPositions({ lngLats: points.subarray(0, lngLats.length), ringEnds }, out);
  }

  /** An array for this many numbers. */
  #scratchFor(length: number): Float64Array {
    if (this.#scratch.length < length) {
      this.#scratch = new Float64Array(length * 2);
    }
    return this.#scratch;
  }

  #aroundPoles(rings: Rings): Rings | undefined {
    const { forward, inverse } = this.#conversion;
    return aroundPoles(rings, {
      edge: this.#lng0 + 180,
      latitudeBetween: (from, to, part) => {
        // All parallels are horizontal here, so the latitude only depends on y.
        const [fromY, toY] = [forward(from, this.#lng0)[1], forward(to, this.#lng0)[1]];
        const y = fromY + (toY - fromY) * part;
        // A pole can be infinitely far away, and proj4 throws for that.
        const lat = Number.isFinite(y) ? inverse(this.#centerX, y)[1] : Number.NaN;
        return Number.isFinite(lat) ? lat : from + (to - from) * part;
      },
    });
  }

  /** Projects rings whose longitudes go on past 180°. */
  #projectPositions(
    { lngLats, ringEnds }: Rings,
    out: Float32Array = new Float32Array(lngLats.length),
  ): ProjectedShape | undefined {
    const { length } = lngLats;
    const points = this.#scratchFor(length);
    let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
    const middle = this.worldWidth === undefined ? 0 : middleLongitude(lngLats);
    for (let i = 0; i < length; i += 2) {
      const [x, y] = this.#projectUnwrapped(lngLats[i] ?? 0, lngLats[i + 1] ?? 0, middle);
      if (!(Math.abs(x) < TOO_FAR && Math.abs(y) < TOO_FAR)) {
        return undefined;
      }
      points[i] = x;
      points[i + 1] = y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    for (let i = 0; i < length; i += 2) {
      out[i] = (points[i] ?? 0) - minX;
      out[i + 1] = (points[i + 1] ?? 0) - minY;
    }
    return { points: out, ringEnds, bounds: [minX, minY, maxX, maxY] };
  }

  /**
   * Projects a longitude into the copy of the world that it is in, such as 190
   * into the next. One between two of them is in that where most of the shape
   * is: only on the equator, all projections have both edges at the same point.
   */
  #projectUnwrapped(lng: number, lat: number, middle: number): Pair {
    const { worldWidth } = this;
    const { forward } = this.#conversion;
    if (worldWidth === undefined) {
      return this.#projectOnSide(lat, lng);
    }
    const world = Math.round((lng - this.#lng0) / 360 - Math.sign(lng - middle) * ROUNDING);
    const inWorld = lng - world * 360;
    let [x, y] = this.#projectOnSide(lat, inWorld);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      [x, y] = forward(Math.sign(lat) * NEARLY_A_POLE, inWorld);
    }
    return [x + world * worldWidth, y];
  }

  /**
   * Projects a position. One at the edge of the map stays on its side: another
   * datum can move it over the edge, and proj4 then puts it on the other side.
   */
  #projectOnSide(lat: number, lng: number): Pair {
    const { forward } = this.#conversion;
    const point = forward(lat, lng);
    const beside = lng - this.#lng0;
    const toEdge = Math.abs(Math.abs(beside) - 180);
    if (!(toEdge < FURTHEST_SHIFT)) {
      return point;
    }
    const near = Math.min(FURTHEST_SHIFT, DATUM_SHIFT / Math.cos(lat * RADIANS));
    if (toEdge >= near) {
      return point;
    }
    // The way goes on from two positions that are too far from the edge for that.
    const side = Math.sign(beside);
    const inner = forward(lat, this.#lng0 + side * (180 - near));
    const before = forward(lat, this.#lng0 + side * (180 - 2 * near));
    const step = [inner[0] - before[0], inner[1] - before[1]] as const;
    const jump = Math.hypot(point[0] - inner[0], point[1] - inner[1]);
    if (!(jump > 4 * Math.hypot(...step) + this.#checkTolerance)) {
      return point;
    }
    const part = (Math.abs(beside) - 180 + near) / near;
    return [inner[0] + step[0] * part, inner[1] + step[1] * part];
  }
}
