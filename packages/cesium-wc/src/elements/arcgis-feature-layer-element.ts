import {
  type ArcGISFeatureLayer,
  type ArcGISFeatureOptions,
  ArcGISFeatures,
  loadFeatureLayer,
  type LoginNeeded,
  RefusedError,
} from "@mapez/arcgis-client";
import type { FeatureStyle, ShapeFeature } from "@mapez/client-core";
import {
  defineOptions,
  keepObject,
  namesIn,
  parseBoolean,
  parseNumber,
  parseRecord,
  parseString,
} from "@mapez/element-core";
import type { NoHit } from "@mapez/interactions";
import type { LatLngAlt } from "@mapez/mapi";
import { type Cartesian2, type CesiumWidget, Credit } from "cesium";
import { DescribedService } from "../internal/described-service.js";
import { type FeatureOverlay, GlobeCanvas } from "../internal/globe/feature-overlay.js";
import { htmlOf } from "../internal/html-of.js";
import type {
  HitTestContext,
  InteractionPosition,
  LayerPlace,
} from "../internal/interactions/types.js";
import { LoginNeeds } from "../internal/login-needs.js";
import { LayerElement } from "./layer-element.js";

/** The degrees of longitude that a pixel has at the zoom 0. */
const FIRST_RESOLUTION = 360 / 256;

/** The options that decide which features there are. */
const ASKED: ReadonlySet<string> = new Set(["where", "fields", "params"]);
/** The options that decide from how far away they are shown. */
const ZOOMS: ReadonlySet<string> = new Set(["minZoom", "maxZoom"]);

/**
 * `<cesium-arcgis-feature-layer>`: the features of ArcGIS as shapes, which the
 * browser draws on a canvas over the globe. Needs a `url`: that of a layer of a
 * feature service, such as `…/FeatureServer/0`, or of a layer of a map service.
 *
 * It loads the features that the camera sees once that is still, and keeps
 * them. Shapes come with as many details as can be seen, also in a view to the
 * horizon. They look as the service wants it, or as `styleOf` says.
 *
 * The canvas is above all that CesiumJS draws, so mountains, buildings and
 * entities do not hide the features. What is beyond the horizon is not drawn.
 * On a globe with terrain, the corners of the shapes are on the ground.
 *
 * The layer knows what is under the pointer without asking the server, so it
 * has all events at once, also `pointermove` and `dblclick`. The `hit` is a
 * list of {@link ShapeFeature}, the topmost first. Where there are none, the
 * event goes on to the layers below.
 *
 * When the server wants a login, the element dispatches the event
 * `cesium-login-needed`, as {@link ArcGISServiceLayerElement} does. Errors are
 * in the console, or go to the `errorEvent` of the element's `cesium` if that
 * has a listener.
 *
 * @typeParam Hit - What `hitTest` gives, for a class that has its own.
 *
 * @example
 * ```html
 * <cesium-arcgis-feature-layer
 *   url="https://gis.example/arcgis/rest/services/Roads/FeatureServer/0"
 *   where="lanes > 2"
 * ></cesium-arcgis-feature-layer>
 * ```
 */
export class ArcGISFeatureLayerElement<Hit = readonly ShapeFeature[]> extends LayerElement<
  FeatureOverlay,
  Hit
> {
  /** The element's tag name. */
  static readonly elementName: string = "cesium-arcgis-feature-layer";

  /** Attribute `url`: the address of the layer, with its number. */
  declare url: string | undefined;
  /**
   * Attribute `where`: which features to show, as a condition of SQL, such as
   * `population > 1000`. By default, all of them.
   */
  declare where: string | undefined;
  /**
   * Attribute `fields`: the fields that features have as their properties,
   * separated by commas. Fewer of them load faster. The id and what the symbols
   * depend on are always there. By default, all of them.
   */
  declare fields: string | undefined;
  /**
   * Attribute `params`: other parameters for the requests, as a JSON object,
   * such as `time`.
   */
  declare params: ArcGISFeatureOptions["params"];
  /**
   * Attribute `max-features`: how many features to load at most for a part of
   * the map, which is a square of 256 to 512 pixels on most maps. When there are
   * more, the layer shows only some of them and has an error that says so.
   *
   * @defaultValue `5000`
   */
  declare maxFeatures: number | undefined;
  /**
   * Attribute `tolerance`: how close the pointer has to be to a point or a
   * line, in pixels.
   *
   * @defaultValue `3`
   */
  declare tolerance: number | undefined;
  /**
   * How a feature is drawn. It gets the feature, and the style that the service
   * has for it, and gives a {@link FeatureStyle}, or `undefined` to leave the
   * feature out. By default, it is the style of the service.
   *
   * @example
   * ```ts
   * layer.styleOf = ({ properties }, style) => ({
   *   ...style,
   *   stroke: properties.closed ? "red" : "gray",
   * });
   * ```
   */
  declare styleOf:
    | ((feature: ShapeFeature, style: FeatureStyle | undefined) => FeatureStyle | undefined)
    | undefined;
  /**
   * Attribute `opacity`: how much of the layer is seen, from `0` to `1`.
   *
   * @defaultValue `1`
   */
  declare opacity: number | undefined;
  /**
   * Attribute `min-zoom`: the first zoom that features are shown at. A view to
   * the horizon has several: that of a place depends on how far away it is.
   */
  declare minZoom: number | undefined;
  /** Attribute `max-zoom`: the last zoom that features are shown at. */
  declare maxZoom: number | undefined;
  /**
   * Attribute `continuous`: whether to draw in each frame while the camera
   * moves. With `false`, the layer is hidden until the camera is still.
   *
   * @defaultValue It draws as long as that is fast
   */
  declare continuous: boolean | undefined;
  /**
   * Attribute `attribution`: where the data is from, as HTML. It is shown on
   * the map.
   *
   * @defaultValue What the service says
   */
  declare attribution: string | undefined;

  static {
    defineOptions<ArcGISFeatureLayerElement, FeatureOverlay>(this, {
      url: { parse: parseString, option: false },
      where: { parse: parseString, option: false, update: keepObject, reset: keepObject },
      fields: { parse: parseString, option: false, update: keepObject, reset: keepObject },
      params: { parse: parseRecord, option: false, update: keepObject, reset: keepObject },
      maxFeatures: { parse: parseNumber, option: false },
      tolerance: { parse: parseNumber, option: false, update: keepObject, reset: keepObject },
      styleOf: { option: false, update: keepObject, reset: keepObject },
      opacity: {
        parse: parseNumber,
        option: false,
        update: ({ canvas }, opacity) => {
          canvas.style.opacity = String(opacity);
        },
        reset: ({ canvas }) => {
          canvas.style.opacity = "1";
        },
      },
      minZoom: { parse: parseNumber, option: false, update: keepObject, reset: keepObject },
      maxZoom: { parse: parseNumber, option: false, update: keepObject, reset: keepObject },
      continuous: { parse: parseBoolean, option: false, update: keepObject, reset: keepObject },
      attribution: { parse: parseString, option: false, update: keepObject, reset: keepObject },
    });
  }

  /** What the element draws with. It is its `cesium` too. */
  #canvas: GlobeCanvas | undefined;
  /** What the server says about the layer. */
  #service: DescribedService<ArcGISFeatureLayer> | undefined;
  #description: ArcGISFeatureLayer | undefined;
  #credit: Credit | undefined;
  readonly #login = new LoginNeeds(this);

  /**
   * Why the layer shows nothing, if that is because its server wants a login.
   * As the `detail` of the event `cesium-login-needed`, until there is another
   * login with {@link logIn}.
   */
  get loginNeeded(): LoginNeeded | undefined {
    return this.#login.current;
  }

  /**
   * Sets an option and applies it to the layer.
   *
   * @param property - The option's property name.
   * @param value - The new value, or `undefined` to restore the default.
   * @internal
   */
  override setOption(property: string, value: unknown): void {
    super.setOption(property, value);
    if (ASKED.has(property)) {
      this.refresh();
    } else if (ZOOMS.has(property)) {
      this.#canvas?.review();
    } else if (property === "styleOf") {
      this.#canvas?.redraw();
    } else if (property === "attribution") {
      this.#attribute(this.widget);
    }
  }

  // What is where ------------------------------------------------------------

  /**
   * The features at a pixel.
   *
   * @param point - The pixel on the canvas.
   * @param _context - Where the event is.
   * @returns The features, the topmost first, or `undefined` for none.
   */
  override hitTest(
    point: Cartesian2,
    _context: HitTestContext,
  ): Hit | NoHit | PromiseLike<Hit | NoHit>;
  override hitTest(point: Cartesian2): unknown {
    const features = this.#canvas?.featuresNear(point, this.tolerance) ?? [];
    return features.length > 0 ? features : undefined;
  }

  /**
   * Says whether there is a feature at a place, unless the element has another
   * `hitTest`.
   *
   * @param _layer - The layer.
   * @param position - The place.
   * @returns Whether there is one.
   */
  protected override isThereAt(
    _layer: FeatureOverlay,
    { containerPoint }: InteractionPosition,
  ): boolean | undefined {
    return this.hitTest === ArcGISFeatureLayerElement.prototype.hitTest && this.#canvas
      ? this.#canvas.featuresNear(containerPoint, this.tolerance).length > 0
      : undefined;
  }

  /**
   * The features at a place, as they are drawn. It asks no server. There are
   * none where the camera does not see the place.
   *
   * @param latlng - The place.
   * @returns The features, the topmost first. An empty list is for none.
   *
   * @example
   * ```ts
   * const [topmost] = layer.featuresAt({ lat: 39, lng: -98 });
   * ```
   */
  featuresAt({ lat, lng }: LatLngAlt): readonly ShapeFeature[] {
    return this.#canvas?.featuresAt(lng, lat, this.tolerance) ?? [];
  }

  // What is shown ------------------------------------------------------------

  /**
   * Loads the features again, such as after they have changed on the server. The
   * old ones are shown until the new ones are there.
   */
  refresh(): void {
    const canvas = this.#canvas;
    const layer = this.#description;
    if (!canvas || !layer) {
      return;
    }
    this.#login.reason = undefined;
    const { where, fields, params, maxFeatures } = this;
    const features = new ArcGISFeatures(layer, { where, fields: namesIn(fields), params });
    canvas.show({
      source: features,
      maxFeatures,
      styleOf: (feature) => {
        const style = features.styleOf(feature);
        return this.styleOf ? this.styleOf(feature, style) : style;
      },
      isShownAt: (resolution) => {
        const { minZoom = -Infinity, maxZoom = Infinity } = this;
        const zoom = Math.round(Math.log2(FIRST_RESOLUTION / resolution));
        return (
          zoom >= minZoom && zoom <= maxZoom && features.isShownAt({ crs: "EPSG:4326", resolution })
        );
      },
    });
  }

  /** Asks the server what the layer has, and shows it. */
  async #describe(service: DescribedService<ArcGISFeatureLayer>, canvas: GlobeCanvas) {
    const isCurrent = (): boolean => this.#service === service && this.#canvas === canvas;
    try {
      const description = await service.load();
      if (isCurrent()) {
        this.#description = description;
        this.#attribute(this.widget);
        this.refresh();
      }
    } catch (error) {
      if (isCurrent()) {
        this.#fail(error);
      }
    }
  }

  /** Tells an error. Without the login that the server wants, there is nothing to show. */
  #fail(error: unknown): void {
    const canvas = this.#canvas;
    if (error instanceof RefusedError) {
      canvas?.show(undefined);
      this.#login.reason = error.reason;
      if (this.#login.tell(error.reason)) {
        return;
      }
    }
    canvas?.tell(error);
  }

  /** Says where the data is from. */
  #attribute(widget: CesiumWidget | undefined): void {
    const { copyright = "" } = this.#description ?? {};
    const text = this.attribution ?? htmlOf(copyright);
    const isThere = widget && !widget.isDestroyed();
    if (isThere && this.#credit) {
      widget.creditDisplay.removeStaticCredit(this.#credit);
    }
    this.#credit = text === "" ? undefined : new Credit(text, true);
    if (isThere && this.#credit) {
      widget.creditDisplay.addStaticCredit(this.#credit);
      this.requestRender();
    }
  }

  // The layer ----------------------------------------------------------------

  /** Removes the layer. Called by the browser when the element leaves the document. */
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#close();
  }

  #close(): void {
    this.#service?.close();
    this.#service = undefined;
    this.#description = undefined;
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The layer, or `undefined` without a `url`.
   */
  protected override createLayer(): FeatureOverlay | undefined {
    const { url, opacity = 1 } = this;
    if (this.#service?.url !== url) {
      this.#close();
    }
    if (!url) {
      return undefined;
    }
    this.#service ??= new DescribedService(
      url,
      (address) => loadFeatureLayer(address),
      () => this.rebuild(),
    );
    this.#login.reason = undefined;
    this.#canvas = new GlobeCanvas(
      () => this,
      (error) => this.#fail(error),
    );
    this.#canvas.canvas.style.opacity = String(opacity);
    return this.#canvas;
  }

  /**
   * Adds the canvas to a globe, above those of the elements before this one.
   *
   * @param _layer - The layer.
   * @param widget - The globe.
   */
  protected override addLayer(_layer: FeatureOverlay, widget: CesiumWidget): void {
    if (this.#canvas && this.#service) {
      this.#canvas.add(widget, this.#belowIn(widget));
      this.#attribute(widget);
      void this.#describe(this.#service, this.#canvas);
    }
  }

  /** What the canvas is right above. */
  #belowIn({ canvas }: CesiumWidget): Element {
    for (let at = this.previousElementSibling; at; at = at.previousElementSibling) {
      const below = at instanceof ArcGISFeatureLayerElement ? at.cesium?.canvas : undefined;
      if (below?.parentElement && below.parentElement === canvas.parentElement) {
        return below;
      }
    }
    return canvas;
  }

  /**
   * Removes what says where the data is from.
   *
   * @param _layer - The layer.
   * @param widget - The globe.
   */
  protected override removeLayer(_layer: FeatureOverlay, widget: CesiumWidget): void {
    if (this.#credit) {
      widget.creditDisplay.removeStaticCredit(this.#credit);
    }
  }

  /**
   * Removes the canvas, and stops its requests.
   *
   * @param layer - The layer to remove.
   */
  protected override detach(layer: FeatureOverlay): void {
    super.detach(layer);
    this.#canvas?.remove();
    this.#canvas = undefined;
    this.#credit = undefined;
  }

  /**
   * What decides which layers are above this one.
   *
   * @param layer - The layer.
   * @returns The canvas, which is above all that CesiumJS draws.
   */
  protected override placeOf({ canvas }: FeatureOverlay): LayerPlace {
    return { element: canvas };
  }
}
