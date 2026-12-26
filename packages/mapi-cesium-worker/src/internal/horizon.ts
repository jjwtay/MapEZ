import type { Vector3 } from "../types.js";

/**
 * What an ellipsoid hides from a camera. In a space that is scaled so that the
 * ellipsoid is a sphere of radius 1, a point is hidden when it is behind the
 * plane through the horizon and inside the cone from the camera to it.
 */
export class Horizon {
  readonly #radii: Vector3;
  /** The camera, in scaled space. */
  readonly #camera: Vector3;
  /** The square of the distance from the camera to its horizon, in scaled space. */
  readonly #squared: number;

  constructor(position: Vector3, radii: Vector3) {
    const camera = {
      x: position.x / radii.x,
      y: position.y / radii.y,
      z: position.z / radii.z,
    };
    this.#radii = radii;
    this.#camera = camera;
    this.#squared = camera.x ** 2 + camera.y ** 2 + camera.z ** 2 - 1;
  }

  hides(x: number, y: number, z: number): boolean {
    const camera = this.#camera;
    const dx = x / this.#radii.x - camera.x;
    const dy = y / this.#radii.y - camera.y;
    const dz = z / this.#radii.z - camera.z;
    // How far the point is towards the middle of the ellipsoid.
    const inwards = -(dx * camera.x + dy * camera.y + dz * camera.z);
    if (this.#squared < 0) {
      // The camera is below the surface.
      return inwards > 0;
    }
    return (
      inwards > this.#squared && (inwards * inwards) / (dx * dx + dy * dy + dz * dz) > this.#squared
    );
  }
}
