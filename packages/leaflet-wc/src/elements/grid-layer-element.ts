import {
  defineOptions,
  parseBoolean,
  parseLatLngBounds,
  parseNumber,
  parseString,
} from "@mapez/element-core";
import type { GridLayer, GridLayerOptions } from "leaflet";
import { parseNumberOrPoint } from "../internal/parsers.js";
import { TILE_EVENTS, type TileElementEventMap } from "../internal/leaflet-events.js";
import { InteractiveLayerElement } from "./interactive-layer-element.js";

/**
 * The base class of tiled layer elements, mirroring Leaflet's `GridLayer`.
 *
 * `opacity` and `z-index` update the existing layer (`setOpacity`,
 * `setZIndex`); other options replace it.
 *
 * Tiles have no pointer events by themselves. With a `hitTest`, which can ask a
 * server what is at a place, the element gets them, with the `hit`.
 *
 * @typeParam T - The Leaflet grid layer the element manages.
 * @typeParam Hit - What `hitTest` gives.
 */
export abstract class GridLayerElement<
  T extends GridLayer = GridLayer,
  Hit = unknown,
> extends InteractiveLayerElement<T, Hit, TileElementEventMap> {
  /** Attribute `tile-size`: a number, or `"width, height"`. */
  declare tileSize: GridLayerOptions["tileSize"];
  /** Attribute `opacity`. */
  declare opacity: GridLayerOptions["opacity"];
  /** Attribute `update-when-idle`. */
  declare updateWhenIdle: GridLayerOptions["updateWhenIdle"];
  /** Attribute `update-when-zooming`. */
  declare updateWhenZooming: GridLayerOptions["updateWhenZooming"];
  /** Attribute `update-interval`. */
  declare updateInterval: GridLayerOptions["updateInterval"];
  /** Attribute `z-index`. */
  declare zIndex: GridLayerOptions["zIndex"];
  /** Attribute `bounds`: `"south, west, north, east"`. */
  declare bounds: GridLayerOptions["bounds"];
  /** Attribute `min-zoom`. */
  declare minZoom: GridLayerOptions["minZoom"];
  /** Attribute `max-zoom`. */
  declare maxZoom: GridLayerOptions["maxZoom"];
  /** Attribute `max-native-zoom`. */
  declare maxNativeZoom: GridLayerOptions["maxNativeZoom"];
  /** Attribute `min-native-zoom`. */
  declare minNativeZoom: GridLayerOptions["minNativeZoom"];
  /** Attribute `no-wrap`. */
  declare noWrap: GridLayerOptions["noWrap"];
  /**
   * Attribute `leaflet-class-name`: Leaflet's `className` option, renamed
   * because `className` is an `Element` property.
   */
  declare leafletClassName: GridLayerOptions["className"];
  /** Attribute `keep-buffer`. */
  declare keepBuffer: GridLayerOptions["keepBuffer"];
  /**
   * Attribute `drawn-within`: asks only where the layer has drawn something
   * within this distance of the event, in pixels, and shows a hand there when
   * the element has a listener for `click`. Where the layer is transparent, the
   * layers below do not wait, and there is no request. By default, it is asked
   * everywhere.
   */
  declare drawnWithin: number | undefined;

  static {
    defineOptions<GridLayerElement, GridLayer>(this, {
      tileSize: { parse: parseNumberOrPoint },
      opacity: { parse: parseNumber, update: (layer, opacity) => layer.setOpacity(opacity) },
      updateWhenIdle: { parse: parseBoolean },
      updateWhenZooming: { parse: parseBoolean },
      updateInterval: { parse: parseNumber },
      zIndex: { parse: parseNumber, update: (layer, zIndex) => layer.setZIndex(zIndex) },
      bounds: { parse: parseLatLngBounds },
      minZoom: { parse: parseNumber },
      maxZoom: { parse: parseNumber },
      maxNativeZoom: { parse: parseNumber },
      minNativeZoom: { parse: parseNumber },
      noWrap: { parse: parseBoolean },
      leafletClassName: { parse: parseString, option: "className" },
      keepBuffer: { parse: parseNumber },
      drawnWithin: { parse: parseNumber, option: false },
    });
  }

  /**
   * The names of the events of Leaflet that the element has.
   *
   * @internal
   */
  protected override get leafletEvents(): readonly string[] {
    return [...super.leafletEvents, ...TILE_EVENTS];
  }

  /**
   * What the layer is drawn on.
   *
   * @param layer - The layer.
   * @returns The element that holds the tiles.
   */
  protected override drawnOn(layer: T): Element | null | undefined {
    return layer.getContainer();
  }
}
