import { Marker, type LatLngExpression, type MarkerOptions } from "leaflet";
import { defineOptions } from "../internal/options.js";
import {
  parseBoolean,
  parseLatLng,
  parseNumber,
  parsePoint,
  parseString,
} from "../internal/parsers.js";
import { LayerElement } from "./layer-element.js";

/**
 * `<leaflet-marker>`: a Leaflet `Marker`. Needs a `latlng`.
 *
 * `latlng`, `opacity`, `z-index-offset`, `rotation`, `icon` and
 * `leaflet-draggable` update the existing marker; other options replace it.
 *
 * Leaflet's `title` and `draggable` options clash with `HTMLElement`
 * properties, so they are `leafletTitle` and `leafletDraggable`
 * (`leaflet-title`, `leaflet-draggable`). The icon is a property only: set
 * it to a Leaflet `Icon`, such as a `DivIcon`.
 *
 * @example
 * ```html
 * <leaflet-marker latlng="51.5, -0.09" leaflet-title="London" leaflet-draggable></leaflet-marker>
 * ```
 */
export class MarkerElement extends LayerElement<Marker> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-marker";

  /**
   * Attribute `latlng`: `"lat, lng"`. Reads the marker's current position, so
   * it follows dragging, and a replaced marker keeps it.
   */
  declare latLng: LatLngExpression | undefined;
  /** Property only: the marker's Leaflet `Icon`. */
  declare icon: MarkerOptions["icon"];
  /** Attribute `interactive`. */
  declare interactive: MarkerOptions["interactive"];
  /** Attribute `keyboard`. */
  declare keyboard: MarkerOptions["keyboard"];
  /**
   * Attribute `leaflet-title`: Leaflet's `title` option, renamed because
   * `title` is an `HTMLElement` property.
   */
  declare leafletTitle: MarkerOptions["title"];
  /** Attribute `alt`. */
  declare alt: MarkerOptions["alt"];
  /** Attribute `z-index-offset`. */
  declare zIndexOffset: MarkerOptions["zIndexOffset"];
  /** Attribute `opacity`. */
  declare opacity: MarkerOptions["opacity"];
  /** Attribute `rotation`: degrees clockwise. */
  declare rotation: MarkerOptions["rotation"];
  /** Attribute `rise-on-hover`. */
  declare riseOnHover: MarkerOptions["riseOnHover"];
  /** Attribute `rise-offset`. */
  declare riseOffset: MarkerOptions["riseOffset"];
  /** Attribute `shadow-pane`. */
  declare shadowPane: MarkerOptions["shadowPane"];
  /** Attribute `auto-pan-on-focus`. */
  declare autoPanOnFocus: MarkerOptions["autoPanOnFocus"];
  /**
   * Attribute `leaflet-draggable`: Leaflet's `draggable` option, renamed
   * because `draggable` is an `HTMLElement` property.
   */
  declare leafletDraggable: MarkerOptions["draggable"];
  /** Attribute `auto-pan`. */
  declare autoPan: MarkerOptions["autoPan"];
  /** Attribute `auto-pan-padding`: `"x, y"` in pixels. */
  declare autoPanPadding: MarkerOptions["autoPanPadding"];
  /** Attribute `auto-pan-speed`. */
  declare autoPanSpeed: MarkerOptions["autoPanSpeed"];

  static {
    defineOptions<MarkerElement, Marker>(this, {
      latLng: {
        parse: parseLatLng,
        attribute: "latlng",
        option: false,
        update: (marker, latLng) => marker.setLatLng(latLng),
        read: (marker) => marker.getLatLng(),
      },
      icon: { update: (marker, icon) => marker.setIcon(icon) },
      interactive: { parse: parseBoolean },
      keyboard: { parse: parseBoolean },
      leafletTitle: { parse: parseString, option: "title" },
      alt: { parse: parseString },
      zIndexOffset: {
        parse: parseNumber,
        update: (marker, offset) => marker.setZIndexOffset(offset),
      },
      opacity: { parse: parseNumber, update: (marker, opacity) => marker.setOpacity(opacity) },
      rotation: {
        parse: parseNumber,
        update: (marker, rotation) => marker.setRotation(rotation),
      },
      riseOnHover: { parse: parseBoolean },
      riseOffset: { parse: parseNumber },
      shadowPane: { parse: parseString },
      autoPanOnFocus: { parse: parseBoolean },
      leafletDraggable: {
        parse: parseBoolean,
        option: "draggable",
        update: (marker, draggable) => {
          marker.options.draggable = draggable;
          if (draggable) {
            marker.dragging?.enable();
          } else {
            marker.dragging?.disable();
          }
        },
      },
      autoPan: { parse: parseBoolean },
      autoPanPadding: { parse: parsePoint },
      autoPanSpeed: { parse: parseNumber },
    });
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The marker, or `undefined` without a `latlng`.
   */
  protected override createLayer(): Marker | undefined {
    const { latLng } = this;
    return latLng === undefined
      ? undefined
      : new Marker(latLng, this.layerOptions<MarkerOptions>());
  }
}
