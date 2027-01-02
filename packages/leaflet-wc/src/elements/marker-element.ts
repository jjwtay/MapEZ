import {
  defineOptions,
  parseBoolean,
  parseLatLng,
  parseNumber,
  parseString,
} from "@mapez/element-core";
import {
  type Icon,
  Marker,
  type LatLngExpression,
  type MarkerOptions,
  Point,
  type Popup,
  type Tooltip,
} from "leaflet";
import { parsePoint } from "../internal/parsers.js";
import { MATCH_ICON } from "../internal/protocol.js";
import { MARKER_EVENTS, type MarkerElementEventMap } from "../internal/leaflet-events.js";
import type { LayerElementEventMap } from "../internal/pointer-events.js";
import { moveTo } from "../internal/view.js";
import { LayerElement } from "./layer-element.js";
import { MarkerIconElement } from "./marker-icon-element.js";

/** Puts an overlay where the icon of its marker says. */
function placeAgain(overlay: Popup | Tooltip | null | undefined): void {
  const latLng = overlay?.getLatLng();
  if (latLng) {
    overlay?.setLatLng(latLng);
  }
}

/** Gives a marker another icon, and puts what is open on it where that icon says. */
function changeIcon(marker: Marker, icon: Icon): void {
  const before = new Point(marker.getIcon().options.popupAnchor);
  marker.setIcon(icon);
  placeAgain(marker.getTooltip());
  // Only then, since a popup can move the map to be in view.
  if (!before.equals(new Point(icon.options.popupAnchor))) {
    placeAgain(marker.getPopup());
  }
}

/**
 * `<leaflet-marker>`: a Leaflet `Marker`. Needs a `latlng`.
 *
 * `latlng`, `opacity`, `z-index-offset`, `rotation`, `icon` and
 * `leaflet-draggable` update the existing marker; other options replace it.
 *
 * Leaflet's `title` and `draggable` options clash with `HTMLElement`
 * properties, so they are `leafletTitle` and `leafletDraggable`
 * (`leaflet-title`, `leaflet-draggable`).
 *
 * For another icon, put an {@link IconElement}, a {@link DefaultIconElement} or a
 * {@link DivIconElement} in it, or set `icon` to a Leaflet `Icon`.
 *
 * @example
 * ```html
 * <leaflet-marker latlng="51.5, -0.09" leaflet-title="London" leaflet-draggable></leaflet-marker>
 * ```
 */
export class MarkerElement extends LayerElement<
  Marker,
  LayerElementEventMap & MarkerElementEventMap
> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-marker";

  /**
   * Attribute `latlng`: `"lat, lng"`. Reads the marker's current position, so
   * it follows dragging, and a replaced marker keeps it.
   */
  declare latLng: LatLngExpression | undefined;
  /** Property only: the marker's Leaflet `Icon`, unless there is an element for an icon in it. */
  declare icon: MarkerOptions["icon"];
  /** Attribute `interactive`. */
  declare interactive: MarkerOptions["interactive"];
  /** Attribute `keyboard`. */
  declare keyboard: MarkerOptions["keyboard"];
  /**
   * Attribute `leaflet-title`: Leaflet's `title` option, renamed because
   * `title` is an `HTMLElement` property.
   */
  declare leafletTitle: MarkerOptions["title"];
  /** Attribute `alt`. */
  declare alt: MarkerOptions["alt"];
  /** Attribute `z-index-offset`. */
  declare zIndexOffset: MarkerOptions["zIndexOffset"];
  /** Attribute `opacity`. */
  declare opacity: MarkerOptions["opacity"];
  /** Attribute `rotation`: degrees clockwise. */
  declare rotation: MarkerOptions["rotation"];
  /** Attribute `rise-on-hover`. */
  declare riseOnHover: MarkerOptions["riseOnHover"];
  /** Attribute `rise-offset`. */
  declare riseOffset: MarkerOptions["riseOffset"];
  /** Attribute `shadow-pane`. */
  declare shadowPane: MarkerOptions["shadowPane"];
  /** Attribute `auto-pan-on-focus`. */
  declare autoPanOnFocus: MarkerOptions["autoPanOnFocus"];
  /**
   * Attribute `leaflet-draggable`: Leaflet's `draggable` option, renamed
   * because `draggable` is an `HTMLElement` property.
   */
  declare leafletDraggable: MarkerOptions["draggable"];
  /** Attribute `auto-pan`. */
  declare autoPan: MarkerOptions["autoPan"];
  /** Attribute `auto-pan-padding`: `"x, y"` in pixels. */
  declare autoPanPadding: MarkerOptions["autoPanPadding"];
  /** Attribute `auto-pan-speed`. */
  declare autoPanSpeed: MarkerOptions["autoPanSpeed"];

  static {
    defineOptions<MarkerElement, Marker>(this, {
      latLng: {
        parse: parseLatLng,
        attribute: "latlng",
        option: false,
        update: (marker, latLng) => moveTo(marker, latLng, () => marker.update()),
        read: (marker) => marker.getLatLng(),
      },
      icon: {},
      interactive: { parse: parseBoolean },
      keyboard: { parse: parseBoolean },
      leafletTitle: { parse: parseString, option: "title" },
      alt: { parse: parseString },
      zIndexOffset: {
        parse: parseNumber,
        update: (marker, offset) => marker.setZIndexOffset(offset),
      },
      opacity: { parse: parseNumber, update: (marker, opacity) => marker.setOpacity(opacity) },
      rotation: {
        parse: parseNumber,
        update: (marker, rotation) => marker.setRotation(rotation),
      },
      riseOnHover: { parse: parseBoolean },
      riseOffset: { parse: parseNumber },
      shadowPane: { parse: parseString },
      autoPanOnFocus: { parse: parseBoolean },
      leafletDraggable: {
        parse: parseBoolean,
        option: "draggable",
        update: (marker, draggable) => {
          marker.options.draggable = draggable;
          if (draggable) {
            marker.dragging?.enable();
          } else {
            marker.dragging?.disable();
          }
        },
      },
      autoPan: { parse: parseBoolean },
      autoPanPadding: { parse: parsePoint },
      autoPanSpeed: { parse: parseNumber },
    });
  }

  /**
   * The names of the events of Leaflet that the element has.
   *
   * @internal
   */
  protected override get leafletEvents(): readonly string[] {
    return [...super.leafletEvents, ...MARKER_EVENTS];
  }

  /**
   * Sets an option; `icon` changes the icon of the existing marker.
   *
   * @param property - The option's property name.
   * @param value - The new value, or `undefined` to unset it.
   * @internal
   */
  override setOption(property: string, value: unknown): void {
    if (property === "icon") {
      this.storeOption(property, value);
      this[MATCH_ICON]();
    } else {
      super.setOption(property, value);
    }
  }

  /**
   * Gives the marker the icon that it has to have now.
   *
   * @internal
   */
  [MATCH_ICON](): void {
    const marker = this.leaflet;
    const icon = this.#findIcon();
    if (marker && icon && marker.getIcon() !== icon) {
      changeIcon(marker, icon);
    }
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The marker, or `undefined` without a `latlng`.
   */
  protected override createLayer(): Marker | undefined {
    const { latLng } = this;
    const icon = this.#findIcon();
    return latLng === undefined
      ? undefined
      : new Marker(latLng, { ...this.layerOptions<MarkerOptions>(), ...(icon && { icon }) });
  }

  /** The icon of the first element for one, or else that of the `icon` property or of Leaflet. */
  #findIcon(): Icon | undefined {
    for (const child of this.children) {
      if (child instanceof MarkerIconElement && child.leaflet) {
        return child.leaflet;
      }
    }
    return this.icon ?? Marker.defaultOptions.icon;
  }
}
