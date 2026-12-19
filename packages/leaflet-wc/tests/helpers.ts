import { defineLeafletElements, MapElement } from "../src/index.js";

defineLeafletElements();

/** Waits for queued microtasks, mutation observers and rebuilds to run. */
export const settle = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

/** Renders HTML into a new element in the document and returns that element. */
export function mount(html: string): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = html;
  document.body.append(host);
  return host;
}

/** Finds an element, failing the test if it is missing or of the wrong class. */
export function query<T extends Element>(
  root: ParentNode,
  selector: string,
  type: abstract new (...args: never[]) => T,
): T {
  const element = root.querySelector(selector);
  if (!(element instanceof type)) {
    throw new TypeError(`Expected ${selector} to be a ${type.name}`);
  }
  return element;
}

/** Mounts a map (centre 0, 0, zoom 2) holding one pane with the given markup. */
export function inPane(html: string): { root: HTMLElement; map: MapElement } {
  const root = mount(
    `<leaflet-map center="0, 0" zoom="2"><leaflet-pane name="p">${html}</leaflet-pane></leaflet-map>`,
  );
  const map = root.querySelector("leaflet-map");
  if (!(map instanceof MapElement)) {
    throw new TypeError("Expected a MapElement");
  }
  return { root, map };
}

/** Returns an element's Leaflet object, failing the test if there is none. */
export function leafletOf<T>(element: { readonly leaflet: T | undefined }): T {
  const leaflet = element.leaflet;
  if (leaflet === undefined) {
    throw new Error("Expected the element to have a Leaflet object");
  }
  return leaflet;
}
