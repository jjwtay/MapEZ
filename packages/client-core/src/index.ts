/**
 * What the clients of map servers share: the features that a server has at a place, reading its
 * answers, and matching its zooms with those of a map. It knows no map library.
 *
 * @packageDocumentation
 * @module @mapez/client-core
 */
export { featureOf, featuresOfContent, loadFeatures } from "./internal/features.js";
export {
  DEGREES,
  fittingGrid,
  fittingTiles,
  mapGrid,
  misfit,
  WEB_MERCATOR,
} from "./internal/grids.js";
export { imageAround, isSameCrs, metersPerUnit, pixelAt, pointIn } from "./internal/places.js";
export { PLAIN_STYLE } from "./internal/plain-style.js";
export { FeatureStore } from "./internal/store.js";
export type {
  Box,
  FeatureGeometry,
  FeatureRequest,
  FeatureSource,
  FeatureStoreOptions,
  FeatureStyle,
  FeatureView,
  FittingGrid,
  FittingTiles,
  GeometryPosition,
  GridLevel,
  GridTile,
  LayerFeature,
  LoadFeaturesOptions,
  MapGrid,
  MapGridOptions,
  MapPoint,
  MapTile,
  MapZoom,
  PartOfImage,
  PerspectiveView,
  PlaceInImage,
  PointInCrs,
  ReadInfo,
  RequestParameters,
  ShapeFeature,
  ShownImage,
  TileGrid,
} from "./types.js";
