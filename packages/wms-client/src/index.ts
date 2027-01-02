/**
 * The images of a WMS server, and what is at a place in them, for any map library.
 *
 * @packageDocumentation
 * @module @mapez/wms-client
 */
export { askWMS, askWMSImage } from "./internal/ask.js";
export { wmsImageUrl } from "./internal/image.js";
export type { AskWMSImageOptions, AskWMSOptions, WMSImageOptions, WMSVersion } from "./types.js";
