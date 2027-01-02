import { type ImageryLayer, type Request, Resource } from "cesium";
import { vi } from "vitest";

/** Stands in for the images of servers, which jsdom does not load. Gives the addresses so far. */
export function useImages(): { readonly urls: string[]; readonly requests: unknown[] } {
  const urls: string[] = [];
  const requests: unknown[] = [];
  vi.spyOn(Resource.prototype, "fetchImage").mockImplementation(function (this: Resource) {
    urls.push(this.url);
    requests.push(this.request);
    return Promise.resolve(document.createElement("img"));
  });
  return { urls, requests };
}

/** Asks for a tile as CesiumJS does, and says whether there is an image, an empty one or none yet. */
export async function load(
  layer: ImageryLayer | undefined,
  [x, y, level]: readonly [x: number, y: number, level: number],
  request?: Request,
): Promise<"image" | "empty" | "later"> {
  if (!layer?.ready) throw new Error("Expected a layer that is ready");
  const loading = layer.imageryProvider.requestImage(x, y, level, request);
  const image = await loading;
  if (!loading) return "later";
  return image instanceof HTMLCanvasElement ? "empty" : "image";
}

/** The parameters of an address, with their names in upper case. */
export const parametersOf = (url: string | undefined): Record<string, string> =>
  Object.fromEntries(
    [...new URL(url ?? "").searchParams].map(([name, value]) => [name.toUpperCase(), value]),
  );
