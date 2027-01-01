/**
 * Asks a WMS server what is at a place, for any map library.
 *
 * @packageDocumentation
 * @module @mapez/wms-client
 */
export { askWMS, askWMSImage } from "./internal/ask.js";
export type { AskWMSImageOptions, AskWMSOptions } from "./types.js";
