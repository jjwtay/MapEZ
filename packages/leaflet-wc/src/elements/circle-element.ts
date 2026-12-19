import { Circle, type CircleOptions } from "leaflet";
import { CircleMarkerElement } from "./circle-marker-element.js";

/**
 * `<leaflet-circle>`: a Leaflet `Circle`, with a `radius` in metres. Needs a
 * `latlng`.
 *
 * @example
 * ```html
 * <leaflet-circle latlng="51.508, -0.11" radius="500" fill-color="#f03" fill-opacity="0.5"></leaflet-circle>
 * ```
 */
export class CircleElement extends CircleMarkerElement {
  /** The element's tag name. */
  static override readonly elementName: string = "leaflet-circle";

  /** The circle, while the element is in a map and has a `latlng`. */
  override get leaflet(): Circle | undefined {
    const layer = super.leaflet;
    return layer instanceof Circle ? layer : undefined;
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The circle, or `undefined` without a `latlng`.
   */
  protected override createLayer(): Circle | undefined {
    const { latLng } = this;
    return latLng === undefined
      ? undefined
      : new Circle(latLng, this.layerOptions<CircleOptions>());
  }
}
