import { SVGOverlay, type ImageOverlayOptions } from "leaflet";
import { ImageOverlayElement } from "./image-overlay-element.js";

/**
 * `<leaflet-svg-overlay>`: a Leaflet `SVGOverlay`, showing the element's
 * child `<svg>` stretched over `bounds`. Leaflet moves the `<svg>` into the
 * map, so change it in place (it stays live) rather than through the
 * element's children; the element puts it back when the overlay is removed.
 * Adding a child `<svg>` to an element without one creates the overlay.
 *
 * `bounds`, `opacity` and `z-index` update the existing overlay; `url` is
 * unused.
 *
 * @example
 * ```html
 * <leaflet-svg-overlay bounds="-10, -10, 10, 10" interactive>
 *   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
 *     <circle cx="100" cy="100" r="80" fill="tomato" />
 *   </svg>
 * </leaflet-svg-overlay>
 * ```
 */
export class SVGOverlayElement extends ImageOverlayElement {
  /** The element's tag name. */
  static override readonly elementName: string = "leaflet-svg-overlay";

  #svg: SVGSVGElement | undefined;
  readonly #observer = new MutationObserver(() => {
    if (!this.leaflet) {
      this.rebuild();
    }
  });

  /** The SVG overlay, while the element is in a map with an `<svg>` and bounds. */
  override get leaflet(): SVGOverlay | undefined {
    const overlay = super.leaflet;
    return overlay instanceof SVGOverlay ? overlay : undefined;
  }

  /** Creates the overlay and watches for a child `<svg>`. Called by the browser. */
  override connectedCallback(): void {
    super.connectedCallback();
    this.#observer.observe(this, { childList: true });
  }

  /** Removes the overlay. Called by the browser. */
  override disconnectedCallback(): void {
    this.#observer.disconnect();
    super.disconnectedCallback();
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The SVG overlay, or `undefined` without an `<svg>` or `bounds`.
   */
  protected override createLayer(): SVGOverlay | undefined {
    const svg = [...this.children].find((child) => child instanceof SVGSVGElement);
    const { bounds } = this;
    if (svg === undefined || bounds === undefined) {
      return undefined;
    }
    this.#svg = svg;
    return new SVGOverlay(svg, bounds, this.layerOptions<ImageOverlayOptions>());
  }

  /**
   * Removes the overlay and puts its `<svg>` back in the element.
   *
   * @param overlay - The overlay to remove.
   */
  protected override detach(overlay: SVGOverlay): void {
    super.detach(overlay);
    if (this.#svg) {
      this.append(this.#svg);
      this.#svg = undefined;
    }
  }
}
