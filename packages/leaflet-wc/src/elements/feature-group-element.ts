import { FeatureGroup, type LayerOptions } from "leaflet";
import type { GroupOverlayEventMap } from "../internal/leaflet-events.js";
import type { LayerGroupEventMap } from "../internal/pointer-events.js";
import { GroupElement } from "./group-element.js";

/**
 * `<leaflet-feature-group>`: a Leaflet `FeatureGroup`, with one popup, one
 * tooltip and one listener for all layers in it. See {@link GroupElement}.
 *
 * A pointer event on a layer is dispatched on the layer's element first, and
 * then on that of the group, as a {@link LayerGroupEvent} with the `layer`. A
 * listener that calls `stopPropagation()` keeps it from the groups around it,
 * from their popups, and from the map.
 *
 * A popup opens on the layer that was clicked, and can have content for each
 * one: see {@link DivOverlayElement.contentOf}. With `open`, it opens on the
 * first layer.
 *
 * @example
 * ```html
 * <leaflet-feature-group onclick="console.log(event.layer)">
 *   <leaflet-marker latlng="51.5, -0.09"></leaflet-marker>
 *   <leaflet-marker latlng="51.51, -0.1"></leaflet-marker>
 *   <leaflet-popup>One of our shops</leaflet-popup>
 * </leaflet-feature-group>
 * ```
 */
export class FeatureGroupElement extends GroupElement<
  FeatureGroup,
  LayerGroupEventMap & GroupOverlayEventMap
> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-feature-group";

  /**
   * Creates the group, without layers.
   *
   * @returns The new group.
   */
  protected override createLayer(): FeatureGroup {
    return new FeatureGroup([], this.layerOptions<LayerOptions>());
  }
}
