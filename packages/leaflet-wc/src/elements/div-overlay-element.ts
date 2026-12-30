import {
  Map as LeafletMap,
  type DivOverlayOptions,
  type LatLngExpression,
  type Layer,
  type Popup,
  type Tooltip,
} from "leaflet";
import { defineOptions } from "../internal/options.js";
import { parseBoolean, parseLatLng, parsePoint, parseString } from "../internal/parsers.js";
import { isLayerParent, LAYER_TARGET } from "../internal/protocol.js";
import { LayerElement } from "./layer-element.js";
import { LeafletElement } from "./leaflet-element.js";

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
 * The element's children are the overlay's content. They move into the
 * overlay while it exists, so changes to them show, and come back when it is
 * removed. To replace the content, use {@link replaceChildren},
 * {@link textContent}, {@link innerHTML} or {@link innerText}, and `append` to
 * add to it. {@link removeChild}, {@link insertBefore} and
 * {@link replaceChild} change single children, as React does. Members that
 * look for children, such as `firstChild`, `children` and `querySelector`, do
 * not find the content while it is in the overlay.
 *
 * The `open` attribute opens the overlay and its removal closes it, like
 * `<details open>`. When Leaflet opens or closes the overlay, such as on a
 * click or with the close button, the element sets or removes `open` to
 * match. An overlay stays open when its layer or map is replaced.
 *
 * `latlng`, `offset` and `open` update the existing overlay; `pane`,
 * `interactive` and `leaflet-class-name` replace it.
 *
 * @typeParam T - The Leaflet overlay the element manages.
 */
export abstract class DivOverlayElement<
  T extends Popup | Tooltip = Popup | Tooltip,
> extends LeafletElement<T> {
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
  /**
   * Attribute `leaflet-class-name`: Leaflet's `className` option, renamed
   * because `className` is an `Element` property.
   */
  declare leafletClassName: DivOverlayOptions["className"];

  static {
    defineOptions<DivOverlayElement, Popup | Tooltip>(this, {
      latLng: {
        parse: parseLatLng,
        attribute: "latlng",
        option: false,
        update: (overlay, latLng) => overlay.setLatLng(latLng),
      },
      open: { parse: parseBoolean, option: false },
      offset: {
        parse: parsePoint,
        update: (overlay, offset) => {
          overlay.options.offset = offset;
          overlay.update();
        },
      },
      pane: { parse: parseString },
      interactive: { parse: parseBoolean },
      leafletClassName: { parse: parseString, option: "className" },
    });
  }

  #source: OverlaySource | undefined;
  #content: HTMLDivElement | undefined;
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
  readonly #childObserver = new MutationObserver(() => {
    if (this.#content && this.hasChildNodes()) {
      this.#content.append(...this.childNodes);
    }
  });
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
   * Replaces the content, also while it is in the overlay.
   *
   * @param nodes - The new content: nodes, or strings for text.
   */
  override replaceChildren(...nodes: (Node | string)[]): void {
    if (this.#content) {
      this.#dropAdded();
      this.#content.replaceChildren(...nodes);
    } else {
      super.replaceChildren(...nodes);
    }
  }

  /**
   * Removes a child, also while it is in the overlay.
   *
   * @param child - The child to remove.
   * @returns The child.
   */
  override removeChild<C extends Node>(child: C): C {
    const content = this.#contentWith(child);
    return content ? content.removeChild(child) : super.removeChild(child);
  }

  /**
   * Puts a node before a child, also while that is in the overlay.
   *
   * @param node - The node to add.
   * @param child - The child after it, or `null` to add the node at the end.
   * @returns The node.
   */
  override insertBefore<C extends Node>(node: C, child: Node | null): C {
    const content = this.#contentWith(child);
    return content ? content.insertBefore(node, child) : super.insertBefore(node, child);
  }

  /**
   * Replaces a child, also while it is in the overlay.
   *
   * @param node - The new child.
   * @param child - The child to replace.
   * @returns The replaced child.
   */
  override replaceChild<C extends Node>(node: Node, child: C): C {
    const content = this.#contentWith(child);
    return content ? content.replaceChild(node, child) : super.replaceChild(node, child);
  }

  /** The text of the content, also while it is in the overlay. Setting it replaces the content. */
  override get textContent(): string {
    return (this.#content?.textContent ?? "") + super.textContent;
  }

  override set textContent(text: string | null) {
    if (this.#content) {
      this.#dropAdded();
      this.#content.textContent = text;
    } else {
      super.textContent = text;
    }
  }

  /** The HTML of the content, also while it is in the overlay. Setting it replaces the content. */
  override get innerHTML(): string {
    return (this.#content?.innerHTML ?? "") + super.innerHTML;
  }

  override set innerHTML(html: string) {
    if (this.#content) {
      this.#dropAdded();
      this.#content.innerHTML = html;
    } else {
      super.innerHTML = html;
    }
  }

  /**
   * The text of the content as it is shown, also while it is in the overlay.
   * Setting it replaces the content, with a `<br>` for each line break.
   */
  override get innerText(): string {
    return (this.#content?.innerText ?? "") + super.innerText;
  }

  override set innerText(text: string) {
    if (this.#content) {
      this.#dropAdded();
      this.#content.innerText = text;
    } else {
      super.innerText = text;
    }
  }

  /** Starts watching for new children. Called by the browser. */
  override connectedCallback(): void {
    this.#childObserver.observe(this, { childList: true });
    super.connectedCallback();
  }

  /** Closes the overlay. Called by the browser. */
  override disconnectedCallback(): void {
    this.#childObserver.disconnect();
    super.disconnectedCallback();
  }

  /**
   * Sets an option; `open` opens or closes the existing overlay.
   *
   * @param property - The option's property name.
   * @param value - The new value, or `undefined` to unset it.
   * @internal
   */
  override setOption(property: string, value: unknown): void {
    if (property !== "open") {
      super.setOption(property, value);
      return;
    }
    this.storeOption(property, value);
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
   * Creates the overlay, binds it to the parent layer or puts it at its
   * `latlng`, and opens it if `open` is set.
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
    const content = document.createElement("div");
    content.append(...this.childNodes);
    const overlay = this.createOverlay();
    overlay.setContent(content);
    if (latLng !== undefined) {
      overlay.setLatLng(latLng);
    }
    // Listen first: binding can open the overlay, as with a permanent tooltip.
    const events: OverlayEvents = overlay;
    events.on("add", this.#reflectState);
    events.on("remove", this.#reflectState);
    this.#source = source;
    this.#content = content;
    this.#contentObserver.observe(content, { childList: true, subtree: true, characterData: true });
    if (!(source instanceof LeafletMap)) {
      this.bindTo(source, overlay);
    }
    if (this.open === true) {
      this.#applyOpen(overlay);
    }
    return overlay;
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
    if (this.#content) {
      // Before what was added just now, and is not in the overlay yet.
      this.prepend(...this.#content.childNodes);
    }
    this.#source = undefined;
    this.#content = undefined;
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

  /** The content in the overlay, if a node is a child of it. */
  #contentWith(child: Node | null): HTMLDivElement | undefined {
    return child?.parentNode === this.#content ? this.#content : undefined;
  }

  /** Removes children that were added just now, and are not in the overlay yet. */
  #dropAdded(): void {
    super.replaceChildren();
  }

  #applyOpen(overlay: T): void {
    const source = this.#source;
    if (this.open !== true) {
      overlay.close();
    } else if (overlay.isOpen() || !source) {
      return;
    } else if (source instanceof LeafletMap) {
      overlay.openOn(source);
    } else {
      this.openOnLayer(source, this.latLng);
    }
  }

  #parentSource(): OverlaySource | undefined {
    const parent = this.parentElement;
    if (parent instanceof LayerElement) {
      return parent.leaflet;
    }
    return isLayerParent(parent) ? parent[LAYER_TARGET]()?.map : undefined;
  }
}
