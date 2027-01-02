import { defineOptions, parseBoolean, parseNumber, parseString } from "@mapez/element-core";
import { type Layer, LayersControl, type LayersControlOptions } from "leaflet";
import { layersOf } from "../internal/map-layers.js";
import { MATCH_MAP } from "../internal/protocol.js";
import { ControlElement } from "./control-element.js";
import { LayerElement } from "./layer-element.js";

/** A layer in the list. */
interface Entry {
  readonly element: LayerElement;
  readonly layer: Layer;
  readonly name: string;
  readonly isBase: boolean;
}

/** The options that only change the list, and not the control. */
const OF_LIST: ReadonlySet<string> = new Set(["autoZIndex", "sortLayers", "sortFunction"]);

const isSame = (a: Entry | undefined, b: Entry | undefined): boolean =>
  a?.layer === b?.layer && a?.name === b?.name && a?.isBase === b?.isBase;

const hasZIndex = (layer: Layer): layer is Layer & { setZIndex(zIndex: number): unknown } =>
  "setZIndex" in layer && typeof layer.setZIndex === "function";

/** The HTML that shows a text, since Leaflet takes a name for HTML. */
function htmlOf(text: string): string {
  const element = document.createElement("span");
  element.textContent = text;
  return element.innerHTML;
}

/** All layer elements in an element, in the order of the page. */
const layersIn = (root: ParentNode): readonly LayerElement[] =>
  [...root.querySelectorAll("*")].filter((one) => one instanceof LayerElement);

/**
 * `<leaflet-layers-control>`: a Leaflet `LayersControl`, with which users turn
 * layers on and off, in the corner `topright` by default. See
 * {@link ControlElement}.
 *
 * It lists the layer elements and groups of the map that have a
 * {@link LayerElement.layerName}, in the order of the page. Those with
 * {@link LayerElement.baseLayer} are at the top, and only one of them is shown
 * at a time. Names are shown as text, and not as HTML. The list follows the
 * elements when they come, go, move or get another name.
 *
 * When a user turns a layer off, its element gets the attribute `hidden`, and
 * loses it when it is turned on again. So a layer stays off when something else
 * of it changes, and setting `hidden` changes the control.
 *
 * The Leaflet map fires `baselayerchange`, `overlayadd` and `overlayremove`,
 * whose `name` is HTML, as in Leaflet.
 *
 * @example
 * ```html
 * <leaflet-map center="51.505, -0.09" zoom="13">
 *   <leaflet-layers-control></leaflet-layers-control>
 *   <leaflet-tile-layer layer-name="Streets" base-layer url="…"></leaflet-tile-layer>
 *   <leaflet-tile-layer layer-name="Satellite" base-layer hidden url="…"></leaflet-tile-layer>
 *   <leaflet-marker layer-name="Office" latlng="51.5, -0.09"></leaflet-marker>
 * </leaflet-map>
 * ```
 */
export class LayersControlElement extends ControlElement<LayersControl> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-layers-control";

  /** Attribute `collapsed`: whether only an icon is shown until it is used, as by default. */
  declare collapsed: LayersControlOptions["collapsed"];
  /** Attribute `collapse-delay`: how long the list stays open after the pointer has left, in milliseconds. */
  declare collapseDelay: LayersControlOptions["collapseDelay"];
  /**
   * Attribute `leaflet-title`: Leaflet's `title` option, the title of the icon and the
   * label of the list. Renamed because `title` is an `HTMLElement` property.
   */
  declare leafletTitle: LayersControlOptions["title"];
  /**
   * Attribute `auto-z-index`: whether tile layers, images and the like in the
   * list, and in its groups, get a z-index in the order of the page, as by
   * default. It keeps their order in a pane when they are turned on again. An
   * element with a `z-index` keeps its own.
   */
  declare autoZIndex: LayersControlOptions["autoZIndex"];
  /** Attribute `hide-single-base`: whether to leave out the base layers when there is only one. */
  declare hideSingleBase: LayersControlOptions["hideSingleBase"];
  /** Attribute `sort-layers`: whether to sort the list, by name unless there is a `sortFunction`. */
  declare sortLayers: LayersControlOptions["sortLayers"];
  /** Property only: compares two layers, which it gets with their names, to sort the list. */
  declare sortFunction: LayersControlOptions["sortFunction"];

  static {
    defineOptions<LayersControlElement, LayersControl>(this, {
      collapsed: { parse: parseBoolean },
      collapseDelay: {
        parse: parseNumber,
        update: (control, delay) => {
          control.options.collapseDelay = delay;
        },
      },
      leafletTitle: { parse: parseString, option: "title" },
      autoZIndex: { parse: parseBoolean, option: false },
      hideSingleBase: { parse: parseBoolean },
      sortLayers: { parse: parseBoolean, option: false },
      sortFunction: { option: false },
    });
  }

  /** What is in the control. */
  #entries: readonly Entry[] = [];
  #isOutdated = false;
  #stopWatching: (() => void) | undefined;

  /**
   * Sets an option. Those of the list keep the control.
   *
   * @param property - The option's property name.
   * @param value - The new value, or `undefined` to unset it.
   * @internal
   */
  override setOption(property: string, value: unknown): void {
    if (OF_LIST.has(property)) {
      this.storeOption(property, value);
      this.#update();
    } else {
      super.setOption(property, value);
    }
  }

  /**
   * Creates the control with the element's options, and without layers.
   *
   * @returns The new control.
   */
  protected override createControl(): LayersControl {
    // This element sorts and stacks the layers, since Leaflet knows only the HTML of their names,
    // and would override the z-index of their elements.
    const options = { ...this.leafletOptions<LayersControlOptions>(), autoZIndex: false };
    return new LayersControl({}, {}, options);
  }

  /**
   * Creates the control, and lists the layers that there are.
   *
   * @returns The new control, or `undefined` when the element is not directly in a map.
   */
  protected override attach(): LayersControl | undefined {
    const control = super.attach();
    const map = this.targetMap;
    if (control && map) {
      this.#list(control);
      this.#stopWatching = layersOf(map).watch({
        changed: () => this.#update(),
        leaves: (layer) => {
          // So that the control does not say that a user has turned it off.
          control.removeLayer(layer);
          this.#entries = this.#entries.filter((entry) => entry.layer !== layer);
        },
      });
      // Leaflet has changed the map when a click on an input gets here.
      control.getContainer()?.addEventListener("click", () => {
        for (const { element } of this.#entries) {
          element[MATCH_MAP]();
        }
      });
    }
    return control;
  }

  /**
   * Removes the control. The layers stay as they are.
   *
   * @param control - The control to remove.
   */
  protected override detach(control: LayersControl): void {
    this.#stopWatching?.();
    this.#stopWatching = undefined;
    this.#entries = [];
    super.detach(control);
  }

  /** Brings the list up to date, once for all changes of a task. */
  #update(): void {
    if (this.#isOutdated) {
      return;
    }
    this.#isOutdated = true;
    queueMicrotask(() => {
      this.#isOutdated = false;
      if (this.leaflet) {
        this.#list(this.leaflet);
      }
    });
  }

  #list(control: LayersControl): void {
    const found = this.#find();
    const entries = this.sortLayers ? this.#sort(found) : found;
    const before = this.#entries;
    const same = before.findIndex((entry, index) => !isSame(entry, entries[index]));
    const kept = same === -1 ? before.length : same;
    for (const { layer } of before.slice(kept)) {
      control.removeLayer(layer);
    }
    for (const { layer, name, isBase } of entries.slice(kept)) {
      if (isBase) {
        control.addBaseLayer(layer, htmlOf(name));
      } else {
        control.addOverlay(layer, htmlOf(name));
      }
    }
    this.#entries = entries;
    if (this.autoZIndex !== false) {
      this.#stack(found);
    }
  }

  /** The layers with a name, in the order of the page. */
  #find(): readonly Entry[] {
    const map = this.parentElement;
    return (map ? layersIn(map) : []).flatMap((element) => {
      const { leaflet: layer, layerName: name, baseLayer } = element;
      return layer && name ? [{ element, layer, name, isBase: baseLayer === true }] : [];
    });
  }

  #sort(entries: readonly Entry[]): readonly Entry[] {
    const compare = this.sortFunction ?? LayersControl.defaultOptions.sortFunction;
    const sorted = [...entries];
    sorted.sort((a, b) => compare?.(a.layer, b.layer, a.name, b.name) ?? 0);
    return sorted;
  }

  /** Gives the layers, and those in groups, a z-index in the order of the page. */
  #stack(entries: readonly Entry[]): void {
    const elements = new Set(entries.flatMap(({ element }) => [element, ...layersIn(element)]));
    let zIndex = 0;
    for (const element of elements) {
      const { leaflet: layer } = element;
      if (layer && hasZIndex(layer)) {
        const own = element.getOption("zIndex");
        layer.setZIndex(typeof own === "number" ? own : ++zIndex);
      }
    }
  }
}
