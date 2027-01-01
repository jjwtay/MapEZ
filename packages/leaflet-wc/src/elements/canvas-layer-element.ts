import type { Point } from "leaflet";
import {
  CanvasLayer,
  type CanvasLayerOptions,
  type CanvasLayerView,
} from "../internal/canvas-layer.js";
import type { HitTestContext } from "../internal/interactions/types.js";
import { defineOptions } from "../internal/options.js";
import { parseBoolean, parseNumber } from "../internal/parsers.js";
import { InteractiveLayerElement } from "./interactive-layer-element.js";

/**
 * `<leaflet-canvas-layer>`: a canvas for your own data that covers all of the
 * map. Needs a `draw`. Leaflet moves the canvas along with the map, and scales
 * it while the map zooms; the element draws again when that is over.
 *
 * With a `hitTest`, the layer gets the pointer events of what it draws, in the
 * order of the panes: a hit is kept from the layers below and from the map. An
 * event is a {@link LayerHitEvent}, with the `hit`. It takes part in
 * the same registry as the layers that are added with `interactionsOf` of
 * `@mapez/leaflet-wc/interactions`.
 *
 * Extend the class for a layer with its own data, or set `draw` and `hitTest`
 * as properties. Both also work with `this`, which is the element.
 *
 * `draw` and `hitTest` update the existing layer; other options replace it.
 *
 * @typeParam Hit - What `hitTest` gives.
 *
 * @example
 * ```ts
 * class AircraftLayer extends CanvasLayerElement<Aircraft> {
 *   #aircraft: readonly Aircraft[] = [];
 *   #points: readonly Point[] = [];
 *
 *   set aircraft(aircraft: readonly Aircraft[]) {
 *     this.#aircraft = aircraft;
 *     this.redraw();
 *   }
 *
 *   override draw(context: CanvasRenderingContext2D, view: CanvasLayerView) {
 *     this.#points = this.#aircraft.map(({ latlng }) => view.toPoint(latlng));
 *     for (const { x, y } of this.#points) {
 *       context.fillRect(x - 3, y - 3, 6, 6);
 *     }
 *   }
 *
 *   override hitTest(point: Point) {
 *     return this.#aircraft[this.#points.findLastIndex((at) => at.distanceTo(point) < 6)];
 *   }
 * }
 *
 * customElements.define("aircraft-layer", AircraftLayer);
 * ```
 */
export class CanvasLayerElement<Hit = unknown> extends InteractiveLayerElement<CanvasLayer, Hit> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-canvas-layer";

  /**
   * Attribute `padding`: how far the canvas goes on beyond each edge of the
   * map, as a part of the map's size, so that there is something to see when
   * the map is dragged. The default is `0.1`.
   */
  declare padding: number | undefined;
  /**
   * Attribute `continuous`: whether to draw in each frame while the map is
   * dragged, flies or is pinched, rather than after that.
   */
  declare continuous: boolean | undefined;

  static {
    defineOptions<CanvasLayerElement, CanvasLayer>(this, {
      padding: { parse: parseNumber },
      continuous: { parse: parseBoolean },
      draw: { option: false, update: (layer) => layer.redraw() },
    });
  }

  /**
   * Draws the layer. It is called in a frame of the browser, with an empty
   * canvas, whose pixels are those of the map's container. A property, or a
   * method of a class that extends this one.
   *
   * @param context - What to draw with. Its state is put back afterwards.
   * @param view - What part of the world the canvas shows, and where.
   */
  draw?(context: CanvasRenderingContext2D, view: CanvasLayerView): void;

  /**
   * Draws again in the next frame, such as after the data has changed. It
   * draws once, however often it is called before that.
   */
  redraw(): void {
    this.leaflet?.redraw();
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The layer, or `undefined` without a `draw`.
   */
  protected override createLayer(): CanvasLayer | undefined {
    return this.draw && new CanvasLayer(this, this.layerOptions<CanvasLayerOptions>());
  }

  /**
   * What the layer is drawn on.
   *
   * @param layer - The layer.
   * @returns The canvas.
   */
  protected override drawnOn(layer: CanvasLayer): Element {
    return layer.getContainer();
  }

  /**
   * The pixel to ask `hitTest` for: where the last `draw` has drawn what is
   * there, also when the map has moved since.
   *
   * @param layer - The layer.
   * @param context - Where the event is.
   * @returns The pixel, or `undefined` before the first drawing.
   */
  protected override hitPoint(layer: CanvasLayer, context: HitTestContext): Point | undefined {
    return layer.drawnPoint(context);
  }
}
