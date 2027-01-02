import { defineOptions, parseString } from "@mapez/element-core";
import { DefaultIcon, type DefaultIconOptions } from "leaflet";
import { IconElement } from "./icon-element.js";

/**
 * `<leaflet-default-icon>`: a Leaflet `DefaultIcon`, the pin that markers have
 * without another icon, in a `color` of your own. It goes in a
 * {@link MarkerElement}. See {@link MarkerIconElement}.
 *
 * @example
 * ```html
 * <leaflet-marker latlng="51.5, -0.09">
 *   <leaflet-default-icon color="crimson"></leaflet-default-icon>
 * </leaflet-marker>
 * ```
 */
export class DefaultIconElement extends IconElement {
  /** The element's tag name. */
  static override readonly elementName: string = "leaflet-default-icon";

  /** Attribute `color`: the CSS color of the pin. Without it, the pin is blue. */
  declare color: DefaultIconOptions["color"];

  static {
    defineOptions<DefaultIconElement, DefaultIcon>(this, { color: { parse: parseString } });
  }

  /** The icon, while the element is in a marker. */
  override get leaflet(): DefaultIcon | undefined {
    const icon = super.leaflet;
    return icon instanceof DefaultIcon ? icon : undefined;
  }

  /**
   * Creates the icon from the element's options.
   *
   * @returns The icon.
   */
  protected override createIcon(): DefaultIcon {
    return new DefaultIcon(this.leafletOptions<DefaultIconOptions>());
  }
}
