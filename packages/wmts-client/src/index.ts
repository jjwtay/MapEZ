/**
 * Finds the tiles of a WMTS server that fit to a map, and asks what is at a place, for any map library.
 *
 * @packageDocumentation
 * @module @mapez/wmts-client
 */
export { askWMTS } from "./internal/ask.js";
export { loadCapabilities } from "./internal/capabilities.js";
export { chooseTiles } from "./internal/tiles.js";
export type {
  AskWMTSOptions,
  LoadCapabilitiesOptions,
  WMTSCapabilities,
  WMTSOptions,
  WMTSTiles,
} from "./types.js";
