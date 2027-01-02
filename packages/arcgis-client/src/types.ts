import type { Box, MapPoint, RequestParameters, TileGrid } from "@mapez/client-core";

// Services -----------------------------------------------------------------

/** The options of {@link loadService} and {@link loadFile}. */
export interface LoadOptions {
  /** Stops the request. */
  readonly signal?: AbortSignal | undefined;
}

/** The options of {@link loadImage}. */
export interface LoadImageOptions extends LoadOptions {
  /**
   * How to make the image, as for `createImageBitmap`. CesiumJS, and often WebGL, needs
   * `{ imageOrientation: "flipY", premultiplyAlpha: "none" }`.
   */
  readonly bitmap?: ImageBitmapOptions | undefined;
}

/** A layer inside of a map service. */
export interface ArcGISSublayer {
  /** Its number. */
  readonly id: number;
  /** Its name. */
  readonly name: string;
  /** The ids of the layers in it, if it is a group. */
  readonly children: readonly number[];
  /** It is shown up to this scale, such as 50000 for 1:50000. `0` is without a limit. */
  readonly minScale: number;
  /** It is shown from this scale on. `0` is without a limit. */
  readonly maxScale: number;
}

/** What a service says about itself. */
export interface ArcGISService {
  /** Its address. */
  readonly url: string;
  /** What it can do, such as `Query`. */
  readonly capabilities: readonly string[];
  /** Where its data is from, as text. */
  readonly copyright: string;
  /** How large an image can be, in pixels. */
  readonly maxSize: readonly [width: number, height: number];
  /** The layers of a map service, the topmost first. */
  readonly sublayers: readonly ArcGISSublayer[];
  /** The names of the bands of an image service, if it has them. */
  readonly bands: readonly string[];
  /** Its ready-made tiles, if it has some that a browser can show. */
  readonly tiles: TileGrid | undefined;
  /**
   * Where its data is, in degrees, if the service says it in degrees or in web mercator. Some services
   * have newer data outside of it.
   */
  readonly bounds: Box | undefined;
}

/** What a feature service, or a layer of a map service, says about one of its layers. */
export interface ArcGISFeatureLayer {
  /** Its address. */
  readonly url: string;
  /** Its name. */
  readonly name: string;
  /** What its features are. */
  readonly shapes: "points" | "lines" | "areas";
  /** Where its data is from, as text. */
  readonly copyright: string;
  /** The name of the field with the id of a feature. */
  readonly idField: string | undefined;
  /** It is shown up to this scale, such as 50000 for 1:50000. `0` is without a limit. */
  readonly minScale: number;
  /** It is shown from this scale on. `0` is without a limit. */
  readonly maxScale: number;
  /** Whether it gives its features page by page, when there are too many for one answer. */
  readonly hasPages: boolean;
  /** How to draw it, as the service has it. */
  readonly drawingInfo: Readonly<Record<string, unknown>>;
}

/** How large a map shows the world. */
export type MapScale = Pick<MapPoint, "crs" | "resolution" | "metersPerUnit">;

/** The options of {@link ArcGISFeatures}. */
export interface ArcGISFeatureOptions {
  /**
   * Which features, as a condition of SQL, such as `population > 1000`.
   *
   * @defaultValue All
   */
  readonly where?: string | undefined;
  /**
   * The names of the fields that features have as their properties. Those with the id, and those that the
   * symbols depend on, are always there.
   *
   * @defaultValue All
   */
  readonly fields?: readonly string[] | undefined;
  /** Other parameters of the requests, such as `time`. */
  readonly params?: RequestParameters | undefined;
}

// What is shown ------------------------------------------------------------

/** The options of each {@link ArcGISDrawing}. */
export interface ArcGISOptions {
  /** The format of images. */
  readonly format?: string | undefined;
  /** Other parameters of images and questions, such as `time`. Ready-made tiles do not have them. */
  readonly params?: RequestParameters | undefined;
}

/** The options of an {@link ArcGISMap}. */
export interface ArcGISMapOptions extends ArcGISOptions {
  /**
   * The format of images.
   *
   * @defaultValue `"png32"`
   */
  readonly format?: string | undefined;
  /**
   * The layers of the service to show, by id or name.
   *
   * @defaultValue Those that the service shows at first.
   */
  readonly layers?: readonly (number | string)[] | undefined;
  /**
   * Whether images are clear where there is nothing.
   *
   * @defaultValue `true`
   */
  readonly transparent?: boolean | undefined;
}

/** The options of an {@link ArcGISImage}. */
export interface ArcGISImageOptions extends ArcGISOptions {
  /**
   * The format of images.
   *
   * @defaultValue `"jpgpng"`
   */
  readonly format?: string | undefined;
  /** The raster function for images: a name, or a rule as JSON. */
  readonly rasterFunction?: string | undefined;
  /** The bands to show, by number or name. */
  readonly bands?: readonly (number | string)[] | undefined;
}

/** The options of `featuresAt` of an {@link ArcGISMap}. */
export interface FeaturesAtOptions {
  /**
   * The layers to ask: all that are `visible`, only the `top` one of these that has something, or a list
   * of ids and names.
   *
   * @defaultValue `"visible"`
   */
  readonly queryLayers?: "visible" | "top" | readonly (number | string)[] | undefined;
  /**
   * How far from the place a feature can be, in pixels.
   *
   * @defaultValue `3`
   */
  readonly tolerance?: number | undefined;
  /** Stops the request. */
  readonly signal?: AbortSignal | undefined;
}

/** The options of `valueAt` of an {@link ArcGISImage}. */
export interface ValueAtOptions {
  /**
   * The raster function for the value: a name, or a rule as JSON.
   *
   * @defaultValue None: it is the value of the data, also when the image shows a function.
   */
  readonly rasterFunction?: string | undefined;
  /** Stops the request. */
  readonly signal?: AbortSignal | undefined;
}

/** What an image service has at a place. */
export interface PixelValue {
  /** The value of the first band, such as a height. `NaN` when only other bands have one. */
  readonly value: number;
  /** The value of each band. `NaN` for a band that has none there. */
  readonly values: readonly number[];
  /** The answer of the server. */
  readonly source: Readonly<Record<string, unknown>>;
}

// Logins -------------------------------------------------------------------

/** A token, or a function that gives one. */
export interface TokenLogin {
  /**
   * The token, or a function that gives one, such as of a login with OAuth. The function is called
   * when the first layer needs a token, and again when the server does not accept it any more. It can
   * give `undefined` as long as there is none.
   */
  readonly token: string | (() => string | undefined | Promise<string | undefined>);
}

/** A username and a password. */
export interface PasswordLogin {
  /** The name of the user. */
  readonly username: string;
  /** The password. It is not kept when the server gives a token for it. */
  readonly password: string;
  /**
   * How long the login should last, in minutes, for a server with tokens. The server has the last
   * word, and decides alone without it. An hour is usual.
   */
  readonly minutes?: number;
}

/** What the browser has for the server, such as a cookie or the login of Windows. */
export interface BrowserLogin {
  /** As for `fetch`. */
  readonly credentials: "include";
}

/** How to log in to a server. */
export type Login = TokenLogin | PasswordLogin | BrowserLogin;

/**
 * Why a server wants a login: there is none yet (`missing`), the server does not accept it or not any
 * more (`ended`), or the user who is logged in may not see the service (`denied`).
 */
export type LoginReason = "missing" | "ended" | "denied";

/** What a layer can say when its server wants a login. */
export interface LoginNeeded {
  /** The address of the server, to give to {@link logIn}. */
  readonly server: string;
  /** Why. */
  readonly reason: LoginReason;
}
