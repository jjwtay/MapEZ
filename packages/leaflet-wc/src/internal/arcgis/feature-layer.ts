import {
  type ArcGISFeatureLayer as Description,
  type ArcGISFeatureOptions,
  ArcGISFeatures,
  loadFeatureLayer,
  RefusedError,
  watchLogin,
} from "@mapez/arcgis-client";
import type { FeatureStyle, ShapeFeature } from "@mapez/client-core";
import { Layer, type LeafletMap } from "leaflet";
import type { CanvasLayerView } from "../canvas-layer.js";
import { FeatureLayer, type FeatureLayerOptions } from "../feature-layer.js";
import { namesIn } from "@mapez/element-core";
import { scaleAt } from "./map-scale.js";
import { Refusals } from "./refusals.js";

export interface ArcGISFeatureLayerOptions extends FeatureLayerOptions {
  where?: string | undefined;
  /** The names of the fields, separated by commas. */
  fields?: string | undefined;
  params?: ArcGISFeatureOptions["params"];
  styleOf?:
    | ((feature: ShapeFeature, style: FeatureStyle | undefined) => FeatureStyle | undefined)
    | undefined;
}

/** Only says where data is from. Leaflet asks a layer for that when it is added, and no later. */
class CreditLayer extends Layer {
  readonly #html: string;

  constructor(html: string) {
    super();
    this.#html = html;
  }

  override getAttribution(): string {
    return this.#html;
  }

  override onAdd(): void {}
  override onRemove(): void {}
}

/** A layer of a feature service of ArcGIS. */
export class ArcGISFeatureLayer extends FeatureLayer<ArcGISFeatureLayerOptions> {
  readonly #url: string;
  readonly refusals = new Refusals();
  #description: Description | undefined;
  #describing: AbortController | undefined;
  #stopWatching: (() => void) | undefined;
  #credit: CreditLayer | undefined;
  #map: LeafletMap | undefined;

  constructor(url: string, options: ArcGISFeatureLayerOptions) {
    super(options);
    this.#url = url;
  }

  override onAdd(map: LeafletMap): void {
    super.onAdd(map);
    this.#map = map;
    this.#stopWatching = watchLogin(this.#url, () => {
      // Another user can see something else.
      this.#description = undefined;
      this.#describing?.abort();
      this.#attribute();
      this.show(undefined);
      void this.#describe();
    });
    void this.#describe();
  }

  override onRemove(): void {
    super.onRemove();
    this.#description = undefined;
    this.#attribute();
    this.#map = undefined;
    this.#stopWatching?.();
    this.#describing?.abort();
  }

  async #describe(): Promise<void> {
    const describing = new AbortController();
    const { signal } = describing;
    this.#describing = describing;
    try {
      this.#description ??= await loadFeatureLayer(this.#url, { signal });
      this.#attribute();
      this.refresh();
    } catch (error) {
      if (!signal.aborted) {
        this.fail(error);
      }
    }
  }

  /** Loads the features again. */
  refresh(): void {
    const layer = this.#description;
    if (!layer) {
      return;
    }
    this.refusals.reason = undefined;
    const { where, fields, params } = this.options;
    const features = new ArcGISFeatures(layer, { where, fields: namesIn(fields), params });
    this.show({
      source: features,
      styleOf: (feature) => {
        const { styleOf } = this.options;
        const style = features.styleOf(feature);
        return styleOf ? styleOf(feature, style) : style;
      },
      isShownIn: ({ map, zoom }: CanvasLayerView) => features.isShownAt(scaleAt(map, zoom)),
    });
  }

  /** Says where the data is from, unless the app does. */
  #attribute(): void {
    this.#credit?.remove();
    this.#credit = undefined;
    const copyright = this.#description?.copyright;
    if (this.#map && copyright && this.options.attribution == null) {
      const text = document.createElement("span");
      text.textContent = copyright;
      this.#credit = new CreditLayer(text.innerHTML).addTo(this.#map);
    }
  }

  /** Changes options. Those that decide which features there are load them again. */
  override set(options: Partial<ArcGISFeatureLayerOptions>): void {
    super.set(options);
    if ("where" in options || "fields" in options || "params" in options) {
      this.refresh();
    }
  }

  protected override fail(error: unknown): void {
    if (error instanceof RefusedError) {
      this.show(undefined);
    }
    this.refusals.fail(this, error);
  }
}
