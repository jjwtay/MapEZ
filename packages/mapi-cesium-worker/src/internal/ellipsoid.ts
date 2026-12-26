import type { Vector3 } from "../types.js";
import { assertPositive } from "./assert-positive.js";

/** The radii of WGS 84 in metres, as Cesium has them. */
const WGS84: Vector3 = { x: 6_378_137, y: 6_378_137, z: 6_356_752.314_245_179 };
const RADIANS = Math.PI / 180;

/** An array that the world position of a point can be written to. */
type Coordinates = Float64Array | number[];

/** Places geographic positions in the world. */
export class Ellipsoid {
  readonly radii: Vector3;
  readonly #squared: Vector3;

  constructor(radii: Vector3 = WGS84) {
    assertPositive("ellipsoid.x", radii.x);
    assertPositive("ellipsoid.y", radii.y);
    assertPositive("ellipsoid.z", radii.z);
    const { x, y, z } = radii;
    this.radii = { x, y, z };
    this.#squared = { x: x * x, y: y * y, z: z * z };
  }

  /** Writes the world position of a point to `target`, from `offset` on. */
  place(lng: number, lat: number, alt: number, target: Coordinates, offset: number): void {
    const { x: xx, y: yy, z: zz } = this.#squared;
    const cosLat = Math.cos(lat * RADIANS);
    // The direction that is up at this point.
    const nx = cosLat * Math.cos(lng * RADIANS);
    const ny = cosLat * Math.sin(lng * RADIANS);
    const nz = Math.sin(lat * RADIANS);
    const gamma = Math.sqrt(xx * nx * nx + yy * ny * ny + zz * nz * nz);
    target[offset] = (xx / gamma + alt) * nx;
    target[offset + 1] = (yy / gamma + alt) * ny;
    target[offset + 2] = (zz / gamma + alt) * nz;
  }
}
