import { SYNC, syncChildren } from "@mapez/element-core";
import type { Map as LeafletMap } from "leaflet";
import { LAYER_TARGET, type LayerTarget, mapOf, targetOf } from "../internal/protocol.js";

/** The z-index of a map's first pane element; each later one is one higher. */
const Z_INDEX_BASE = 400;

let unnamedPanes = 0;

/**
 * `<leaflet-pane>`: a Leaflet map pane, created with `map.createPane`. Place
 * it inside a {@link MapElement} and put layer elements inside it.
 *
 * Panes stack by their order among the map's pane elements: the first gets a
 * z-index of 400, the next 401, and so on, which keeps them above Leaflet's
 * tile pane (200) and below its marker, tooltip and popup panes (600 and up)
 * for up to 200 panes. Reordering, adding or removing panes restacks them.
 *
 * Without a `name`, the pane gets a unique generated one. Naming one of
 * Leaflet's own panes, such as `overlayPane`, uses that pane instead of
 * creating one; it is restacked like the others but never removed.
 *
 * @example
 * ```html
 * <leaflet-map center="0, 0" zoom="2">
 *   <leaflet-pane name="base"><leaflet-tile-layer url="…"></leaflet-tile-layer></leaflet-pane>
 *   <leaflet-pane name="labels"><leaflet-tile-layer url="…"></leaflet-tile-layer></leaflet-pane>
 * </leaflet-map>
 * ```
 */
export class PaneElement extends HTMLElement {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-pane";

  /** The attributes the element reacts to. */
  static readonly observedAttributes: readonly string[] = ["name"];

  readonly #generatedName = `mapez-pane-${++unnamedPanes}`;
  #pane: HTMLElement | undefined;
  #map: LeafletMap | undefined;
  #paneName: string | undefined;
  #created = false;

  /** Attribute `name`: the Leaflet pane's name. */
  get name(): string | undefined {
    return this.getAttribute("name") ?? undefined;
  }

  /** Sets or, with `undefined`, removes the `name` attribute. */
  set name(value: string | undefined) {
    if (value === undefined) {
      this.removeAttribute("name");
    } else {
      this.setAttribute("name", value);
    }
  }

  /** The name of the Leaflet pane: `name`, or a generated one when it has none. */
  get paneName(): string {
    return this.name || this.#generatedName;
  }

  /** The Leaflet pane's element, while the pane is in a map. */
  get leaflet(): HTMLElement | undefined {
    return this.#pane;
  }

  /** Creates the Leaflet pane. Called by the browser. */
  connectedCallback(): void {
    this[SYNC]();
  }

  /** Removes the Leaflet pane. Called by the browser. */
  disconnectedCallback(): void {
    this.#teardown();
  }

  /** Moves the pane's layers to a pane with the new name. Called by the browser. */
  attributeChangedCallback(): void {
    if (this.isConnected) {
      this[SYNC]();
    }
  }

  /**
   * Creates, restacks or replaces the Leaflet pane to match the element, then
   * brings its child layers up to date.
   *
   * @internal
   */
  [SYNC](): void {
    const parent = this.parentElement;
    const map = this.isConnected ? mapOf(targetOf(this)) : undefined;
    if (!map || !parent) {
      this.#teardown();
      return;
    }
    if (this.#map !== map || this.#paneName !== this.paneName) {
      this.#teardown();
      this.#create(map);
    }
    const siblings = [...parent.children].filter((child) => child instanceof PaneElement);
    // All of them, since a canvas compares them when it is added.
    for (const [index, { leaflet }] of siblings.entries()) {
      if (leaflet) {
        leaflet.style.zIndex = String(Z_INDEX_BASE + index);
      }
    }
    syncChildren(this);
  }

  /**
   * Where child layers should add themselves: this pane's map, in this pane.
   *
   * @returns The target, or `undefined` while the pane is not in a map.
   * @internal
   */
  [LAYER_TARGET](): LayerTarget | undefined {
    return this.#map && this.#pane ? { map: this.#map, pane: this.#paneName } : undefined;
  }

  #create(map: LeafletMap): void {
    const name = this.paneName;
    const existing = map.getPane(name);
    this.#created = !existing?.isConnected;
    this.#pane = this.#created ? map.createPane(name) : existing;
    this.#map = map;
    this.#paneName = name;
  }

  #teardown(): void {
    if (this.#created) {
      this.#pane?.remove();
    }
    this.#pane = undefined;
    this.#map = undefined;
    this.#paneName = undefined;
    this.#created = false;
  }
}
