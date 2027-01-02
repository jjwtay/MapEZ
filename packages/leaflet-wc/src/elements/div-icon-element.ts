import { defineOptions } from "@mapez/element-core";
import { DivIcon, type DivIconOptions } from "leaflet";
import { parsePoint } from "../internal/parsers.js";
import { MarkerIconElement } from "./marker-icon-element.js";

/**
 * `<leaflet-div-icon>`: a Leaflet `DivIcon`, HTML of your own as the icon of the
 * {@link MarkerElement} that it is in. Its children are the icon, and can change
 * while they are on the map. See {@link ContentElement} for how, and
 * {@link MarkerIconElement} for its options.
 *
 * It is a white square of 12 by 12 pixels with a border, unless `icon-size` and
 * `leaflet-class-name` say otherwise. An empty `leaflet-class-name` leaves the
 * style to you.
 *
 * @example
 * ```html
 * <leaflet-marker latlng="51.5, -0.09">
 *   <leaflet-div-icon icon-size="30, 30"><b>12</b></leaflet-div-icon>
 * </leaflet-marker>
 * ```
 */
export class DivIconElement extends MarkerIconElement<DivIcon> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-div-icon";

  /** Attribute `bg-pos`: `"x, y"` in pixels, the place of a background image in the icon. */
  declare bgPos: DivIconOptions["bgPos"];

  static {
    defineOptions<DivIconElement, DivIcon>(this, { bgPos: { parse: parsePoint } });
  }

  /**
   * Creates an icon that shows the element's children.
   *
   * @returns The icon.
   */
  protected override createIcon(): DivIcon {
    const html = this.takeContent();
    // So that the style of the icon, such as `display: flex`, is for the children.
    html.style.display = "contents";
    return new DivIcon({ ...this.leafletOptions<DivIconOptions>(), html });
  }
}
