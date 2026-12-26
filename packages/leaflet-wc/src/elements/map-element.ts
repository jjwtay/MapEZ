import {
  AttributionControl,
  EPSG3857,
  Map as LeafletMap,
  ZoomControl,
  type Handler,
  type MapOptions,
} from "leaflet";
import { centerOn } from "../internal/center-on.js";
import { defineOptions } from "../internal/options.js";
import {
  parseBoolean,
  parseBooleanOrCenter,
  parseBooleanOrString,
  parseCrs,
  parseLatLng,
  parseLatLngBounds,
  parseNumber,
} from "../internal/parsers.js";
import { LAYER_TARGET, syncChildren, type LayerTarget } from "../internal/protocol.js";
import { LeafletElement } from "./leaflet-element.js";

const toggle = (handler: Handler, enabled: boolean): void => {
  if (enabled) {
    handler.enable();
  } else {
    handler.disable();
  }
};

/** Views set from attributes or properties apply at once, without animating. */
const NO_ANIMATION = { animate: false } as const;

/** Whether the map has a view yet: Leaflet throws for most calls until it does. */
function hasView(map: LeafletMap): boolean {
  try {
    map.getCenter();
    return true;
  } catch {
    return false;
  }
}

/**
 * `<leaflet-map>`: a Leaflet `Map`. Its children are {@link PaneElement}s and
 * layer elements, such as {@link TileLayerElement}.
 *
 * The element renders the map in a container that fills it, so give the
 * element a size and load Leaflet's stylesheet (`leaflet/dist/leaflet.css`).
 *
 * Every `MapOptions` entry is an attribute and a property, except `layers`
 * (use child elements). `translate` and `ariaKeyShortcuts` clash with
 * `HTMLElement` properties, so they are `leafletTranslate` (property only)
 * and `leafletAriaKeyShortcuts`. These update the existing map:
 * - `center` and `zoom` (`setView`, `setZoom`, without animation), which
 *   also read the map's current view;
 * - `min-zoom`, `max-zoom` and `max-bounds`;
 * - the interaction handlers: `box-zoom`, `double-click-zoom`, `dragging`,
 *   `keyboard`, `scroll-wheel-zoom`, `tap-hold` and `pinch-zoom`;
 * - `zoom-control` and `attribution-control`;
 * - options Leaflet reads on use, such as `zoom-snap`, `zoom-delta` and
 *   `inertia`.
 *
 * Changing any other option, such as `crs`, replaces the map, keeping its
 * current view, panes and layers. Removing the element and adding it back
 * also keeps its view.
 *
 * A new `crs` may not have the current center on its map, such as Europe on a
 * map of the Arctic. The map then moves to the middle of the bounds of the CRS.
 *
 * @example
 * ```html
 * <leaflet-map center="51.505, -0.09" zoom="13" style="height: 400px">
 *   <leaflet-pane name="base">
 *     <leaflet-tile-layer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"></leaflet-tile-layer>
 *   </leaflet-pane>
 * </leaflet-map>
 * ```
 */
export class MapElement extends LeafletElement<LeafletMap> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-map";

  /** Attribute `crs`: `EPSG3857`, `EPSG4326`, `EPSG3395` or `Simple`. */
  declare crs: MapOptions["crs"];
  /** Attribute `center`: `"lat, lng"`. Reads the map's current centre. */
  declare center: MapOptions["center"];
  /** Attribute `zoom`. Reads the map's current zoom. */
  declare zoom: MapOptions["zoom"];
  /** Attribute `min-zoom`. */
  declare minZoom: MapOptions["minZoom"];
  /** Attribute `max-zoom`. */
  declare maxZoom: MapOptions["maxZoom"];
  /** Attribute `max-bounds`: `"south, west, north, east"`. */
  declare maxBounds: MapOptions["maxBounds"];
  /** Property only: the default renderer for vector layers. */
  declare renderer: MapOptions["renderer"];
  /** Attribute `zoom-animation`. */
  declare zoomAnimation: MapOptions["zoomAnimation"];
  /** Attribute `zoom-animation-threshold`. */
  declare zoomAnimationThreshold: MapOptions["zoomAnimationThreshold"];
  /** Attribute `fade-animation`. */
  declare fadeAnimation: MapOptions["fadeAnimation"];
  /** Attribute `marker-zoom-animation`. */
  declare markerZoomAnimation: MapOptions["markerZoomAnimation"];
  /** Attribute `transform-3d-limit`. */
  declare transform3DLimit: MapOptions["transform3DLimit"];
  /** Attribute `zoom-snap`. */
  declare zoomSnap: MapOptions["zoomSnap"];
  /** Attribute `zoom-delta`. */
  declare zoomDelta: MapOptions["zoomDelta"];
  /** Attribute `track-resize`. */
  declare trackResize: MapOptions["trackResize"];
  /** Attribute `close-popup-on-click`. */
  declare closePopupOnClick: MapOptions["closePopupOnClick"];
  /** Attribute `box-zoom`. */
  declare boxZoom: MapOptions["boxZoom"];
  /** Attribute `double-click-zoom`: a boolean or `center`. */
  declare doubleClickZoom: MapOptions["doubleClickZoom"];
  /** Attribute `dragging`. */
  declare dragging: MapOptions["dragging"];
  /** Attribute `inertia`. */
  declare inertia: MapOptions["inertia"];
  /** Attribute `inertia-deceleration`. */
  declare inertiaDeceleration: MapOptions["inertiaDeceleration"];
  /** Attribute `inertia-max-speed`. */
  declare inertiaMaxSpeed: MapOptions["inertiaMaxSpeed"];
  /** Attribute `ease-linearity`. */
  declare easeLinearity: MapOptions["easeLinearity"];
  /** Attribute `world-copy-jump`. */
  declare worldCopyJump: MapOptions["worldCopyJump"];
  /** Attribute `max-bounds-viscosity`. */
  declare maxBoundsViscosity: MapOptions["maxBoundsViscosity"];
  /** Attribute `keyboard`. */
  declare keyboard: MapOptions["keyboard"];
  /** Attribute `keyboard-pan-delta`. */
  declare keyboardPanDelta: MapOptions["keyboardPanDelta"];
  /**
   * Attribute `leaflet-aria-key-shortcuts`: Leaflet's `ariaKeyShortcuts`
   * option, a boolean or the shortcut text. Renamed because
   * `ariaKeyShortcuts` is an `Element` property.
   */
  declare leafletAriaKeyShortcuts: MapOptions["ariaKeyShortcuts"];
  /** Attribute `scroll-wheel-zoom`: a boolean or `center`. */
  declare scrollWheelZoom: MapOptions["scrollWheelZoom"];
  /** Attribute `wheel-debounce-time`. */
  declare wheelDebounceTime: MapOptions["wheelDebounceTime"];
  /** Attribute `wheel-px-per-zoom-level`. */
  declare wheelPxPerZoomLevel: MapOptions["wheelPxPerZoomLevel"];
  /** Attribute `tap-hold`. */
  declare tapHold: MapOptions["tapHold"];
  /** Attribute `tap-tolerance`. */
  declare tapTolerance: MapOptions["tapTolerance"];
  /** Attribute `pinch-zoom`: a boolean or `center`. */
  declare pinchZoom: MapOptions["pinchZoom"];
  /** Attribute `bounce-at-zoom-limits`. */
  declare bounceAtZoomLimits: MapOptions["bounceAtZoomLimits"];
  /** Attribute `zoom-control`. */
  declare zoomControl: MapOptions["zoomControl"];
  /** Attribute `attribution-control`. */
  declare attributionControl: MapOptions["attributionControl"];
  /** Property only: Leaflet's `translate` option, for translating its UI text. */
  declare leafletTranslate: MapOptions["translate"];

  static {
    defineOptions<MapElement, LeafletMap>(this, {
      crs: { parse: parseCrs },
      center: {
        parse: parseLatLng,
        update(map, center) {
          map.options.center = center;
          if (hasView(map)) {
            map.setView(center, map.getZoom(), NO_ANIMATION);
          } else if (map.options.zoom !== undefined) {
            map.setView(center, map.options.zoom, NO_ANIMATION);
          }
        },
        read: (map) => (hasView(map) ? map.getCenter() : undefined),
      },
      zoom: {
        parse: parseNumber,
        update(map, zoom) {
          map.options.zoom = zoom;
          if (hasView(map)) {
            map.setZoom(zoom, NO_ANIMATION);
          } else if (map.options.center !== undefined) {
            map.setView(map.options.center, zoom, NO_ANIMATION);
          }
        },
        read: (map) => (hasView(map) ? map.getZoom() : undefined),
      },
      minZoom: { parse: parseNumber, update: (map, zoom) => map.setMinZoom(zoom) },
      maxZoom: { parse: parseNumber, update: (map, zoom) => map.setMaxZoom(zoom) },
      maxBounds: {
        parse: parseLatLngBounds,
        update: (map, bounds) => map.setMaxBounds(bounds ?? undefined),
      },
      renderer: {},
      zoomAnimation: { parse: parseBoolean },
      zoomAnimationThreshold: {
        parse: parseNumber,
        update: (map, value) => {
          map.options.zoomAnimationThreshold = value;
        },
      },
      fadeAnimation: { parse: parseBoolean },
      markerZoomAnimation: { parse: parseBoolean },
      transform3DLimit: { parse: parseNumber, attribute: "transform-3d-limit" },
      zoomSnap: {
        parse: parseNumber,
        update: (map, value) => {
          map.options.zoomSnap = value;
        },
      },
      zoomDelta: {
        parse: parseNumber,
        update: (map, value) => {
          map.options.zoomDelta = value;
        },
      },
      trackResize: { parse: parseBoolean },
      closePopupOnClick: {
        parse: parseBoolean,
        update: (map, value) => {
          map.options.closePopupOnClick = value;
        },
      },
      boxZoom: {
        parse: parseBoolean,
        update: (map, value) => {
          map.options.boxZoom = value;
          toggle(map.boxZoom, value);
        },
      },
      doubleClickZoom: {
        parse: parseBooleanOrCenter,
        update: (map, value) => {
          map.options.doubleClickZoom = value;
          toggle(map.doubleClickZoom, value !== false);
        },
      },
      dragging: {
        parse: parseBoolean,
        update: (map, value) => {
          map.options.dragging = value;
          toggle(map.dragging, value);
        },
      },
      inertia: {
        parse: parseBoolean,
        update: (map, value) => {
          map.options.inertia = value;
        },
      },
      inertiaDeceleration: {
        parse: parseNumber,
        update: (map, value) => {
          map.options.inertiaDeceleration = value;
        },
      },
      inertiaMaxSpeed: {
        parse: parseNumber,
        update: (map, value) => {
          map.options.inertiaMaxSpeed = value;
        },
      },
      easeLinearity: {
        parse: parseNumber,
        update: (map, value) => {
          map.options.easeLinearity = value;
        },
      },
      worldCopyJump: { parse: parseBoolean },
      maxBoundsViscosity: {
        parse: parseNumber,
        update: (map, value) => {
          map.options.maxBoundsViscosity = value;
        },
      },
      keyboard: {
        parse: parseBoolean,
        update: (map, value) => {
          map.options.keyboard = value;
          toggle(map.keyboard, value);
        },
      },
      keyboardPanDelta: {
        parse: parseNumber,
        update: (map, value) => {
          map.options.keyboardPanDelta = value;
        },
      },
      leafletAriaKeyShortcuts: { parse: parseBooleanOrString, option: "ariaKeyShortcuts" },
      scrollWheelZoom: {
        parse: parseBooleanOrCenter,
        update: (map, value) => {
          map.options.scrollWheelZoom = value;
          toggle(map.scrollWheelZoom, value !== false);
        },
      },
      wheelDebounceTime: {
        parse: parseNumber,
        update: (map, value) => {
          map.options.wheelDebounceTime = value;
        },
      },
      wheelPxPerZoomLevel: {
        parse: parseNumber,
        update: (map, value) => {
          map.options.wheelPxPerZoomLevel = value;
        },
      },
      tapHold: {
        parse: parseBoolean,
        update: (map, value) => {
          map.options.tapHold = value;
          toggle(map.tapHold, value);
        },
      },
      tapTolerance: {
        parse: parseNumber,
        update: (map, value) => {
          map.options.tapTolerance = value;
        },
      },
      pinchZoom: {
        parse: parseBooleanOrCenter,
        update: (map, value) => {
          map.options.pinchZoom = value;
          toggle(map.pinchZoom, value !== false);
        },
      },
      bounceAtZoomLimits: {
        parse: parseBoolean,
        update: (map, value) => {
          map.options.bounceAtZoomLimits = value;
        },
      },
      zoomControl: {
        parse: parseBoolean,
        update: (map, value) => {
          map.options.zoomControl = value;
          if (value && !map.zoomControl) {
            map.zoomControl = new ZoomControl();
            map.addControl(map.zoomControl);
          } else if (!value && map.zoomControl) {
            map.zoomControl.remove();
            map.zoomControl = undefined;
          }
        },
      },
      attributionControl: {
        parse: parseBoolean,
        update: (map, value) => {
          map.options.attributionControl = value;
          if (value && !map.attributionControl) {
            map.attributionControl = new AttributionControl();
            map.addControl(map.attributionControl);
          } else if (!value && map.attributionControl) {
            map.attributionControl.remove();
            map.attributionControl = undefined;
          }
        },
      },
      leafletTranslate: { option: "translate" },
    });
  }

  #container: HTMLDivElement | undefined;
  /** The CRS of the last map. */
  #crs: MapOptions["crs"];
  readonly #observer = new MutationObserver(() => syncChildren(this));

  /** Creates the map and starts watching for child changes. Called by the browser. */
  override connectedCallback(): void {
    if (getComputedStyle(this).display === "inline") {
      this.style.display = "block";
    }
    super.connectedCallback();
    this.#observer.observe(this, { childList: true });
  }

  /** Removes the map and stops watching for child changes. Called by the browser. */
  override disconnectedCallback(): void {
    this.#observer.disconnect();
    super.disconnectedCallback();
  }

  /**
   * Where child layers should add themselves: this map, in their own pane.
   *
   * @returns The target, or `undefined` before the map exists.
   * @internal
   */
  [LAYER_TARGET](): LayerTarget | undefined {
    const map = this.leaflet;
    return map ? { map, pane: undefined } : undefined;
  }

  /**
   * Creates the map in a new container inside the element.
   *
   * @returns The new map.
   */
  protected override attach(): LeafletMap {
    const container = document.createElement("div");
    container.style.width = "100%";
    container.style.height = "100%";
    this.prepend(container);
    this.#container = container;
    const options = this.leafletOptions<MapOptions>();
    const crs = options.crs ?? EPSG3857;
    if (this.#crs && this.#crs !== crs && options.center) {
      options.center = centerOn(crs, options.center);
    }
    this.#crs = crs;
    return new LeafletMap(container, options);
  }

  /**
   * Removes the map and its container.
   *
   * @param map - The map to remove.
   */
  protected override detach(map: LeafletMap): void {
    map.remove();
    this.#container?.remove();
    this.#container = undefined;
  }

  /** Brings the child panes and layers up to date with the map. */
  protected override afterSync(): void {
    syncChildren(this);
  }
}
