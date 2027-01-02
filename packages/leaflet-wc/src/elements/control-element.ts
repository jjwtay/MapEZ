import { defineOptions, parseEnum } from "@mapez/element-core";
import type { Control, ControlOptions, LeafletMap } from "leaflet";
import type { OwnControl } from "../internal/own-controls.js";
import { isLayerParent, LAYER_TARGET } from "../internal/protocol.js";
import { ContentElement } from "./content-element.js";

/**
 * The base class of the elements for controls, mirroring Leaflet's `Control`.
 * A control element adds its control to the {@link MapElement} that it is
 * directly inside of. Removing the element removes the control.
 *
 * Controls in the same corner have the order of their elements: from top to
 * bottom in the top corners, and from bottom to top in the bottom ones, where
 * Leaflet puts the first control in the corner too.
 *
 * `position` moves the existing control. Other options replace it, unless the
 * element says otherwise.
 *
 * @example
 * A control of your own, for a class that extends Leaflet's `Control`:
 *
 * ```ts
 * class CompassElement extends ControlElement<Compass> {
 *   protected override createControl(): Compass {
 *     return new Compass(this.leafletOptions<ControlOptions>());
 *   }
 * }
 * customElements.define("my-compass", CompassElement);
 * ```
 *
 * @typeParam T - The Leaflet control the element manages.
 */
export abstract class ControlElement<T extends Control = Control> extends ContentElement<T> {
  /**
   * Attribute `position`: the corner of the map, `topleft`, `topright`,
   * `bottomleft` or `bottomright`. Each control of Leaflet has its own default.
   */
  declare position: ControlOptions["position"];

  static {
    defineOptions<ControlElement, Control>(this, {
      position: {
        parse: parseEnum("topleft", "topright", "bottomleft", "bottomright"),
        update: (control, position) => control.setPosition(position),
      },
    });
  }

  #map: LeafletMap | undefined;

  /**
   * Creates the control, without adding it to a map.
   *
   * @returns The new control.
   */
  protected abstract createControl(): T;

  /**
   * The control that a map has on its own, if this element takes its place.
   *
   * @internal
   */
  protected get ownControl(): OwnControl<T> | undefined {
    return undefined;
  }

  /**
   * The map that the control is on.
   *
   * @internal
   */
  protected get targetMap(): LeafletMap | undefined {
    return this.#map;
  }

  /**
   * Sets an option, and keeps the order of the controls in the corner.
   *
   * @param property - The option's property name.
   * @param value - The new value, or `undefined` to unset it.
   * @internal
   */
  override setOption(property: string, value: unknown): void {
    super.setOption(property, value);
    if (property === "position" && this.leaflet) {
      this.#sort(this.leaflet);
    }
  }

  /**
   * Creates the control and adds it to the parent map.
   *
   * @returns The new control, or `undefined` when the element is not directly in a map.
   */
  protected override attach(): T | undefined {
    const map = this.#parentMap();
    if (!map) {
      return undefined;
    }
    const control = this.createControl();
    this.#map = map;
    this.ownControl?.replace(map, control);
    map.addControl(control);
    this.#sort(control);
    return control;
  }

  /**
   * Removes the control from its map.
   *
   * @param control - The control to remove.
   */
  protected override detach(control: T): void {
    control.remove();
    if (this.#map) {
      this.ownControl?.restore(this.#map, control);
    }
    this.#map = undefined;
  }

  /**
   * Checks the control is still in the parent map.
   *
   * @returns Whether to keep the control.
   */
  protected override isCurrent(): boolean {
    return this.#parentMap() === this.#map;
  }

  /** Puts the control before those of the elements after this one, which are there already. */
  #sort(control: T): void {
    const container = control.getContainer();
    for (let next = this.nextElementSibling; next; next = next.nextElementSibling) {
      const other = next instanceof ControlElement ? containerOf(next) : undefined;
      if (container && other && other.parentElement === container.parentElement) {
        if (control.getPosition().startsWith("bottom")) {
          other.after(container);
        } else {
          other.before(container);
        }
        return;
      }
    }
  }

  /** The map that this element is directly in, and not in one of its panes or groups. */
  #parentMap(): LeafletMap | undefined {
    const parent = this.parentElement;
    const target = isLayerParent(parent) ? parent[LAYER_TARGET]() : undefined;
    return target?.pane === undefined && !target?.group ? target?.map : undefined;
  }
}

const containerOf = ({ leaflet }: ControlElement): HTMLElement | undefined =>
  leaflet?.getContainer();
