/** Entry point of @mapez/demo-polygons-plugin, and the module that the worker loads. Re-exports only. */
export { PolygonsPlugin as default } from "./internal/polygons-plugin.js";
export type { Area, PolygonStats, PolygonsContract, Ring } from "./types.js";
