/** What the WMS demo takes from capabilities and feature info, without the page or the network. */
import { featuresOf, type GmlDocument } from "@gml-ts/parser";
import { resolveLayer } from "@wms-ts/parser";
import type { Layer, OperationType, Style, WMSCapabilities } from "@wms-ts/wms130";
import type { LatLngTuple } from "leaflet";

/** The reference system of the map. */
export const MAP_CRS = "EPSG:3857";

export interface WmsStyle {
  readonly name: string;
  readonly title: string;
  /** The URL of the legend. */
  readonly legend?: string;
}

/** A layer that can be asked for, with what it inherits. */
export interface WmsLayer {
  readonly name: string;
  readonly title: string;
  /** How many layers it is in. */
  readonly depth: number;
  readonly queryable: boolean;
  readonly styles: readonly WmsStyle[];
  readonly bounds?: readonly [southWest: LatLngTuple, northEast: LatLngTuple];
  /** The time dimension: its default, and the text that says which times there are. */
  readonly time?: { readonly initial: string; readonly extent: string };
}

/** Where to send a request, and the format to ask for. */
export interface WmsOperation {
  readonly url: string;
  readonly format: string;
}

export interface WmsService {
  readonly title: string;
  readonly layers: readonly WmsLayer[];
  readonly map: WmsOperation;
  /** Is missing when the server gives no feature info in GML. */
  readonly info?: WmsOperation;
}

/** A feature as the page shows it. */
export interface FeatureRow {
  readonly name: string;
  readonly properties: readonly (readonly [name: string, text: string])[];
}

/** The newest GML of `formats`. MapServer leaves the geometry out of `application/vnd.ogc.gml`. */
export function gmlFormat(formats: readonly string[]): string | undefined {
  const preferred = [/gml\/3\.2/, /gml\/3/, /gml/];
  return preferred
    .map((pattern) => formats.find((format) => pattern.test(format)))
    .find((format) => format !== undefined);
}

function urlOf({ DCPType }: OperationType): string {
  const url = DCPType[0]?.HTTP.Get.OnlineResource.href;
  if (url === undefined) {
    throw new Error("The server gives no URL for a request");
  }
  return url;
}

function styleOf({ Name, Title, LegendURL }: Style): WmsStyle {
  const legend = LegendURL?.[0]?.OnlineResource.href;
  return { name: Name, title: Title, ...(legend === undefined ? {} : { legend }) };
}

function layerOf(name: string, layer: Layer, depth: number): WmsLayer {
  const box = layer.EX_GeographicBoundingBox;
  const time = layer.Dimension?.find((dimension) => dimension.name.toLowerCase() === "time");
  return {
    name,
    title: layer.Title,
    depth,
    queryable: layer.queryable ?? false,
    styles: (layer.Style ?? []).map(styleOf),
    ...(box && {
      bounds: [
        [box.southBoundLatitude, box.westBoundLongitude],
        [box.northBoundLatitude, box.eastBoundLongitude],
      ],
    }),
    ...(time && { time: { initial: time.default ?? "", extent: time.value.trim() } }),
  };
}

/** The layers with a name that can be drawn on the map, in the order of the document. */
function layersOf(layer: Layer, depth: number): readonly WmsLayer[] {
  const own =
    layer.Name !== undefined && layer.CRS?.includes(MAP_CRS)
      ? [layerOf(layer.Name, layer, depth)]
      : [];
  return [...own, ...(layer.Layer ?? []).flatMap((child) => layersOf(child, depth + 1))];
}

export function wmsService({ Service, Capability }: WMSCapabilities): WmsService {
  const { GetMap, GetFeatureInfo } = Capability.Request;
  const png = GetMap.Format.find((format) => format.startsWith("image/png"));
  const infoFormat = GetFeatureInfo && gmlFormat(GetFeatureInfo.Format);
  return {
    title: Service.Title,
    layers: Capability.Layer ? layersOf(resolveLayer(Capability.Layer), 0) : [],
    map: { url: urlOf(GetMap), format: png ?? GetMap.Format[0] ?? "image/png" },
    ...(GetFeatureInfo &&
      infoFormat !== undefined && { info: { url: urlOf(GetFeatureInfo), format: infoFormat } }),
  };
}

/** `url` without the parameters that Leaflet adds, which it would otherwise send twice. */
export function tileUrl(url: string): string {
  const [address = "", query = ""] = url.split("?");
  const kept = query
    .split("&")
    .filter((parameter) => parameter !== "" && !/^(service|version|request)=/i.test(parameter));
  return kept.length === 0 ? address : `${address}?${kept.join("&")}`;
}

const within = (value: number, length: number): number =>
  Math.max(0, Math.min(length - 1, Math.floor(value)));

/** The pixel of a click, which can be between two pixels or right on the edge. */
export function mapPixel(
  point: { readonly x: number; readonly y: number },
  size: { readonly x: number; readonly y: number },
): { readonly i: number; readonly j: number } {
  return { i: within(point.x, size.x), j: within(point.y, size.y) };
}

export function featureRows(document: GmlDocument): readonly FeatureRow[] {
  return [...featuresOf(document)].map(({ feature }) => ({
    name: feature.name,
    properties: feature.properties.flatMap((property) =>
      property.kind === "text" ? [[property.name, property.text] as const] : [],
    ),
  }));
}
