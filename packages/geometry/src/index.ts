/**
 * Lines and areas in degrees: across 180 degrees, around the poles, and cut
 * where a map ends. It has no dependencies.
 *
 * @packageDocumentation
 * @module @mapez/geometry
 */
export { aroundPoles } from "./internal/around-poles.js";
export { cutArea } from "./internal/cut-area.js";
export { cutLines } from "./internal/cut-lines.js";
export { unwrapRings } from "./internal/unwrap.js";
export type {
  CircleEdge,
  MapEdge,
  MarkedRings,
  MeridianEdge,
  RepeatingMap,
  RingArrays,
  Rings,
} from "./types.js";
