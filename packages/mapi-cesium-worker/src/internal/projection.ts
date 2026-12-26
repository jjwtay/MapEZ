import type { CesiumWorkerViewport, Vector3 } from "../types.js";
import { assertPositive } from "./assert-positive.js";

const copy = ({ x, y, z }: Vector3): Vector3 => ({ x, y, z });

/** From the world to the pixels of one viewport, as a perspective camera of Cesium does it. */
export class Projection {
  readonly position: Vector3;
  readonly #direction: Vector3;
  readonly #right: Vector3;
  readonly #up: Vector3;
  readonly #centerX: number;
  readonly #centerY: number;
  /** The pixels of one metre at a distance of one metre. */
  readonly #scale: number;

  constructor(viewport: CesiumWorkerViewport) {
    const { fov, near, far, width, height } = viewport;
    assertPositive("width", width);
    assertPositive("height", height);
    assertPositive("near", near);
    if (!(fov > 0 && fov < Math.PI)) {
      throw new RangeError(`fov must be greater than 0 and less than π, got ${fov}`);
    }
    if (!(far > near)) {
      throw new RangeError(`far (${far}) must be greater than near (${near})`);
    }
    this.position = copy(viewport.position);
    this.#direction = copy(viewport.direction);
    this.#right = copy(viewport.right);
    this.#up = copy(viewport.up);
    this.#centerX = width / 2;
    this.#centerY = height / 2;
    // The field of view spans the wider side.
    this.#scale = Math.max(width, height) / 2 / Math.tan(fov / 2);
  }

  /** The distance in front of the camera in metres, which is negative behind it. */
  depthOf(x: number, y: number, z: number): number {
    const from = this.position;
    const to = this.#direction;
    return (x - from.x) * to.x + (y - from.y) * to.y + (z - from.z) * to.z;
  }

  /**
   * Writes the pixels of many points, two numbers for each three of `points`.
   * One loop with only local variables: it is run for each new camera.
   */
  project(points: ArrayLike<number>, pixels: Float32Array | Float64Array | number[]): void {
    const { x: px, y: py, z: pz } = this.position;
    const { x: dx, y: dy, z: dz } = this.#direction;
    const { x: rx, y: ry, z: rz } = this.#right;
    const { x: ux, y: uy, z: uz } = this.#up;
    const [centerX, centerY, scale] = [this.#centerX, this.#centerY, this.#scale];
    for (let from = 0, to = 0; from + 2 < points.length; from += 3, to += 2) {
      const x = (points[from] ?? Number.NaN) - px;
      const y = (points[from + 1] ?? Number.NaN) - py;
      const z = (points[from + 2] ?? Number.NaN) - pz;
      const depth = x * dx + y * dy + z * dz;
      const pixelsPerMetre = depth > 0 ? scale / depth : Number.NaN;
      pixels[to] = centerX + (x * rx + y * ry + z * rz) * pixelsPerMetre;
      pixels[to + 1] = centerY - (x * ux + y * uy + z * uz) * pixelsPerMetre;
    }
  }
}
