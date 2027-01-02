import { defineOptions, parseNumber } from "@mapez/element-core";
import type { ImageryLayer, ImageryLayerCollection, Scene } from "cesium";
import { isLayerParent, SCENE } from "../internal/protocol.js";
import { CesiumElement } from "./cesium-element.js";

/**
 * The base class of elements for an `ImageryLayer`, which lies on the globe. The
 * element adds its layer to the {@link MapElement} that it is directly in.
 *
 * The order on the page is the order of the layers, with the last one on top.
 * Moving an element moves its layer. Layers that the app adds itself keep their
 * place.
 *
 * `opacity` updates the existing layer. Other options replace it.
 *
 * @typeParam T - The layer that the element manages.
 */
export abstract class ImageryLayerElement<
  T extends ImageryLayer = ImageryLayer,
> extends CesiumElement<T> {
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

  #scene: Scene | undefined;

  /**
   * Sets an option and applies it to the layer.
   *
   * @param property - The option's property name.
   * @param value - The new value, or `undefined` to restore the default.
   * @internal
   */
  override setOption(property: string, value: unknown): void {
    super.setOption(property, value);
    if (this.cesium) {
      // An app can have CesiumJS draw only when something has changed, which it does not see here.
      this.#scene?.requestRender();
    }
  }

  /**
   * Creates the layer, without adding it to the globe.
   *
   * @returns The layer, or `undefined` when the element lacks what the layer
   * needs, such as a URL.
   */
  protected abstract createLayer(): T | undefined;

  /**
   * Creates the layer and adds it to the globe, in its place among the others.
   *
   * @returns The new layer, or `undefined` when there is no globe or no layer.
   */
  protected override attach(): T | undefined {
    const scene = this.#parentScene();
    const layer = scene?.globe && this.createLayer();
    if (!scene || !layer) {
      return undefined;
    }
    this.#scene = scene;
    scene.imageryLayers.add(layer, this.#indexIn(scene.imageryLayers));
    scene.requestRender();
    return layer;
  }

  /**
   * Removes the layer from the globe, and destroys it.
   *
   * @param layer - The layer to remove.
   */
  protected override detach(layer: T): void {
    const scene = this.#scene;
    this.#scene = undefined;
    // A globe destroys its layers with it.
    if (scene && !scene.isDestroyed()) {
      scene.imageryLayers.remove(layer);
      scene.requestRender();
    }
  }

  /**
   * Checks that the layer is still on the parent's globe.
   *
   * @returns Whether to keep the layer.
   */
  protected override isCurrent(): boolean {
    return this.#parentScene() === this.#scene;
  }

  #parentScene(): Scene | undefined {
    const parent = this.parentElement;
    return isLayerParent(parent) ? parent[SCENE]() : undefined;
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
