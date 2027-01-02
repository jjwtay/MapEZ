import { defineOptions, parseNumber, parseRecord, parseString } from "@mapez/element-core";
import { type LoginNeeded, type LoginReason, serverOf } from "@mapez/arcgis-client";
import type { Layer } from "leaflet";
import type { Refusals } from "../internal/arcgis/refusals.js";
import { LOADING_EVENTS, type LoadingEventMap } from "../internal/leaflet-events.js";
import { InteractiveLayerElement } from "./interactive-layer-element.js";

declare global {
  interface GlobalEventHandlersEventMap {
    "leaflet-login-needed": CustomEvent<LoginNeeded>;
  }
}

/** What the layers of these elements have in common. */
type ArcGISLayer = Layer & {
  readonly refusals: Refusals;
  set(options: {
    readonly params?: ArcGISLayerElement["params"];
    readonly opacity?: number;
    readonly minZoom?: number;
    readonly maxZoom?: number;
  }): void;
};

/**
 * The base class of the elements for services of ArcGIS: their address, and
 * the login that their server wants.
 *
 * The server has to allow requests from other origins, as ArcGIS does by
 * default.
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
  T extends ArcGISLayer = ArcGISLayer,
  Hit = unknown,
> extends InteractiveLayerElement<T, Hit, LoadingEventMap> {
  /** Attribute `url`: the address of the service, or of a layer in it. */
  declare url: string | undefined;
  /**
   * Attribute `params`: other parameters for what is shown and for clicks, as
   * a JSON object, such as `time`.
   */
  declare params: Readonly<Record<string, string | number | boolean>> | undefined;
  /** Attribute `opacity`. */
  declare opacity: number | undefined;
  /** Attribute `min-zoom`: the lowest zoom that the layer is shown at. */
  declare minZoom: number | undefined;
  /** Attribute `max-zoom`: the highest zoom that the layer is shown at. */
  declare maxZoom: number | undefined;

  static {
    defineOptions<ArcGISLayerElement, ArcGISLayer>(this, {
      url: { parse: parseString, option: false },
      params: {
        parse: parseRecord,
        onlyChanges: true,
        update: (layer, params) => layer.set({ params }),
      },
      opacity: { parse: parseNumber, update: (layer, opacity) => layer.set({ opacity }) },
      minZoom: { parse: parseNumber },
      maxZoom: { parse: parseNumber },
    });
  }

  /**
   * The names of the events of Leaflet that the element has.
   *
   * @internal
   */
  protected override get leafletEvents(): readonly string[] {
    return [...super.leafletEvents, ...LOADING_EVENTS];
  }

  /**
   * Why the layer shows nothing, if that is because its server wants a login.
   * As the `detail` of the event `leaflet-login-needed`, until there is another
   * login with {@link logIn}.
   */
  get loginNeeded(): LoginNeeded | undefined {
    const reason = this.leaflet?.refusals.reason;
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
      layer.refusals.onRefused = (reason) =>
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
}
