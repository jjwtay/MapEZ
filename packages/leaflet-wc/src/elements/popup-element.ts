import { Popup, type LatLngExpression, type Layer, type PopupOptions } from "leaflet";
import { defineOptions } from "../internal/options.js";
import { parseBoolean, parseNumber, parsePoint, parseString } from "../internal/parsers.js";
import { DivOverlayElement } from "./div-overlay-element.js";

/** Updates a layout option of a popup and lays it out again. */
const relayout =
  <K extends "maxWidth" | "minWidth" | "maxHeight">(key: K) =>
  (popup: Popup, value: PopupOptions[K]): void => {
    Object.assign(popup.options, { [key]: value });
    popup.update();
  };

/** Updates a popup option that Leaflet reads when the popup opens. */
const assignOption =
  <
    K extends
      | "autoPan"
      | "autoClose"
      | "autoPanPadding"
      | "autoPanPaddingTopLeft"
      | "autoPanPaddingBottomRight",
  >(
    key: K,
  ) =>
  (popup: Popup, value: PopupOptions[K]): void => {
    Object.assign(popup.options, { [key]: value });
  };

/**
 * `<leaflet-popup>`: a Leaflet `Popup`. Inside a layer element it opens when
 * the layer is clicked; directly in a map or pane it opens at its `latlng`.
 * Its children are its content. See {@link DivOverlayElement}.
 *
 * `max-width`, `min-width`, `max-height`, `auto-pan`, the `auto-pan-padding`
 * options and `auto-close` update the existing popup, as do `latlng`,
 * `offset` and `open`; other options replace it.
 *
 * @example
 * ```html
 * <leaflet-marker latlng="51.5, -0.09">
 *   <leaflet-popup open max-width="200"><b>Hello!</b> I am a popup.</leaflet-popup>
 * </leaflet-marker>
 *
 * <leaflet-popup latlng="51.51, -0.08" open>A standalone popup.</leaflet-popup>
 * ```
 */
export class PopupElement extends DivOverlayElement<Popup> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-popup";

  /** Attribute `max-width`: in pixels. */
  declare maxWidth: PopupOptions["maxWidth"];
  /** Attribute `min-width`: in pixels. */
  declare minWidth: PopupOptions["minWidth"];
  /** Attribute `max-height`: in pixels; taller content scrolls. */
  declare maxHeight: PopupOptions["maxHeight"];
  /** Attribute `auto-pan`: whether the map pans to show the popup when it opens. */
  declare autoPan: PopupOptions["autoPan"];
  /** Attribute `auto-pan-padding-top-left`: `"x, y"` in pixels. */
  declare autoPanPaddingTopLeft: PopupOptions["autoPanPaddingTopLeft"];
  /** Attribute `auto-pan-padding-bottom-right`: `"x, y"` in pixels. */
  declare autoPanPaddingBottomRight: PopupOptions["autoPanPaddingBottomRight"];
  /** Attribute `auto-pan-padding`: `"x, y"` in pixels. */
  declare autoPanPadding: PopupOptions["autoPanPadding"];
  /** Attribute `keep-in-view`: whether the popup stays in view as the map pans. */
  declare keepInView: PopupOptions["keepInView"];
  /** Attribute `close-button`. */
  declare closeButton: PopupOptions["closeButton"];
  /** Attribute `close-button-label`: the close button's accessible label. */
  declare closeButtonLabel: PopupOptions["closeButtonLabel"];
  /** Attribute `auto-close`: whether opening another popup closes this one. */
  declare autoClose: PopupOptions["autoClose"];
  /** Attribute `close-on-escape-key`. */
  declare closeOnEscapeKey: PopupOptions["closeOnEscapeKey"];
  /** Attribute `close-on-click`: defaults to the map's `close-popup-on-click`. */
  declare closeOnClick: PopupOptions["closeOnClick"];
  /** Attribute `track-resize`: whether the popup lays out again when its content resizes. */
  declare trackResize: PopupOptions["trackResize"];

  static {
    defineOptions<PopupElement, Popup>(this, {
      maxWidth: { parse: parseNumber, update: relayout("maxWidth") },
      minWidth: { parse: parseNumber, update: relayout("minWidth") },
      maxHeight: { parse: parseNumber, update: relayout("maxHeight") },
      autoPan: { parse: parseBoolean, update: assignOption("autoPan") },
      autoPanPaddingTopLeft: { parse: parsePoint, update: assignOption("autoPanPaddingTopLeft") },
      autoPanPaddingBottomRight: {
        parse: parsePoint,
        update: assignOption("autoPanPaddingBottomRight"),
      },
      autoPanPadding: { parse: parsePoint, update: assignOption("autoPanPadding") },
      keepInView: { parse: parseBoolean },
      closeButton: { parse: parseBoolean },
      closeButtonLabel: { parse: parseString },
      autoClose: { parse: parseBoolean, update: assignOption("autoClose") },
      closeOnEscapeKey: { parse: parseBoolean },
      closeOnClick: { parse: parseBoolean },
      trackResize: { parse: parseBoolean },
    });
  }

  /**
   * Creates the popup with the element's options.
   *
   * @returns The new popup.
   */
  protected override createOverlay(): Popup {
    return new Popup(this.leafletOptions<PopupOptions>());
  }

  /**
   * Binds the popup to a layer.
   *
   * @param layer - The layer to bind to.
   * @param popup - The popup.
   */
  protected override bindTo(layer: Layer, popup: Popup): void {
    layer.bindPopup(popup);
  }

  /**
   * Unbinds the popup from a layer.
   *
   * @param layer - The layer it is bound to.
   */
  protected override unbindFrom(layer: Layer): void {
    layer.unbindPopup();
  }

  /**
   * Opens the popup on its layer.
   *
   * @param layer - The layer it is bound to.
   * @param latLng - Where to open it, or `undefined` for the layer's position.
   */
  protected override openOnLayer(layer: Layer, latLng: LatLngExpression | undefined): void {
    layer.openPopup(latLng);
  }
}
