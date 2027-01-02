import {
  defineOptions,
  parseBoolean,
  parseLatLngBounds,
  parseNumber,
  type Parser,
  parseString,
  parseStringOrStrings,
} from "@mapez/element-core";
import { Credit, ImageryLayer, UrlTemplateImageryProvider } from "cesium";
import { PartialImageryLayer } from "../internal/partial-imagery-layer.js";
import { type Bounds, rectangleOf } from "../internal/rectangle.js";
import { ImageryLayerElement } from "./imagery-layer-element.js";

const parseBounds: Parser<Bounds> = (text) => {
  const [southWest, northEast] = parseLatLngBounds(text) ?? [];
  return southWest && northEast && [southWest, northEast];
};

/**
 * `<cesium-tile-layer>`: tiles of web mercator on the globe, such as those of
 * OpenStreetMap. Needs a `url` template; until it has one, the element adds no
 * layer.
 *
 * `opacity` updates the existing layer. Other options replace it. The server
 * has to allow requests from other origins.
 *
 * @example
 * ```html
 * <cesium-tile-layer
 *   url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
 *   max-zoom="19"
 *   attribution="&copy; OpenStreetMap contributors"
 * ></cesium-tile-layer>
 * ```
 *
 * @typeParam Hit - What `hitTest` gives.
 */
export class TileLayerElement<Hit = unknown> extends ImageryLayerElement<ImageryLayer, Hit> {
  /** The element's tag name. */
  static readonly elementName: string = "cesium-tile-layer";

  /**
   * Attribute `url`: the address of the tiles, such as
   * `https://…/{z}/{x}/{y}.png`. Those for Leaflet work too: `{s}` is one of the
   * `subdomains`, `{-y}` counts from the south, and `{r}` is left out. So do the
   * other names of `UrlTemplateImageryProvider`.
   */
  declare url: string | undefined;
  /**
   * Attribute `subdomains`: a string of letters, or a JSON array.
   *
   * @defaultValue `"abc"`
   */
  declare subdomains: string | string[] | undefined;
  /**
   * Attribute `tms`: whether `{y}` counts from the south.
   *
   * @defaultValue `false`
   */
  declare tms: boolean | undefined;
  /**
   * Attribute `tile-size`: how many pixels wide and high a tile is.
   *
   * @defaultValue `256`
   */
  declare tileSize: number | undefined;
  /**
   * Attribute `min-zoom`: the first zoom that the server has. The layer is not
   * shown from so far away that the globe would need tiles before it.
   *
   * @defaultValue `0`
   */
  declare minZoom: number | undefined;
  /**
   * Attribute `max-zoom`: the last zoom that the server has. Nearer to the
   * ground, its tiles are shown larger.
   *
   * @defaultValue Without a limit
   */
  declare maxZoom: number | undefined;
  /**
   * Attribute `bounds`: the part of the world that has tiles, as
   * `"south, west, north, east"` in degrees. If it goes across 180 degrees, the
   * layer asks for the tiles of all longitudes.
   *
   * @defaultValue All of it
   */
  declare bounds: Bounds | undefined;
  /** Attribute `attribution`: where the tiles are from, as HTML. It is shown on the map. */
  declare attribution: string | undefined;

  static {
    defineOptions<TileLayerElement, ImageryLayer>(this, {
      url: { parse: parseString, option: false },
      subdomains: { parse: parseStringOrStrings },
      tms: { parse: parseBoolean, option: false },
      tileSize: { parse: parseNumber, option: false },
      minZoom: { parse: parseNumber, option: "minimumLevel" },
      maxZoom: { parse: parseNumber, option: "maximumLevel" },
      bounds: { parse: parseBounds, option: false },
      attribution: { parse: parseString, option: false },
    });
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The layer, or `undefined` without a `url`.
   */
  protected override createLayer(): ImageryLayer | undefined {
    const { url, tms, tileSize = 256, minZoom = 0, bounds, attribution, opacity = 1 } = this;
    if (url === undefined) {
      return undefined;
    }
    const provider = new UrlTemplateImageryProvider({
      ...this.objectOptions<UrlTemplateImageryProvider.ConstructorOptions>(),
      url: templateOf(url, tms === true),
      tileWidth: tileSize,
      tileHeight: tileSize,
      ...(bounds && { rectangle: rectangleOf(bounds) }),
      ...(attribution !== undefined && { credit: new Credit(attribution, true) }),
    });
    const Layer = bounds ? PartialImageryLayer : ImageryLayer;
    return new Layer(provider, {
      alpha: opacity,
      // The ground has about half as many details as imagery of the same level. Without this, the
      // globe would ask for all tiles of the first zoom that it can see.
      ...(minZoom > 0 && { minimumTerrainLevel: minZoom - 1 }),
    });
  }
}

/** The address as CesiumJS wants it. */
function templateOf(url: string, isFromSouth: boolean): string {
  const template = url.replaceAll("{r}", "").replaceAll("{-y}", "{reverseY}");
  return isFromSouth ? template.replaceAll("{y}", "{reverseY}") : template;
}
