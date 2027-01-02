import {
  defineOptions,
  parseBoolean,
  parseBooleanOrString,
  parseEnum,
  parseLatLngBounds,
  parseNumber,
  parseString,
} from "@mapez/element-core";
import {
  ImageOverlay,
  type ImageOverlayOptions,
  type LatLngBoundsExpression,
  type SVGOverlay,
  type VideoOverlay,
} from "leaflet";
import { IMAGE_EVENTS, type ImageElementEventMap } from "../internal/leaflet-events.js";
import type { LayerElementEventMap } from "../internal/pointer-events.js";
import { LayerElement } from "./layer-element.js";

/**
 * `<leaflet-image-overlay>`: a Leaflet `ImageOverlay`, an image stretched
 * over geographic bounds. Needs a `url` and `bounds`.
 *
 * `url`, `bounds`, `opacity` and `z-index` update the existing overlay
 * (`setUrl`, `setBounds`, `setOpacity`, `setZIndex`); other options replace
 * it.
 *
 * Its {@link leaflet} is typed to include the overlays of
 * {@link VideoOverlayElement} and {@link SVGOverlayElement}, which extend it.
 *
 * @example
 * ```html
 * <leaflet-image-overlay
 *   url="https://example.com/historic-map.png"
 *   bounds="40.71, -74.22, 40.77, -74.12"
 *   opacity="0.7"
 * ></leaflet-image-overlay>
 * ```
 */
export class ImageOverlayElement extends LayerElement<
  ImageOverlay | VideoOverlay | SVGOverlay,
  LayerElementEventMap & ImageElementEventMap
> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-image-overlay";

  /** Attribute `url`: the image's URL. */
  declare url: string | undefined;
  /** Attribute `bounds`: `"south, west, north, east"`. */
  declare bounds: LatLngBoundsExpression | undefined;
  /** Attribute `opacity`. */
  declare opacity: ImageOverlayOptions["opacity"];
  /** Attribute `alt`. */
  declare alt: ImageOverlayOptions["alt"];
  /** Attribute `interactive`. */
  declare interactive: ImageOverlayOptions["interactive"];
  /** Attribute `cross-origin`: a boolean or a CORS setting such as `use-credentials`. */
  declare crossOrigin: ImageOverlayOptions["crossOrigin"];
  /** Attribute `error-overlay-url`. */
  declare errorOverlayUrl: ImageOverlayOptions["errorOverlayUrl"];
  /** Attribute `z-index`. */
  declare zIndex: ImageOverlayOptions["zIndex"];
  /**
   * Attribute `leaflet-class-name`: Leaflet's `className` option, renamed
   * because `className` is an `Element` property.
   */
  declare leafletClassName: ImageOverlayOptions["className"];
  /** Attribute `decoding`: `sync`, `async` or `auto`. */
  declare decoding: ImageOverlayOptions["decoding"];
  /** Attribute `padding`. */
  declare padding: ImageOverlayOptions["padding"];

  static {
    defineOptions<ImageOverlayElement, ImageOverlay | VideoOverlay | SVGOverlay>(this, {
      url: {
        parse: parseString,
        option: false,
        onlyChanges: true,
        update: (overlay, url) => overlay.setUrl(url),
      },
      bounds: {
        parse: parseLatLngBounds,
        option: false,
        update: (overlay, bounds) => overlay.setBounds(bounds),
      },
      opacity: { parse: parseNumber, update: (overlay, opacity) => overlay.setOpacity(opacity) },
      alt: { parse: parseString },
      interactive: { parse: parseBoolean },
      crossOrigin: { parse: parseBooleanOrString },
      errorOverlayUrl: { parse: parseString },
      zIndex: { parse: parseNumber, update: (overlay, zIndex) => overlay.setZIndex(zIndex) },
      leafletClassName: { parse: parseString, option: "className" },
      decoding: { parse: parseEnum("sync", "async", "auto") },
      padding: { parse: parseNumber },
    });
  }

  /**
   * The names of the events of Leaflet that the element has.
   *
   * @internal
   */
  protected override get leafletEvents(): readonly string[] {
    return [...super.leafletEvents, ...IMAGE_EVENTS];
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The image overlay, or `undefined` without a `url` and `bounds`.
   */
  protected override createLayer(): ImageOverlay | VideoOverlay | SVGOverlay | undefined {
    const { url, bounds } = this;
    if (url === undefined || bounds === undefined) {
      return undefined;
    }
    const overlay: ImageOverlay = new ImageOverlay(
      url,
      bounds,
      this.layerOptions<ImageOverlayOptions>(),
    );
    return overlay;
  }
}
