import { featureOf, type LayerFeature } from "@mapez/client-core";
import { featuresOf, type GmlProperty, type VisitedFeature } from "@gml-ts/parser";
import { parseFeatureInfo } from "@wms-ts/feature-info/lazy";
import { domParserAdapter } from "@xmlez/adapter-domparser";

/** The properties that are text, by name. One that is there several times is a list. */
function textsOf(properties: readonly GmlProperty[]): Record<string, string | readonly string[]> {
  const texts = new Map<string, readonly string[]>();
  for (const property of properties) {
    if (property.kind === "text") {
      texts.set(property.name, [...(texts.get(property.name) ?? []), property.text]);
    }
  }
  return Object.fromEntries(
    [...texts].map(([name, [first = "", ...rest]]) => [
      name,
      rest.length === 0 ? first : [first, ...rest],
    ]),
  );
}

function layerOf({ feature, parents }: VisitedFeature): string {
  const parent = parents.at(-1);
  // ArcGIS Server has the name in an attribute, and MapServer in that of the element around it.
  const named = parent?.attributes?.["layername"];
  if (named !== undefined) {
    return named;
  }
  return parent?.name.endsWith("_layer") ? parent.name.slice(0, -"_layer".length) : feature.name;
}

/**
 * Reads GML, or the XML of ArcGIS Server, into features: a `readInfo`. The
 * properties are text, as the server writes them. Geometries are in
 * the `source`, which is a feature of `@gml-ts/parser`.
 *
 * @param text - The answer of the server.
 * @returns The features.
 * @throws When it is other XML, or none. The promise is rejected.
 *
 * @example
 * ```ts
 * import { askWMSImage } from "@mapez/wms-client";
 * import { readGml } from "@mapez/wms-client/gml";
 *
 * const infoFormat = "application/vnd.ogc.gml";
 * const features = await askWMSImage(image.src, at, { infoFormat, readInfo: readGml });
 * ```
 */
export async function readGml(text: string): Promise<readonly LayerFeature[]> {
  const document = await parseFeatureInfo(text, domParserAdapter);
  return [...featuresOf(document)].map((visited) =>
    featureOf({
      layer: layerOf(visited),
      id: visited.feature.id,
      properties: textsOf(visited.feature.properties),
      source: visited.feature,
    }),
  );
}
