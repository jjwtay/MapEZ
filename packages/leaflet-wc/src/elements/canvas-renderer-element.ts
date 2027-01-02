import { defineOptions, parseNumber } from "@mapez/element-core";
import { Canvas, type CanvasOptions } from "leaflet";
import { RendererElement } from "./renderer-element.js";

/**
 * `<leaflet-canvas-renderer>`: a Leaflet `Canvas`, which draws all shapes that are
 * in it on one `<canvas>`. That is faster than SVG when there are many. See
 * {@link RendererElement}.
 *
 * The shapes have their events, popups and tooltips as with SVG, but no element in
 * the page, so they cannot be reached with the keyboard, or styled with CSS.
 *
 * @example
 * ```html
 * <leaflet-canvas-renderer tolerance="5">
 *   <leaflet-circle-marker latlng="51.5, -0.09"></leaflet-circle-marker>
 *   <leaflet-circle-marker latlng="51.51, -0.1"></leaflet-circle-marker>
 * </leaflet-canvas-renderer>
 * ```
 */
export class CanvasRendererElement extends RendererElement<Canvas> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-canvas-renderer";

  /**
   * Attribute `tolerance`: how far next to a shape a click or the pointer is still
   * on it, in pixels, such as for thin lines.
   *
   * @defaultValue `0`
   */
  declare tolerance: CanvasOptions["tolerance"];

  static {
    defineOptions<CanvasRendererElement, Canvas>(this, {
      tolerance: { parse: parseNumber },
    });
  }

  /**
   * Creates the renderer from the element's options.
   *
   * @returns The renderer.
   */
  protected override createRenderer(): Canvas {
    return new Canvas(this.leafletOptions<CanvasOptions>());
  }
}
