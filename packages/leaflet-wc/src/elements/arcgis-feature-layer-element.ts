import {
  defineOptions,
  keepObject,
  parseBoolean,
  parseNumber,
  parseString,
} from "@mapez/element-core";
import type { NoHit } from "@mapez/interactions";
import type { ShapeFeature } from "@mapez/client-core";
import type { LatLngExpression, Point } from "leaflet";
import {
  ArcGISFeatureLayer,
  type ArcGISFeatureLayerOptions,
} from "../internal/arcgis/feature-layer.js";
import type { HitTestContext, InteractionPosition } from "../internal/interactions/types.js";
import { ArcGISLayerElement } from "./arcgis-layer-element.js";

/**
 * `<leaflet-arcgis-feature-layer>`: the features of ArcGIS as shapes, which
 * the browser draws. Needs a `url`: that of a layer of a feature service, such
 * as `…/FeatureServer/0`, or of a layer of a map service.
 *
 * It loads the features that the map shows, and keeps them. Shapes come with
 * as many details as can be seen, and again with more when the map zooms in.
 * They look as the service wants it, or as `styleOf` says.
 *
 * The layer knows what is under the pointer without asking the server, so it
 * has all events at once, also `pointermove` and `dblclick`. The `hit` is a
 * list of {@link ShapeFeature}, the topmost first. Where there are none, the
 * event goes on to the layers below.
 *
 * @typeParam Hit - What `hitTest` gives, for a class that has its own.
 *
 * @example
 * ```html
 * <leaflet-arcgis-feature-layer
 *   url="https://gis.example/arcgis/rest/services/Roads/FeatureServer/0"
 *   where="lanes > 2"
 * ></leaflet-arcgis-feature-layer>
 * ```
 */
export class ArcGISFeatureLayerElement<Hit = readonly ShapeFeature[]> extends ArcGISLayerElement<
  ArcGISFeatureLayer,
  Hit
> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-arcgis-feature-layer";

  /**
   * Attribute `where`: which features to show, as a condition of SQL, such as
   * `population > 1000`. By default, all of them.
   */
  declare where: string | undefined;
  /**
   * Attribute `fields`: the fields that features have as their properties,
   * separated by commas. Fewer of them load faster. The id and what the symbols
   * depend on are always there. By default, all of them.
   */
  declare fields: string | undefined;
  /**
   * Attribute `max-features`: how many features to load at most for a part of
   * the map, which is a square of 256 to 512 pixels on most maps. When there are
   * more, the layer shows only some of them and has an error that says so.
   *
   * @defaultValue `5000`
   */
  declare maxFeatures: number | undefined;
  /**
   * Attribute `tolerance`: how close the pointer has to be to a point or a
   * line, in pixels.
   *
   * @defaultValue `3`
   */
  declare tolerance: number | undefined;
  /**
   * How a feature is drawn. It gets the feature, and the style that the service
   * has for it, and gives a {@link FeatureStyle}, or `undefined` to leave the
   * feature out. By default, it is the style of the service.
   *
   * @example
   * ```ts
   * layer.styleOf = ({ properties }, style) => ({
   *   ...style,
   *   stroke: properties.closed ? "red" : "gray",
   * });
   * ```
   */
  declare styleOf: ArcGISFeatureLayerOptions["styleOf"];
  /**
   * Attribute `padding`: how far the canvas goes on beyond each edge of the
   * map, as a part of the map's size.
   *
   * @defaultValue `0.1`
   */
  declare padding: number | undefined;
  /**
   * Attribute `continuous`: whether to draw in each frame while the map is
   * dragged, flies or is pinched, rather than after that.
   */
  declare continuous: boolean | undefined;

  static {
    defineOptions<ArcGISFeatureLayerElement, ArcGISFeatureLayer>(this, {
      where: {
        parse: parseString,
        onlyChanges: true,
        update: (layer, where) => layer.set({ where }),
      },
      fields: {
        parse: parseString,
        onlyChanges: true,
        update: (layer, fields) => layer.set({ fields }),
      },
      maxFeatures: { parse: parseNumber },
      tolerance: { parse: parseNumber, option: false, update: keepObject },
      styleOf: { update: (layer, styleOf) => layer.set({ styleOf }) },
      padding: { parse: parseNumber },
      continuous: { parse: parseBoolean },
    });
  }

  /**
   * The features at a pixel.
   *
   * @param point - The pixel of the last drawing.
   * @param _context - Where the event is.
   * @returns The features, the topmost first, or `undefined` for none.
   */
  override hitTest(point: Point, _context: HitTestContext): Hit | NoHit | PromiseLike<Hit | NoHit>;
  override hitTest(point: Point): unknown {
    const features = this.leaflet?.featuresNear(point, this.tolerance) ?? [];
    return features.length > 0 ? features : undefined;
  }

  /**
   * Says whether there is a feature at a place, unless the element has another
   * `hitTest`.
   *
   * @param layer - The layer.
   * @param position - The place.
   * @returns Whether there is one.
   */
  protected override isThereAt(
    layer: ArcGISFeatureLayer,
    position: InteractionPosition,
  ): boolean | undefined {
    const point = layer.drawnPoint(position);
    return this.hitTest === ArcGISFeatureLayerElement.prototype.hitTest && point
      ? layer.featuresNear(point, this.tolerance).length > 0
      : undefined;
  }

  /**
   * The features at a place, as they are drawn. It asks no server.
   *
   * @param latLng - The place.
   * @returns The features, the topmost first. An empty list is for none.
   *
   * @example
   * ```ts
   * const [topmost] = layer.featuresAt([39, -98]);
   * ```
   */
  featuresAt(latLng: LatLngExpression): readonly ShapeFeature[] {
    return this.leaflet?.featuresAt(latLng, this.tolerance) ?? [];
  }

  /**
   * Loads the features again, such as after they have changed on the server. The
   * old ones are shown until the new ones are there.
   */
  refresh(): void {
    this.leaflet?.refresh();
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The layer, or `undefined` without a `url`.
   */
  protected override createLayer(): ArcGISFeatureLayer | undefined {
    const { url } = this;
    return url
      ? new ArcGISFeatureLayer(url, this.layerOptions<ArcGISFeatureLayerOptions>())
      : undefined;
  }

  /**
   * What the layer is drawn on.
   *
   * @param layer - The layer.
   * @returns The canvas.
   */
  protected override drawnOn(layer: ArcGISFeatureLayer): Element {
    return layer.getContainer();
  }

  /**
   * The pixel to ask `hitTest` for: where the last drawing has what is there,
   * also when the map has moved since.
   *
   * @param layer - The layer.
   * @param context - Where the event is.
   * @returns The pixel, or `undefined` before the first drawing.
   */
  protected override hitPoint(
    layer: ArcGISFeatureLayer,
    context: HitTestContext,
  ): Point | undefined {
    return layer.drawnPoint(context);
  }
}
