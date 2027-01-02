import type { LayerFeature, ReadInfo } from "@mapez/client-core";
import {
  defineOptions,
  keepObject,
  parseNumber,
  parseRecord,
  parseString,
} from "@mapez/element-core";
import type { LatLngAlt } from "@mapez/mapi";
import type { ImageryLayer } from "cesium";
import { ServerImageryProvider } from "../internal/server-imagery-provider.js";
import { shownTile } from "../internal/shown-tile.js";
import { TileLayerElement } from "./tile-layer-element.js";

/** Options of `featuresAt`. */
export interface FeaturesAtOptions {
  /** Stops the request. */
  readonly signal?: AbortSignal | undefined;
}

/**
 * The base class of elements for the images of a server that can say what is
 * at a place in them.
 *
 * With a listener for `click` or `contextmenu`, the element asks the server
 * about the image that the globe shows there. The `hit` of the event is a list
 * of `LayerFeature`. When there are none, the event goes on to the layers
 * below. The server has to allow requests from other origins. It gets the
 * cookies of the user if it is one of the `TrustedServers` of CesiumJS, as for
 * its images.
 *
 * `opacity` and what is asked for a click update the existing layer. Other
 * options replace it.
 *
 * @typeParam Hit - What `hitTest` gives, for a class that has its own.
 */
export abstract class ServerTileLayerElement<
  Hit = readonly LayerFeature[],
> extends TileLayerElement<Hit> {
  /** Attribute `params`: other parameters of the requests, as a JSON object. */
  declare params: Readonly<Record<string, string | number | boolean>> | undefined;
  /** Attribute `info-format`: the format to ask for when the layer is clicked. */
  declare infoFormat: string | undefined;
  /** Attribute `query-layers`: comma-separated names of the layers to ask when the layer is clicked. */
  declare queryLayers: string | undefined;
  /**
   * Attribute `feature-count`: how many features the server gives at most.
   *
   * @defaultValue `10`
   */
  declare featureCount: number | undefined;

  static {
    defineOptions<ServerTileLayerElement, ImageryLayer>(this, {
      params: { parse: parseRecord, option: false },
      infoFormat: { parse: parseString, option: false, update: keepObject },
      queryLayers: { parse: parseString, option: false, update: keepObject },
      featureCount: { parse: parseNumber, option: false, update: keepObject },
      readInfo: { option: false, update: keepObject },
    });
  }

  /**
   * Reads the answer of the server into features. A property only. Without it,
   * the answer has to be GeoJSON. For GML there is `readGml` of
   * `@mapez/cesium-wc/gml`.
   *
   * @param text - The answer, which is not empty and not an error.
   * @param type - What the server says that it is, such as `text/html`.
   * @returns The features. An empty list is no hit.
   */
  readInfo?(text: string, type: string): ReturnType<ReadInfo>;

  /**
   * Asks the server what is at a place, as a click does.
   *
   * @param latlng - The place, such as that of an event.
   * @param options - A `signal` to stop it. The context of a `hitTest` has one.
   * @returns The features, or none where the layer shows nothing or the server cannot answer.
   *
   * @throws When the server cannot be asked, or its answer cannot be read. The promise is rejected.
   *
   * @example
   * ```ts
   * class RoadLayer extends WMSTileLayerElement {
   *   async hitTest(point, { latlng, signal }) {
   *     const features = latlng ? await this.featuresAt(latlng, { signal }) : [];
   *     const roads = features.filter(({ properties }) => properties.kind === "road");
   *     return roads.length > 0 && roads;
   *   }
   * }
   * ```
   */
  async featuresAt(
    latlng: LatLngAlt,
    { signal }: FeaturesAtOptions = {},
  ): Promise<readonly LayerFeature[]> {
    return this.askServer(latlng, signal) ?? [];
  }

  /**
   * Asks the server for a click.
   *
   * @param latlng - The place.
   * @param signal - Tells when the answer is not needed any more.
   * @returns The features, or `undefined` when the layer shows nothing there or the server cannot answer.
   */
  protected override askServer(
    latlng: LatLngAlt,
    signal?: AbortSignal,
  ): Promise<readonly LayerFeature[]> | undefined {
    const { widget } = this;
    const provider = this.cesium?.imageryProvider;
    // There is no provider yet while a server describes itself.
    const shown =
      widget && provider instanceof ServerImageryProvider
        ? { provider, place: shownTile(widget, provider, latlng) }
        : undefined;
    return (
      shown?.place &&
      shown.provider.ask(shown.place.tile, shown.place.at, {
        infoFormat: this.infoFormat,
        queryLayers: this.queryLayers?.split(","),
        featureCount: this.featureCount,
        readInfo: this.readInfo?.bind(this),
        signal,
      })
    );
  }
}
