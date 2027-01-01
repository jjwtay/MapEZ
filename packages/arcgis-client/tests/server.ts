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
/** What to answer, by the end of the path. */
export const answers: Record<string, (ask: Ask) => unknown> = {};

export const asked = (path: string): readonly Ask[] => asks.filter((ask) => ask.path === path);
/** The parameters of the last request for a path. */
export const last = (path: string): Readonly<Record<string, string>> =>
  asked(path).at(-1)?.parameters ?? {};

export const png = (): Response =>
  new Response("png", { headers: { "content-type": "image/png" } });

/** An error as ArcGIS has them, mostly with the HTTP status 200. */
export const refusal = (code: number, message = "No", details: unknown = []): unknown => ({
  error: { code, message, details },
});

/** Levels of web mercator. */
export const TILE_INFO = {
  rows: 256,
  cols: 256,
  format: "PNG32",
  origin: { x: -20037508.342787, y: 20037508.342787 },
  spatialReference: { wkid: 102100, latestWkid: 3857 },
  lods: Array.from({ length: 6 }, (_, level) => ({
    level,
    resolution: 156543.03392800014 / 2 ** level,
    scale: 591657527.591555 / 2 ** level,
  })),
};

/** Stands in for a server in each test of a file. */
export function useServer(first: typeof answers): void {
  beforeEach(() => {
    asks.length = 0;
    Object.assign(answers, first);
    vi.stubGlobal("createImageBitmap", async (blob: Blob) => {
      if ((await blob.text()) !== "png") {
        throw new DOMException("The source image could not be decoded.", "InvalidStateError");
      }
      return { width: 1, height: 1 };
    });
    vi.stubGlobal("fetch", async (address: string, init: RequestInit = {}) => {
      const url = new URL(address);
      const path = url.pathname.split("/").at(-1) ?? "";
      const ask = { url, path, parameters: Object.fromEntries(url.searchParams), init };
      asks.push(ask);
      const answer = await answers[path]?.(ask);
      return answer instanceof Response ? answer : Response.json(answer);
    });
  });
  afterEach(() => vi.unstubAllGlobals());
}
