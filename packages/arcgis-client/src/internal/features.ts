import {
  type Box,
  featureOf,
  type FeatureRequest,
  type FeatureSource,
  type FeatureStyle,
  type LayerFeature,
  type RequestParameters,
  type ShapeFeature,
} from "@mapez/client-core";
import type { ArcGISFeatureLayer, ArcGISFeatureOptions, LoadOptions, MapScale } from "../types.js";
import { geometryOf, SHAPES } from "./geometry.js";
import { fieldsToDraw, styleOfLayer } from "./renderers.js";
import { loadJson, serviceUrl } from "./requests.js";
import { isShownAt, scaleOf } from "./service.js";
import { numberOf, recordOf, recordsOf, textOf, type Values } from "./values.js";

// The description ----------------------------------------------------------

function shapesOf({ geometryType, layers, type }: Values): ArcGISFeatureLayer["shapes"] {
  const shapes = SHAPES[String(geometryType)];
  if (shapes) {
    return shapes;
  }
  if (Array.isArray(layers)) {
    throw new Error(
      "The url is that of a service of ArcGIS. Add the number of a layer, such as /0",
    );
  }
  throw new Error(
    geometryType
      ? `The ArcGIS layer has shapes of the type ${String(geometryType)}, which cannot be drawn`
      : `The ArcGIS layer has no shapes. It is a ${String(type)}`,
  );
}

/**
 * Loads the description of a layer with features, along with the login for its server.
 *
 * @param url - The address of the layer, with its number in a feature service or a map service, such as
 * `https://example.com/arcgis/rest/services/Roads/FeatureServer/0`. What is in its query goes along with
 * each request.
 * @param options - How to load it.
 * @returns What the layer has, for {@link ArcGISFeatures}.
 * @throws When the server cannot be asked or has an error, or what is there has no shapes, or
 * {@link RefusedError} when it wants another login. The promise is rejected.
 */
export async function loadFeatureLayer(
  url: string,
  { signal }: LoadOptions = {},
): Promise<ArcGISFeatureLayer> {
  const layer = await loadJson(serviceUrl(url, "", { f: "json" }), signal);
  const { objectIdField, supportsPagination } = layer;
  const named = recordsOf(layer["fields"]).find(({ type }) => type === "esriFieldTypeOID");
  const idField = objectIdField || named?.["name"];
  return {
    url,
    name: String(layer["name"] ?? ""),
    shapes: shapesOf(layer),
    copyright: textOf(layer["copyrightText"]),
    idField: typeof idField === "string" ? idField : undefined,
    minScale: numberOf(layer["minScale"], 0),
    maxScale: numberOf(layer["maxScale"], 0),
    hasPages:
      (recordOf(layer["advancedQueryCapabilities"])["supportsPagination"] ?? supportsPagination) ===
      true,
    drawingInfo: recordOf(layer["drawingInfo"]),
  };
}

// The features -------------------------------------------------------------

/** How often to divide a box that has too many features, for a server without pages. */
const MAX_DIVISIONS = 10;

function quartersOf([west, south, east, north]: Box): readonly Box[] {
  const lng = (west + east) / 2;
  const lat = (south + north) / 2;
  return [
    [west, south, lng, lat],
    [lng, south, east, lat],
    [west, lat, lng, north],
    [lng, lat, east, north],
  ];
}

type Page = readonly ShapeFeature[];

/**
 * The features of a layer of ArcGIS, and how the service draws them. It is a source for a `FeatureStore`
 * of `@mapez/client-core`, which loads what a map shows.
 *
 * @example
 * ```ts
 * import { FeatureStore } from "@mapez/client-core";
 * import { ArcGISFeatures, loadFeatureLayer } from "@mapez/arcgis-client";
 *
 * const layer = await loadFeatureLayer("https://example.com/arcgis/rest/services/Roads/FeatureServer/0");
 * const features = new ArcGISFeatures(layer, { where: "lanes > 2" });
 * const store = new FeatureStore(features);
 * const view = { box: [4, 51, 6, 53], resolution: 0.005 } as const;
 * await store.load(view);
 * const styles = store.within(view).map((feature) => features.styleOf(feature));
 * ```
 */
export class ArcGISFeatures implements FeatureSource {
  /** The layer. */
  readonly layer: ArcGISFeatureLayer;
  readonly isSimplified: boolean;
  readonly #parameters: RequestParameters;
  readonly #params: RequestParameters | undefined;
  readonly #styleOf: ReturnType<typeof styleOfLayer>;

  /**
   * @param layer - The layer, of {@link loadFeatureLayer}.
   * @param options - Which of its features, and what of them.
   */
  constructor(
    layer: ArcGISFeatureLayer,
    { where = "1=1", fields, params }: ArcGISFeatureOptions = {},
  ) {
    this.layer = layer;
    this.isSimplified = layer.shapes !== "points";
    this.#styleOf = styleOfLayer(layer);
    this.#params = params;
    const needed = [layer.idField ?? [], fieldsToDraw(layer), fields ?? []].flat();
    this.#parameters = {
      f: "json",
      where,
      outFields: fields ? [...new Set(needed)].join(",") : "*",
      geometryType: "esriGeometryEnvelope",
      spatialRel: "esriSpatialRelIntersects",
      inSR: 4326,
      outSR: 4326,
      returnGeometry: true,
      // Pages without an order can have a feature twice, and another one not at all.
      ...(layer.hasPages && layer.idField !== undefined && { orderByFields: layer.idField }),
    };
  }

  /**
   * Whether the service shows the layer at a scale. It can have too many features for others.
   *
   * @param scale - How large the map shows the world.
   * @returns Whether it does.
   */
  isShownAt(scale: MapScale): boolean {
    return isShownAt(this.layer, scaleOf(scale));
  }

  /**
   * How the service draws a feature. What is not known here, such as a heat map, has a plain style.
   *
   * @param feature - The feature.
   * @returns The style, or `undefined` for a feature that the service does not draw.
   */
  styleOf({ properties }: LayerFeature): FeatureStyle | undefined {
    return this.#styleOf(properties);
  }

  /**
   * Loads the features that touch a part of the world.
   *
   * @param request - Which part, and how exact.
   * @returns The features, one page after the other.
   * @throws When the server has an error, or {@link RefusedError} when it wants another login.
   */
  load(request: FeatureRequest): AsyncGenerator<Page, void> {
    return this.#pages(request, request.box, 0, 0);
  }

  async *#pages(
    request: FeatureRequest,
    box: Box,
    offset: number,
    divisions: number,
  ): AsyncGenerator<Page, void> {
    const { url, hasPages } = this.layer;
    const { detail, signal } = request;
    const answer = await loadJson(
      serviceUrl(url, "/query", {
        ...this.#parameters,
        geometry: box.join(","),
        ...(this.isSimplified && {
          maxAllowableOffset: detail,
          geometryPrecision: Math.max(0, Math.ceil(-Math.log10(detail))),
        }),
        ...(hasPages && { resultOffset: offset }),
        ...this.#params,
      }),
      signal,
    );
    const found = recordsOf(answer["features"]);
    yield found.flatMap((feature) => this.#read(feature));
    if (answer["exceededTransferLimit"] !== true || found.length === 0) {
      return;
    }
    if (hasPages) {
      yield* this.#pages(request, box, offset + found.length, 0);
    } else if (divisions < MAX_DIVISIONS) {
      for (const quarter of quartersOf(box)) {
        yield* this.#pages(request, quarter, 0, divisions + 1);
      }
    }
  }

  #read(source: Values): ShapeFeature | readonly [] {
    const geometry = geometryOf(recordOf(source["geometry"]));
    if (!geometry) {
      return [];
    }
    const properties = recordOf(source["attributes"]);
    const { name, idField = "" } = this.layer;
    const id = properties[idField];
    return {
      ...featureOf({
        layer: name,
        id: typeof id === "string" || typeof id === "number" ? id : undefined,
        properties,
        source,
      }),
      geometry,
    };
  }
}
