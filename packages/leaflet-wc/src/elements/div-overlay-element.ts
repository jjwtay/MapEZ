import { defineOptions, parseBoolean, parseLatLng, parseString } from "@mapez/element-core";
import {
  FeatureGroup,
  LayerGroup,
  Map as LeafletMap,
  type DivOverlayOptions,
  type LatLngExpression,
  type Layer,
  type Popup,
  Tooltip,
} from "leaflet";
import { ownOverlay } from "../internal/leaflet-events.js";
import { memberOf } from "../internal/member-of.js";
import { parsePoint } from "../internal/parsers.js";
import { targetOf } from "../internal/protocol.js";
import { ContentElement } from "./content-element.js";
import { LayerElement } from "./layer-element.js";

/** A layer the overlay is bound to, or the map it stands alone in. */
type OverlaySource = Layer | LeafletMap;

/** The overlay events the element listens to, to reflect the overlay opening and closing. */
interface OverlayEvents {
  on(type: "add" | "remove", listener: () => void): unknown;
  off(type: "add" | "remove", listener: () => void): unknown;
}

/**
 * The base class of {@link PopupElement} and {@link TooltipElement},
 * mirroring Leaflet's `DivOverlay`.
 *
 * Inside a layer element, such as a {@link MarkerElement}, the overlay is
 * bound to that element's layer, which opens it as Leaflet does: a popup on
 * click, a tooltip on hover. Directly inside a {@link MapElement} or
 * {@link PaneElement}, it stands alone at its `latlng`.
 *
 * Inside a {@link FeatureGroupElement} or {@link GeoJSONElement}, it is bound to
 * all layers of the group, and opens on the one that was clicked or hovered.
 * When opened in another way, it opens on the first layer.
 *
 * The element's children are the overlay's content, see {@link ContentElement}.
 * With {@link contentOf}, a function gives the content for each layer instead.
 *
 * The `open` attribute opens the overlay and its removal closes it, like
 * `<details open>`. When Leaflet opens or closes the overlay, such as on a
 * click or with the close button, the element sets or removes `open` to
 * match. An overlay stays open when its layer or map is replaced. One of a
 * group closes then, unless it has a `latlng`.
 *
 * `latlng`, `offset`, `open` and `contentOf` update the existing overlay; `pane`,
 * `interactive`, `attribution`, `bubbling-pointer-events` and
 * `leaflet-class-name` replace it.
 *
 * @typeParam T - The Leaflet overlay the element manages.
 */
export abstract class DivOverlayElement<
  T extends Popup | Tooltip = Popup | Tooltip,
> extends ContentElement<T> {
  /**
   * Attribute `latlng`: `"lat, lng"`. Where a standalone overlay opens, which
   * it needs; a bound overlay opens there instead of at its layer.
   */
  declare latLng: LatLngExpression | undefined;
  /** Attribute `open`: whether the overlay is open. Reflects Leaflet opening and closing it. */
  declare open: boolean | undefined;
  /** Attribute `offset`: `"x, y"` in pixels. */
  declare offset: DivOverlayOptions["offset"];
  /** Attribute `pane`: the map pane to show the overlay in. */
  declare pane: DivOverlayOptions["pane"];
  /** Attribute `interactive`: whether the overlay listens to pointer events. */
  declare interactive: DivOverlayOptions["interactive"];
  /** Attribute `attribution`: HTML that the attribution control shows while the overlay is open. */
  declare attribution: DivOverlayOptions["attribution"];
  /**
   * Attribute `bubbling-pointer-events`: whether the map gets the events of an
   * `interactive` overlay too, when the layer that it is bound to listens to
   * them. Clicks in a popup never reach the map.
   *
   * @defaultValue `true`
   */
  declare bubblingPointerEvents: DivOverlayOptions["bubblingPointerEvents"];
  /**
   * Attribute `leaflet-class-name`: Leaflet's `className` option, renamed
   * because `className` is an `Element` property.
   */
  declare leafletClassName: DivOverlayOptions["className"];
  /**
   * Property only: gives the content for the layer that the overlay opens on,
   * instead of the children. It is for a group, whose layers share the overlay.
   * A layer of GeoJSON has its `feature`.
   *
   * A string is shown as text. Give a node for anything else, and make it from
   * text that you trust.
   *
   * @example
   * ```ts
   * popup.contentOf = ({ feature }) => feature?.properties?.name;
   * ```
   */
  declare contentOf: ((layer: Layer) => string | Node | null | undefined) | undefined;

  static {
    defineOptions<DivOverlayElement, Popup | Tooltip>(this, {
      latLng: {
        parse: parseLatLng,
        attribute: "latlng",
        option: false,
        update: (overlay, latLng) => overlay.setLatLng(latLng),
      },
      open: { parse: parseBoolean, option: false },
      contentOf: { option: false },
      offset: {
        parse: parsePoint,
        update: (overlay, offset) => {
          overlay.options.offset = offset;
          overlay.update();
        },
      },
      pane: { parse: parseString },
      interactive: { parse: parseBoolean },
      attribution: { parse: parseString },
      bubblingPointerEvents: { parse: parseBoolean },
      leafletClassName: { parse: parseString, option: "className" },
    });
  }

  #source: OverlaySource | undefined;
  /** The children, in the element that shows them. */
  #children: HTMLElement | undefined;
  /** Whether it has to open once its layer is on the map, or the group that it is in has one. */
  #isWaiting = false;
  readonly #stopWaiting = (): void => {
    const overlay = this.leaflet;
    if (this.#isWaiting && overlay) {
      this.#openOnSource(overlay);
    }
  };
  readonly #reflectState = (): void => {
    // Wait for the current work to finish: a layer or map being replaced
    // closes the overlay before the element opens a new one, and an overlay
    // that opens while it is created is not yet the element's.
    queueMicrotask(() => {
      const overlay = this.leaflet;
      if (overlay && overlay.isOpen() !== (this.open === true)) {
        this.toggleAttribute("open", overlay.isOpen());
      }
    });
  };
  readonly #contentObserver = new MutationObserver(() => {
    this.leaflet?.update();
  });

  /**
   * Creates the overlay with the element's options.
   *
   * @returns The new overlay, without content.
   */
  protected abstract createOverlay(): T;

  /**
   * Binds the overlay to a layer, as Leaflet's `bindPopup` or `bindTooltip`.
   *
   * @param layer - The layer to bind to.
   * @param overlay - The overlay.
   */
  protected abstract bindTo(layer: Layer, overlay: T): void;

  /**
   * Unbinds the overlay from a layer.
   *
   * @param layer - The layer it is bound to.
   */
  protected abstract unbindFrom(layer: Layer): void;

  /**
   * Opens the overlay bound to a layer.
   *
   * @param layer - The layer it is bound to.
   * @param latLng - Where to open it, or `undefined` for the layer's position.
   */
  protected abstract openOnLayer(layer: Layer, latLng: LatLngExpression | undefined): void;

  /**
   * Sets an option; `open` opens or closes the existing overlay, and
   * `contentOf` changes what is in it.
   *
   * @param property - The option's property name.
   * @param value - The new value, or `undefined` to unset it.
   * @internal
   */
  override setOption(property: string, value: unknown): void {
    if (property !== "open" && property !== "contentOf") {
      super.setOption(property, value);
      return;
    }
    this.storeOption(property, value);
    if (property === "contentOf") {
      this.#fill(this.leaflet);
      return;
    }
    const open = value === true;
    if (this.hasAttribute("open") !== open) {
      // Reflect the property; this calls back here with the same state.
      this.toggleAttribute("open", open);
      return;
    }
    const overlay = this.leaflet;
    if (overlay) {
      this.#applyOpen(overlay);
    }
  }

  /**
   * Creates the overlay, with its content and its `latlng`.
   *
   * @returns The overlay, or `undefined` without a parent layer or map, or
   * without a `latlng` when standalone.
   */
  protected override attach(): T | undefined {
    const source = this.#parentSource();
    const { latLng } = this;
    if (!source || (source instanceof LeafletMap && latLng === undefined)) {
      return undefined;
    }
    const content = this.takeContent();
    const overlay = this.createOverlay();
    ownOverlay(overlay, this);
    this.#children = content;
    this.#source = source;
    this.#fill(overlay);
    if (latLng !== undefined) {
      overlay.setLatLng(latLng);
    }
    // Listen first: binding can open the overlay, as with a permanent tooltip.
    const events: OverlayEvents = overlay;
    events.on("add", this.#reflectState);
    events.on("remove", this.#reflectState);
    this.#contentObserver.observe(content, { childList: true, subtree: true, characterData: true });
    if (!(source instanceof LeafletMap)) {
      source.on("add", this.#stopWaiting);
    }
    if (source instanceof FeatureGroup) {
      source.on("layeradd", this.#stopWaiting);
    }
    return overlay;
  }

  /**
   * Binds the overlay to the parent layer, opens it if `open` is set, and
   * dispatches `leaflet-ready`.
   *
   * @param overlay - The new overlay.
   */
  protected override announce(overlay: T): void {
    const source = this.#source;
    if (source && !(source instanceof LeafletMap)) {
      this.bindTo(source, overlay);
    }
    // In one of the events of opening it, the page can have removed the element.
    const isThere = (): boolean => this.leaflet === overlay;
    if (
      isThere() &&
      (this.open === true || (overlay instanceof Tooltip && overlay.options.permanent))
    ) {
      this.#openOnSource(overlay);
    }
    if (isThere()) {
      super.announce(overlay);
    }
  }

  /**
   * Closes the overlay, unbinds it, and takes the content back.
   *
   * @param overlay - The overlay to remove.
   */
  protected override detach(overlay: T): void {
    const events: OverlayEvents = overlay;
    events.off("add", this.#reflectState);
    events.off("remove", this.#reflectState);
    this.#contentObserver.disconnect();
    overlay.close();
    const source = this.#source;
    if (source && !(source instanceof LeafletMap)) {
      this.unbindFrom(source);
    }
    if (source && !(source instanceof LeafletMap)) {
      source.off("add", this.#stopWaiting);
    }
    if (source instanceof FeatureGroup) {
      source.off("layeradd", this.#stopWaiting);
      if (!this.#isWaiting && this.latLng === undefined) {
        // The layer that it was open on is gone, and the first one is not meant.
        this.toggleAttribute("open", false);
      }
    }
    this.returnContent();
    this.#isWaiting = false;
    this.#children = undefined;
    this.#source = undefined;
  }

  /**
   * Checks the overlay is still bound to the parent's layer, or in the
   * parent's map.
   *
   * @returns Whether to keep the overlay.
   */
  protected override isCurrent(): boolean {
    return this.#parentSource() === this.#source;
  }

  #applyOpen(overlay: T): void {
    if (this.open === true) {
      this.#openOnSource(overlay);
    } else {
      this.#isWaiting = false;
      overlay.close();
    }
  }

  #openOnSource(overlay: T): void {
    const source = this.#source;
    if (overlay.isOpen() || !source) {
      return;
    }
    if (source instanceof LeafletMap) {
      overlay.openOn(source);
    } else {
      this.openOnLayer(source, this.latLng);
      if (source instanceof FeatureGroup && !overlay.isOpen()) {
        // Leaflet tries the layer that it was open on last, which can be gone. Bound again, the
        // overlay opens on the first layer.
        this.unbindFrom(source);
        this.bindTo(source, overlay);
        this.openOnLayer(source, this.latLng);
      }
    }
    this.#isWaiting = !overlay.isOpen();
  }

  /** Shows the content: that of `contentOf`, or else the children. */
  #fill(overlay: T | undefined): void {
    const children = this.#children;
    if (!overlay || !children) {
      return;
    }
    const group = this.#source;
    const isBound = group && !(group instanceof LeafletMap);
    overlay.setContent(
      this.contentOf && isBound
        ? (layer: Layer) => {
            const content = document.createElement("div");
            const member = group instanceof LayerGroup ? memberOf(group, layer) : layer;
            content.append(this.contentOf?.(member) ?? "");
            return content;
          }
        : children,
    );
  }

  #parentSource(): OverlaySource | undefined {
    const parent = this.parentElement;
    const layer = parent instanceof LayerElement ? parent.leaflet : undefined;
    if (layer && (layer instanceof FeatureGroup || !(layer instanceof LayerGroup))) {
      return layer;
    }
    // A plain group does not get the events of its layers, so nothing would open there.
    const { group, map } = targetOf(this) ?? {};
    return group && !map?.hasLayer(group) ? undefined : map;
  }
}
