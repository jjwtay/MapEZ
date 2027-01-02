import { defineOptions, parseLatLng, parseNumber } from "@mapez/element-core";
import {
  CircleMarker,
  type Circle,
  type CircleMarkerOptions,
  type LatLngExpression,
} from "leaflet";
import { moveTo } from "../internal/view.js";
import { PathElement } from "./path-element.js";

/**
 * `<leaflet-circle-marker>`: a Leaflet `CircleMarker`, a circle with a radius
 * in pixels. Needs a `latlng`.
 *
 * `latlng` and `radius` update the existing layer (`setLatLng`, `setRadius`),
 * as do the style options of {@link PathElement}.
 *
 * Its {@link leaflet} is typed to include the layer of {@link CircleElement},
 * which extends it.
 *
 * @example
 * ```html
 * <leaflet-circle-marker latlng="51.5, -0.09" radius="8" color="#3388ff"></leaflet-circle-marker>
 * ```
 */
export class CircleMarkerElement extends PathElement<CircleMarker | Circle> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-circle-marker";

  /** Attribute `latlng`: `"lat, lng"`. */
  declare latLng: LatLngExpression | undefined;
  /** Attribute `radius`: in pixels (in metres for {@link CircleElement}). */
  declare radius: CircleMarkerOptions["radius"];

  static {
    defineOptions<CircleMarkerElement, CircleMarker | Circle>(this, {
      latLng: {
        parse: parseLatLng,
        attribute: "latlng",
        option: false,
        update: (layer, latLng) => moveTo(layer, latLng, () => layer.redraw()),
      },
      radius: { parse: parseNumber, update: (layer, radius) => layer.setRadius(radius) },
    });
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The circle marker, or `undefined` without a `latlng`.
   */
  protected override createLayer(): CircleMarker | Circle | undefined {
    const { latLng } = this;
    return latLng === undefined
      ? undefined
      : new CircleMarker(latLng, this.layerOptions<CircleMarkerOptions>());
  }
}
