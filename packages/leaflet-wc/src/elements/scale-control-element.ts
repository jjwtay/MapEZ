import { defineOptions, parseBoolean, parseNumber } from "@mapez/element-core";
import { ScaleControl, type ScaleControlOptions } from "leaflet";
import { ControlElement } from "./control-element.js";

/**
 * `<leaflet-scale-control>`: a Leaflet `ScaleControl`, which shows the scale at
 * the center of the map, in the corner `bottomleft` by default. See
 * {@link ControlElement}.
 *
 * @example
 * ```html
 * <leaflet-map center="51.505, -0.09" zoom="13">
 *   <leaflet-scale-control imperial="false" max-width="200"></leaflet-scale-control>
 * </leaflet-map>
 * ```
 */
export class ScaleControlElement extends ControlElement<ScaleControl> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-scale-control";

  /** Attribute `max-width`: the most that the control is wide, in pixels; 100 by default. */
  declare maxWidth: ScaleControlOptions["maxWidth"];
  /** Attribute `metric`: whether to show metres and kilometres, as by default. */
  declare metric: ScaleControlOptions["metric"];
  /** Attribute `imperial`: whether to show feet and miles, as by default. */
  declare imperial: ScaleControlOptions["imperial"];
  /** Attribute `update-when-idle`: whether to update after the map has moved, and not while it does. */
  declare updateWhenIdle: ScaleControlOptions["updateWhenIdle"];

  static {
    defineOptions<ScaleControlElement, ScaleControl>(this, {
      maxWidth: { parse: parseNumber },
      metric: { parse: parseBoolean },
      imperial: { parse: parseBoolean },
      updateWhenIdle: { parse: parseBoolean },
    });
  }

  /**
   * Creates the control with the element's options.
   *
   * @returns The new control.
   */
  protected override createControl(): ScaleControl {
    return new ScaleControl(this.leafletOptions<ScaleControlOptions>());
  }
}
