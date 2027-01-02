import { defineOptions, parseString } from "@mapez/element-core";
import { ZoomControl, type ZoomControlOptions } from "leaflet";
import { type OwnControl, ownZoomControl } from "../internal/own-controls.js";
import { ControlElement } from "./control-element.js";

/**
 * `<leaflet-zoom-control>`: a Leaflet `ZoomControl`, the buttons to zoom in and
 * out, in the corner `topleft` by default. See {@link ControlElement}.
 *
 * It takes the place of the control that the map has on its own, whatever the
 * map's `zoom-control` is. The map has its own again when the element is
 * removed, unless `zoom-control` is `false`.
 *
 * @example
 * ```html
 * <leaflet-map center="51.505, -0.09" zoom="13">
 *   <leaflet-zoom-control position="bottomright" zoom-in-title="Closer"></leaflet-zoom-control>
 * </leaflet-map>
 * ```
 */
export class ZoomControlElement extends ControlElement<ZoomControl> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-zoom-control";

  /** Attribute `zoom-in-text`: the HTML of the button to zoom in. */
  declare zoomInText: ZoomControlOptions["zoomInText"];
  /** Attribute `zoom-in-title`: the title of the button to zoom in. */
  declare zoomInTitle: ZoomControlOptions["zoomInTitle"];
  /** Attribute `zoom-out-text`: the HTML of the button to zoom out. */
  declare zoomOutText: ZoomControlOptions["zoomOutText"];
  /** Attribute `zoom-out-title`: the title of the button to zoom out. */
  declare zoomOutTitle: ZoomControlOptions["zoomOutTitle"];

  static {
    defineOptions<ZoomControlElement, ZoomControl>(this, {
      zoomInText: { parse: parseString },
      zoomInTitle: { parse: parseString },
      zoomOutText: { parse: parseString },
      zoomOutTitle: { parse: parseString },
    });
  }

  /**
   * The zoom control of the map.
   *
   * @internal
   */
  protected override get ownControl(): OwnControl<ZoomControl> {
    return ownZoomControl;
  }

  /**
   * Creates the control with the element's options.
   *
   * @returns The new control.
   */
  protected override createControl(): ZoomControl {
    return new ZoomControl(this.leafletOptions<ZoomControlOptions>());
  }
}
