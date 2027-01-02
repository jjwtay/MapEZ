import {
  defineOptions,
  keepObject,
  parseBoolean,
  parseNumber,
  syncChildren,
} from "@mapez/element-core";
import {
  askOnClick,
  dispatchOn,
  handlersFor,
  type InteractionRegistration,
  type InteractionTimes,
  type NoHit,
} from "@mapez/interactions";
import type { LatLngAlt } from "@mapez/mapi";
import type { Cartesian2, CesiumWidget } from "cesium";
import { interactionsOf } from "../internal/interactions/interactions-of.js";
import type {
  HitTestContext,
  InteractionEvent,
  InteractionPosition,
  LayerPlace,
} from "../internal/interactions/types.js";
import type { LayerHitEventMap } from "../internal/pointer-events.js";
import { isLayerParent, WIDGET } from "../internal/protocol.js";
import { CesiumElement } from "./cesium-element.js";

/**
 * The base class of elements for a layer. The element adds its layer to the
 * {@link MapElement} that it is directly in. Moving the element to another map
 * moves the layer, and removing it removes the layer.
 *
 * With a `hitTest`, the layer gets the events `click`, `dblclick`,
 * `contextmenu`, `pointerdown`, `pointerup`, `pointerover`, `pointermove` and
 * `pointerout`, in the order of the layers. A hit is kept from the layers below
 * and from the map, unless `bubbling-pointer-events` is set. An event is a
 * {@link LayerHitEvent}, with the `hit`. The layer takes part in the same
 * registry as those that are added with `interactionsOf` of
 * `@mapez/cesium-wc/interactions`.
 *
 * @typeParam T - The object of CesiumJS that the element manages.
 * @typeParam Hit - What `hitTest` gives.
 */
export abstract class LayerElement<T extends object = object, Hit = unknown> extends CesiumElement<
  T,
  LayerHitEventMap<Hit>
> {
  /**
   * Attribute `bubbling-pointer-events`: whether the layers below and the map
   * get the events of this layer too.
   *
   * @defaultValue `false`
   */
  declare bubblingPointerEvents: boolean | undefined;
  /**
   * Attribute `yield-after`: after how many milliseconds without an answer of
   * `hitTest` a layer below can get a click.
   *
   * @defaultValue That of the map's registry, `500`
   */
  declare yieldAfter: InteractionTimes["yieldAfter"];
  /**
   * Attribute `give-up-after`: after how many milliseconds without an answer
   * of `hitTest` the layer has no hit.
   *
   * @defaultValue That of the map's registry, `1000`
   */
  declare giveUpAfter: InteractionTimes["giveUpAfter"];

  static {
    defineOptions<LayerElement, object>(this, {
      bubblingPointerEvents: { parse: parseBoolean, option: false, update: keepObject },
      yieldAfter: { parse: parseNumber, option: false, update: keepObject },
      giveUpAfter: { parse: parseNumber, option: false, update: keepObject },
      hitTest: { option: false, update: keepObject },
    });
  }

  #widget: CesiumWidget | undefined;

  /** The globe that the layer is on, while there is one. */
  protected get widget(): CesiumWidget | undefined {
    return this.#widget;
  }

  #registration: InteractionRegistration | undefined;

  /**
   * Says what the layer has at a place. It is asked only for events that the
   * element has a listener for, and when no layer above has a hit. A property,
   * or a method of a class that extends this one.
   *
   * For `click` and `contextmenu` it can give a promise, such as to ask a
   * server.
   *
   * @param point - The pixel on the canvas of CesiumJS.
   * @param context - The place on the globe, the event, and the signal that tells when the answer is not needed any more.
   * @returns The hit, or `undefined`, `null` or `false` for none.
   */
  hitTest?(point: Cartesian2, context: HitTestContext): Hit | NoHit | PromiseLike<Hit | NoHit>;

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
   * Asks the server of the layer what is at a place. An element that has it
   * uses it for `click` and `contextmenu` when it has no `hitTest`.
   *
   * @param latlng - The place.
   * @param signal - Tells when the answer is not needed any more.
   * @returns What is there, where an empty list and `undefined` are no hit. Or `undefined` at once when the layer shows nothing there, so that no layer waits for it.
   */
  protected askServer?(latlng: LatLngAlt, signal: AbortSignal): Promise<unknown> | undefined;

  /**
   * Creates the layer, without adding it to the globe. What can only be made in
   * the scene is there already, and its `addLayer` has nothing to do.
   *
   * @returns The layer, or `undefined` when the element lacks what the layer
   * needs, such as a URL.
   */
  protected abstract createLayer(): T | undefined;

  /**
   * Adds the layer to a globe.
   *
   * @param layer - The layer.
   * @param widget - The globe.
   */
  protected abstract addLayer(layer: T, widget: CesiumWidget): void;

  /**
   * Removes the layer from its globe. It is not called for a globe that is
   * destroyed, which destroys all that is in it.
   *
   * @param layer - The layer.
   * @param widget - The globe.
   */
  protected abstract removeLayer(layer: T, widget: CesiumWidget): void;

  /**
   * What decides which layers are above this one.
   *
   * @param layer - The layer.
   * @returns Its element on the page, its imagery layer, or that it is in the scene.
   */
  protected abstract placeOf(layer: T): LayerPlace;

  /**
   * Whether a globe can have the layer.
   *
   * @param _widget - The globe.
   * @returns `true`, unless a class says otherwise.
   */
  protected fitsOn(_widget: CesiumWidget): boolean {
    return true;
  }

  /**
   * Sets an option and applies it to the layer. A `hitTest` is used from then on.
   *
   * @param property - The option's property name.
   * @param value - The new value, or `undefined` to restore the default.
   * @internal
   */
  override setOption(property: string, value: unknown): void {
    super.setOption(property, value);
    this.#takePart();
    this.requestRender();
  }

  /**
   * Creates the layer and adds it to the globe.
   *
   * @returns The new layer, or `undefined` when there is no globe or no layer.
   */
  protected override attach(): T | undefined {
    const widget = this.#parentWidget();
    this.#widget = widget;
    const layer = widget && this.fitsOn(widget) ? this.createLayer() : undefined;
    if (!widget || !layer) {
      this.#widget = undefined;
      return undefined;
    }
    this.addLayer(layer, widget);
    this.requestRender();
    this.#takePart(layer);
    return layer;
  }

  /**
   * Removes the layer from the globe.
   *
   * @param layer - The layer to remove.
   */
  protected override detach(layer: T): void {
    this.#registration?.remove();
    this.#registration = undefined;
    const widget = this.#widget;
    if (widget && !widget.isDestroyed()) {
      this.removeLayer(layer, widget);
      this.requestRender();
    }
    this.#widget = undefined;
  }

  /**
   * Checks that the layer is still on the parent's globe.
   *
   * @returns Whether to keep the layer.
   */
  protected override isCurrent(): boolean {
    return this.#parentWidget() === this.#widget;
  }

  /** Brings a popup in the element up to date with the layer. */
  protected override afterSync(): void {
    syncChildren(this);
  }

  #parentWidget(): CesiumWidget | undefined {
    const parent = this.parentElement;
    return isLayerParent(parent) ? parent[WIDGET]() : undefined;
  }

  /**
   * Has the globe drawn again. An app can have CesiumJS draw only when something
   * has changed, and it does not see everything, such as an image that was not
   * loaded by CesiumJS.
   */
  protected requestRender(): void {
    if (this.#widget && !this.#widget.isDestroyed()) {
      this.#widget.scene.requestRender();
    }
  }

  /** Takes part in the events of the globe, once something says what is where. */
  #takePart(layer: T | undefined = this.cesium): void {
    const widget = this.#widget;
    if (!layer || !widget || this.#registration || !(this.hitTest ?? this.askServer)) {
      return;
    }
    const isPassing = (): boolean => this.bubblingPointerEvents === true;
    const times = (): InteractionTimes => this;
    this.#registration = interactionsOf(widget).add({
      ...this.placeOf(layer),
      hitTest: (point, context) => this.#hitAt(point, context),
      isDrawnAt: (_point, position) => this.isThereAt?.(layer, position),
      on: handlersFor<unknown, InteractionPosition>(
        (type) => this.hasListener(type),
        (event) => this.#tell(event),
      ),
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

  /** What is at a place, by the `hitTest` or else the server. */
  #hitAt(point: Cartesian2, context: HitTestContext): unknown {
    const { latlng, signal, type } = context;
    return this.hitTest
      ? this.hitTest(point, context)
      : latlng && askOnClick(type, () => this.askServer?.(latlng, signal));
  }

  #tell(event: InteractionEvent): void {
    const { type, originalEvent, latlng, cartesian, containerPoint, hit, passOn } = event;
    dispatchOn(this, type, originalEvent, {
      latlng,
      cartesian,
      containerPoint,
      originalEvent,
      hit,
      passOn,
    });
  }
}
