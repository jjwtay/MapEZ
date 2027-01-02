import { ImageryLayer } from "cesium";

/**
 * A layer for a part of the globe. CesiumJS stretches the edges of the lowest layer over all of the
 * globe. That closes the poles of a map of the world, but is wrong for one of a country.
 */
export class PartialImageryLayer extends ImageryLayer {
  /** Whether the layer covers all of the globe, which it never does. */
  override isBaseLayer(): boolean {
    return false;
  }
}
