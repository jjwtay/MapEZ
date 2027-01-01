import { type LoginNeeded, type LoginReason, serverOf } from "@mapez/arcgis-client";
import type { ServiceLayer } from "../internal/arcgis/service-layer.js";
import { defineOptions } from "../internal/options.js";
import { parseNumber, parseRecord, parseString } from "../internal/parsers.js";
import { InteractiveLayerElement } from "./interactive-layer-element.js";

declare global {
  interface GlobalEventHandlersEventMap {
    "leaflet-login-needed": CustomEvent<LoginNeeded>;
  }
}

/**
 * The base class of the elements for services of ArcGIS: their address, and
 * how they are shown.
 *
 * The element first asks the service what it has. Ready-made tiles are shown
 * when they fit to the map. Otherwise, the element asks for one image of all
 * that the map shows each time the map has moved. The server has to allow
 * requests from other origins, as ArcGIS does by default.
 *
 * When the server wants a login, the element dispatches the event
 * `leaflet-login-needed`, which bubbles to the map and the document. Its
 * `detail` is a {@link LoginNeeded}. It is an error too, unless a listener
 * calls `preventDefault()`. {@link logIn} then loads the layer.
 *
 * Errors are in the console, or go to the event `error` of the element's
 * Leaflet layer if that has a listener.
 *
 * @typeParam T - The Leaflet layer the element manages.
 * @typeParam Hit - What is at a place.
 */
export abstract class ArcGISLayerElement<
  T extends ServiceLayer = ServiceLayer,
  Hit = unknown,
> extends InteractiveLayerElement<T, Hit> {
  /** Attribute `url`: the address of the service, without what is in it. */
  declare url: string | undefined;
  /**
   * Attribute `format`: that of images, such as `jpg`. By default, it is
   * `png32` for a map service and `jpgpng` for an image service.
   */
  declare format: string | undefined;
  /**
   * Attribute `params`: other parameters for images and clicks, as a JSON
   * object, such as `time`. Tiles do not have them, so with this there is an
   * image.
   */
  declare params: Readonly<Record<string, string | number | boolean>> | undefined;
  /** Attribute `opacity`. */
  declare opacity: number | undefined;
  /**
   * Attribute `z-index`: the place among the layers of the same pane.
   *
   * @defaultValue `1`
   */
  declare zIndex: number | undefined;
  /** Attribute `min-zoom`: the lowest zoom that the layer is shown at. */
  declare minZoom: number | undefined;
  /** Attribute `max-zoom`: the highest zoom that the layer is shown at. */
  declare maxZoom: number | undefined;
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
    defineOptions<ArcGISLayerElement, ServiceLayer>(this, {
      url: { parse: parseString, option: false },
      format: { parse: parseString, update: (layer, format) => layer.set({ format }) },
      params: { parse: parseRecord, update: (layer, params) => layer.set({ params }) },
      opacity: { parse: parseNumber, update: (layer, opacity) => layer.set({ opacity }) },
      zIndex: { parse: parseNumber, update: (layer, zIndex) => layer.set({ zIndex }) },
      minZoom: { parse: parseNumber },
      maxZoom: { parse: parseNumber },
      drawnWithin: { parse: parseNumber },
    });
  }

  /**
   * Why the layer shows nothing, if that is because its server wants a login.
   * As the `detail` of the event `leaflet-login-needed`, until there is another
   * login with {@link logIn}.
   */
  get loginNeeded(): LoginNeeded | undefined {
    const reason = this.leaflet?.refusal;
    return reason && this.#loginNeeded(reason);
  }

  #loginNeeded(reason: LoginReason): LoginNeeded {
    return { server: serverOf(this.url ?? ""), reason };
  }

  /**
   * Creates the layer and adds it to the parent's map.
   *
   * @returns The new layer, or `undefined` when the element is not in a map or cannot create it.
   */
  protected override attach(): T | undefined {
    const layer = super.attach();
    if (layer) {
      layer.onRefused = (reason) =>
        !this.dispatchEvent(
          new CustomEvent("leaflet-login-needed", {
            detail: this.#loginNeeded(reason),
            bubbles: true,
            cancelable: true,
            composed: true,
          }),
        );
    }
    return layer;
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
