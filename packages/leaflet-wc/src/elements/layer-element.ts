import type { Layer, LayerOptions } from "leaflet";
import { defineOptions } from "../internal/options.js";
import { parseBoolean, parseString } from "../internal/parsers.js";
import {
  LAYER_TARGET,
  isLayerParent,
  syncChildren,
  type LayerTarget,
} from "../internal/protocol.js";
import {
  ElementEvents,
  ListenerRegistry,
  type LayerElementEventMap,
} from "../internal/pointer-events.js";
import { LeafletElement } from "./leaflet-element.js";

/**
 * The base class of layer elements, mirroring Leaflet's `Layer`. A layer
 * element adds its layer to the map of its parent: a {@link PaneElement},
 * which puts the layer in that pane, or a {@link MapElement}, which uses the
 * layer's own `pane` option.
 *
 * Moving the element to another pane or map moves the layer; removing the
 * element removes the layer.
 *
 * Pointer events on the drawn layer are dispatched on the element, so
 * `onclick` and `addEventListener("click", …)` work, as do `dblclick`,
 * `contextmenu`, `pointerdown`, `pointerup`, `pointermove`, `pointerover`,
 * `pointerout`, `keydown` and `keyup`. A pointer event is a
 * {@link LayerPointerEvent}, with the `latlng` it is at. As in Leaflet,
 * {@link LayerElement.bubblingPointerEvents} decides whether the map gets the
 * event too, and an element without a listener leaves the event to the map.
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
> extends LeafletElement<T> {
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

  static {
    defineOptions<LayerElement, Layer>(this, {
      pane: { parse: parseString },
      attribution: { parse: parseString },
      bubblingPointerEvents: { parse: parseBoolean },
    });
  }

  #target: LayerTarget | undefined;
  readonly #listeners = new ListenerRegistry();
  readonly #events = new ElementEvents(this, this.#listeners);

  /**
   * Listens to an event, such as a `click` on the drawn layer.
   *
   * @param type - The event's name.
   * @param listener - What to call with the event.
   * @param options - The options of `EventTarget.addEventListener`.
   */
  override addEventListener<K extends keyof LayerElementEventMap>(
    type: K,
    listener: (this: HTMLElement, event: Events[K]) => unknown,
    options?: boolean | AddEventListenerOptions,
  ): void;
  override addEventListener<
    K extends Exclude<keyof HTMLElementEventMap, keyof LayerElementEventMap>,
  >(
    type: K,
    listener: (this: HTMLElement, event: HTMLElementEventMap[K]) => unknown,
    options?: boolean | AddEventListenerOptions,
  ): void;
  override addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ): void;
  override addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ): void {
    if (!listener) {
      return;
    }
    const forget = this.#listeners.add(type, listener, options);
    if (forget && typeof options === "object" && options.once) {
      super.addEventListener(type, forget, options);
    }
    super.addEventListener(type, listener, options);
  }

  /**
   * Stops listening to an event.
   *
   * @param type - The event's name.
   * @param listener - The listener to remove.
   * @param options - The options of `EventTarget.removeEventListener`.
   */
  override removeEventListener<K extends keyof LayerElementEventMap>(
    type: K,
    listener: (this: HTMLElement, event: Events[K]) => unknown,
    options?: boolean | EventListenerOptions,
  ): void;
  override removeEventListener<
    K extends Exclude<keyof HTMLElementEventMap, keyof LayerElementEventMap>,
  >(
    type: K,
    listener: (this: HTMLElement, event: HTMLElementEventMap[K]) => unknown,
    options?: boolean | EventListenerOptions,
  ): void;
  override removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ): void;
  override removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ): void {
    if (!listener) {
      return;
    }
    this.#listeners.remove(type, listener, options);
    super.removeEventListener(type, listener, options);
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
   * when the element is in a {@link PaneElement}.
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
   * Creates the layer and adds it to the parent's map.
   *
   * @returns The new layer, or `undefined` when the element is not in a map or cannot create it.
   */
  protected override attach(): T | undefined {
    const target = this.#parentTarget();
    if (!target) {
      return undefined;
    }
    this.#target = target;
    const layer = this.createLayer();
    if (layer) {
      layer.addEventParent(this.#events);
      target.map.addLayer(layer);
    } else {
      this.#target = undefined;
    }
    return layer;
  }

  /**
   * Removes the layer from its map.
   *
   * @param layer - The layer to remove.
   */
  protected override detach(layer: T): void {
    const map = this.#target?.map;
    if (map?.hasLayer(layer)) {
      map.removeLayer(layer);
    }
    layer.removeEventParent(this.#events);
    this.#target = undefined;
  }

  /**
   * Checks the layer is still in the parent's map and pane.
   *
   * @returns Whether to keep the layer.
   */
  protected override isCurrent(): boolean {
    const target = this.#parentTarget();
    return target?.map === this.#target?.map && target?.pane === this.#target?.pane;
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

  #parentTarget(): LayerTarget | undefined {
    const parent = this.parentElement;
    return isLayerParent(parent) ? parent[LAYER_TARGET]() : undefined;
  }
}
