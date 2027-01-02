import { defineOptions, type OptionSpec, parseBoolean } from "@mapez/element-core";
import type { GeoJSON, GeoJSONOptions } from "leaflet";
import { GeoJSONLayer } from "../internal/geojson-layer.js";
import { parseGeoJSON, parsePathOptions } from "../internal/parsers.js";
import type { GroupOverlayEventMap } from "../internal/leaflet-events.js";
import type { LayerGroupEventMap } from "../internal/pointer-events.js";
import { LayerElement } from "./layer-element.js";

/** An option for how the data is read. Changing it reads the data again, and keeps the layer. */
const readsAgain = <K extends keyof GeoJSONOptions>(
  key: K,
): Pick<OptionSpec<GeoJSON, GeoJSONOptions[K]>, "option" | "update" | "reset"> => {
  const change = (layer: GeoJSON, value?: GeoJSONOptions[K]): void => {
    if (layer instanceof GeoJSONLayer) {
      layer.change({ [key]: value });
    }
  };
  return { option: key, update: change, reset: (layer) => change(layer) };
};

const restyle = (layer: GeoJSON, style?: GeoJSONOptions["style"]): void => {
  if (layer instanceof GeoJSONLayer) {
    layer.restyle(style);
  }
};

const setData = (layer: GeoJSON, data?: GeoJSONElement["data"]): void => {
  if (layer instanceof GeoJSONLayer) {
    layer.setData(data);
  }
};

/**
 * `<leaflet-geojson>`: a Leaflet `GeoJSON`, which draws the features of its
 * `data`. Points are markers, unless `pointToLayer` makes something else.
 *
 * A change of `data` replaces the features, and one of `leafletStyle` their
 * style. With another `pointToLayer`, `filter`, `coordsToLatLng`,
 * `leafletOnEachFeature` or `markersInheritOptions`, the data is read again,
 * once for all changes of a task. The Leaflet object stays the same, and so
 * does an open popup. In React, keep these functions the same between renders,
 * so that the data is not read again each time.
 *
 * It gets the pointer events of its features as {@link LayerGroupEvent}, whose
 * `layer` has the `feature`. A `<leaflet-popup>` or `<leaflet-tooltip>` in it is
 * for all features: {@link DivOverlayElement.contentOf} gives the content for
 * each. It has no other layer elements in it; put those beside it, such as in a
 * {@link FeatureGroupElement}.
 *
 * @example
 * ```ts
 * const towns = document.querySelector("leaflet-geojson");
 * towns.data = await (await fetch("towns.geojson")).json();
 * towns.leafletStyle = ({ properties }) => ({ color: properties.color });
 * towns.addEventListener("click", ({ layer }) => console.log(layer.feature));
 * ```
 */
export class GeoJSONElement extends LayerElement<
  GeoJSON,
  LayerGroupEventMap & GroupOverlayEventMap
> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-geojson";

  /**
   * Attribute `data`: GeoJSON, as an object or a list of them, or as JSON in the
   * attribute. After changing something inside of it, set it again.
   */
  declare data: ConstructorParameters<typeof GeoJSON>[0];
  /**
   * Attribute `leaflet-style`: Leaflet's `style` option, renamed because `style`
   * is an `HTMLElement` property. The path options for lines and areas, as JSON
   * in the attribute, or a function that gives them for a feature.
   */
  declare leafletStyle: GeoJSONOptions["style"];
  /** Property only: gives the layer for a point, such as a `CircleMarker`. */
  declare pointToLayer: GeoJSONOptions["pointToLayer"];
  /**
   * Property only: Leaflet's `onEachFeature` option, which is called with each
   * feature and its layer. Renamed because React takes a name that starts with
   * `on` for that of an event.
   */
  declare leafletOnEachFeature: GeoJSONOptions["onEachFeature"];
  /** Property only: says whether to draw a feature. */
  declare filter: GeoJSONOptions["filter"];
  /** Property only: gives the place for the coordinates of the data, if they are not in degrees. */
  declare coordsToLatLng: GeoJSONOptions["coordsToLatLng"];
  /** Attribute `markers-inherit-options`: whether the default markers have the options of the layer. */
  declare markersInheritOptions: GeoJSONOptions["markersInheritOptions"];
  /** Attribute `interactive`: whether lines and areas have pointer events, as by default. */
  declare interactive: GeoJSONOptions["interactive"];

  static {
    defineOptions<GeoJSONElement, GeoJSON>(this, {
      data: {
        parse: parseGeoJSON,
        option: false,
        update: setData,
        reset: (layer) => setData(layer),
      },
      leafletStyle: {
        parse: parsePathOptions,
        option: "style",
        update: restyle,
        reset: (layer) => restyle(layer),
      },
      pointToLayer: readsAgain("pointToLayer"),
      leafletOnEachFeature: readsAgain("onEachFeature"),
      filter: readsAgain("filter"),
      coordsToLatLng: readsAgain("coordsToLatLng"),
      markersInheritOptions: { parse: parseBoolean, ...readsAgain("markersInheritOptions") },
      interactive: { parse: parseBoolean },
    });
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The layer, which has no features without `data`.
   */
  protected override createLayer(): GeoJSON {
    return new GeoJSONLayer(this.data, this.layerOptions<GeoJSONOptions>(), this.targetRenderer);
  }
}
