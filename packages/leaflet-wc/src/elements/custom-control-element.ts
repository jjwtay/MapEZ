import type { Control, ControlOptions } from "leaflet";
import { ContentControl } from "../internal/content-control.js";
import { ControlElement } from "./control-element.js";

/**
 * `<leaflet-control>`: a control with HTML of your own, such as a legend or a
 * button. Its children are shown in a corner of the map, `topright` unless
 * `position` says otherwise. See {@link ContentElement} for how to change them.
 *
 * Clicks, double clicks, drags and the wheel in it do not reach the map. Listen
 * to events on the children: they are not in the element while they are on the
 * map, so their events do not get to it.
 *
 * @example
 * ```html
 * <leaflet-map center="51.505, -0.09" zoom="13">
 *   <leaflet-control position="bottomleft">
 *     <button onclick="print()">Print</button>
 *   </leaflet-control>
 * </leaflet-map>
 * ```
 */
export class CustomControlElement extends ControlElement {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-control";

  /**
   * Creates a control that shows the element's children.
   *
   * @returns The new control.
   */
  protected override createControl(): Control {
    return new ContentControl(this.takeContent(), this.leafletOptions<ControlOptions>());
  }

  /**
   * Removes the control, and takes the children back.
   *
   * @param control - The control to remove.
   */
  protected override detach(control: Control): void {
    super.detach(control);
    this.returnContent();
  }
}
