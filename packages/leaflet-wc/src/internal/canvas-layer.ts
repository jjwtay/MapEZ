import {
  Bounds,
  DomUtil,
  type LatLng,
  LatLngBounds,
  type LatLngExpression,
  Layer,
  type LayerEventMap,
  type LayerOptions,
  type LeafletMap,
  type LeafletPointerEvent,
  type MapListeners,
  type Point,
  Util,
  type ZoomAnimEvent,
} from "leaflet";
import { interactionsOf } from "./interactions/interactions-of.js";
import type {
  HitTestContext,
  InteractionEvent,
  InteractionHandlers,
  InteractionRegistration,
  InteractionTimes,
  InteractionType,
} from "./interactions/types.js";

/**
 * What a canvas layer shows while it draws.
 *
 * All pixels are those of the map's container at that time, from its top left corner. The canvas goes
 * on beyond the edges of the map by its `padding`, so there are negative ones too.
 */
export interface CanvasLayerView {
  /** The map. */
  readonly map: LeafletMap;
  /** The zoom of the map. */
  readonly zoom: number;
  /** What the canvas covers, in pixels. */
  readonly area: Bounds;
  /** What the canvas covers, in degrees. Leave out what is not in it. */
  readonly bounds: LatLngBounds;
  /**
   * The corner of the map's container in the pixels of the world at this zoom. For a lot of data,
   * keep the results of `map.project(latlng, zoom)`, and subtract this from them for each drawing.
   */
  readonly origin: Point;
  /** How many pixels of the screen there are for one of the page. The context is scaled by it already. */
  readonly pixelRatio: number;
  /**
   * Gives the pixel of a place. It stays that of this drawing when the map moves, as the `point` that
   * `hitTest` gets.
   *
   * @param latlng - The place.
   * @returns The pixel, which is not rounded.
   */
  toPoint(latlng: LatLngExpression): Point;
}

/** The options of a canvas layer, which are those of Leaflet's `BlanketOverlay`. */
export interface CanvasLayerOptions extends LayerOptions {
  /** How far the canvas goes on beyond each edge of the map, as a part of the map's size. */
  padding?: number;
  /** Whether to draw in each frame while the map moves, rather than after that. */
  continuous?: boolean;
}

/** Who draws on a {@link CanvasLayer}, and says what is where. Both are looked up for each call. */
export interface CanvasLayerHost {
  draw?(context: CanvasRenderingContext2D, view: CanvasLayerView): void;
  hitTest?(point: Point, context: HitTestContext): unknown;
}

/** The events of Leaflet that the layer fires, with what was hit. */
type HitEvents = Record<
  InteractionType,
  LeafletPointerEvent & Pick<InteractionEvent, "hit" | "passOn">
>;

const TYPES: readonly InteractionType[] = [
  "click",
  "dblclick",
  "contextmenu",
  "pointerdown",
  "pointerup",
  "pointerover",
  "pointermove",
  "pointerout",
];

/**
 * A canvas that covers all of the map, and takes part in its events when its host has a `hitTest`.
 *
 * It is not a `BlanketOverlay` of Leaflet, which puts its element to the new place at the end of a
 * move at once. Here that waits for the drawing, so that the old one never shows at the new place.
 */
export class CanvasLayer extends Layer<CanvasLayerOptions, LayerEventMap & HitEvents> {
  /** A hit is kept from the map, as with markers. */
  static override defaultOptions = {
    padding: 0.1,
    continuous: false,
    bubblingPointerEvents: false,
  };

  readonly #host: CanvasLayerHost;
  readonly #times: InteractionTimes;
  readonly #canvas = document.createElement("canvas");
  #map: LeafletMap | undefined;
  /** Whether the next frame draws. */
  #isAsked = false;
  /** Whether the browser animates the canvas to a new zoom. */
  #isZooming = false;
  /** What is on the canvas. */
  #drawn: CanvasLayerView | undefined;
  #registration: InteractionRegistration | undefined;
  /** Where the last event was. */
  #eventAt: LatLng | undefined;

  constructor(host: CanvasLayerHost, options: CanvasLayerOptions, times: InteractionTimes) {
    super();
    Util.setOptions(this, options);
    this.#host = host;
    this.#times = times;
    // The stylesheet of Leaflet animates this class along with the zoom.
    this.#canvas.classList.add("leaflet-zoom-animated");
  }

  override onAdd(map: LeafletMap): void {
    this.#map = map;
    this.getPane()?.append(this.#canvas);
    this.redraw();
    this.join();
  }

  override onRemove(): void {
    this.#registration?.remove();
    this.#registration = undefined;
    this.#canvas.remove();
    this.#map = undefined;
    this.#isZooming = false;
  }

  override getEvents(): MapListeners {
    const redraw = (): void => this.redraw();
    return {
      zoomanim: (event) => this.#animateTo(event),
      zoomend: () => {
        this.#isZooming = false;
      },
      // A new zoom or view has a new origin, from which all in the map is placed.
      zoom: () => this.#place(),
      viewreset: () => {
        this.#place();
        this.redraw();
      },
      moveend: redraw,
      resize: redraw,
      ...(this.options.continuous && { move: redraw }),
    };
  }

  // Drawing ------------------------------------------------------------------

  /** Draws in the next frame, once for all that asks for it until then. */
  redraw(): void {
    if (this.#map && !this.#isAsked) {
      this.#isAsked = true;
      requestAnimationFrame(() => {
        this.#isAsked = false;
        // The map is at the new zoom already, but the canvas is still on its way there.
        if (!this.#isZooming) {
          this.#draw();
        }
      });
    }
  }

  #draw(): void {
    const context = this.#canvas.getContext("2d");
    if (!this.#map || !context) {
      return;
    }
    const view = this.#viewOf(this.#map);
    const { min } = view.area;
    const scale = view.pixelRatio;
    const size = view.area.getSize().multiplyBy(scale).round();
    // A new size takes the canvas a new memory, also when it is the old one.
    if (this.#canvas.width !== size.x || this.#canvas.height !== size.y) {
      this.#canvas.width = size.x;
      this.#canvas.height = size.y;
    }
    this.#canvas.style.width = `${size.x / scale}px`;
    this.#canvas.style.height = `${size.y / scale}px`;
    this.#drawn = view;
    this.#place();

    context.save();
    try {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, size.x, size.y);
      context.setTransform(scale, 0, 0, scale, -min.x * scale, -min.y * scale);
      this.#host.draw?.(context, view);
    } finally {
      context.restore();
    }
  }

  /** What to draw now. The canvas covers whole pixels of the screen, so that it is not blurred. */
  #viewOf(map: LeafletMap): CanvasLayerView {
    const zoom = map.getZoom();
    const pixelRatio = devicePixelRatio;
    const size = map.getSize();
    const padding = size.multiplyBy(this.options.padding ?? 0);
    const min = padding.multiplyBy(-pixelRatio).floor().divideBy(pixelRatio);
    const max = size.add(padding).multiplyBy(pixelRatio).ceil().divideBy(pixelRatio);
    const origin = map.containerPointToLayerPoint([0, 0]).add(map.getPixelOrigin());
    return {
      map,
      zoom,
      area: new Bounds(min, max),
      bounds: new LatLngBounds(
        map.containerPointToLatLng([min.x, max.y]),
        map.containerPointToLatLng([max.x, min.y]),
      ),
      origin,
      pixelRatio,
      toPoint: (latlng) => map.project(latlng, zoom).subtract(origin),
    };
  }

  /** Puts the drawing where it belongs on the map, by the world pixel in the corner of the layers. */
  #place(zoom = this.#map?.getZoom(), origin = this.#map?.getPixelOrigin()): void {
    const drawn = this.#drawn;
    if (drawn && origin) {
      const scale = drawn.map.getZoomScale(zoom ?? drawn.zoom, drawn.zoom);
      const corner = drawn.origin.add(drawn.area.min).multiplyBy(scale).subtract(origin);
      DomUtil.setTransform(this.#canvas, corner, scale);
    }
  }

  /** Scales the drawing to where it is at the end of a zoom animation. */
  #animateTo({ center, zoom }: ZoomAnimEvent): void {
    const map = this.#map;
    if (map) {
      this.#isZooming = true;
      const middle = map.containerPointToLayerPoint(map.getSize().divideBy(2));
      this.#place(zoom, map.project(center, zoom).subtract(middle).round());
    }
  }

  // Events -------------------------------------------------------------------

  /** Takes part in the events of the map, if the host can say what is where. */
  join(): void {
    if (this.#map && this.#host.hitTest && !this.#registration) {
      this.#registration = interactionsOf(this.#map).add({
        element: () => this.#canvas,
        hitTest: (_point, context) => this.#hitAt(context),
        on: this.#handlers(),
        ...this.#times,
      });
    }
  }

  /** Asks the host, by the pixel of the drawing, which the map can have moved since. */
  #hitAt(context: HitTestContext): unknown {
    const drawn = this.#drawn;
    if (!drawn) {
      return undefined;
    }
    const { map, layerPoint } = context;
    const point = layerPoint
      .add(map.getPixelOrigin())
      .multiplyBy(map.getZoomScale(drawn.zoom))
      .subtract(drawn.origin);
    return this.#host.hitTest?.(point, context);
  }

  /** The handlers of the events that somebody listens to, which can change at any time. */
  #handlers(): InteractionHandlers {
    const tell = (event: InteractionEvent): void => {
      this.#eventAt = event.latlng;
      this.fire(event.type, event, true);
      if (this.options.bubblingPointerEvents) {
        event.passOn();
      }
    };
    const handlers: InteractionHandlers = {};
    for (const type of TYPES) {
      Object.defineProperty(handlers, type, {
        get: () => (this.listens(type, true) ? tell : undefined),
      });
    }
    return handlers;
  }

  /** Where a popup or tooltip of the layer opens by itself: at the last event. */
  getCenter(): LatLng | undefined {
    return this.#eventAt ?? this.#map?.getCenter();
  }

  /** A click on something else moves the popup there, in place of closing it. */
  override _togglesPopupOnClick(): boolean {
    return false;
  }
}
