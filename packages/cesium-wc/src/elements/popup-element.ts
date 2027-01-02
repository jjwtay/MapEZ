import {
  defineContent,
  defineOptions,
  keepObject,
  parseBoolean,
  parseLatLng,
  parseNumber,
  parseString,
  returnContent,
  takeContent,
} from "@mapez/element-core";
import type { CesiumWidget } from "cesium";
import { type GlobePopup, PopupBox } from "../internal/globe/popup-box.js";
import { parsePair } from "../internal/parsers.js";
import type { Place } from "../internal/place.js";
import type { LayerHitEvent } from "../internal/pointer-events.js";
import {
  type Anchor,
  ANCHOR,
  isAnchored,
  isLayerParent,
  type LayerParent,
  WIDGET,
} from "../internal/protocol.js";
import { CesiumElement } from "./cesium-element.js";
import { LayerElement } from "./layer-element.js";

/** Where a popup belongs: to a map, or to a layer in it. */
interface Target {
  readonly widget: CesiumWidget;
  readonly map: Element & LayerParent;
  readonly layer: LayerElement | undefined;
}

type ContentOf = {
  // With a method, a function for the hit of a certain layer fits too.
  method(hit: unknown): string | Node | null | undefined;
}["method"];

const KEPT = { update: keepObject, reset: keepObject };

/**
 * `<cesium-popup>`: HTML over the globe, with a tip at a place.
 *
 * In a {@link MarkerElement} or another layer element, it opens when that is
 * clicked: above the marker, or where the layer was clicked. Directly in a
 * {@link MapElement}, it opens at its `latlng`, which it needs then.
 *
 * Its children are its content. They move over the globe while the element is in
 * a map, and changes of them show there. To replace the content, use
 * `replaceChildren`, `textContent` or `innerHTML`. React can change it as any
 * other. With {@link contentOf}, a function gives the content for what was hit.
 *
 * The `open` attribute opens the popup, and its removal closes it, as with
 * `<details open>`. When the user opens or closes it, the element sets or
 * removes `open`, and dispatches `popupopen` or `popupclose`, which bubble to
 * the marker and the map.
 *
 * The popup follows its place while the camera moves. It is hidden while its
 * place is beyond the horizon, and goes below its place where there is no room
 * above. Its look can be changed with the parts `content`, `tip` and
 * `close-button` of `.cesium-wc-popup`.
 *
 * @example
 * ```html
 * <cesium-marker latlng="46.948, 7.447">
 *   <cesium-popup><b>Bern</b></cesium-popup>
 * </cesium-marker>
 *
 * <cesium-popup latlng="47.377, 8.541" open>Zürich</cesium-popup>
 * ```
 */
export class PopupElement extends CesiumElement<GlobePopup> {
  /** The element's tag name. */
  static readonly elementName: string = "cesium-popup";

  /**
   * Attribute `latlng`: where the popup opens, as `"lat, lng"` in degrees. That
   * is on the ground, or at the height of a third number, in meters above the
   * ellipsoid.
   *
   * @defaultValue The place of the marker that it is in, or where the layer was clicked
   */
  declare latLng: Place | undefined;
  /** Attribute `open`: whether the popup is open. It says so too when the user has opened or closed it. */
  declare open: boolean | undefined;
  /**
   * Attribute `offset`: how far the popup is from its place, as `"x, y"` in
   * pixels to the right and down.
   */
  declare offset: readonly [x: number, y: number] | undefined;
  /**
   * Attribute `max-width`: in pixels.
   *
   * @defaultValue `300`
   */
  declare maxWidth: number | undefined;
  /** Attribute `max-height`: in pixels. Content that is higher can be scrolled. */
  declare maxHeight: number | undefined;
  /**
   * Attribute `close-button`: whether there is a button that closes the popup.
   *
   * @defaultValue `true`
   */
  declare closeButton: boolean | undefined;
  /**
   * Attribute `close-button-label`: what screen readers say for that button.
   *
   * @defaultValue `"Close popup"`
   */
  declare closeButtonLabel: string | undefined;
  /**
   * Attribute `auto-close`: whether the popup closes when another one opens.
   *
   * @defaultValue `true`
   */
  declare autoClose: boolean | undefined;
  /**
   * Attribute `close-on-click`: whether a click on the map closes the popup.
   *
   * @defaultValue `true`
   */
  declare closeOnClick: boolean | undefined;
  /**
   * Attribute `close-on-escape-key`: whether the Escape key closes the popup.
   *
   * @defaultValue `true`
   */
  declare closeOnEscapeKey: boolean | undefined;
  /**
   * Property only: gives the content for the `hit` of the click that opens the
   * popup, such as the features of a WMS, in place of the children. With `null`,
   * `undefined` or an empty string, the popup does not open.
   *
   * A string is shown as text. Give a node for anything else, and make it from
   * text that you trust.
   *
   * @example
   * ```ts
   * popup.contentOf = ([feature]: readonly LayerFeature[]) => String(feature?.properties.name);
   * ```
   */
  declare contentOf: ContentOf | undefined;

  static {
    defineContent(this);
    defineOptions<PopupElement, GlobePopup>(this, {
      latLng: { parse: parseLatLng, attribute: "latlng", update: keepObject },
      open: { parse: parseBoolean, ...KEPT },
      offset: { parse: parsePair, ...KEPT },
      maxWidth: { parse: parseNumber, ...KEPT },
      maxHeight: { parse: parseNumber, ...KEPT },
      closeButton: { parse: parseBoolean, ...KEPT },
      closeButtonLabel: { parse: parseString, ...KEPT },
      autoClose: { parse: parseBoolean, ...KEPT },
      closeOnClick: { parse: parseBoolean, ...KEPT },
      closeOnEscapeKey: { parse: parseBoolean, ...KEPT },
      contentOf: KEPT,
    });
  }

  #target: Target | undefined;
  #box: PopupBox | undefined;
  /** The children, in the element that shows them. */
  #children: HTMLElement | undefined;
  /** What was clicked last, and where. */
  #clicked: { readonly hit: unknown; readonly place: Place | undefined } | undefined;
  /** Whether the click that has opened it is still on its way, maybe to the map. */
  #isJustClicked = false;
  /** Whether the last event was that it has opened. */
  #isToldOpen = false;
  /** Ends listening to the layer. */
  #bound: AbortController | undefined;
  /** Ends listening to what closes it. */
  #opened: AbortController | undefined;

  /**
   * Sets an option, and changes the popup.
   *
   * @param property - The option's property name.
   * @param value - The new value, or `undefined` to restore the default.
   * @internal
   */
  override setOption(property: string, value: unknown): void {
    super.setOption(property, value);
    if (property === "open" && this.hasAttribute("open") !== (value === true)) {
      // This comes back here with the same state.
      this.toggleAttribute("open", value === true);
      return;
    }
    if (property === "contentOf" && !this.#fill()) {
      this.open = false;
    }
    this.#box?.style(this);
    this.#match();
  }

  /**
   * Makes the popup, which is not open yet.
   *
   * @returns The popup, or `undefined` outside of a map, in a layer that is not
   * there, or without a `latlng` directly in a map.
   */
  protected override attach(): GlobePopup | undefined {
    const target = this.#findTarget();
    if (!target || (!target.layer && this.latLng === undefined)) {
      return undefined;
    }
    this.#target = target;
    this.#children = takeContent(this);
    this.#box = new PopupBox(target.widget, {
      anchor: () => this.#anchor(),
      yields: () => this.autoClose !== false,
      onClose: () => this.#close(),
    });
    this.#box.style(this);
    this.#fill();
    this.#bound = new AbortController();
    const { signal } = this.#bound;
    target.layer?.addEventListener("click", (event) => this.#onLayerClick(event), { signal });
    return this.#box;
  }

  /**
   * Opens the popup if it has `open`, and dispatches `cesium-ready`.
   *
   * @param popup - The new popup.
   */
  protected override announce(popup: GlobePopup): void {
    this.#match();
    // In the event of opening it, the page can have removed the element.
    if (this.cesium === popup) {
      super.announce(popup);
    }
  }

  /** Takes the popup off the globe, and the content back. */
  protected override detach(): void {
    this.#bound?.abort();
    this.#opened?.abort();
    this.#box?.close();
    this.#box = undefined;
    this.#target = undefined;
    this.#children = undefined;
    returnContent(this);
  }

  /**
   * Checks that the popup is still over the same globe, and that its layer is there.
   *
   * @returns Whether to keep it.
   */
  protected override isCurrent(): boolean {
    return this.#findTarget()?.widget === this.#target?.widget;
  }

  #findTarget(): Target | undefined {
    const parent = this.parentElement;
    const layer = parent instanceof LayerElement ? parent : undefined;
    const map = layer ? layer.parentElement : parent;
    const widget = isLayerParent(map) && (!layer || layer.cesium) ? map[WIDGET]() : undefined;
    return map && isLayerParent(map) && widget ? { widget, map, layer } : undefined;
  }

  /** Where the popup is now, if it is known. */
  #anchor(): Anchor | undefined {
    const { latLng } = this;
    const layer = this.#target?.layer;
    if (latLng === undefined && isAnchored(layer)) {
      return layer[ANCHOR]();
    }
    const place = latLng ?? this.#clicked?.place;
    return place && { place, lift: 0 };
  }

  /**
   * Shows the content: that of `contentOf` for what was hit, or else the children.
   *
   * @returns Whether there is any.
   */
  #fill(): boolean {
    const { contentOf } = this;
    const content = contentOf && this.#clicked ? contentOf(this.#clicked.hit) : this.#children;
    if (content instanceof Node) {
      this.#box?.show(content);
    } else if (content) {
      this.#box?.show(document.createTextNode(content));
    }
    return !this.#children || Boolean(content);
  }

  /** Opens or closes the popup, as `open` says and as far as it has a place. */
  #match(): void {
    const box = this.#box;
    const isOpen = this.open === true && this.#anchor() !== undefined;
    if (!box || isOpen === box.isOpen) {
      if (isOpen) {
        box?.place();
      }
      this.#isToldOpen &&= this.open === true;
      return;
    }
    if (isOpen) {
      this.#waitForEnd();
      box.open();
    } else {
      this.#opened?.abort();
      box.close();
    }
    if (isOpen !== this.#isToldOpen) {
      this.#isToldOpen = isOpen;
      this.dispatchEvent(new Event(isOpen ? "popupopen" : "popupclose", { bubbles: true }));
    }
  }

  #close(): void {
    this.open = false;
  }

  /** Listens to what closes the popup. */
  #waitForEnd(): void {
    this.#opened = new AbortController();
    const { signal } = this.#opened;
    this.#target?.map.addEventListener(
      "click",
      (event) => {
        // Without a pixel, it is on a popup or on something else over the globe.
        const isOnGlobe = "containerPoint" in event && event.containerPoint !== undefined;
        if (isOnGlobe && !this.#isJustClicked && this.closeOnClick !== false) {
          this.#close();
        }
      },
      { signal },
    );
    this.ownerDocument.addEventListener(
      "keydown",
      ({ key, defaultPrevented }) => {
        if (key === "Escape" && !defaultPrevented && this.closeOnEscapeKey !== false) {
          this.#close();
        }
      },
      { signal },
    );
  }

  #onLayerClick(event: LayerHitEvent): void {
    // Without a hit, it is not from the globe, such as one of `element.click()`.
    if (!("hit" in event)) {
      return;
    }
    const isAtOnePlace = this.latLng !== undefined || isAnchored(this.#target?.layer);
    if (this.#box?.isOpen && isAtOnePlace) {
      this.#close();
      return;
    }
    const { hit, latlng } = event;
    // Without the height, so that it stays on the ground when more exact ground is loaded.
    this.#clicked = { hit, place: latlng && [latlng.lat, latlng.lng] };
    // The map can get the same click, with `bubbling-pointer-events`, but not later than now.
    this.#isJustClicked = true;
    setTimeout(() => {
      this.#isJustClicked = false;
    });
    this.open = this.#fill();
  }
}
