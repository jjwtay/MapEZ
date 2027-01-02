import { afterEach, beforeEach, vi } from "vitest";

export const SERVER = "https://gis.example/arcgis";
export const MAP = `${SERVER}/rest/services/Roads/MapServer`;
export const IMAGE = `${SERVER}/rest/services/Heights/ImageServer`;

export interface Ask {
  readonly url: URL;
  /** The end of the path, such as `export`. */
  readonly path: string;
  readonly parameters: Readonly<Record<string, string>>;
  readonly init: RequestInit;
}

/** All requests so far. */
export const asks: Ask[] = [];
/** What to answer, by the end of the path, or by `tile`. */
export const answers: Record<string, (ask: Ask) => unknown> = {};
/** How the images were made. */
export const bitmaps: (ImageBitmapOptions | undefined)[] = [];

export const asked = (path: string): readonly Ask[] => asks.filter((ask) => ask.path === path);
/** The parameters of the last request for a path. */
export const last = (path: string): Readonly<Record<string, string>> =>
  asked(path).at(-1)?.parameters ?? {};

export const png = (): Response =>
  new Response("png", { headers: { "content-type": "image/png" } });

/** An error as ArcGIS has them, with the HTTP status 200. */
export const refusal = (code: number, message = "No"): unknown => ({
  error: { code, message, details: [] },
});

/** The levels of a service whose first one has pixels of some size. */
const levels = (resolution: number, scale: number, count: number) =>
  Array.from({ length: count }, (_, level) => ({
    level,
    resolution: resolution / 2 ** level,
    scale: scale / 2 ** level,
  }));

/** Tiles of web mercator. */
export const TILE_INFO = {
  rows: 256,
  cols: 256,
  format: "PNG32",
  origin: { x: -20037508.342787, y: 20037508.342787 },
  spatialReference: { wkid: 102100, latestWkid: 3857 },
  lods: levels(156543.03392800014, 591657527.591555, 12),
};

/** Tiles of 512 pixels in degrees, whose first level has one for each half of the world. */
export const DEGREES_INFO = {
  rows: 512,
  cols: 512,
  format: "PNG32",
  origin: { x: -180, y: 90 },
  spatialReference: { wkid: 4326 },
  lods: levels(180 / 512, 147748796.52, 8),
};

/** Stands in for a server, and for the images that jsdom does not have, in each test of a file. */
export function useArcGIS(first: typeof answers): void {
  beforeEach(() => {
    asks.length = 0;
    bitmaps.length = 0;
    Object.assign(answers, first);
    vi.stubGlobal("createImageBitmap", async (blob: Blob, options?: ImageBitmapOptions) => {
      if ((await blob.text()) !== "png") {
        throw new DOMException("The source image could not be decoded.", "InvalidStateError");
      }
      bitmaps.push(options);
      return { width: 1, height: 1 };
    });
    vi.stubGlobal("fetch", async (address: string, init: RequestInit = {}) => {
      const url = new URL(address);
      const path = /\/tile\//.test(url.pathname) ? "tile" : (url.pathname.split("/").at(-1) ?? "");
      const ask = { url, path, parameters: Object.fromEntries(url.searchParams), init };
      asks.push(ask);
      const stopped = new Promise((_, reject) => {
        init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      });
      const answer = await Promise.race([answers[path]?.(ask), stopped]);
      return answer instanceof Response ? answer : Response.json(answer);
    });
  });
  afterEach(() => {
    document.body.innerHTML = "";
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
}
