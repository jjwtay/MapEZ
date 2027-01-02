import { type RendererOptions, SVG } from "leaflet";
import { RendererElement } from "./renderer-element.js";

/**
 * `<leaflet-svg-renderer>`: a Leaflet `SVG`, which draws the shapes that are in it
 * as SVG, as the map does by default. Use it for another `padding`, or for some
 * shapes of a map whose own `renderer` is a `Canvas`. See {@link RendererElement}.
 *
 * @example
 * ```html
 * <leaflet-svg-renderer padding="0.5">
 *   <leaflet-polyline latlngs="[[51.5, -0.1], [51.6, -0.2]]"></leaflet-polyline>
 * </leaflet-svg-renderer>
 * ```
 */
export class SVGRendererElement extends RendererElement<SVG> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-svg-renderer";

  /**
   * Creates the renderer from the element's options.
   *
   * @returns The renderer.
   */
  protected override createRenderer(): SVG {
    return new SVG(this.leafletOptions<RendererOptions>());
  }
}
