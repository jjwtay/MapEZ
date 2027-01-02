import { defineOptions, parseNumber, parseString, syncChildren } from "@mapez/element-core";
import type { Renderer, RendererOptions } from "leaflet";
import { isSameTarget, LAYER_TARGET, type LayerTarget, targetOf } from "../internal/protocol.js";
import { LeafletElement } from "./leaflet-element.js";

/**
 * The base class of the elements for renderers, mirroring Leaflet's `Renderer`:
 * {@link CanvasRendererElement} and {@link SVGRendererElement}. A renderer draws
 * the shapes and the GeoJSON that are in it, also in a group. A shape with a
 * `renderer` of its own keeps that one.
 *
 * It goes where a layer can be: in a {@link MapElement}, a {@link PaneElement} or
 * a {@link GroupElement}. Other layers in it, such as markers, are as if they
 * were directly in its parent. Panes and controls cannot be in it.
 *
 * It is no layer element, so it has no `hidden` and no `layer-name`. Use a group
 * for that, in the renderer or around it.
 *
 * @example
 * An element for a renderer of your own, such as of a plugin:
 *
 * ```ts
 * class SketchElement extends RendererElement<SketchRenderer> {
 *   protected override createRenderer(): SketchRenderer {
 *     return new SketchRenderer(this.leafletOptions<RendererOptions>());
 *   }
 * }
 * customElements.define("sketch-renderer", SketchElement);
 * ```
 *
 * @typeParam T - The Leaflet renderer the element manages.
 */
export abstract class RendererElement<T extends Renderer = Renderer> extends LeafletElement<T> {
  /**
   * Attribute `padding`: how much to draw around what the map shows, as a part of
   * its size. With more, shapes are there sooner when a user drags the map.
   *
   * @defaultValue `0.1`
   */
  declare padding: RendererOptions["padding"];
  /** Attribute `pane`: used only when the element is not in a `<leaflet-pane>`. */
  declare pane: RendererOptions["pane"];

  static {
    defineOptions<RendererElement, Renderer>(this, {
      padding: { parse: parseNumber },
      pane: { parse: parseString },
    });
  }

  #target: LayerTarget | undefined;

  /**
   * Creates the renderer, without adding it to a map.
   *
   * @returns The renderer.
   */
  protected abstract createRenderer(): T;

  /**
   * Where child layers should add themselves: where this element is, drawn by its
   * renderer.
   *
   * @returns The target, or `undefined` while the element is not in a map.
   * @internal
   */
  [LAYER_TARGET](): LayerTarget | undefined {
    const { leaflet: renderer } = this;
    return this.#target && renderer && { ...this.#target, pane: this.#pane, renderer };
  }

  /**
   * The options to pass to Leaflet, with `pane` set to the parent pane's name
   * when the element is in a `<leaflet-pane>`.
   *
   * @typeParam O - The Leaflet options type.
   * @returns The options.
   */
  protected override leafletOptions<O extends object>(): Partial<O> {
    const options = super.leafletOptions<O>();
    const pane = this.#pane;
    return pane === undefined ? options : { ...options, pane };
  }

  /**
   * Creates the renderer, and adds it to the parent's map.
   *
   * @returns The new renderer, or `undefined` when the element is not in a map.
   */
  protected override attach(): T | undefined {
    this.#target = targetOf(this);
    if (!this.#target) {
      return undefined;
    }
    const renderer = this.createRenderer();
    // Not to a group, whose layers are those that its elements have.
    this.#target.map.addLayer(renderer);
    return renderer;
  }

  /**
   * Removes the renderer from its map.
   *
   * @param renderer - The renderer to remove.
   */
  protected override detach(renderer: T): void {
    this.#target = undefined;
    renderer.remove();
  }

  /**
   * Checks the renderer is still in the parent's map, pane and group.
   *
   * @returns Whether to keep the renderer.
   */
  protected override isCurrent(): boolean {
    return isSameTarget(targetOf(this), this.#target);
  }

  /** Brings the layers in it up to date. */
  protected override afterSync(): void {
    syncChildren(this);
  }

  get #pane(): string | undefined {
    return this.#target?.pane ?? this.pane;
  }
}
