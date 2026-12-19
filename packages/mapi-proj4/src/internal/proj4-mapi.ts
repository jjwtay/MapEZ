import type { ContainerPoint, LatLngAlt, Mapi } from "@mapez/mapi";
import proj4, { type Converter } from "proj4";
import type { Proj4Viewport } from "../types.js";

const WGS84 = "EPSG:4326";
const DEFAULT_PROJECTION = "EPSG:3857";

/** The precomputed transform from geographic to container coordinates. */
interface Transform {
  readonly converter: Converter;
  /**
   * The projected width of one copy of the world, for projections that wrap
   * horizontally; otherwise `undefined`.
   */
  readonly worldWidth: number | undefined;
  /** The projected x of the viewport's centre, used to pick a world copy. */
  readonly centerX: number;
  readonly minX: number;
  readonly maxY: number;
  readonly scaleX: number;
  readonly scaleY: number;
}

/** Allows for floating-point error when a point sits exactly half a world away. */
const HALF_WORLD_TOLERANCE = 1 + 1e-9;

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

function project(converter: Converter, lat: number, lng: number): readonly [number, number] {
  const [x = Number.NaN, y = Number.NaN] = converter.forward([lng, lat]);
  return [x, y];
}

/**
 * Measures how far apart two copies of the world sit along x. A projection
 * wraps when it maps the equator to a horizontal line with x proportional to
 * longitude, as cylindrical and pseudo-cylindrical projections do (Web
 * Mercator, plate carrée, Mollweide, Robinson). Other projections, such as
 * polar, conic and transverse ones, do not wrap and give `undefined`.
 */
function measureWorldWidth(converter: Converter, lng0: number): number | undefined {
  const [westX, westY] = project(converter, 0, lng0 - 90);
  const [centerX, centerY] = project(converter, 0, lng0);
  const [eastX, eastY] = project(converter, 0, lng0 + 90);
  const step = eastX - centerX;
  const tolerance = Math.abs(step) * 1e-9;
  const wraps =
    [westX, westY, centerX, centerY, eastX, eastY].every(Number.isFinite) &&
    step > 0 &&
    Math.abs(centerX - westX - step) <= tolerance &&
    Math.abs(westY - centerY) <= tolerance &&
    Math.abs(eastY - centerY) <= tolerance;
  return wraps ? step * 4 : undefined;
}

/** Shifts `x` by whole worlds to the copy nearest `target`. */
function nearestCopy(x: number, target: number, worldWidth: number): number {
  const offset = target - x;
  if (Math.abs(offset) <= (worldWidth / 2) * HALF_WORLD_TOLERANCE) {
    return x;
  }
  return x + Math.round(offset / worldWidth) * worldWidth;
}

function assertPositive(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a finite number greater than 0, got ${value}`);
  }
}

function createTransform({ bounds, width, height, projection }: Proj4Viewport): Transform {
  assertPositive("width", width);
  assertPositive("height", height);
  const { north, south, east, west } = bounds;
  if (!(north > south)) {
    throw new RangeError(`bounds.north (${north}) must be greater than bounds.south (${south})`);
  }
  if (east === west) {
    throw new RangeError(`bounds.east (${east}) must not equal bounds.west (${west})`);
  }

  const definition = projection ?? DEFAULT_PROJECTION;
  const parsed = parseProjection(definition);
  const converter = proj4(WGS84, parsed);
  const worldWidth = measureWorldWidth(converter, centralMeridian(parsed));
  const crossesAntimeridian = west > east;
  if (crossesAntimeridian && worldWidth === undefined) {
    throw new RangeError(
      `bounds cross the antimeridian (west ${west} > east ${east}), but projection "${definition}" does not wrap`,
    );
  }

  const westCorners = [project(converter, north, west), project(converter, south, west)];
  let eastCorners = [project(converter, north, east), project(converter, south, east)];
  if (worldWidth !== undefined) {
    // Place the east edge the bounds' span east of the west edge, whichever
    // copy of the world proj4 put it in.
    const span = crossesAntimeridian ? east - west + 360 : east - west;
    eastCorners = eastCorners.map(([x, y], i) => {
      const [westX = Number.NaN] = westCorners[i] ?? [];
      return [nearestCopy(x, westX + (span / 360) * worldWidth, worldWidth), y] as const;
    });
  }

  const corners = [...westCorners, ...eastCorners];
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  if (![minX, maxX, minY, maxY].every(Number.isFinite) || maxX === minX || maxY === minY) {
    throw new RangeError("bounds cannot be projected to finite coordinates");
  }

  return {
    converter,
    worldWidth,
    centerX: (minX + maxX) / 2,
    minX,
    maxY,
    scaleX: width / (maxX - minX),
    scaleY: height / (maxY - minY),
  };
}

/**
 * A {@link @mapez/mapi!Mapi | Mapi} that projects positions with proj4js into
 * a north-up viewport described by its geographic bounds and pixel size.
 *
 * The bounds' corners are projected and their bounding box is stretched to
 * fill the container, so the bounds' north-west corner lands at `(0, 0)` and
 * its south-east corner at `(width, height)` in cylindrical projections such
 * as Web Mercator. Altitude is ignored.
 *
 * Projections that wrap horizontally (cylindrical and pseudo-cylindrical ones,
 * such as Web Mercator, plate carrée, Mollweide and Robinson) repeat the world
 * to the left and right. In them:
 * - bounds may cross the antimeridian (`west` greater than `east`), and
 * - each position is placed in the copy of the world nearest the viewport's
 *   centre, so a point just past the antimeridian appears just beside the
 *   viewport rather than a world's width away. A point exactly on the
 *   viewport's edge stays there.
 *
 * Other projections, such as polar, conic and transverse ones, do not wrap.
 *
 * @example
 * ```ts
 * import { Proj4Mapi } from "@mapez/mapi-proj4";
 *
 * const mapi = new Proj4Mapi({
 *   bounds: { north: 51.7, south: 51.3, east: 0.3, west: -0.5 },
 *   width: 800,
 *   height: 600,
 * });
 *
 * mapi.latLngAltToContainerPoint({ lat: 51.7, lng: -0.5 }); // { x: 0, y: 0 }
 *
 * // When the view changes:
 * mapi.setViewport({ ...newBounds, width: 1024, height: 768 });
 * ```
 */
export class Proj4Mapi implements Mapi {
  #transform: Transform;

  /**
   * @param viewport - The viewport to project into.
   * @throws RangeError if `width` or `height` is not a finite number greater
   * than zero, if `bounds.north` is not greater than `bounds.south`, if
   * `bounds.east` equals `bounds.west`, if the bounds cross the antimeridian in
   * a projection that does not wrap, or if the bounds cannot be projected
   * (such as the poles in Web Mercator).
   * @throws Error if proj4 does not recognise `viewport.projection`.
   */
  constructor(viewport: Proj4Viewport) {
    this.#transform = createTransform(viewport);
  }

  /**
   * Replaces the viewport, such as after the view pans, zooms or resizes. An
   * invalid viewport throws and leaves the current one in place.
   *
   * @param viewport - The new viewport.
   * @throws RangeError or Error under the same conditions as the constructor.
   */
  setViewport(viewport: Proj4Viewport): void {
    this.#transform = createTransform(viewport);
  }

  /**
   * Projects a position into the current viewport. Bound to the instance, so
   * it can be passed around as a plain function.
   *
   * @param latLngAlt - The position to project. `alt` is ignored.
   * @returns The pixel position relative to the container's top-left corner.
   */
  readonly latLngAltToContainerPoint = ({ lat, lng }: LatLngAlt): ContainerPoint => {
    const { converter, worldWidth, centerX, minX, maxY, scaleX, scaleY } = this.#transform;
    const [projectedX, y] = project(converter, lat, lng);
    const x = worldWidth === undefined ? projectedX : nearestCopy(projectedX, centerX, worldWidth);
    return { x: (x - minX) * scaleX, y: (maxY - y) * scaleY };
  };
}
