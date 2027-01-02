import type { ReadInfo, RequestParameters } from "@mapez/client-core";

/** A version of WMS. */
export type WMSVersion = "1.0.0" | "1.1.0" | "1.1.1" | "1.3.0";

/** The options of {@link wmsImageUrl}. */
export interface WMSImageOptions {
  /** The names of the layers. The first one is at the bottom. */
  readonly layers: readonly string[];
  /**
   * The names of the styles, in the order of the layers. The last ones can be missing.
   *
   * @defaultValue The default style of each layer.
   */
  readonly styles?: readonly string[] | undefined;
  /**
   * The format of the image.
   *
   * @defaultValue `"image/png"` with `transparent`, and else `"image/jpeg"`
   */
  readonly format?: string | undefined;
  /**
   * Whether the image is transparent where the layers have nothing.
   *
   * @defaultValue `false`
   */
  readonly transparent?: boolean | undefined;
  /**
   * The version of WMS.
   *
   * @defaultValue `"1.1.1"`
   */
  readonly version?: WMSVersion | undefined;
  /** Other parameters, such as `TIME` or `CQL_FILTER`. */
  readonly params?: RequestParameters | undefined;
}

/** The options of {@link askWMSImage}. */
export interface AskWMSImageOptions {
  /**
   * The names of the layers to ask about.
   *
   * @defaultValue All layers of the image.
   */
  readonly queryLayers?: readonly string[] | undefined;
  /**
   * The format of the answer.
   *
   * @defaultValue `"application/json"`
   */
  readonly infoFormat?: string | undefined;
  /**
   * How many features to ask for at most.
   *
   * @defaultValue `10`
   */
  readonly featureCount?: number | undefined;
  /**
   * Reads the answer, such as `readGml` of `@mapez/wms-client/gml`.
   *
   * @defaultValue One for GeoJSON.
   */
  readonly readInfo?: ReadInfo | undefined;
  /** As for `fetch`, such as a `signal`. */
  readonly init?: RequestInit | undefined;
}

/** The options of {@link askWMS}. */
export interface AskWMSOptions extends AskWMSImageOptions {
  /** The names of the layers of the map. */
  readonly layers: readonly string[];
  /**
   * The version of WMS.
   *
   * @defaultValue `"1.1.1"`, where the order of the coordinates is the same for each reference system.
   */
  readonly version?: WMSVersion | undefined;
  /** Other parameters, such as `TIME` or `CQL_FILTER`. */
  readonly params?: RequestParameters | undefined;
}
