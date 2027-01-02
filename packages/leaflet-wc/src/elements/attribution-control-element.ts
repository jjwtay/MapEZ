import { defineOptions, parseString, parseStringOrFalse } from "@mapez/element-core";
import { AttributionControl, type AttributionControlOptions } from "leaflet";
import { type OwnControl, ownAttributionControl } from "../internal/own-controls.js";
import { ControlElement } from "./control-element.js";

/**
 * `<leaflet-attribution-control>`: a Leaflet `AttributionControl`, which shows
 * the `attribution` of the layers on the map, in the corner `bottomright` by
 * default. See {@link ControlElement}.
 *
 * It takes the place of the control that the map has on its own, whatever the
 * map's `attribution-control` is. The map has its own again when the element is
 * removed, unless `attribution-control` is `false`.
 *
 * `position` and `leaflet-prefix` update the existing control.
 *
 * @example
 * ```html
 * <leaflet-map center="51.505, -0.09" zoom="13">
 *   <leaflet-attribution-control leaflet-prefix="false"></leaflet-attribution-control>
 * </leaflet-map>
 * ```
 */
export class AttributionControlElement extends ControlElement<AttributionControl> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-attribution-control";

  /**
   * Attribute `leaflet-prefix`: Leaflet's `prefix` option, the HTML before the
   * attributions, or `false` for none. Renamed because `prefix` is an `Element`
   * property.
   */
  declare leafletPrefix: AttributionControlOptions["prefix"];

  static {
    defineOptions<AttributionControlElement, AttributionControl>(this, {
      leafletPrefix: {
        parse: parseStringOrFalse(parseString),
        option: "prefix",
        update: (control, prefix) => control.setPrefix(prefix),
      },
    });
  }

  /**
   * The attribution control of the map.
   *
   * @internal
   */
  protected override get ownControl(): OwnControl<AttributionControl> {
    return ownAttributionControl;
  }

  /**
   * Creates the control with the element's options.
   *
   * @returns The new control.
   */
  protected override createControl(): AttributionControl {
    return new AttributionControl(this.leafletOptions<AttributionControlOptions>());
  }
}
