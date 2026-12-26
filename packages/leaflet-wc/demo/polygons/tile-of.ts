/** Which tile of XYZ a request of the WMS layer is, to compare the two on the same page. */
import type { GetMapOptions } from "@map-worker/wms";
import type { GetTileOptions } from "@map-worker/xyz";

/** Half the width of the world in web mercator, in meters. */
const HALF = Math.PI * 6378137;

/** Gives nothing for a request that is no tile of web mercator with one layer. */
export function tileOf({
  layers: [layer, ...others],
  crs,
  bbox: [west, , east, north],
  width,
  pixelRatio = 1,
  cache,
  signal,
}: GetMapOptions): (GetTileOptions & { readonly format?: never }) | undefined {
  // The whole screen is drawn without the cache.
  if (
    layer === undefined ||
    others.length > 0 ||
    crs !== "EPSG:3857" ||
    cache === false ||
    width !== Math.round(256 * pixelRatio)
  ) {
    return undefined;
  }
  const size = east - west;
  return {
    layer,
    z: Math.round(Math.log2((2 * HALF) / size)),
    x: Math.round((west + HALF) / size),
    y: Math.round((HALF - north) / size),
    pixelRatio,
    ...(signal && { signal }),
  };
}
