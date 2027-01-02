import { defineOptions, parseString } from "@mapez/element-core";
import type { Icon, IconOptions } from "leaflet";
import { parseIconSize, parsePoint } from "../internal/parsers.js";
import { type IconParent, isIconParent, MATCH_ICON } from "../internal/protocol.js";
import { ContentElement } from "./content-element.js";

/** Whether two values are different lists of the same things, such as two sizes. */
const isListLike = (a: unknown, b: unknown): boolean =>
  a !== b &&
  Array.isArray(a) &&
  Array.isArray(b) &&
  a.length === b.length &&
  a.every((value, index) => Object.is(value, b[index]));

/**
 * The base class of the elements for icons, mirroring Leaflet's `Icon`:
 * {@link IconElement}, {@link DefaultIconElement} and {@link DivIconElement}.
 * An icon element gives its icon to the {@link MarkerElement} that it is
 * directly inside of. With several of them, the marker has the first one.
 *
 * A change of an option gives the marker a new icon, once for all changes of a
 * task. The marker stays the same. When the element is removed, the marker has
 * the icon of its `icon` property again, or else the default one of Leaflet.
 *
 * @example
 * An element for an icon of your own, such as of a plugin:
 *
 * ```ts
 * class StarIconElement extends MarkerIconElement<StarIcon> {
 *   protected override createIcon(): StarIcon {
 *     return new StarIcon(this.leafletOptions<IconOptions>());
 *   }
 * }
 * customElements.define("star-icon", StarIconElement);
 * ```
 *
 * @typeParam T - The Leaflet icon the element manages.
 */
export abstract class MarkerIconElement<T extends Icon = Icon> extends ContentElement<T> {
  /**
   * Attribute `icon-size`: the size in pixels, as `"width, height"` or one number
   * for both. With `auto`, or `null` as a property, it is that of the image, the
   * content or your CSS.
   */
  declare iconSize: IconOptions["iconSize"];
  /**
   * Attribute `icon-anchor`: `"x, y"` in pixels, the point of the icon that is at
   * the place of the marker, from the top left. It is the middle by default, if
   * the icon has a size.
   */
  declare iconAnchor: IconOptions["iconAnchor"];
  /** Attribute `popup-anchor`: `"x, y"` in pixels, where popups open, from the `icon-anchor`. */
  declare popupAnchor: IconOptions["popupAnchor"];
  /** Attribute `tooltip-anchor`: `"x, y"` in pixels, where tooltips at the side are, from the `icon-anchor`. */
  declare tooltipAnchor: IconOptions["tooltipAnchor"];
  /**
   * Attribute `leaflet-class-name`: Leaflet's `className` option, renamed
   * because `className` is an `Element` property.
   */
  declare leafletClassName: IconOptions["className"];

  static {
    defineOptions<MarkerIconElement, Icon>(this, {
      iconSize: { parse: parseIconSize },
      iconAnchor: { parse: parsePoint },
      popupAnchor: { parse: parsePoint },
      tooltipAnchor: { parse: parsePoint },
      leafletClassName: { parse: parseString, option: "className" },
    });
  }

  #marker: IconParent | undefined;

  /**
   * Creates the icon.
   *
   * @returns The icon, or `undefined` when the element lacks what it needs, such as an image.
   */
  protected abstract createIcon(): T | undefined;

  /**
   * Sets an option. A list with the same numbers changes nothing, since React
   * gives a new one each time that it renders.
   *
   * @param property - The option's property name.
   * @param value - The new value, or `undefined` to unset it.
   * @internal
   */
  override setOption(property: string, value: unknown): void {
    if (!isListLike(value, this.getOption(property))) {
      super.setOption(property, value);
    }
  }

  /** Removes the icon from its marker. Called by the browser. */
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#marker?.[MATCH_ICON]();
    this.#marker = undefined;
  }

  /**
   * Creates the icon, which the marker gets in {@link afterSync}.
   *
   * @returns The icon, or `undefined` when the element is not directly in a marker.
   */
  protected override attach(): T | undefined {
    const parent = this.parentElement;
    this.#marker = isIconParent(parent) ? parent : undefined;
    return this.#marker && this.createIcon();
  }

  /**
   * Takes the content back, if there is any. The marker keeps the icon until it
   * gets another one, so that it does not show the default one in between.
   *
   * @param _icon - The icon to remove.
   */
  protected override detach(_icon: T): void {
    this.returnContent();
  }

  /** Gives the icon to the marker. */
  protected override afterSync(): void {
    this.#marker?.[MATCH_ICON]();
  }
}
