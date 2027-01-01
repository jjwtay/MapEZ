import type { Map as LeafletMap } from "leaflet";
import { copyEvent } from "../copy-event.js";
import { hasView } from "../has-view.js";
import { layerOf, type Hit, type Layer } from "./layer.js";
import { Question } from "./question.js";
import { fromTop } from "./stacking.js";
import type {
  HitTestContext,
  InteractionOptions,
  InteractionPosition,
  InteractionRegistration,
  InteractionType,
  Interactions,
  InteractiveLayer,
} from "./types.js";

/** How far the pointer can move between press and release for a click, as in Leaflet. */
const CLICK_TOLERANCE = 3;
/** Within how many milliseconds two taps are a double tap, as in Leaflet. */
const DOUBLE_TAP_TIME = 200;

const HOVER_TYPES = ["pointerover", "pointermove", "pointerout"] as const;

/** What is in the map, but above all layers. */
const ABOVE_LAYERS = ".leaflet-control, .leaflet-popup";

/** A press of a button or a finger. */
interface Press {
  readonly pointerId: number;
  readonly pointerType: string;
  readonly x: number;
  readonly y: number;
  /** The hit of the layer that has taken it. */
  hit: Hit | undefined;
  hasMoved: boolean;
  isDown: boolean;
}

/** The layers of one map. It listens to the map's container only while there are any. */
export class Registry implements Interactions {
  readonly #map: LeafletMap;
  readonly #layers = new Set<Layer>();
  #options: InteractionOptions = {};
  /** The event that is being decided. */
  #question: Question | undefined;
  #isWaiting = false;
  /** Events that are for Leaflet only, so they are not looked at again. */
  readonly #forLeaflet = new WeakSet<Event>();
  /** The last press. */
  #press: Press | undefined;
  /** What the pointer is over. */
  #hovered: Hit | undefined;
  /** Whether Leaflet knows that the pointer is over the map, and not over a hit. */
  #isOverLeaflet = true;
  /** Whether the map has the cursor of a hand from us. */
  #hasHand = false;
  #lastTap: { readonly time: number; readonly isLeaflets: boolean } | undefined;
  #listening: AbortController | undefined;

  constructor(map: LeafletMap) {
    this.#map = map;
  }

  get waiting(): boolean {
    return this.#isWaiting;
  }

  setOptions(options: InteractionOptions): void {
    this.#options = { ...this.#options, ...options };
  }

  add<Value>(layer: InteractiveLayer<Value>): InteractionRegistration {
    const added = layerOf(layer, (error) => this.#report(error));
    this.#layers.add(added);
    this.#listen();
    return { remove: () => this.#remove(added) };
  }

  #remove(layer: Layer): void {
    if (!this.#layers.delete(layer)) {
      return;
    }
    if (this.#hovered?.layer === layer) {
      this.#hovered = undefined;
    }
    if (this.#press?.hit?.layer === layer) {
      this.#press.hit = undefined;
    }
    this.#question?.leave(layer);
    this.#setHand(false);
    if (this.#layers.size === 0) {
      this.#stop();
    }
  }

  // Listening ----------------------------------------------------------------

  #listen(): void {
    if (this.#listening) {
      return;
    }
    this.#listening = new AbortController();
    const { signal } = this.#listening;
    const container = this.#map.getContainer();
    // Leaflet listens on the container too, but after the capture phase. So it gets nothing that is
    // stopped here.
    const on = <Type extends keyof HTMLElementEventMap>(
      types: readonly Type[],
      listener: (event: HTMLElementEventMap[Type]) => void,
    ): void => {
      for (const type of types) {
        container.addEventListener(
          type,
          (event) => {
            if (!this.#forLeaflet.has(event) && hasView(this.#map)) {
              listener(event);
            }
          },
          { capture: true, signal },
        );
      }
    };
    on(["click"], (event) => this.#onClick(event));
    on(["contextmenu"], (event) => this.#onContextMenu(event));
    on(["dblclick"], (event) => this.#onDoubleClick(event));
    on(["pointerdown"], (event) => this.#onPress(event));
    on(["pointermove"], (event) => this.#onMove(event));
    on(["pointerup", "pointercancel", "lostpointercapture"], (event) => this.#onRelease(event));
    on(["pointerover"], (event) => this.#onHover(event));
    on(["pointerout"], (event) => this.#onLeave(event));
    this.#map.on("unload", this.#stop, this);
  }

  #stop(): void {
    this.#listening?.abort();
    this.#listening = undefined;
    this.#map.off("unload", this.#stop, this);
    this.#setHand(false);
    this.#forget();
    this.#press = undefined;
    this.#hovered = undefined;
    this.#lastTap = undefined;
    this.#isOverLeaflet = true;
  }

  // Asking -------------------------------------------------------------------

  #report(error: unknown): void {
    if (this.#options.onError) {
      this.#options.onError(error);
    } else {
      console.error(error);
    }
  }

  #positionOf(originalEvent: MouseEvent): InteractionPosition {
    const map = this.#map;
    const containerPoint = map.pointerEventToContainerPoint(originalEvent);
    const layerPoint = map.containerPointToLayerPoint(containerPoint);
    const latlng = map.layerPointToLatLng(layerPoint);
    return { map, latlng, containerPoint, layerPoint, originalEvent };
  }

  /**
   * The layers to ask for an event, from top to bottom, down to the marker or shape of Leaflet that
   * the event is on.
   */
  #layersAt(target: Element, types: readonly InteractionType[], own: Element | undefined): Layer[] {
    if (target.closest(ABOVE_LAYERS)) {
      return [];
    }
    const layers = [...this.#layers].filter((layer) => types.some((type) => layer.takes(type)));
    const container = this.#map.getContainer();
    const sorted = fromTop<Layer | undefined>(
      own ? [...layers, undefined] : layers,
      (layer) => (layer ? layer.element() : own),
      container,
    );
    const end = sorted.indexOf(undefined);
    return (end < 0 ? sorted : sorted.slice(0, end)).flatMap((layer) => (layer ? [layer] : []));
  }

  /** The marker or shape of Leaflet that an event is on. */
  #interactiveAt(target: Element): Element | undefined {
    const element = target.closest(".leaflet-interactive");
    // Leaflet gives the container this class too, over a shape on its own canvas.
    return element && element !== this.#map.getContainer() ? element : undefined;
  }

  /** As {@link #interactiveAt}, but only when somebody listens to the event there. */
  #listeningAt(target: Element, type: InteractionType): Element | undefined {
    const element = this.#interactiveAt(target);
    if (!element) {
      return undefined;
    }
    let isKnown = false;
    let isListening = false;
    this.#map.eachLayer((layer) => {
      if ("getElement" in layer && typeof layer.getElement === "function") {
        const own: unknown = layer.getElement();
        if (own === element) {
          isKnown = true;
          isListening = layer.listens(type, true);
        }
      }
    });
    return isListening || !isKnown ? element : undefined;
  }

  /** Finds a hit for an event that cannot wait. */
  #hitOf(layer: Layer, type: HitTestContext["type"], at: InteractionPosition): Hit | undefined {
    try {
      const answer = layer.ask(at.containerPoint, {
        ...at,
        type,
        signal: new AbortController().signal,
      });
      if (!(answer instanceof Promise)) {
        return answer;
      }
      // Nobody waits for it, so nobody else would notice that it fails.
      answer.catch(() => {});
      this.#report(
        new TypeError(
          `hitTest gave a promise for ${type}, which cannot wait. It counts as no hit.`,
        ),
      );
    } catch (error) {
      this.#report(error);
    }
    return undefined;
  }

  #firstHit(
    layers: readonly Layer[],
    type: HitTestContext["type"],
    at: InteractionPosition,
  ): Hit | undefined {
    for (const layer of layers) {
      const hit = this.#hitOf(layer, type, at);
      if (hit) {
        return hit;
      }
    }
    return undefined;
  }

  // Clicks -------------------------------------------------------------------

  /** Forgets the event that waits. */
  #forget(): void {
    this.#question?.cancel();
    this.#question = undefined;
    this.#setWaiting(false);
  }

  #setWaiting(isWaiting: boolean): void {
    if (this.#isWaiting !== isWaiting) {
      this.#isWaiting = isWaiting;
      this.#options.onWaiting?.(isWaiting);
    }
  }

  #onClick(event: MouseEvent): void {
    const target = targetOf(event);
    if (!target) {
      return;
    }
    const press = this.#press;
    if (event.detail > 0 && press?.hit && press.hasMoved) {
      // The end of a drag that a layer has taken, of which Leaflet knows nothing.
      event.stopPropagation();
      return;
    }
    // Markers turn keys into clicks, which have no position.
    const isOfKey = event.detail === 0 && this.#interactiveAt(target) !== undefined;
    if (isOfKey || (event.detail > 0 && this.#endsDrag(target))) {
      return;
    }
    const isTaken = this.#route("click", event, target);
    if (isTaken) {
      event.stopPropagation();
    }
    this.#countTap(event, target, !isTaken);
  }

  #onContextMenu(event: MouseEvent): void {
    const target = targetOf(event);
    if (target && this.#route("contextmenu", event, target)) {
      event.stopPropagation();
      event.preventDefault();
    }
  }

  /** Whether the click is the end of a drag of the map or of a marker. */
  #endsDrag(target: Element): boolean {
    if (this.#press?.hit) {
      // Leaflet does not know of this press, and still thinks of the one before it.
      return false;
    }
    const { dragging, boxZoom } = this.#map;
    return Boolean(
      dragging?.moved() ||
      boxZoom?.moved() ||
      (this.#press?.hasMoved && this.#interactiveAt(target)),
    );
  }

  /**
   * Finds the layer that gets an event.
   *
   * @returns Whether a layer has it, or may get it later. Otherwise it is for Leaflet.
   */
  #route(type: "click" | "contextmenu", event: MouseEvent, target: Element): boolean {
    this.#forget();
    const own = this.#listeningAt(target, type);
    const layers = this.#layersAt(target, [type], own);
    if (layers.length === 0) {
      return false;
    }
    const at = this.#positionOf(event);
    let isLate = false;
    let isForLeaflet = false;
    const { yieldAfter = 500, giveUpAfter = 1000 } = this.#options;
    const question = new Question(type, at, layers, own !== undefined, {
      yieldAfter,
      giveUpAfter,
      onError: (error) => this.#report(error),
      onEnd: () => this.#setWaiting(false),
      onDecided: (isTaken) => {
        if (!isTaken && isLate) {
          this.#handOver(at, target);
        }
        isForLeaflet = !isTaken;
      },
    });
    this.#question = question;
    question.start();
    isLate = true;
    if (question.isOpen) {
      this.#setWaiting(true);
    }
    return !isForLeaflet;
  }

  /** Gives Leaflet an event that no layer wanted, after it was held back. */
  #handOver({ latlng, containerPoint, originalEvent }: InteractionPosition, target: Element): void {
    // When the map has moved, the place of the event is now somewhere else on it.
    const isSamePlace = this.#map.latLngToContainerPoint(latlng).distanceTo(containerPoint) < 1;
    if (isSamePlace) {
      this.#tellLeaflet(originalEvent.type, originalEvent, target);
    }
  }

  #tellLeaflet(
    type: string,
    original: Event,
    target: Element,
    changes?: Parameters<typeof copyEvent>[2],
  ): void {
    const event = copyEvent(type, original, changes);
    this.#forLeaflet.add(event);
    target.dispatchEvent(event);
  }

  #onDoubleClick(event: MouseEvent): void {
    const target = targetOf(event);
    if (!target) {
      return;
    }
    this.#forget();
    const own = this.#listeningAt(target, "dblclick");
    if (this.#tellTopmost("dblclick", event, this.#layersAt(target, ["dblclick"], own))) {
      event.stopPropagation();
    }
  }

  /** Tells the topmost layer with a hit that does not let the event go on, and gives the hit. */
  #tellTopmost(
    type: "dblclick" | "pointerdown",
    event: MouseEvent,
    layers: readonly Layer[],
  ): Hit | undefined {
    if (layers.length === 0) {
      return undefined;
    }
    const at = this.#positionOf(event);
    for (const layer of layers) {
      const hit = this.#hitOf(layer, type, at);
      if (hit && !hit.tell(type, at)) {
        return hit;
      }
    }
    return undefined;
  }

  /**
   * Makes a double click of two taps in browsers that do not, such as Safari on iOS, where each click
   * is a first one. Leaflet does that too, but only for clicks that it gets.
   */
  #countTap(event: MouseEvent, target: Element, isLeaflets: boolean): void {
    const pointerType = this.#press?.pointerType;
    if (event.detail !== 1 || pointerType === undefined || pointerType === "mouse") {
      this.#lastTap = undefined;
      return;
    }
    const time = Date.now();
    const last = this.#lastTap;
    if (!last || time - last.time > DOUBLE_TAP_TIME) {
      this.#lastTap = { time, isLeaflets };
      return;
    }
    this.#lastTap = undefined;
    if (!last.isLeaflets || !isLeaflets) {
      target.dispatchEvent(copyEvent("dblclick", event));
    }
  }

  // Presses ------------------------------------------------------------------

  #onPress(event: PointerEvent): void {
    const target = targetOf(event);
    if (!target || (this.#press?.isDown && this.#press.hit)) {
      return;
    }
    const own = this.#interactiveAt(target);
    const layers = this.#layersAt(target, ["pointerdown"], own);
    const hit = this.#tellTopmost("pointerdown", event, layers);
    const { pointerId, pointerType, clientX: x, clientY: y } = event;
    this.#press = { pointerId, pointerType, x, y, hit, hasMoved: false, isDown: true };
    if (hit) {
      event.stopPropagation();
    }
  }

  #onMove(event: PointerEvent): void {
    const press = this.#press;
    if (press?.isDown && press.pointerId === event.pointerId) {
      const distance = Math.abs(event.clientX - press.x) + Math.abs(event.clientY - press.y);
      press.hasMoved ||= distance >= CLICK_TOLERANCE;
      if (press.hit) {
        press.hit.tell("pointermove", this.#positionOf(event));
        event.stopPropagation();
        return;
      }
    }
    this.#onHover(event);
  }

  #onRelease(event: PointerEvent): void {
    const press = this.#press;
    if (!press?.isDown || press.pointerId !== event.pointerId) {
      return;
    }
    // As in Leaflet: the capture can be lost while the button is still down, which is no release.
    if (event.type === "lostpointercapture" && event.buttons !== 0) {
      return;
    }
    press.isDown = false;
    if (press.hit) {
      press.hit.tell("pointerup", this.#positionOf(event));
      event.stopPropagation();
    }
  }

  // The cursor ---------------------------------------------------------------

  /** Shows a hand where a click is for a layer, as far as the layers can tell that at once. */
  #showHand(event: PointerEvent, target: Element): void {
    // While a button is down, the map can be dragged, which has a cursor of its own.
    if (event.buttons !== 0 || ![...this.#layers].some(({ canTell }) => canTell)) {
      this.#setHand(false);
      return;
    }
    const at = this.#positionOf(event);
    // Markers and shapes have a cursor of their own, whatever is below them.
    const layers = this.#layersAt(target, ["click"], undefined);
    this.#setHand(layers.some((layer) => layer.isDrawnAt(at) === true));
  }

  /** Changes the cursor of the map, unless the app has set one. */
  #setHand(isHand: boolean): void {
    const { style } = this.#map.getContainer();
    if (isHand && style.cursor === "") {
      style.cursor = "pointer";
      this.#hasHand = true;
    } else if (!isHand && this.#hasHand) {
      this.#hasHand = false;
      if (style.cursor === "pointer") {
        style.cursor = "";
      }
    }
  }

  // Hover --------------------------------------------------------------------

  /** Finds what the pointer is over, when it moves or comes to another element. */
  #onHover(event: PointerEvent): void {
    const target = targetOf(event);
    if (!target) {
      return;
    }
    this.#showHand(event, target);
    if (event.buttons !== 0) {
      return;
    }
    const layers = this.#layersAt(target, HOVER_TYPES, this.#interactiveAt(target));
    if (layers.length === 0 && this.#isOverLeaflet) {
      return;
    }
    const at = this.#positionOf(event);
    const before = this.#hovered;
    const hit = this.#firstHit(layers, "pointermove", at);
    const isSame =
      hit !== undefined && hit.layer === before?.layer && Object.is(hit.value, before.value);
    this.#hovered = hit;
    if (!isSame) {
      before?.tell("pointerout", at);
    }
    if (!hit) {
      this.#giveBack(event, target);
      return;
    }
    this.#takeFromLeaflet(event, target);
    if (!isSame) {
      hit.tell("pointerover", at);
    }
    if (event.type === "pointermove") {
      hit.tell("pointermove", at);
    }
    event.stopPropagation();
  }

  /** Tells Leaflet that the pointer is gone, since it is over a hit now. */
  #takeFromLeaflet(event: PointerEvent, target: Element): void {
    if (!this.#isOverLeaflet) {
      return;
    }
    this.#isOverLeaflet = false;
    const container = this.#map.getContainer();
    if (event.type === "pointermove") {
      this.#tellLeaflet("pointerout", event, target, { relatedTarget: null });
    } else if (isIn(container, event.relatedTarget)) {
      // Leaflet does not know yet that the pointer is on the target.
      this.#tellLeaflet("pointerout", event, container, { relatedTarget: null });
    }
  }

  /** Tells Leaflet that the pointer is there again, since it is over no hit any more. */
  #giveBack(event: PointerEvent, target: Element): void {
    if (this.#isOverLeaflet) {
      return;
    }
    this.#isOverLeaflet = true;
    this.#tellLeaflet("pointerover", event, target, { relatedTarget: null });
    if (event.type === "pointerover") {
      event.stopPropagation();
    }
  }

  #onLeave(event: PointerEvent): void {
    // Comes back at once when the pointer is still in the map.
    this.#setHand(false);
    if (this.#isOverLeaflet) {
      return;
    }
    event.stopPropagation();
    if (!isIn(this.#map.getContainer(), event.relatedTarget)) {
      this.#isOverLeaflet = true;
      const hit = this.#hovered;
      this.#hovered = undefined;
      hit?.tell("pointerout", this.#positionOf(event));
    }
  }
}

const isIn = (container: Element, target: EventTarget | null): boolean =>
  target instanceof Node && container.contains(target);

/** The element that an event is on. */
function targetOf({ target }: Event): Element | undefined {
  return target instanceof Element ? target : undefined;
}
