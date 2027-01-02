import type { ShownImage } from "@mapez/client-core";
import { getMapUrl } from "@wms-ts/request";
import type { WMSImageOptions } from "../types.js";

/**
 * The address of an image that a WMS server draws, such as for a tile of a map.
 *
 * @param url - The address of the server.
 * @param image - What the image shows, and its size.
 * @param options - The layers, and how to draw them.
 * @returns The address. {@link askWMSImage} asks what is at a place in the image.
 * @throws When the options do not fit together, such as more styles than layers.
 *
 * @example
 * ```ts
 * const image = { crs: "EPSG:4326", box: [0, 45, 45, 90], width: 256, height: 256 } as const;
 * picture.src = wmsImageUrl("https://example.com/wms", image, { layers: ["roads"] });
 * ```
 */
export function wmsImageUrl(
  url: string,
  { crs, box, width, height }: ShownImage,
  options: WMSImageOptions,
): string {
  const { layers, styles = [], transparent, version = "1.1.1", params = {} } = options;
  const { format = transparent ? "image/png" : "image/jpeg" } = options;
  return getMapUrl(new URL(url, document.baseURI), {
    version,
    layers,
    styles: [...styles, ...layers.slice(styles.length).map(() => "")],
    crs,
    bbox: box,
    width,
    height,
    format,
    ...(transparent !== undefined && { transparent }),
    params,
  });
}
