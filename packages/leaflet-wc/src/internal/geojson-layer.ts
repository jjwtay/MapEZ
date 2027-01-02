import { GeoJSON, type GeoJSONOptions, type Layer, Marker, Path, type Renderer } from "leaflet";

/** What Leaflet takes as GeoJSON. */
export type GeoJSONInput = ConstructorParameters<typeof GeoJSON>[0];

type PointToLayer = NonNullable<GeoJSONOptions["pointToLayer"]>;

/** Draws GeoJSON, and can have other data and options without being replaced. */
export class GeoJSONLayer extends GeoJSON {
  #data: GeoJSONInput;
  #pointToLayer: PointToLayer | undefined;
  readonly #renderer: Renderer | undefined;
  /** Whether the features have to be read again. */
  #isOutdated = false;

  constructor(data: GeoJSONInput, options: GeoJSONOptions, renderer?: Renderer) {
    // Lines and areas get all options.
    super(undefined, { ...options, ...(renderer && { renderer }) });
    this.#renderer = renderer;
    this.#pointToLayer = options.pointToLayer;
    this.options.pointToLayer = (feature, latlng) => this.#toLayer(feature, latlng);
    this.setData(data);
  }

  /** Replaces the features at once. */
  setData(data: GeoJSONInput): void {
    this.#data = data;
    this.#read();
  }

  /** Changes options that are for reading the data, which is read again once for all of them. */
  change(options: GeoJSONOptions): void {
    const { pointToLayer, ...others } = options;
    if ("pointToLayer" in options) {
      this.#pointToLayer = pointToLayer;
    }
    Object.assign(this.options, others);
    this.#queue();
  }

  /** Changes the style of all features, so that nothing of the last one is left. */
  restyle(style: GeoJSONOptions["style"]): void {
    Object.assign(this.options, { style });
    this.resetStyle();
  }

  #queue(): void {
    if (!this.#isOutdated) {
      this.#isOutdated = true;
      queueMicrotask(() => {
        if (this.#isOutdated) {
          this.#read();
        }
      });
    }
  }

  #read(): void {
    this.#isOutdated = false;
    this.clearLayers();
    if (this.#data) {
      this.addData(this.#data);
    }
  }

  /** The layer of a point. Leaflet gives the pane and the renderer only to lines and areas. */
  #toLayer(...[feature, latlng]: Parameters<PointToLayer>): Layer {
    const { options } = this;
    const layer =
      this.#pointToLayer?.(feature, latlng) ??
      new Marker(latlng, options.markersInheritOptions ? options : {});
    if (Object.hasOwn(options, "pane") && !Object.hasOwn(layer.options, "pane")) {
      layer.options.pane = options.pane;
    }
    if (layer instanceof Path) {
      layer.options.renderer ??= this.#renderer;
    }
    return layer;
  }
}
