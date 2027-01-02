import { LayerGroup, type LayerOptions } from "leaflet";
import { GroupElement } from "./group-element.js";

/**
 * `<leaflet-layer-group>`: a Leaflet `LayerGroup`, for layers that come and go
 * together. See {@link GroupElement}.
 *
 * As in Leaflet, it does not get the events of its layers, and a popup in it
 * stands alone at its `latlng`. Use {@link FeatureGroupElement} for that.
 *
 * @example
 * ```html
 * <leaflet-layer-group>
 *   <leaflet-marker latlng="51.5, -0.09"></leaflet-marker>
 *   <leaflet-circle latlng="51.5, -0.09" radius="300"></leaflet-circle>
 * </leaflet-layer-group>
 * ```
 */
export class LayerGroupElement extends GroupElement {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-layer-group";

  /**
   * Creates the group, without layers.
   *
   * @returns The new group.
   */
  protected override createLayer(): LayerGroup {
    return new LayerGroup([], this.layerOptions<LayerOptions>());
  }
}
