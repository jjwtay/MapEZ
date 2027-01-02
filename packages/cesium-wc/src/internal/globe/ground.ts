import type { GeometryPosition } from "@mapez/client-core";
import {
  Cartesian3,
  Cartographic,
  type Ellipsoid,
  type MapProjection,
  type Scene,
  SceneMode,
} from "cesium";

/** The corners of a line or a ring, or points, in degrees. */
export type Line = readonly GeometryPosition[];

/** The corners of a line at the height 0. */
interface Corners {
  readonly track: Float64Array;
  /** The square of the length of its longest edge, in degrees. */
  readonly longest: number;
}

const scratch = new Cartographic();

/** Where places on the ground are in a scene, which is round or flat. */
export class Ground {
  readonly mode: SceneMode;
  readonly ellipsoid: Ellipsoid;
  /** Whether it is the globe, and not a flat map. */
  readonly isRound: boolean;
  /** How wide the world is on a flat map that shows it again beyond 180 degrees, and else 0. */
  readonly repeat: number;
  readonly #projection: MapProjection;
  /** Those of lines, which each drawing needs. */
  readonly #corners = new WeakMap<object, Corners>();

  constructor({ mode, mapProjection }: Scene) {
    this.mode = mode;
    this.#projection = mapProjection;
    this.ellipsoid = mapProjection.ellipsoid;
    this.isRound = mode === SceneMode.SCENE3D;
    this.repeat =
      mode === SceneMode.SCENE2D ? 2 * mapProjection.project(new Cartographic(Math.PI, 0)).x : 0;
  }

  /** Whether it is that of a scene. */
  isOf({ mode, mapProjection }: Scene): boolean {
    return mode === this.mode && mapProjection === this.#projection;
  }

  /** Gives the place of a height above or below the ground. */
  placeOf(lng: number, lat: number, height: number, result: Cartesian3): Cartesian3 {
    if (this.isRound) {
      return Cartesian3.fromDegrees(lng, lat, height, this.ellipsoid, result);
    }
    const { x, y } = this.#projection.project(
      Cartographic.fromDegrees(lng, lat, 0, scratch),
      result,
    );
    // On a flat map, CesiumJS has the height first.
    return Cartesian3.fromElements(height, x, y, result);
  }

  /** Gives the corners of a line at the height 0. */
  cornersOf(line: Line): Corners {
    const key = keyOf(line);
    const known = this.#corners.get(key);
    if (known) {
      return known;
    }
    const track = new Float64Array(line.length * 3);
    const place = new Cartesian3();
    let longest = 0;
    let [lastLng, lastLat] = line[0] ?? [0, 0];
    for (const [index, [lng, lat]] of line.entries()) {
      longest = Math.max(longest, (lng - lastLng) ** 2 + (lat - lastLat) ** 2);
      [lastLng, lastLat] = [lng, lat];
      const { x, y, z } = this.placeOf(lng, lat, 0, place);
      track[index * 3] = x;
      track[index * 3 + 1] = y;
      track[index * 3 + 2] = z;
    }
    const corners = { track, longest };
    this.#corners.set(key, corners);
    return corners;
  }
}

/** What stays the same for a line. A single point can come in a new list each time. */
export const keyOf = (line: Line): object => (line.length === 1 && line[0] ? line[0] : line);
