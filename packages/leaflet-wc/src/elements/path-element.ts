import {
  defineOptions,
  parseBoolean,
  parseEnum,
  parseNumber,
  parseString,
} from "@mapez/element-core";
import type { Layer, LayerOptions, PathOptions } from "leaflet";
import { parseDashArray } from "../internal/parsers.js";
import { LayerElement } from "./layer-element.js";

/** What a {@link PathElement} needs of its layer: a Leaflet layer it can restyle. */
export type PathLayer = Layer & {
  /** Leaflet's `Path#setStyle`. */
  setStyle(style: Partial<PathOptions>): unknown;
};

/**
 * The base class of vector layer elements, mirroring Leaflet's `Path`.
 *
 * The style options (`stroke`, `color`, `weight`, `opacity`, `line-cap`,
 * `line-join`, `dash-array`, `dash-offset`, `fill`, `fill-color`,
 * `fill-opacity` and `fill-rule`) update the existing layer with `setStyle`;
 * `interactive`, `leaflet-class-name` and `renderer` replace it.
 *
 * @typeParam T - The Leaflet vector layer the element manages.
 */
export abstract class PathElement<T extends PathLayer = PathLayer> extends LayerElement<T> {
  /** Attribute `stroke`. */
  declare stroke: PathOptions["stroke"];
  /** Attribute `color`: the stroke colour. */
  declare color: PathOptions["color"];
  /** Attribute `weight`: the stroke width in pixels. */
  declare weight: PathOptions["weight"];
  /** Attribute `opacity`: the stroke opacity. */
  declare opacity: PathOptions["opacity"];
  /** Attribute `line-cap`: `butt`, `round` or `square`. */
  declare lineCap: PathOptions["lineCap"];
  /** Attribute `line-join`: `miter`, `round` or `bevel`. */
  declare lineJoin: PathOptions["lineJoin"];
  /** Attribute `dash-array`: such as `"5, 10"`. */
  declare dashArray: PathOptions["dashArray"];
  /** Attribute `dash-offset`. */
  declare dashOffset: PathOptions["dashOffset"];
  /** Attribute `fill`. */
  declare fill: PathOptions["fill"];
  /** Attribute `fill-color`. */
  declare fillColor: PathOptions["fillColor"];
  /** Attribute `fill-opacity`. */
  declare fillOpacity: PathOptions["fillOpacity"];
  /** Attribute `fill-rule`: `nonzero` or `evenodd`. */
  declare fillRule: PathOptions["fillRule"];
  /** Attribute `interactive`. */
  declare interactive: PathOptions["interactive"];
  /**
   * Attribute `leaflet-class-name`: Leaflet's `className` option, renamed
   * because `className` is an `Element` property. It is for the drawn `<path>`,
   * so it does nothing on a canvas.
   */
  declare leafletClassName: PathOptions["className"];
  /**
   * Property only: the renderer to draw with, such as a Leaflet `Canvas`. Without
   * it, that is the one of the {@link RendererElement} that the element is in, or
   * else that of the map.
   */
  declare renderer: PathOptions["renderer"];

  static {
    defineOptions<PathElement, PathLayer>(this, {
      stroke: { parse: parseBoolean, update: (path, stroke) => path.setStyle({ stroke }) },
      color: { parse: parseString, update: (path, color) => path.setStyle({ color }) },
      weight: { parse: parseNumber, update: (path, weight) => path.setStyle({ weight }) },
      opacity: { parse: parseNumber, update: (path, opacity) => path.setStyle({ opacity }) },
      lineCap: {
        parse: parseEnum("butt", "round", "square"),
        update: (path, lineCap) => path.setStyle({ lineCap }),
      },
      lineJoin: {
        parse: parseEnum("miter", "round", "bevel"),
        update: (path, lineJoin) => path.setStyle({ lineJoin }),
      },
      dashArray: {
        parse: parseDashArray,
        update: (path, dashArray) => path.setStyle({ dashArray }),
      },
      dashOffset: {
        parse: parseString,
        update: (path, dashOffset) => path.setStyle({ dashOffset }),
      },
      fill: { parse: parseBoolean, update: (path, fill) => path.setStyle({ fill }) },
      fillColor: { parse: parseString, update: (path, fillColor) => path.setStyle({ fillColor }) },
      fillOpacity: {
        parse: parseNumber,
        update: (path, fillOpacity) => path.setStyle({ fillOpacity }),
      },
      fillRule: {
        parse: parseEnum("nonzero", "evenodd"),
        update: (path, fillRule) => path.setStyle({ fillRule }),
      },
      interactive: { parse: parseBoolean },
      leafletClassName: { parse: parseString, option: "className" },
      renderer: {},
    });
  }

  /**
   * The options to pass to Leaflet, with the pane and the renderer that the
   * element is in.
   *
   * @typeParam O - The Leaflet options type.
   * @returns The options.
   */
  protected override layerOptions<O extends LayerOptions>(): Partial<O> {
    const renderer = this.renderer ?? this.targetRenderer;
    return { ...super.layerOptions<O>(), ...(renderer && { renderer }) };
  }
}
