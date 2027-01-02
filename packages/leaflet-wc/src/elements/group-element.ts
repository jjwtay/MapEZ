import { LAYER_TARGET, type LayerTarget } from "../internal/protocol.js";
import type { LayerElementEventMap } from "../internal/pointer-events.js";
import type { LayerGroup } from "leaflet";
import { LayerElement } from "./layer-element.js";

/**
 * The base class of elements that have other layer elements in them, mirroring
 * Leaflet's `LayerGroup`: {@link LayerGroupElement} and
 * {@link FeatureGroupElement}. The layers in it, which can be groups too, are
 * added to the map and removed from it together.
 *
 * The layers are in the pane that the group is in. Directly in a map, `pane`
 * of the group is that of all its layers, and without it each layer has its
 * own.
 *
 * @example
 * An element for a group of your own, such as of a plugin:
 *
 * ```ts
 * class ClusterElement extends GroupElement<MarkerCluster> {
 *   protected override createLayer(): MarkerCluster {
 *     return new MarkerCluster(this.layerOptions());
 *   }
 * }
 * customElements.define("my-cluster", ClusterElement);
 * ```
 *
 * @typeParam T - The Leaflet group the element manages.
 * @typeParam Events - The events that have more than the browser's.
 */
export abstract class GroupElement<
  T extends LayerGroup = LayerGroup,
  Events extends LayerElementEventMap = LayerElementEventMap,
> extends LayerElement<T, Events> {
  /**
   * Where child layers should add themselves: this group, in its pane.
   *
   * @returns The target, or `undefined` while the group is not in a map.
   * @internal
   */
  [LAYER_TARGET](): LayerTarget | undefined {
    const { leaflet: group, targetMap: map } = this;
    return group && map
      ? { map, pane: this.targetPane ?? this.pane, group, renderer: this.targetRenderer }
      : undefined;
  }
}
