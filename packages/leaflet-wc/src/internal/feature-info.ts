import type { LayerFeature, PartOfImage, ReadInfo } from "@mapez/client-core";
import { type AskWMSImageOptions, askWMSImage } from "@mapez/wms-client";
import {
  type Coords,
  type GridLayer,
  LatLngBounds,
  type LatLngExpression,
  type LeafletMap,
  type TileLayer,
  type WMSTileLayer,
} from "leaflet";

/** Options of `featuresAt`. */
export interface FeaturesAtOptions {
  /** Stops the request. */
  readonly signal?: AbortSignal | undefined;
}

/** What to ask a WMS for. */
export interface FeatureInfoOptions {
  readonly infoFormat?: string | undefined;
  readonly queryLayers?: string | undefined;
  readonly featureCount?: number | undefined;
  /** Called on these options, since it can be a method of an element. */
  readInfo?(...answer: Parameters<ReadInfo>): ReturnType<ReadInfo>;
}

/** A tile, and a place in it. */
export interface TilePoint {
  readonly coords: Coords;
  readonly at: PartOfImage;
}

/** The tile of a layer that shows a place, if there is one. */
export function tileAt(
  layer: GridLayer,
  map: LeafletMap,
  latLng: LatLngExpression,
): TilePoint | undefined {
  const { options } = layer;
  const shown = Math.round(map.getZoom());
  const place = map.wrapLatLng(latLng);
  if (
    shown < (options.minZoom ?? -Infinity) ||
    shown > (options.maxZoom ?? Infinity) ||
    (options.noWrap && !place.equals(latLng))
  ) {
    return undefined;
  }
  const { minNativeZoom = -Infinity, maxNativeZoom = Infinity, bounds } = options;
  const z = Math.min(Math.max(shown, minNativeZoom), maxNativeZoom);
  const size = layer.getTileSize();
  const point = map.project(place, z);
  const coords = Object.assign(point.unscaleBy(size).floor(), { z });
  const northWest = coords.scaleBy(size);
  const corners = [northWest, northWest.add(size)].map((corner) => map.unproject(corner, z));
  if (bounds && !new LatLngBounds(bounds).overlaps(new LatLngBounds(corners))) {
    return undefined;
  }
  const { x, y } = point.subtract(northWest).unscaleBy(size);
  return { coords, at: [x, y] };
}

/** What requests have in common with those for the images of a layer. */
export function requestOptions(layer: TileLayer, signal?: AbortSignal): RequestInit {
  const { crossOrigin, referrerPolicy } = layer.options;
  return {
    ...(signal && { signal }),
    ...(crossOrigin === "use-credentials" && { credentials: "include" }),
    ...(referrerPolicy && { referrerPolicy }),
  };
}

/** What to ask for, as the clients of servers want it. */
export const questionOf = (
  layer: TileLayer,
  options: FeatureInfoOptions,
  signal: AbortSignal | undefined,
): AskWMSImageOptions => ({
  infoFormat: options.infoFormat,
  queryLayers: options.queryLayers?.split(","),
  featureCount: options.featureCount,
  readInfo: options.readInfo?.bind(options),
  init: requestOptions(layer, signal),
});

/**
 * Asks a WMS what is at a place, as its tile there shows it.
 *
 * @returns The features, or `undefined` when the layer has no tile there.
 */
export function askWms(
  layer: WMSTileLayer,
  map: LeafletMap,
  latLng: LatLngExpression,
  options: FeatureInfoOptions,
  signal: AbortSignal | undefined,
): Promise<readonly LayerFeature[]> | undefined {
  const tile = tileAt(layer, map, latLng);
  return (
    tile && askWMSImage(layer.getTileUrl(tile.coords), tile.at, questionOf(layer, options, signal))
  );
}
