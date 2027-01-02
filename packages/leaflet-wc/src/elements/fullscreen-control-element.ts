import { defineOptions, parseBoolean, parseString } from "@mapez/element-core";
import { FullscreenControl, type FullscreenControlOptions } from "leaflet";
import { ControlElement } from "./control-element.js";

/**
 * `<leaflet-fullscreen-control>`: a Leaflet `FullscreenControl`, a button that
 * shows the map on the whole screen, in the corner `topleft` by default. See
 * {@link ControlElement}.
 *
 * The Leaflet map fires `enterfullscreen` and `exitfullscreen`. Moving or
 * replacing the control ends the fullscreen mode.
 *
 * @example
 * ```html
 * <leaflet-map center="51.505, -0.09" zoom="13">
 *   <leaflet-fullscreen-control enter-title="Larger map"></leaflet-fullscreen-control>
 * </leaflet-map>
 * ```
 */
export class FullscreenControlElement extends ControlElement<FullscreenControl> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-fullscreen-control";

  /** Attribute `enter-text`: the HTML of the button while the map is not fullscreen. */
  declare enterText: FullscreenControlOptions["enterText"];
  /** Attribute `enter-title`: the title of the button while the map is not fullscreen. */
  declare enterTitle: FullscreenControlOptions["enterTitle"];
  /** Attribute `exit-text`: the HTML of the button while the map is fullscreen. */
  declare exitText: FullscreenControlOptions["exitText"];
  /** Attribute `exit-title`: the title of the button while the map is fullscreen. */
  declare exitTitle: FullscreenControlOptions["exitTitle"];
  /**
   * The element to show on the whole screen, such as a parent that has a
   * sidebar too. It is the map by default. A property only.
   */
  declare container: FullscreenControlOptions["container"];
  /** Attribute `pseudo`: whether to fill the window instead of the whole screen. */
  declare pseudo: FullscreenControlOptions["pseudo"];

  static {
    defineOptions<FullscreenControlElement, FullscreenControl>(this, {
      enterText: { parse: parseString },
      enterTitle: { parse: parseString },
      exitText: { parse: parseString },
      exitTitle: { parse: parseString },
      container: {},
      pseudo: { parse: parseBoolean },
    });
  }

  /**
   * Creates the control with the element's options.
   *
   * @returns The new control.
   */
  protected override createControl(): FullscreenControl {
    return new FullscreenControl(this.leafletOptions<FullscreenControlOptions>());
  }
}
