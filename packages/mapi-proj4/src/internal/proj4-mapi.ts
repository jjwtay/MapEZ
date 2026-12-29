import type { ContainerPoint, LatLngAlt, Mapi } from "@mapez/mapi";
import type { ContainerPlacement, LatLngBounds, ProjectedBounds } from "../types.js";
import type { Proj4Viewport } from "../viewport.js";
import { Proj4Projection } from "./proj4-projection.js";

const DEFAULT_PROJECTION = "EPSG:3857";

/** The precomputed transform from geographic to container coordinates. */
interface Transform {
  readonly projection: Proj4Projection;
  /** The projected x of the viewport's centre, used to pick a world copy. */
  readonly centerX: number;
  readonly box: ProjectedBounds;
  readonly scaleX: number;
  readonly scaleY: number;
}

const NOWHERE: readonly ContainerPlacement[] = [];

/** Allows for floating-point error when a point sits exactly half a world away. */
const HALF_WORLD_TOLERANCE = 1 + 1e-9;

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

/** The box around the corners of bounds in degrees. */
function projectBounds(
  { north, south, east, west }: LatLngBounds,
  projection: Proj4Projection,
): ProjectedBounds {
  if (!(north > south)) {
    throw new RangeError(`bounds.north (${north}) must be greater than bounds.south (${south})`);
  }
  if (east === west) {
    throw new RangeError(`bounds.east (${east}) must not equal bounds.west (${west})`);
  }
  const { worldWidth, definition } = projection;
  const crossesAntimeridian = west > east;
  if (crossesAntimeridian && worldWidth === undefined) {
    throw new RangeError(
      `bounds cross the antimeridian (west ${west} > east ${east}), but projection "${definition}" does not wrap`,
    );
  }

  const cornersAt = (lng: number) => [north, south].map((lat) => projection.project({ lat, lng }));
  const westCorners = cornersAt(west);
  let eastCorners = cornersAt(east);
  if (worldWidth !== undefined) {
    // Place the east edge the bounds' span east of the west edge, whichever
    // copy of the world proj4 put it in.
    const span = crossesAntimeridian ? east - west + 360 : east - west;
    eastCorners = eastCorners.map(({ x, y }, i) => {
      const westX = westCorners[i]?.x ?? Number.NaN;
      return { x: nearestCopy(x, westX + (span / 360) * worldWidth, worldWidth), y };
    });
  }

  const corners = [...westCorners, ...eastCorners];
  const xs = corners.map(({ x }) => x);
  const ys = corners.map(({ y }) => y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function createTransform(viewport: Proj4Viewport): Transform {
  const { width, height, bounds, projectedBounds } = viewport;
  assertPositive("width", width);
  assertPositive("height", height);
  const { projection: given = DEFAULT_PROJECTION } = viewport;
  const projection = typeof given === "string" ? new Proj4Projection(given) : given;
  const box = bounds === undefined ? projectedBounds : projectBounds(bounds, projection);
  const [minX, minY, maxX, maxY] = box;
  if (!box.every(Number.isFinite) || maxX === minX || maxY === minY) {
    throw new RangeError(
      bounds === undefined
        ? `projectedBounds must be finite and not empty, got [${box.join(", ")}]`
        : "bounds cannot be projected to finite coordinates",
    );
  }
  if (minX > maxX || minY > maxY) {
    throw new RangeError(`projectedBounds must have its minima first, got [${box.join(", ")}]`);
  }
  return {
    projection,
    centerX: (minX + maxX) / 2,
    box,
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
   * Not finite if the projection has no place for the position, such as the
   * far side of a globe.
   */
  readonly latLngAltToContainerPoint = ({ lat, lng }: LatLngAlt): ContainerPoint => {
    const { projection, centerX, box, scaleX, scaleY } = this.#transform;
    const { worldWidth } = projection;
    const { x: projectedX, y } = projection.project({ lat, lng });
    const x = worldWidth === undefined ? projectedX : nearestCopy(projectedX, centerX, worldWidth);
    return { x: (x - box[0]) * scaleX, y: (box[3] - y) * scaleY };
  };

  /**
   * Where to draw a projected shape: once for each copy of the world in which
   * its bounds overlap the viewport. So a shape across the 180° line is drawn
   * whole on each side of it, and one that is elsewhere is not drawn at all.
   *
   * @param bounds - The `bounds` of a shape of {@link Proj4Projection.projectShape},
   * by the same projection as that of the viewport.
   * @param margin - How many pixels outside of the viewport still count, such
   * as half of the width of the outline.
   * @returns The placements, from the west to the east. Empty if the shape is
   * not in the viewport.
   */
  placementsOf(bounds: ProjectedBounds, margin = 0): readonly ContainerPlacement[] {
    const { projection, box, scaleX, scaleY } = this.#transform;
    const [minX, minY, maxX, maxY] = bounds;
    const marginX = margin / scaleX;
    const marginY = margin / scaleY;
    if (minY > box[3] + marginY || maxY < box[1] - marginY) {
      return NOWHERE;
    }
    const { worldWidth } = projection;
    const [left, right] = [box[0] - marginX, box[2] + marginX];
    // Infinity times 0 is NaN, so a world that does not repeat is not calculated with.
    const first = worldWidth === undefined ? 0 : Math.ceil((left - maxX) / worldWidth);
    const last = worldWidth === undefined ? 0 : Math.floor((right - minX) / worldWidth);
    if (last < first || (worldWidth === undefined && (minX > right || maxX < left))) {
      return NOWHERE;
    }
    return Array.from({ length: last - first + 1 }, (_, i) => ({
      scaleX,
      offsetX: (minX + (first + i) * (worldWidth ?? 0) - box[0]) * scaleX,
      scaleY: -scaleY,
      offsetY: (box[3] - minY) * scaleY,
    }));
  }
}
