import { defineOptions, parseNumber, parseString } from "@mapez/element-core";
import type { ServiceLayer } from "../internal/arcgis/service-layer.js";
import { ArcGISLayerElement } from "./arcgis-layer-element.js";

/**
 * The base class of the elements for services of ArcGIS that draw: a map
 * service and an image service.
 *
 * The element first asks the service what it has. Ready-made tiles are shown
 * when they fit to the map. Otherwise, the element asks for one image of all
 * that the map shows each time the map has moved. With `params`, there is
 * always an image, since tiles do not have them.
 *
 * @typeParam T - The Leaflet layer the element manages.
 * @typeParam Hit - What is at a place.
 */
export abstract class ArcGISServiceLayerElement<
  T extends ServiceLayer = ServiceLayer,
  Hit = unknown,
> extends ArcGISLayerElement<T, Hit> {
  /**
   * Attribute `format`: that of images, such as `jpg`. By default, it is
   * `png32` for a map service and `jpgpng` for an image service.
   */
  declare format: string | undefined;
  /**
   * Attribute `z-index`: the place among the layers of the same pane.
   *
   * @defaultValue `1`
   */
  declare zIndex: number | undefined;
  /**
   * Attribute `drawn-within`: asks only where the layer has drawn something
   * within this distance of the event, in pixels, and shows a hand there when
   * the element has a listener for `click`. Where the layer is transparent, the
   * layers below do not wait, and there is no request. By default, it is asked
   * everywhere. A click that is a bit off still counts
   * with a distance of at least the `tolerance` of a map service.
   */
  declare drawnWithin: number | undefined;

  static {
    defineOptions<ArcGISServiceLayerElement, ServiceLayer>(this, {
      format: {
        parse: parseString,
        onlyChanges: true,
        update: (layer, format) => layer.set({ format }),
      },
      zIndex: { parse: parseNumber, update: (layer, zIndex) => layer.setZIndex(zIndex) },
      drawnWithin: { parse: parseNumber },
    });
  }

  /**
   * What the layer is drawn on.
   *
   * @param layer - The layer.
   * @returns The element that holds its tiles or its image.
   */
  protected override drawnOn(layer: T): Element {
    return layer.getContainer();
  }
}
