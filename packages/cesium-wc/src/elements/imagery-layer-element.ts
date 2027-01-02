import { defineOptions, parseNumber } from "@mapez/element-core";
import type { CesiumWidget, ImageryLayer, ImageryLayerCollection } from "cesium";
import type { LayerPlace } from "../internal/interactions/types.js";
import { LayerElement } from "./layer-element.js";

/**
 * The base class of elements for an `ImageryLayer`, which lies on the globe.
 *
 * The order on the page is the order of the layers, with the last one on top.
 * Moving an element moves its layer. Layers that the app adds itself keep their
 * place.
 *
 * `opacity` updates the existing layer. Other options replace it.
 *
 * @typeParam T - The layer that the element manages.
 * @typeParam Hit - What `hitTest` gives.
 */
export abstract class ImageryLayerElement<
  T extends ImageryLayer = ImageryLayer,
  Hit = unknown,
> extends LayerElement<T, Hit> {
  /**
   * Attribute `opacity`: how much of the layer is seen, from `0` to `1`.
   *
   * @defaultValue `1`
   */
  declare opacity: number | undefined;

  static {
    defineOptions<ImageryLayerElement, ImageryLayer>(this, {
      opacity: {
        parse: parseNumber,
        option: "alpha",
        update(layer, opacity) {
          layer.alpha = opacity;
        },
        reset(layer) {
          layer.alpha = 1;
        },
      },
    });
  }

  /**
   * Whether there is ground that the layer can lie on, which an app can leave
   * out.
   *
   * @param widget - The globe.
   * @returns Whether there is.
   */
  protected override fitsOn({ scene }: CesiumWidget): boolean {
    return Boolean(scene.globe);
  }

  /**
   * Adds the layer to the globe, in its place among the others.
   *
   * @param layer - The layer.
   * @param widget - The globe.
   */
  protected override addLayer(layer: T, { scene }: CesiumWidget): void {
    scene.imageryLayers.add(layer, this.#indexIn(scene.imageryLayers));
    if (!layer.ready) {
      // An app can have CesiumJS draw only when something has changed, which it does not see here.
      layer.readyEvent.addEventListener(() => scene.requestRender());
    }
  }

  /**
   * Removes the layer from the globe, and destroys it.
   *
   * @param layer - The layer.
   * @param widget - The globe.
   */
  protected override removeLayer(layer: T, { scene }: CesiumWidget): void {
    scene.imageryLayers.remove(layer);
  }

  /**
   * What decides which layers are above this one.
   *
   * @param imagery - The layer.
   * @returns The layer, whose place is that among all imagery.
   */
  protected override placeOf(imagery: T): LayerPlace {
    return { imagery };
  }

  /** Where the layer belongs: right above that of the element before it, or else below the next. */
  #indexIn(layers: ImageryLayerCollection): number | undefined {
    const indexOf = (element: Element): number =>
      element instanceof ImageryLayerElement && element.cesium
        ? layers.indexOf(element.cesium)
        : -1;
    for (let at = this.previousElementSibling; at; at = at.previousElementSibling) {
      const index = indexOf(at);
      if (index >= 0) {
        return index + 1;
      }
    }
    for (let at = this.nextElementSibling; at; at = at.nextElementSibling) {
      const index = indexOf(at);
      if (index >= 0) {
        return index;
      }
    }
    return undefined;
  }
}
