import type { Layer, LeafletMap } from "leaflet";

/** What wants to know of the layer elements of a map, such as a layers control. */
export interface LayerWatcher {
  /** Something is different: a layer came or went, or has another name. */
  changed(): void;
  /** A layer is about to go, or to be replaced. */
  leaves(layer: Layer): void;
}

/** What the layer elements of a map have to know of each other. */
export class MapLayers {
  readonly #watchers = new Set<LayerWatcher>();
  #base: HTMLElement | undefined;

  /** Tells a watcher of all changes, until the function that it returns is called. */
  watch(watcher: LayerWatcher): () => void {
    this.#watchers.add(watcher);
    return () => this.#watchers.delete(watcher);
  }

  changed(): void {
    for (const watcher of this.#watchers) {
      watcher.changed();
    }
  }

  leaves(layer: Layer): void {
    for (const watcher of this.#watchers) {
      watcher.leaves(layer);
    }
  }

  /** Whether another element is the base layer that is shown. */
  hasOtherBase(element: HTMLElement): boolean {
    return this.#base !== undefined && this.#base !== element;
  }

  /** Shows a base layer instead of the one before. */
  setBase(element: HTMLElement): void {
    const before = this.#base;
    this.#base = element;
    if (before && before !== element) {
      before.hidden = true;
    }
  }

  /** Leaves the map without a base layer, if it is this one. */
  unsetBase(element: HTMLElement): void {
    if (this.#base === element) {
      this.#base = undefined;
    }
  }
}

const layersOfMaps = new WeakMap<LeafletMap, MapLayers>();

/** What the layer elements of a map have in common. */
export function layersOf(map: LeafletMap): MapLayers {
  const layers = layersOfMaps.get(map) ?? new MapLayers();
  layersOfMaps.set(map, layers);
  return layers;
}
