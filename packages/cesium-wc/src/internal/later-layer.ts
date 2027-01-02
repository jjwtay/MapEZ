import { ImageryLayer, type ImageryProvider } from "cesium";
import { stretchOnlyWorlds } from "./stretch-only-worlds.js";

/**
 * A layer that has its place at once, and its images when the server has described itself. An error goes to
 * its `errorEvent`, or to the console if nobody listens, unless the layer is gone.
 */
export function laterLayer(
  loading: Promise<ImageryProvider>,
  options: ImageryLayer.ConstructorOptions,
): ImageryLayer {
  const layer: ImageryLayer = ImageryLayer.fromProviderAsync(
    new Promise((resolve, reject) => {
      loading.then(resolve, (error: unknown) => {
        // CesiumJS would tell it also for a layer that is gone.
        if (!layer.isDestroyed()) {
          reject(error);
        }
      });
    }),
    options,
  );
  return stretchOnlyWorlds(layer);
}

/** Tells an error of a layer, as CesiumJS does. */
export function reportError({ errorEvent }: ImageryLayer, error: Error): void {
  if (errorEvent.numberOfListeners > 0) {
    errorEvent.raiseEvent(error);
  } else {
    console.error(error);
  }
}
