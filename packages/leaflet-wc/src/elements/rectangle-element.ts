import { Rectangle, type LatLngBoundsExpression, type PolylineOptions } from "leaflet";
import { defineOptions } from "../internal/options.js";
import { parseLatLngBounds } from "../internal/parsers.js";
import { PolygonElement } from "./polygon-element.js";

/**
 * `<leaflet-rectangle>`: a Leaflet `Rectangle`. Needs `bounds`, which
 * updates the existing layer (`setBounds`).
 *
 * @example
 * ```html
 * <leaflet-rectangle bounds="54.559, -5.767, 56.1, -3.021" color="#ff7800" weight="1"></leaflet-rectangle>
 * ```
 */
export class RectangleElement extends PolygonElement {
  /** The element's tag name. */
  static override readonly elementName: string = "leaflet-rectangle";

  /** Attribute `bounds`: `"south, west, north, east"`. */
  declare bounds: LatLngBoundsExpression | undefined;

  static {
    defineOptions<RectangleElement, Rectangle>(this, {
      bounds: {
        parse: parseLatLngBounds,
        option: false,
        update: (layer, bounds) => layer.setBounds(bounds),
      },
    });
  }

  /** The rectangle, while the element is in a map and has `bounds`. */
  override get leaflet(): Rectangle | undefined {
    const layer = super.leaflet;
    return layer instanceof Rectangle ? layer : undefined;
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The rectangle, or `undefined` without `bounds`.
   */
  protected override createLayer(): Rectangle | undefined {
    const { bounds } = this;
    return bounds === undefined
      ? undefined
      : new Rectangle(bounds, this.layerOptions<PolylineOptions>());
  }
}
