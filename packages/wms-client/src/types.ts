import type { ReadInfo, RequestParameters } from "@mapez/client-core";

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
  readonly version?: "1.0.0" | "1.1.0" | "1.1.1" | "1.3.0" | undefined;
  /** Other parameters, such as `TIME` or `CQL_FILTER`. */
  readonly params?: RequestParameters | undefined;
}
