import { type ImageryLayer, Rectangle } from "cesium";

/** How far the edges of a world can be from those of CesiumJS, in radians. Servers round them. */
const SAME_EDGE = 1e-4;

/**
 * CesiumJS stretches the edges of the lowest layer over all of the globe. That closes the poles of a map
 * of the world, but is wrong for a map of a country.
 *
 * @returns The same layer.
 */
export function stretchOnlyWorlds<T extends ImageryLayer>(layer: T): T {
  const isLowest = layer.isBaseLayer.bind(layer);
  layer.isBaseLayer = () => {
    if (!isLowest() || !layer.ready) {
      return false;
    }
    const { rectangle, tilingScheme } = layer.imageryProvider;
    return Rectangle.equalsEpsilon(rectangle, tilingScheme.rectangle, SAME_EDGE);
  };
  return layer;
}
