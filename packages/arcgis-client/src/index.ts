/**
 * Describes, draws and asks the map and image services of ArcGIS, with logins, for any map library.
 *
 * @packageDocumentation
 * @module @mapez/arcgis-client
 */
export { ArcGISDrawing, wkidOf } from "./internal/drawing.js";
export { ArcGISFeatures, loadFeatureLayer } from "./internal/features.js";
export { ArcGISImage } from "./internal/image.js";
export { hasLogin, logIn, logOut, watchLogin } from "./internal/logins/log-in.js";
export { RefusedError } from "./internal/logins/request.js";
export { ArcGISMap } from "./internal/map.js";
export { loadFile, loadImage, serverOf } from "./internal/requests.js";
export { loadService } from "./internal/service.js";
export type {
  ArcGISFeatureLayer,
  ArcGISFeatureOptions,
  ArcGISImageOptions,
  ArcGISMapOptions,
  ArcGISOptions,
  ArcGISService,
  ArcGISSublayer,
  BrowserLogin,
  FeaturesAtOptions,
  LoadImageOptions,
  LoadOptions,
  Login,
  LoginNeeded,
  LoginReason,
  MapScale,
  PasswordLogin,
  PixelValue,
  TokenLogin,
  ValueAtOptions,
} from "./types.js";
