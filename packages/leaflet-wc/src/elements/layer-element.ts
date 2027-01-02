import { defineOptions, parseBoolean, parseString, syncChildren } from "@mapez/element-core";
import { FeatureGroup, type Layer, type LayerOptions } from "leaflet";
import {
  type LayerOverlayEventMap,
  OVERLAY_EVENTS,
  passOn,
  tellAfter,
} from "../internal/leaflet-events.js";
import { layersOf } from "../internal/map-layers.js";
import { isSameTarget, type LayerTarget, MATCH_MAP, targetOf } from "../internal/protocol.js";
import { ElementEvents, type LayerElementEventMap } from "../internal/pointer-events.js";
import { LeafletElement } from "./leaflet-element.js";

/**
 * The base class of layer elements, mirroring Leaflet's `Layer`. A layer
 * element adds its layer to the map of its parent: a {@link PaneElement},
 * which puts the layer in that pane, or a {@link MapElement}, which uses the
 * layer's own `pane` option. In a {@link GroupElement}, the layer is in that
 * group, and in the same pane. In a {@link RendererElement}, shapes are drawn by
 * that renderer.
 *
 * Moving the element to another pane, group or map moves the layer; removing the
 * element removes the layer.
 *
 * With the attribute `hidden`, or the property, the element keeps its layer but
 * does not show it. A {@link LayersControlElement} sets it when a user turns the
 * layer off.
 *
 * Pointer events on the drawn layer are dispatched on the element, so
 * `onclick` and `addEventListener("click", …)` work, as do `dblclick`,
 * `contextmenu`, `pointerdown`, `pointerup`, `pointermove`, `pointerover`,
 * `pointerout`, `keydown` and `keyup`. A pointer event is a
 * {@link LayerPointerEvent}, with the `latlng` it is at. As in Leaflet,
 * {@link LayerElement.bubblingPointerEvents} decides whether the map gets the
 * event too, and an element without a listener leaves the event to the map.
 *
 * The element has the events of Leaflet for its popup and its tooltip too:
 * `popupopen`, `popupclose`, `tooltipopen` and `tooltipclose`. Like all events of
 * layers, they do not bubble.
 *
 * @example
 * ```ts
 * marker.addEventListener("click", (event) => console.log(event.latlng));
 * ```
 *
 * @typeParam T - The Leaflet layer the element manages.
 * @typeParam Events - The events that have more than the browser's.
 */
export abstract class LayerElement<
  T extends Layer = Layer,
  Events extends LayerElementEventMap = LayerElementEventMap,
> extends LeafletElement<T, Events & LayerOverlayEventMap> {
  /** Attribute `pane`: used only when the element is directly inside a map. */
  declare pane: LayerOptions["pane"];
  /** Attribute `attribution`. */
  declare attribution: LayerOptions["attribution"];
  /**
   * Attribute `bubbling-pointer-events`: whether the map also gets the
   * pointer events the element listens to. Leaflet's defaults are `false` for
   * markers and `true` for other layers.
   */
  declare bubblingPointerEvents: LayerOptions["bubblingPointerEvents"];
  /**
   * Attribute `layer-name`: the name in a `<leaflet-layers-control>`, which is
   * shown as text. Without it, the layer is not in the control.
   */
  declare layerName: string | undefined;
  /**
   * Attribute `base-layer`: whether it is one of the base layers of the map, of
   * which only one is shown at a time. The others are `hidden`: at first all but
   * the first one, and then the one before when another is shown.
   */
  declare baseLayer: boolean | undefined;

  static {
    defineOptions<LayerElement, Layer>(this, {
      pane: { parse: parseString },
      attribution: { parse: parseString },
      bubblingPointerEvents: { parse: parseBoolean },
      layerName: { parse: parseString, option: false },
      baseLayer: { parse: parseBoolean, option: false },
    });
  }

  /**
   * The attributes the element reacts to: one per option, and `hidden`.
   *
   * @returns The attribute names.
   */
  static override get observedAttributes(): string[] {
    return [...super.observedAttributes, "hidden"];
  }

  #target: LayerTarget | undefined;
  #endEvents: (() => void) | undefined;
  readonly #events = new ElementEvents(this, (type) => this.hasListener(type));

  /**
   * Applies an attribute change: `hidden` takes the layer off the map, and back
   * on. Called by the browser.
   *
   * @param name - The attribute's name.
   * @param oldValue - The previous value.
   * @param value - The new value, or `null` when the attribute was removed.
   */
  override attributeChangedCallback(
    name: string,
    oldValue: string | null,
    value: string | null,
  ): void {
    if (name !== "hidden") {
      super.attributeChangedCallback(name, oldValue, value);
      return;
    }
    const layer = this.leaflet;
    if (layer) {
      if (value === null) {
        this.#show(layer);
      } else {
        this.#hide(layer);
      }
      this.afterSync();
    }
  }

  /**
   * Sets an option. `layerName` and `baseLayer` are not of the Leaflet layer,
   * which stays.
   *
   * @param property - The option's property name.
   * @param value - The new value, or `undefined` to unset it.
   * @internal
   */
  override setOption(property: string, value: unknown): void {
    if (property !== "layerName" && property !== "baseLayer") {
      super.setOption(property, value);
      return;
    }
    this.storeOption(property, value);
    const layer = this.leaflet;
    const map = this.#target?.map;
    if (layer && map) {
      layersOf(map).unsetBase(this);
      this.#showIfWanted(layer);
      layersOf(map).changed();
    }
  }

  /**
   * Sets `hidden` to what the map shows, after somebody else has changed that. A
   * layer that is gone with its group is not hidden itself.
   *
   * @internal
   */
  [MATCH_MAP](): void {
    const layer = this.leaflet;
    const { group, map } = this.#target ?? {};
    if (!layer || !map) {
      return;
    }
    if (map.hasLayer(layer)) {
      this.hidden = false;
    } else if (!group || map.hasLayer(group)) {
      this.hidden = true;
    }
  }

  /**
   * Creates the layer, without adding it to a map.
   *
   * @returns The layer, or `undefined` when the element lacks what the layer
   * needs, such as a URL.
   */
  protected abstract createLayer(): T | undefined;

  /**
   * The options to pass to Leaflet, with `pane` set to the parent pane's name
   * when the element is in a `<leaflet-pane>`.
   *
   * @typeParam O - The Leaflet options type.
   * @returns The options.
   */
  protected layerOptions<O extends LayerOptions>(): Partial<O> {
    const options = this.leafletOptions<O>();
    const pane = this.#target?.pane;
    return pane === undefined ? options : { ...options, pane };
  }

  /**
   * The names of the events of Leaflet that the element has.
   *
   * @internal
   */
  protected get leafletEvents(): readonly string[] {
    return OVERLAY_EVENTS;
  }

  /**
   * Creates the layer for the parent's map or group.
   *
   * @returns The new layer, or `undefined` when the element is not in a map or cannot create it.
   */
  protected override attach(): T | undefined {
    const target = targetOf(this);
    if (!target) {
      return undefined;
    }
    this.#target = target;
    const layer = this.createLayer();
    if (layer) {
      layer.addEventParent(this.#events);
      this.#endEvents = passOn(layer, this.leafletEvents, this);
    } else {
      this.#target = undefined;
    }
    return layer;
  }

  /**
   * Adds the layer to the parent's map or group, unless it is `hidden`, and
   * dispatches `leaflet-ready`. Events of that, such as the `loading` of tiles,
   * are before it.
   *
   * @param layer - The new layer.
   */
  protected override announce(layer: T): void {
    this.#showIfWanted(layer);
    // In one of the events, the page can have removed the element.
    const map = this.#target?.map;
    if (map && this.leaflet === layer) {
      layersOf(map).changed();
      super.announce(layer);
    }
  }

  /**
   * Removes the layer from its map or group.
   *
   * @param layer - The layer to remove.
   */
  protected override detach(layer: T): void {
    const map = this.#target?.map;
    if (map) {
      layersOf(map).leaves(layer);
      this.#hide(layer);
      layersOf(map).changed();
    }
    this.#endEvents?.();
    this.#endEvents = undefined;
    layer.removeEventParent(this.#events);
    this.#events.group = undefined;
    this.#target = undefined;
  }

  /**
   * Checks the layer is still in the parent's map, pane and group.
   *
   * @returns Whether to keep the layer.
   */
  protected override isCurrent(): boolean {
    return isSameTarget(targetOf(this), this.#target);
  }

  /** Brings child elements, such as a popup bound to the layer, up to date. */
  protected override afterSync(): void {
    syncChildren(this);
  }

  /**
   * The map that the layer is added to.
   *
   * @internal
   */
  protected get targetMap(): LayerTarget["map"] | undefined {
    return this.#target?.map;
  }

  /**
   * The pane that the parent gives the layer.
   *
   * @internal
   */
  protected get targetPane(): LayerTarget["pane"] {
    return this.#target?.pane;
  }

  /**
   * The renderer that the element is in, if any.
   *
   * @internal
   */
  protected get targetRenderer(): LayerTarget["renderer"] {
    return this.#target?.renderer;
  }

  /** Shows the layer, unless it is `hidden`, or a base layer while there is another. */
  #showIfWanted(layer: T): void {
    const map = this.#target?.map;
    if (map && this.baseLayer && !this.hasAttribute("hidden")) {
      this.hidden = layersOf(map).hasOtherBase(this);
    }
    if (!this.hasAttribute("hidden")) {
      this.#show(layer);
    }
  }

  #show(layer: T): void {
    if (!this.#target) {
      return;
    }
    const { group, map } = this.#target;
    if (this.baseLayer) {
      layersOf(map).setBase(this);
    }
    tellAfter(() => (group ?? map).addLayer(layer));
    if (group instanceof FeatureGroup) {
      // Leaflet tells the older one of the two first, which is the group.
      layer.removeEventParent(group);
      this.#events.group = group;
    }
  }

  #hide(layer: T): void {
    const { group, map } = this.#target ?? {};
    if (map) {
      layersOf(map).unsetBase(this);
    }
    group?.removeLayer(layer);
    // Also in a group, whose layers can be shown without it.
    if (map?.hasLayer(layer)) {
      map.removeLayer(layer);
    }
  }
}
