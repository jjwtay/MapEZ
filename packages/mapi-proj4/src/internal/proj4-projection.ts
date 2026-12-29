import type { ContainerPoint, LatLngAlt } from "@mapez/mapi";
import proj4, { type Converter } from "proj4";
import type { ProjectedShape } from "../types.js";
import { unwrapRing } from "./unwrap.js";

const WGS84 = "EPSG:4326";

/** Where a repeating projection puts a pole that is infinitely far away: well off the map. */
const NEARLY_A_POLE = 89.9;

/** Further away than this, in any unit, is the far side of the earth on a map that cannot show it. */
const TOO_FAR = 1e9;

/** Parses a projection, turning the bare strings proj4 throws into `Error`s. */
function parseProjection(projection: string): InstanceType<typeof proj4.Proj> {
  try {
    return new proj4.Proj(projection);
  } catch (cause) {
    throw new Error(`Unknown projection "${projection}"`, { cause });
  }
}

/** The projection's central meridian in degrees. proj4 sets it but does not type it. */
function centralMeridian(projection: object): number {
  return "long0" in projection && typeof projection.long0 === "number"
    ? (projection.long0 * 180) / Math.PI
    : 0;
}

function forward(converter: Converter, lat: number, lng: number): readonly [number, number] {
  const [x = Number.NaN, y = Number.NaN] = converter.forward([lng, lat]);
  return [x, y];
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
function measureWorldWidth(converter: Converter, lng0: number): number | undefined {
  const [centerX] = forward(converter, 0, lng0);
  const step = (forward(converter, 0, lng0 + 90)[0] - centerX) / 90;
  const tolerance = Math.abs(step) * 1e-7;
  if (!(step > 0 && step < Infinity)) {
    return undefined;
  }
  const wraps = PARALLELS.every((lat) => {
    const [, centerY] = forward(converter, lat, lng0);
    return MERIDIANS.every((lng) => {
      const [x, y] = forward(converter, lat, lng0 + lng);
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
  readonly #converter: Converter;
  readonly #lng0: number;
  /** Positions before they are written as a shape. Grows with the largest shape. */
  #scratch = new Float64Array(1024);

  /**
   * @param definition - Any definition proj4 accepts: a registered code
   * (`"EPSG:3857"`), a PROJ string or WKT.
   * @throws Error if proj4 does not recognise it.
   */
  constructor(definition: string) {
    const parsed = parseProjection(definition);
    this.definition = definition;
    this.#converter = proj4(WGS84, parsed);
    this.#lng0 = centralMeridian(parsed);
    this.worldWidth = measureWorldWidth(this.#converter, this.#lng0);
  }

  /**
   * Projects a position, as proj4 does.
   *
   * @param latLngAlt - The position. `alt` is ignored.
   * @returns The point in the units of the projection, with `y` growing
   * upwards. Not finite if the projection has no place for the position.
   */
  project({ lat, lng }: LatLngAlt): ContainerPoint {
    const [x, y] = forward(this.#converter, lat, lng);
    return { x, y };
  }

  /**
   * Projects a shape as one piece, also across the 180° line. In a projection
   * that repeats the world, each position is placed the short way from the one
   * before it, so 170 to -170 and 170 to 190 are the same 20 degrees. A step
   * along a pole is taken as it is written, which lets data go around a pole
   * along the edge of the map.
   *
   * @param lngLats - The positions of all rings after each other: longitude,
   * latitude, longitude, latitude and so on. The first ring is the outline.
   * @param ringEnds - The number of positions up to the end of each ring.
   * Without it, there is one ring.
   * @param out - An array to write the points into, as long as `lngLats`.
   * Without it, a new one is made.
   * @returns The shape, or `undefined` if the projection cannot show all of it.
   */
  projectShape(
    lngLats: ArrayLike<number>,
    ringEnds: ArrayLike<number> = [lngLats.length / 2],
    out: Float32Array = new Float32Array(lngLats.length),
  ): ProjectedShape | undefined {
    const { length } = lngLats;
    if (this.#scratch.length < length) {
      this.#scratch = new Float64Array(length * 2);
    }
    const points = this.#scratch;
    if (this.worldWidth === undefined) {
      points.set(lngLats);
    } else {
      let center: number | undefined;
      for (let ring = 0, start = 0; ring < ringEnds.length; ring += 1) {
        const end = ringEnds[ring] ?? start;
        const middle = unwrapRing(lngLats, start, end, center, points);
        center ??= middle;
        start = end;
      }
    }

    let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < length; i += 2) {
      const [x, y] = this.#projectUnwrapped(points[i] ?? 0, points[i + 1] ?? 0);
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
    return { points: out, bounds: [minX, minY, maxX, maxY] };
  }

  /** Projects a longitude into the copy of the world that it is in, such as 190 into the next. */
  #projectUnwrapped(lng: number, lat: number): readonly [number, number] {
    const { worldWidth } = this;
    if (worldWidth === undefined) {
      return forward(this.#converter, lat, lng);
    }
    const world = Math.round((lng - this.#lng0) / 360);
    const inWorld = lng - world * 360;
    let [x, y] = forward(this.#converter, lat, inWorld);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      [x, y] = forward(this.#converter, Math.sign(lat) * NEARLY_A_POLE, inWorld);
    }
    return [x + world * worldWidth, y];
  }
}
