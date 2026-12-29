/**
 * A {@link @mapez/mapi!Mapi | Mapi} implementation backed by proj4js.
 *
 * @packageDocumentation
 * @module @mapez/mapi-proj4
 */
export { Proj4Mapi } from "./internal/proj4-mapi.js";
export { Proj4Projection } from "./internal/proj4-projection.js";
export type {
  ContainerPlacement,
  LatLngBounds,
  ProjectedBounds,
  ProjectedShape,
  ProjectShapeOptions,
  UnprojectOptions,
} from "./types.js";
export type { Proj4Viewport, Proj4ViewportArea } from "./viewport.js";
