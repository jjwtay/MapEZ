import type { InteractionTimes, NoHit } from "@mapez/interactions";
import type { LatLng, Layer, Point } from "leaflet";
import { isDrawnNear } from "../internal/drawn-pixels.js";
import type { HitTestContext, InteractionPosition } from "../internal/interactions/types.js";
import { addHits, type HitSource } from "../internal/layer-hits.js";
import { defineOptions, keepLayer } from "../internal/options.js";
import { parseNumber } from "../internal/parsers.js";
import type { LayerHitEventMap } from "../internal/pointer-events.js";
import { LayerElement } from "./layer-element.js";

/**
 * The base class of elements whose layer Leaflet draws without knowing what is
 * where, such as tiles and canvases.
 *
 * With a `hitTest`, the layer gets pointer events, in the order of the panes.
 * A hit is kept from the layers below and from the map, unless
 * `bubbling-pointer-events` is set. An event is a {@link LayerHitEvent}, with
 * the `hit`. The layer takes part in the same registry as those that are added
 * with `interactionsOf` of `@mapez/leaflet-wc/interactions`.
 *
 * @typeParam T - The Leaflet layer the element manages.
 * @typeParam Hit - What `hitTest` gives.
 */
export abstract class InteractiveLayerElement<
  T extends Layer = Layer,
  Hit = unknown,
> extends LayerElement<T, LayerHitEventMap<Hit>> {
  /**
   * Attribute `yield-after`: after how many milliseconds without an answer of
   * `hitTest` a layer below can get a click. The default is that of the map's
   * registry, `500`.
   */
  declare yieldAfter: InteractionTimes["yieldAfter"];
  /**
   * Attribute `give-up-after`: after how many milliseconds without an answer
   * of `hitTest` the layer has no hit. The default is that of the map's
   * registry, `1000`.
   */
  declare giveUpAfter: InteractionTimes["giveUpAfter"];

  static {
    defineOptions<InteractiveLayerElement, Layer>(this, {
      yieldAfter: { parse: parseNumber, option: false, update: keepLayer },
      giveUpAfter: { parse: parseNumber, option: false, update: keepLayer },
      hitTest: { option: false, update: keepLayer },
    });
  }

  #layer: T | undefined;
  #removeHits: (() => void) | undefined;

  /**
   * Says what the layer has at a pixel. It is asked only for events that the
   * element has a listener for, and when no layer above has a hit. A property,
   * or a method of a class that extends this one.
   *
   * For `click` and `contextmenu` it can give a promise, such as to ask a
   * server.
   *
   * @param point - The pixel in the map's container.
   * @param context - The place in degrees, the event, and the signal that tells when the answer is not needed any more.
   * @returns The hit, or `undefined`, `null` or `false` for none.
   */
  hitTest?(point: Point, context: HitTestContext): Hit | NoHit | PromiseLike<Hit | NoHit>;

  /**
   * How far around an event to look whether the layer has drawn something, in
   * pixels. Where it has not, nothing is asked. An element whose images can be
   * read has an option for it.
   */
  declare protected readonly drawnWithin?: number | undefined;

  /**
   * Says whether the layer has something at a place, for an element that knows
   * it at once. The pointer is a hand there when the element has a listener for
   * `click`.
   *
   * @param layer - The layer.
   * @param position - The place.
   * @returns Whether it has, or `undefined` when it cannot tell.
   */
  protected isThereAt?(layer: T, position: InteractionPosition): boolean | undefined;

  /**
   * What the layer is drawn on, whose place on the page decides what is above
   * it.
   *
   * @param layer - The layer.
   * @returns The element, if there is one yet.
   */
  protected abstract drawnOn(layer: T): Element | null | undefined;

  /**
   * The pixel to ask `hitTest` for.
   *
   * @param _layer - The layer.
   * @param context - Where the event is.
   * @returns The pixel, or `undefined` when nothing is drawn yet.
   */
  protected hitPoint(_layer: T, context: HitTestContext): Point | undefined {
    return context.containerPoint;
  }

  /**
   * Asks the server of the layer what is at a place. An element that has it
   * uses it for `click` and `contextmenu` when it has no `hitTest`.
   *
   * @param latLng - The place.
   * @param signal - Tells when the answer is not needed any more.
   * @returns What is there, where an empty list and `undefined` are no hit. Or `undefined` at once when the layer shows nothing there, so that no layer waits for it.
   */
  protected askServer?(latLng: LatLng, signal: AbortSignal): Promise<unknown> | undefined;

  /**
   * Sets an option. A `hitTest` is used from then on.
   *
   * @param property - The option's property name.
   * @param value - The new value, or `undefined` to restore the default.
   * @internal
   */
  override setOption(property: string, value: unknown): void {
    super.setOption(property, value);
    this.#addHits();
  }

  /**
   * Creates the layer and adds it to the parent's map.
   *
   * @returns The new layer, or `undefined` when the element is not in a map or cannot create it.
   */
  protected override attach(): T | undefined {
    this.#layer = super.attach();
    this.#addHits();
    return this.#layer;
  }

  /**
   * Removes the layer from its map.
   *
   * @param layer - The layer to remove.
   */
  protected override detach(layer: T): void {
    this.#removeHits?.();
    this.#removeHits = undefined;
    this.#layer = undefined;
    super.detach(layer);
  }

  /** What is at a place, by the `hitTest` or else the server. */
  #hitAt(layer: T, context: HitTestContext): unknown {
    if (this.hitTest) {
      const point = this.hitPoint(layer, context);
      return point && this.hitTest(point, context);
    }
    if (context.type !== "click" && context.type !== "contextmenu") {
      return undefined;
    }
    return this.askServer?.(context.latlng, context.signal)?.then((hit) =>
      Array.isArray(hit) && hit.length === 0 ? undefined : hit,
    );
  }

  /** Says whether the layer has drawn something at a place, if the element can tell. */
  #drawnAt(layer: T): HitSource["isDrawnAt"] {
    const { drawnWithin } = this;
    if (drawnWithin === undefined) {
      return this.isThereAt && ((position) => this.isThereAt?.(layer, position));
    }
    return ({ originalEvent }) => {
      const element = this.drawnOn(layer);
      return element ? isDrawnNear(element, originalEvent, drawnWithin) : undefined;
    };
  }

  /** Takes part in the events of the map, once something says what is where. */
  #addHits(): void {
    const layer = this.#layer;
    const map = this.targetMap;
    if (!layer || !map || !(this.hitTest ?? this.askServer) || this.#removeHits) {
      return;
    }
    const isPassing = (): boolean => this.bubblingPointerEvents === true;
    const times = (): InteractionTimes => this;
    const drawnAt = (): HitSource["isDrawnAt"] => this.#drawnAt(layer);
    this.#removeHits = addHits(layer, map, {
      element: () => this.drawnOn(layer),
      hitTest: (context) => this.#hitAt(layer, context),
      get isDrawnAt() {
        return drawnAt();
      },
      get passesOn() {
        return isPassing();
      },
      get yieldAfter() {
        return times().yieldAfter;
      },
      get giveUpAfter() {
        return times().giveUpAfter;
      },
    });
  }
}
