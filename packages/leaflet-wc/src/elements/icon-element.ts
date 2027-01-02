import { defineOptions, parseBooleanOrString, parseString } from "@mapez/element-core";
import { Icon, type IconOptions } from "leaflet";
import { parseIconSize, parsePoint } from "../internal/parsers.js";
import { MarkerIconElement } from "./marker-icon-element.js";

/**
 * `<leaflet-icon>`: a Leaflet `Icon`, an image for the {@link MarkerElement} that
 * it is in, which can have a shadow. Needs an `icon-url`. See
 * {@link MarkerIconElement}.
 *
 * @example
 * ```html
 * <leaflet-marker latlng="51.5, -0.09">
 *   <leaflet-icon icon-url="leaf.png" icon-size="38, 95" icon-anchor="22, 94"></leaflet-icon>
 * </leaflet-marker>
 * ```
 */
export class IconElement extends MarkerIconElement {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-icon";

  /** Attribute `icon-url`: the address of the image. */
  declare iconUrl: IconOptions["iconUrl"];
  /** Attribute `icon-retina-url`: the address of a larger image, for screens with more pixels. */
  declare iconRetinaUrl: IconOptions["iconRetinaUrl"];
  /** Attribute `shadow-url`: the address of the image of the shadow. Without it, there is none. */
  declare shadowUrl: IconOptions["shadowUrl"];
  /** Attribute `shadow-retina-url`: the address of a larger shadow, for screens with more pixels. */
  declare shadowRetinaUrl: IconOptions["shadowRetinaUrl"];
  /** Attribute `shadow-size`: the size of the shadow in pixels, as the `icon-size`. */
  declare shadowSize: IconOptions["shadowSize"];
  /**
   * Attribute `shadow-anchor`: `"x, y"` in pixels, the point of the shadow that is
   * at the place of the marker. It is the `icon-anchor` by default.
   */
  declare shadowAnchor: IconOptions["shadowAnchor"];
  /** Attribute `cross-origin`: a boolean, or the value of the `crossorigin` attribute of the images. */
  declare crossOrigin: IconOptions["crossOrigin"];

  static {
    defineOptions<IconElement, Icon>(this, {
      iconUrl: { parse: parseString },
      iconRetinaUrl: { parse: parseString },
      shadowUrl: { parse: parseString },
      shadowRetinaUrl: { parse: parseString },
      shadowSize: { parse: parseIconSize },
      shadowAnchor: { parse: parsePoint },
      crossOrigin: { parse: parseBooleanOrString },
    });
  }

  /**
   * Creates the icon from the element's options.
   *
   * @returns The icon, or `undefined` without an `icon-url`.
   */
  protected override createIcon(): Icon | undefined {
    return this.iconUrl ? new Icon(this.leafletOptions<IconOptions>()) : undefined;
  }
}
