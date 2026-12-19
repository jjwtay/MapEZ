import { Tooltip, type LatLngExpression, type Layer, type TooltipOptions } from "leaflet";
import { defineOptions } from "../internal/options.js";
import { parseBoolean, parseEnum, parseNumber } from "../internal/parsers.js";
import { DivOverlayElement } from "./div-overlay-element.js";

/**
 * `<leaflet-tooltip>`: a Leaflet `Tooltip`. Inside a layer element it shows
 * while the layer is hovered, or always with `permanent`; directly in a map
 * or pane it opens at its `latlng`. Its children are its content. See
 * {@link DivOverlayElement}.
 *
 * `direction` and `opacity` update the existing tooltip, as do `latlng`,
 * `offset` and `open`; `permanent` and `sticky` replace it.
 *
 * @example
 * ```html
 * <leaflet-circle latlng="51.508, -0.11" radius="500">
 *   <leaflet-tooltip permanent direction="top">Half a kilometre</leaflet-tooltip>
 * </leaflet-circle>
 * ```
 */
export class TooltipElement extends DivOverlayElement<Tooltip> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-tooltip";

  /** Attribute `direction`: `auto`, `top`, `bottom`, `left`, `right` or `center`. */
  declare direction: TooltipOptions["direction"];
  /** Attribute `permanent`: whether the tooltip always shows, rather than on hover. */
  declare permanent: TooltipOptions["permanent"];
  /** Attribute `sticky`: whether the tooltip follows the pointer. */
  declare sticky: TooltipOptions["sticky"];
  /** Attribute `opacity`. */
  declare opacity: TooltipOptions["opacity"];

  static {
    defineOptions<TooltipElement, Tooltip>(this, {
      direction: {
        parse: parseEnum("auto", "top", "bottom", "left", "right", "center"),
        update: (tooltip, direction) => {
          tooltip.options.direction = direction;
          tooltip.update();
        },
      },
      permanent: { parse: parseBoolean },
      sticky: { parse: parseBoolean },
      opacity: { parse: parseNumber, update: (tooltip, opacity) => tooltip.setOpacity(opacity) },
    });
  }

  /**
   * Creates the tooltip with the element's options.
   *
   * @returns The new tooltip.
   */
  protected override createOverlay(): Tooltip {
    return new Tooltip(this.leafletOptions<TooltipOptions>());
  }

  /**
   * Binds the tooltip to a layer.
   *
   * @param layer - The layer to bind to.
   * @param tooltip - The tooltip.
   */
  protected override bindTo(layer: Layer, tooltip: Tooltip): void {
    layer.bindTooltip(tooltip);
  }

  /**
   * Unbinds the tooltip from a layer, closing it.
   *
   * @param layer - The layer it is bound to.
   */
  protected override unbindFrom(layer: Layer): void {
    layer.unbindTooltip();
  }

  /**
   * Opens the tooltip on its layer.
   *
   * @param layer - The layer it is bound to.
   * @param latLng - Where to open it, or `undefined` for the layer's position.
   */
  protected override openOnLayer(layer: Layer, latLng: LatLngExpression | undefined): void {
    layer.openTooltip(latLng);
  }
}
