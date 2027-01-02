import {
  defineOptions,
  type OptionSpec,
  parseLatLng,
  parseNumber,
  type Parser,
  syncChildren,
} from "@mapez/element-core";
import { CesiumWidget } from "cesium";
import { type CameraView, DOWN, look, viewOf } from "../internal/camera-view.js";
import { listenToGlobe } from "../internal/map-events.js";
import type { MapElementEventMap } from "../internal/pointer-events.js";
import { WIDGET } from "../internal/protocol.js";
import { type Globe, widgetOf } from "../internal/widget-of.js";
import { CesiumElement } from "./cesium-element.js";

/** `"lat, lng"`. The height is an option of its own, so a third number is an error. */
const parsePosition: Parser<CameraView["position"]> = (text) => {
  const place = parseLatLng(text);
  return place?.length === 2 ? [place[0], place[1]] : undefined;
};

const CAMERA_OPTIONS = ["position", "height", "heading", "pitch", "roll"] as const;

/** An option that says where the camera is. Without a default, the camera stays when it is unset. */
function cameraOption<K extends keyof CameraView>(
  key: K,
  parse: Parser<CameraView[K]>,
  initial?: CameraView[K],
): OptionSpec<CesiumWidget, CameraView[K]> {
  // The app can have destroyed the globe, which has no camera then.
  const update = (widget: CesiumWidget, value: CameraView[K]): void => {
    if (!widget.isDestroyed()) {
      look(widget.camera, { [key]: value });
    }
  };
  return {
    parse,
    update,
    reset: (widget) => {
      if (initial !== undefined) {
        update(widget, initial);
      }
    },
    read: (widget) => (widget.isDestroyed() ? undefined : viewOf(widget.camera)[key]),
  };
}

/**
 * `<cesium-map>`: a globe of CesiumJS, which is a `CesiumWidget`. Its children
 * are layer elements, such as {@link TileLayerElement}. The last one is on top.
 *
 * The element renders the globe in a container that fills it, so give the
 * element a size. The page also needs the stylesheet of CesiumJS
 * (`cesium/Build/Cesium/Widgets/widgets.css`), and has to say where its files
 * are, with `CESIUM_BASE_URL`.
 *
 * The attributes say where the camera is and where it looks. Changing one moves
 * the camera at once. As properties, they give what the camera sees now. For a
 * flight, use `map.cesium.camera.flyTo`.
 *
 * It has the events of the globe that no layer has, such as `click`. Each is a
 * {@link MapPointerEvent}, with the `latlng` that it is at.
 *
 * The globe has no imagery of its own. Removing the element destroys the
 * globe. Adding it back makes a new one with the same view.
 *
 * @example
 * ```html
 * <cesium-map position="46.8, 8.2" height="400000" style="height: 400px">
 *   <cesium-tile-layer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"></cesium-tile-layer>
 * </cesium-map>
 * ```
 */
export class MapElement extends CesiumElement<CesiumWidget, MapElementEventMap> {
  /** The element's tag name. */
  static readonly elementName: string = "cesium-map";

  /**
   * Attribute `position`: the place of the camera, as `"lat, lng"` in degrees.
   * It is in the middle of the map when the camera looks straight down.
   *
   * @defaultValue Where CesiumJS puts it
   */
  declare position: CameraView["position"] | undefined;
  /**
   * Attribute `height`: how high the camera is, in meters above the ellipsoid.
   *
   * @defaultValue Where CesiumJS puts it
   */
  declare height: number | undefined;
  /**
   * Attribute `heading`: where the camera looks, in degrees to the right from
   * the north.
   *
   * @defaultValue `0`
   */
  declare heading: number | undefined;
  /**
   * Attribute `pitch`: how far up the camera looks, in degrees. `0` is the
   * horizon, and `-90` is straight down.
   *
   * @defaultValue `-90`
   */
  declare pitch: number | undefined;
  /**
   * Attribute `roll`: how far the camera is turned around the direction that it
   * looks in, in degrees.
   *
   * @defaultValue `0`
   */
  declare roll: number | undefined;
  /**
   * Property only: a `Viewer` or `CesiumWidget` of the app, to use in place of a
   * new globe. The element moves its camera and adds the layers to it. It does
   * not place it on the page, and never destroys it.
   */
  declare viewer: Globe | undefined;

  static {
    defineOptions<MapElement, CesiumWidget>(this, {
      position: cameraOption("position", parsePosition),
      height: cameraOption("height", parseNumber),
      heading: cameraOption("heading", parseNumber, DOWN.heading),
      pitch: cameraOption("pitch", parseNumber, DOWN.pitch),
      roll: cameraOption("roll", parseNumber, DOWN.roll),
      viewer: { option: false },
    });
  }

  #listening: AbortController | undefined;
  /** Where our own globe is. */
  #container: HTMLDivElement | undefined;
  /** Whether there can be no globe, such as without WebGL. */
  #hasFailed = false;

  /** Creates the globe. Called by the browser. */
  override connectedCallback(): void {
    if (getComputedStyle(this).display === "inline") {
      this.style.display = "block";
    }
    super.connectedCallback();
  }

  /** Destroys the globe. Called by the browser. */
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#removeContainer();
    this.#hasFailed = false;
  }

  /**
   * Where child layers should add themselves.
   *
   * @returns The globe, or `undefined` before there is one.
   * @internal
   */
  [WIDGET](): CesiumWidget | undefined {
    return this.cesium;
  }

  /**
   * Makes the globe. Override it for other options of `CesiumWidget`.
   *
   * @param container - Where to put it.
   * @returns The globe.
   */
  protected createWidget(container: HTMLElement): CesiumWidget {
    // The imagery that CesiumJS would add needs an account.
    return new CesiumWidget(container, { baseLayer: false });
  }

  /**
   * Makes the globe in a new container inside the element, or takes that of the
   * app, and moves its camera.
   *
   * @returns The globe, or `undefined` when there can be none.
   */
  protected override attach(): CesiumWidget | undefined {
    const widget = this.viewer ? widgetOf(this.viewer) : this.#createOwn();
    if (!widget || widget.isDestroyed()) {
      return undefined;
    }
    const view = this.#givenView();
    if (view) {
      look(widget.camera, { ...DOWN, ...view });
    }
    this.#listening = new AbortController();
    listenToGlobe(this, widget, (type) => this.hasListener(type), this.#listening.signal);
    return widget;
  }

  #createOwn(): CesiumWidget | undefined {
    if (this.#hasFailed) {
      return undefined;
    }
    const container = document.createElement("div");
    container.style.width = "100%";
    container.style.height = "100%";
    this.prepend(container);
    this.#container = container;
    try {
      return this.createWidget(container);
    } catch (error) {
      // CesiumJS shows a message in the container. Trying again would not help.
      this.#hasFailed = true;
      console.error(error);
      return undefined;
    }
  }

  /**
   * Destroys the globe, unless it is that of the app.
   *
   * @param widget - The globe.
   */
  protected override detach(widget: CesiumWidget): void {
    this.#listening?.abort();
    if (this.#container && !widget.isDestroyed()) {
      widget.destroy();
    }
    this.#removeContainer();
  }

  /**
   * Checks that the app has not destroyed the globe.
   *
   * @param widget - The globe.
   * @returns Whether to keep it.
   */
  protected override isCurrent(widget: CesiumWidget): boolean {
    return !widget.isDestroyed();
  }

  /** Brings the child layers up to date with the globe. */
  protected override afterSync(): void {
    syncChildren(this);
  }

  /**
   * Keeps the view for the next globe. That of the app keeps its own, unless the
   * element has been given one.
   */
  protected override teardown(): void {
    const isOfApp = this.viewer !== undefined && !this.#givenView();
    super.teardown();
    if (isOfApp) {
      for (const option of CAMERA_OPTIONS) {
        this.storeOption(option, undefined);
      }
    }
  }

  /** What has been said about the camera, if anything. */
  #givenView(): Partial<CameraView> | undefined {
    const view = this.objectOptions<CameraView>();
    return Object.keys(view).length > 0 ? view : undefined;
  }

  #removeContainer(): void {
    this.#container?.remove();
    this.#container = undefined;
  }
}
