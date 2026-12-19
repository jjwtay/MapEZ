import { Polygon, Rectangle, type PolylineOptions } from "leaflet";
import { PolylineElement } from "./polyline-element.js";

/**
 * `<leaflet-polygon>`: a Leaflet `Polygon`. Needs `latlngs`: a JSON array of
 * `[lat, lng]` pairs, with further arrays for holes or multiple polygons.
 *
 * Its {@link leaflet} is typed to include the layer of
 * {@link RectangleElement}, which extends it.
 *
 * @example
 * ```html
 * <leaflet-polygon latlngs="[[51.509, -0.08], [51.503, -0.06], [51.51, -0.047]]" fill-color="#f03"></leaflet-polygon>
 * ```
 */
export class PolygonElement extends PolylineElement {
  /** The element's tag name. */
  static override readonly elementName: string = "leaflet-polygon";

  /** The polygon, while the element is in a map and has `latlngs`. */
  override get leaflet(): Polygon | Rectangle | undefined {
    const layer = super.leaflet;
    return layer instanceof Polygon || layer instanceof Rectangle ? layer : undefined;
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The polygon, or `undefined` without `latlngs`.
   */
  protected override createLayer(): Polygon | Rectangle | undefined {
    const { latLngs } = this;
    return latLngs === undefined
      ? undefined
      : new Polygon(latLngs, this.layerOptions<PolylineOptions>());
  }
}
