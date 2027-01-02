import { defineCesiumElements, MapElement, TileLayerElement } from "../src/index.js";
import { type FakeWidget, widgets } from "./fake-widget.js";

defineCesiumElements();

/** Waits for mutation observers and replacements. */
export const settle = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

/** Shows HTML, and gives the map in it with its widget. */
export function show(html: string): { map: MapElement; widget: FakeWidget } {
  document.body.innerHTML = html;
  const map = document.querySelector("cesium-map");
  const widget = widgets.at(-1);
  if (!(map instanceof MapElement) || !widget) {
    throw new Error("Expected a map");
  }
  return { map, widget };
}

export function layerAt(selector: string): TileLayerElement {
  const element = document.querySelector(selector);
  if (!(element instanceof TileLayerElement)) {
    throw new Error(`Expected ${selector} to be a tile layer`);
  }
  return element;
}

/** The addresses of the layers of a widget, from bottom to top. */
export function urlsOf({ scene: { imageryLayers } }: FakeWidget): unknown[] {
  return Array.from({ length: imageryLayers.length }, (_, index) =>
    Reflect.get(imageryLayers.get(index).imageryProvider, "url"),
  );
}
