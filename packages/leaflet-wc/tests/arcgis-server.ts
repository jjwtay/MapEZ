import type { LeafletMap } from "leaflet";
import { afterEach, beforeEach, vi } from "vitest";
import { interactionsOf } from "../src/interactions.js";
import { mount, query } from "./helpers.js";

/** The size of a pixel at zoom 3, in meters. */
export const PIXEL = 20037508.342789244 / 1024;

export interface Ask {
  readonly url: URL;
  readonly path: string;
  readonly signal: AbortSignal | null | undefined;
  readonly parameters: Record<string, string>;
  /** What else the request has, such as headers. */
  readonly init: RequestInit;
}

/** What the server answers, by the end of the path. */
type Answers = Record<string, (ask: Ask) => unknown>;

/** Levels of 256 pixels, of which the first is that of a zoom. */
export const levels = (count: number, zoom = 0) =>
  Array.from({ length: count }, (_, level) => ({
    level,
    resolution: 156543.03392800014 / 2 ** (level + zoom),
    scale: 591657527.591555 / 2 ** (level + zoom),
  }));

/** Tiles that fit to web mercator. */
export const TILE_INFO = {
  rows: 256,
  cols: 256,
  origin: { x: -20037508.342787, y: 20037508.342787 },
  spatialReference: { wkid: 102100, latestWkid: 3857 },
  lods: levels(20),
};

/** All requests so far. */
export const asks: Ask[] = [];
/** What to answer next. */
export const answers: Answers = {};
/** What has happened, in order. */
export const log: string[] = [];
/** The size of the map. */
export const size = { x: 200, y: 100 };
export const bitmaps: { readonly close: ReturnType<typeof vi.fn> }[] = [];
export const drawImage = vi.fn<(image: unknown, ...at: number[]) => void>();

export const png = (): Response =>
  new Response("png", { headers: { "content-type": "image/png" } });

/** Stands in for a server and for what jsdom does not have, in each test of a file. */
export function useArcGIS(first: Answers): void {
  beforeEach(() => {
    asks.length = 0;
    bitmaps.length = 0;
    log.length = 0;
    Object.assign(size, { x: 200, y: 100 });
    Object.assign(answers, first);
    drawImage.mockReset();
    // jsdom gives a map no size, and has neither images nor a canvas.
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => size.x);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(() => size.y);
    const context = { clearRect() {}, save() {}, restore() {}, setTransform() {}, drawImage };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
    vi.stubGlobal("devicePixelRatio", 1);
    vi.stubGlobal("createImageBitmap", async (blob: Blob) => {
      if ((await blob.text()) !== "png") {
        throw new DOMException("The source image could not be decoded.", "InvalidStateError");
      }
      const bitmap = { close: vi.fn<() => void>() };
      bitmaps.push(bitmap);
      return bitmap;
    });
    vi.stubGlobal("fetch", async (address: string, init: RequestInit = {}) => {
      const { signal } = init;
      const url = new URL(address);
      const path = url.pathname.split("/").at(-1) ?? "";
      const ask = { url, path, signal, parameters: Object.fromEntries(url.searchParams), init };
      asks.push(ask);
      const stopped = new Promise((_, reject) => {
        signal?.addEventListener("abort", () => reject(signal.reason));
      });
      const answer = await Promise.race([answers[path]?.(ask), stopped]);
      return answer instanceof Response ? answer : Response.json(answer);
    });
    vi.useFakeTimers();
  });

  afterEach(() => {
    document.body.innerHTML = "";
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
}

export const wait = (ms = 50) => vi.advanceTimersByTimeAsync(ms);
export const asked = (path: string) => asks.filter((ask) => ask.path === path);
export const last = (path: string): Record<string, string> => {
  const ask = asked(path).at(-1);
  if (!ask) throw new Error(`Expected a request for ${path}`);
  return ask.parameters;
};
export const numbers = (text = "") => text.split(",").map(Number);
/** What is drawn: the left, top, width and height of each image since the last clear. */
export const drawnAt = () =>
  drawImage.mock.calls.map(([, ...at]) => at.map((value) => Math.round(value)));

/** An element of a layer, as far as the tests need it. */
type LayerWithErrors = Element & {
  readonly leaflet:
    | { on(type: "error", listener: (event: { readonly error: unknown }) => void): unknown }
    | undefined;
};

/** Puts a layer on a map. */
export async function mountLayer<E extends LayerWithErrors>(
  elementClass: (new () => E) & { readonly elementName: string },
  attributes: string,
  { map: view = `center="0, 0" zoom="3"`, inside = "" } = {},
) {
  const tag = elementClass.elementName;
  const root = mount(
    `<leaflet-map fade-animation="false" ${view}><leaflet-pane name="p"><${tag} ${attributes}>${inside}</${tag}></leaflet-pane></leaflet-map>`,
  );
  const element = root.querySelector("leaflet-map");
  if (!element || !("leaflet" in element)) throw new Error("Expected a map");
  const map = element.leaflet as LeafletMap;
  const layer = query(root, tag, elementClass);
  const errors: string[] = [];
  layer.leaflet?.on("error", ({ error }) => errors.push(String(error)));
  interactionsOf(map, { onError: (error) => errors.push(String(error)) });
  map.on("click", () => log.push("map"));
  await wait();
  return {
    map,
    layer,
    errors,
    pane: map.getPane("p") as HTMLElement,
    async click(clientX = 50, clientY = 40) {
      const at = { bubbles: true, cancelable: true, composed: true, detail: 1, clientX, clientY };
      map.getContainer().dispatchEvent(new MouseEvent("click", at));
      await wait();
    },
  };
}

/** The tiles in a pane, without the address of the service. */
export const tilesIn = (pane: HTMLElement): readonly string[] =>
  [...pane.querySelectorAll("img")].map(({ src }) => src.slice(src.indexOf("/tile/")));
