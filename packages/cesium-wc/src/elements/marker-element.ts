import {
  defineOptions,
  keepObject,
  parseLatLng,
  parseNumber,
  parseString,
} from "@mapez/element-core";
import {
  type Billboard,
  Cartesian2,
  Cartesian3,
  type CesiumWidget,
  Color,
  HeightReference,
  HorizontalOrigin,
  VerticalOrigin,
} from "cesium";
import { addBillboard, removeBillboard } from "../internal/globe/billboards.js";
import { type MarkerImage, PIN_SIZE, pinOf, showImage } from "../internal/globe/images.js";
import type {
  DrawnInScene,
  HitTestContext,
  InteractionPosition,
} from "../internal/interactions/types.js";
import { parseColor, parsePair } from "../internal/parsers.js";
import { type Place, placeOf } from "../internal/place.js";
import { ANCHOR, type Anchor } from "../internal/protocol.js";
import { LayerElement } from "./layer-element.js";

/** Where a billboard has to be for a place: on the ground, unless that has a height. */
function standingAt(place: Place): Pick<Billboard, "heightReference" | "position"> {
  const { lat, lng, alt } = placeOf(place);
  return {
    heightReference: alt === undefined ? HeightReference.CLAMP_TO_GROUND : HeightReference.NONE,
    position: Cartesian3.fromDegrees(lng, lat, alt ?? 0),
  };
}

/**
 * `<cesium-marker>`: an image at a place, which is a `Billboard` of CesiumJS.
 * Needs a `latlng`. It has the same size from near and far, and is a pin unless
 * it has an `image`.
 *
 * It has the events of a {@link LayerElement}, such as `click`, and is above all
 * imagery. Where markers overlap, the one that CesiumJS draws on top gets them.
 *
 * All changes keep the billboard. Put a {@link PopupElement} in it for a popup
 * that opens with a click.
 *
 * @example
 * ```html
 * <cesium-marker latlng="46.948, 7.447" color="crimson">
 *   <cesium-popup><b>Bern</b></cesium-popup>
 * </cesium-marker>
 * ```
 */
export class MarkerElement extends LayerElement<Billboard, Billboard> {
  /** The element's tag name. */
  static readonly elementName: string = "cesium-marker";

  /**
   * Attribute `latlng`: the place, as `"lat, lng"` in degrees. The marker stands
   * on the ground there. With a third number, it is at that height, in meters
   * above the ellipsoid.
   */
  declare latLng: Place | undefined;
  /**
   * Attribute `color`: the color of the pin, as in CSS. An `image` keeps its own
   * colors.
   *
   * @defaultValue `royalblue`
   */
  declare color: string | undefined;
  /**
   * Attribute `image`: the address of an image to show in place of the pin. Its
   * server has to allow other origins (CORS). As a property, it can be an
   * `<img>` that is loaded or a `<canvas>`, which are shown as they are then.
   */
  declare image: MarkerImage | undefined;
  /**
   * Attribute `image-size`: how wide and high the image is shown, as `"x, y"` in
   * pixels.
   *
   * @defaultValue The size that the image has, and `"48, 48"` for the pin
   */
  declare imageSize: readonly [x: number, y: number] | undefined;
  /**
   * Attribute `image-anchor`: the pixel of the image that is at the place, as
   * `"x, y"` from its top left corner.
   *
   * @defaultValue The middle of its bottom edge
   */
  declare imageAnchor: readonly [x: number, y: number] | undefined;
  /**
   * Attribute `opacity`: how much of the marker is seen, from `0` to `1`.
   *
   * @defaultValue `1`
   */
  declare opacity: number | undefined;

  static {
    defineOptions<MarkerElement, Billboard>(this, {
      latLng: {
        parse: parseLatLng,
        attribute: "latlng",
        update: (billboard, place) => Object.assign(billboard, standingAt(place)),
      },
      color: { parse: parseColor, update: keepObject, reset: keepObject },
      image: { parse: parseString, update: keepObject, reset: keepObject },
      imageSize: { parse: parsePair, update: keepObject, reset: keepObject },
      imageAnchor: { parse: parsePair, update: keepObject, reset: keepObject },
      opacity: { parse: parseNumber, update: keepObject, reset: keepObject },
    });
  }

  /**
   * Sets an option, and changes the billboard.
   *
   * @param property - The option's property name.
   * @param value - The new value, or `undefined` to restore the default.
   * @internal
   */
  override setOption(property: string, value: unknown): void {
    super.setOption(property, value);
    if (this.cesium) {
      this.#style(this.cesium);
    }
  }

  /**
   * Where a popup in it opens: above the image.
   *
   * @internal
   */
  [ANCHOR](): Anchor | undefined {
    const { latLng, imageAnchor, cesium } = this;
    // An image that is not loaded yet has no height.
    return latLng && { place: latLng, lift: imageAnchor?.[1] ?? cesium?.height ?? 0 };
  }

  /**
   * The marker, if it is what CesiumJS has drawn there on top.
   *
   * @param _point - The pixel on the canvas of CesiumJS.
   * @param context - Finds what is there.
   * @returns The billboard, or `undefined`.
   */
  override hitTest(_point: Cartesian2, { pick }: HitTestContext): Billboard | undefined {
    return pick()?.id === this ? this.cesium : undefined;
  }

  /**
   * Says whether the marker is what CesiumJS has drawn there on top.
   *
   * @param _billboard - The billboard.
   * @param position - Finds what is there.
   * @returns Whether it is.
   */
  protected override isThereAt(_billboard: Billboard, { pick }: InteractionPosition): boolean {
    return pick()?.id === this;
  }

  /**
   * Makes the billboard, which is on the globe from then on.
   *
   * @returns The billboard, or `undefined` without a `latlng`.
   */
  protected override createLayer(): Billboard | undefined {
    const { latLng, widget } = this;
    if (latLng === undefined || !widget) {
      return undefined;
    }
    const billboard = addBillboard(widget, { id: this, ...standingAt(latLng) });
    this.#style(billboard);
    return billboard;
  }

  /** The billboard is there already: it is made in the scene. */
  protected override addLayer(): void {}

  /**
   * Removes the billboard.
   *
   * @param billboard - The billboard.
   * @param widget - The globe.
   */
  protected override removeLayer(billboard: Billboard, widget: CesiumWidget): void {
    removeBillboard(widget, billboard);
  }

  /**
   * Says that the marker is in the scene, above all imagery.
   *
   * @returns That it is.
   */
  protected override placeOf(): DrawnInScene {
    return { scene: true };
  }

  #style(billboard: Billboard): void {
    const { image, color, imageSize, imageAnchor, opacity } = this;
    const [width, height] = imageSize ?? (image === undefined ? [PIN_SIZE, PIN_SIZE] : []);
    // CesiumJS takes the size of the image without one, which its types do not say.
    Object.assign(billboard, { width, height });
    showImage(billboard, image ?? pinOf(color));
    billboard.horizontalOrigin = imageAnchor ? HorizontalOrigin.LEFT : HorizontalOrigin.CENTER;
    billboard.verticalOrigin = imageAnchor ? VerticalOrigin.TOP : VerticalOrigin.BOTTOM;
    const [x, y] = imageAnchor ?? [0, 0];
    billboard.pixelOffset = new Cartesian2(0 - x, 0 - y);
    billboard.color = Color.WHITE.withAlpha(opacity ?? 1);
  }
}
