import {
  Polyline,
  type LatLngExpression,
  type NestedCoords,
  type Polygon,
  type PolylineOptions,
  type Rectangle,
} from "leaflet";
import { defineOptions } from "../internal/options.js";
import { parseBoolean, parseLatLngs, parseNumber } from "../internal/parsers.js";
import { PathElement } from "./path-element.js";

/**
 * `<leaflet-polyline>`: a Leaflet `Polyline`. Needs `latlngs`: a JSON array
 * of `[lat, lng]` pairs, or an array of such arrays for a multi-polyline.
 *
 * `latlngs` updates the existing layer (`setLatLngs`), as do the style
 * options of {@link PathElement}; `smooth-factor` and `no-clip` replace it.
 *
 * Its {@link leaflet} is typed to include the layers of
 * {@link PolygonElement} and {@link RectangleElement}, which extend it.
 *
 * @example
 * ```html
 * <leaflet-polyline latlngs="[[45.51, -122.68], [37.77, -122.43], [34.04, -118.2]]" color="red"></leaflet-polyline>
 * ```
 */
export class PolylineElement extends PathElement<Polyline | Polygon | Rectangle> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-polyline";

  /** Attribute `latlngs`: JSON `[[lat, lng], …]`, nested for multiple parts. */
  declare latLngs: NestedCoords<LatLngExpression> | undefined;
  /** Attribute `smooth-factor`. */
  declare smoothFactor: PolylineOptions["smoothFactor"];
  /** Attribute `no-clip`. */
  declare noClip: PolylineOptions["noClip"];

  static {
    defineOptions<PolylineElement, Polyline | Polygon | Rectangle>(this, {
      latLngs: {
        parse: parseLatLngs,
        attribute: "latlngs",
        option: false,
        update: (layer, latLngs) => layer.setLatLngs(latLngs),
      },
      smoothFactor: { parse: parseNumber },
      noClip: { parse: parseBoolean },
    });
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The polyline, or `undefined` without `latlngs`.
   */
  protected override createLayer(): Polyline | Polygon | Rectangle | undefined {
    const { latLngs } = this;
    if (latLngs === undefined) {
      return undefined;
    }
    const polyline: Polyline = new Polyline(latLngs, this.layerOptions<PolylineOptions>());
    return polyline;
  }
}
