import {
  FeatureStore,
  type FeatureSource,
  type FeatureStyle,
  type FeatureView,
  type ShapeFeature,
} from "@mapez/client-core";
import { FeatureCanvas } from "@mapez/feature-canvas";
import { LatLng, type LatLngExpression, type LeafletEvent, type Point, Util } from "leaflet";
import { CanvasLayer, type CanvasLayerOptions, type CanvasLayerView } from "./canvas-layer.js";
import { crsOf } from "./map-grid.js";
import { type ErrorEvents, reportError } from "./report-error.js";

export interface FeatureLayerOptions extends CanvasLayerOptions {
  opacity?: number | undefined;
  minZoom?: number | undefined;
  maxZoom?: number | undefined;
  /** How many features to load at most for a part of the map. */
  maxFeatures?: number | undefined;
}

/** The events of the layer, beside those of each layer. */
interface FeatureEvents extends ErrorEvents {
  loading: LeafletEvent;
  load: LeafletEvent;
}

/** What a layer can show. */
export interface Features {
  readonly source: FeatureSource;
  /** How a feature is drawn, or `undefined` for one that is not. */
  readonly styleOf: (feature: ShapeFeature) => FeatureStyle | undefined;
  /** Whether there is something to show in a view. There is by default. */
  readonly isShownIn?: ((view: CanvasLayerView) => boolean) | undefined;
}

/** Features along with what has been loaded of them. */
interface Loaded extends Features {
  readonly store: FeatureStore;
}

/** How many meters a degree has at the equator, as Leaflet measures. */
const DEGREE = new LatLng(0, 0).distanceTo([0, 1]);

/** Places of a view, in a grid. */
const PARTS = [0, 0.25, 0.5, 0.75, 1];

/** The degrees that a view has on a map that is not straight up and across, such as around a pole. */
function degreesIn({ map, zoom, area, origin, toPoint }: CanvasLayerView): FeatureView["box"] {
  const size = area.getSize();
  const places = PARTS.flatMap((x) =>
    PARTS.map((y) => map.unproject(area.min.add([x * size.x, y * size.y]).add(origin), zoom)),
  ).filter(({ lat, lng }) => Number.isFinite(lat) && Number.isFinite(lng));
  const lats = places.map(({ lat }) => lat);
  const lngs = places.map(({ lng }) => lng);
  const poles = [-90, 90].filter((lat) => area.contains(toPoint([lat, 0])));
  const [west, east] = [Math.min(...lngs), Math.max(...lngs)];
  // Around a pole, or across 180 degrees, there is no first and last one. Both have some on each side.
  const isAround = east - west > 180;
  return [
    isAround ? -180 : west,
    Math.min(...lats, ...poles),
    isAround ? 180 : east,
    Math.max(...lats, ...poles),
  ];
}

/** What a map shows of the world, and how often it shows it. */
function partIn(view: CanvasLayerView): FeatureView & { readonly turns: readonly number[] } {
  const { map, zoom, area, bounds, origin } = view;
  const center = area.getCenter().add(origin);
  const middle = map.unproject(center, zoom);
  const meters = middle.distanceTo(map.unproject(center.add([10, 0]), zoom)) / 10;
  const isStraight = crsOf(map).wrapLng !== undefined;
  // How much shorter a degree of longitude is there. At a pole it has no length, and a part of the world
  // that is as wide as the map would have all that is around the earth.
  const narrow = Math.max(isStraight ? 0.05 : 0.5, Math.cos((middle.lat * Math.PI) / 180));
  const resolution = meters / DEGREE / narrow;
  if (!isStraight) {
    return { box: degreesIn(view), resolution, turns: [0] };
  }
  const [west, east] = [bounds.getWest(), bounds.getEast()];
  const first = Math.floor((west + 180) / 360);
  const count = Math.ceil((east + 180) / 360) - first;
  return {
    box: [west, bounds.getSouth(), east, bounds.getNorth()],
    resolution,
    turns: Array.from({ length: count }, (_, index) => first + index),
  };
}

/**
 * Draws features on a canvas, and loads those that the map shows.
 *
 * @typeParam O - The options of the layer.
 */
export class FeatureLayer<O extends FeatureLayerOptions = FeatureLayerOptions> extends CanvasLayer<
  O,
  FeatureEvents
> {
  readonly #canvas = new FeatureCanvas({ onChange: () => this.redraw() });
  #shown: Loaded | undefined;
  /** Takes the place of what is shown once it is there. */
  #next: Loaded | undefined;
  #view: CanvasLayerView | undefined;
  /** What was asked for last, to ask for it only once. */
  #asked: { readonly of: Loaded; readonly view: string } | undefined;
  /** Those that did not get all of their features. It is told once. */
  readonly #told = new WeakSet<FeatureSource>();

  constructor(options: O) {
    super({ draw: (context, view) => this.#draw(context, view) }, options);
    this.#style();
  }

  override onRemove(): void {
    super.onRemove();
    this.#stop();
  }

  #style(): void {
    this.getContainer().style.opacity = String(this.options.opacity ?? 1);
  }

  /** Changes options, and draws again. */
  set(options: Partial<O>): void {
    Util.setOptions<O>(this, options);
    this.#style();
    this.redraw();
  }

  /** Shows other features, as soon as they are loaded, or none. */
  protected show(features: Features | undefined): void {
    this.#stop();
    this.#next = features && {
      ...features,
      store: new FeatureStore(features.source, {
        maxFeatures: this.options.maxFeatures,
        onChange: () => this.redraw(),
      }),
    };
    if (!features || !this.#shown) {
      this.#shown = this.#next;
      this.#next = undefined;
    }
    this.redraw();
  }

  /** Tells an error of what is shown. */
  protected fail(error: unknown): void {
    reportError(this, error);
  }

  #stop(): void {
    this.#shown?.store.stop();
    this.#next?.store.stop();
    this.#asked = undefined;
  }

  // Loading ------------------------------------------------------------------

  async #load(features: Loaded, view: FeatureView): Promise<void> {
    const asked = { of: features, view: JSON.stringify([view.box, view.resolution]) };
    if (this.#asked?.of === features && this.#asked.view === asked.view) {
      return;
    }
    this.#asked = asked;
    this.fire("loading");
    try {
      await features.store.load(view);
    } catch (error) {
      if (this.#asked === asked) {
        this.fail(error);
      }
      return;
    }
    if (this.#asked !== asked) {
      return;
    }
    if (this.#next === features) {
      this.#shown = features;
      this.#next = undefined;
      this.redraw();
    }
    this.#tellMissing(features, view);
    this.fire("load");
  }

  #tellMissing({ source, store }: Loaded, view: FeatureView): void {
    if (store.hasMore(view) && !this.#told.has(source)) {
      this.#told.add(source);
      const { maxFeatures = 5000 } = this.options;
      reportError(
        this,
        new Error(
          `There are more than ${maxFeatures} features in a part of the map, and not all are shown. Show the layer only from a higher zoom on, filter it, or set a higher maxFeatures`,
        ),
      );
    }
  }

  // Drawing ------------------------------------------------------------------

  #draw(context: CanvasRenderingContext2D, view: CanvasLayerView): void {
    this.#view = view;
    const { zoom, area } = view;
    const { minZoom = -Infinity, maxZoom = Infinity } = this.options;
    const features = this.#next ?? this.#shown;
    const isShown = zoom >= minZoom && zoom <= maxZoom && features?.isShownIn?.(view) !== false;
    const part = partIn(view);
    if (features && isShown) {
      void this.#load(features, part);
    }
    const found = isShown ? (this.#shown?.store.within(part) ?? []) : [];
    this.#canvas.draw(context, found, {
      mapi: { latLngAltToContainerPoint: ({ lat, lng }) => view.toPoint([lat, lng]) },
      area: [area.min.x, area.min.y, area.max.x, area.max.y],
      turns: part.turns,
      styleOf: this.#shown?.styleOf,
    });
  }

  /** The features at a pixel of the last drawing, the topmost first. */
  featuresNear(point: Point, tolerance: number | undefined): readonly ShapeFeature[] {
    return this.#canvas.featuresAt(point, tolerance);
  }

  /** The features at a place, the topmost first. */
  featuresAt(latLng: LatLngExpression, tolerance: number | undefined): readonly ShapeFeature[] {
    const view = this.#view;
    if (!view) {
      return [];
    }
    const { lat, lng } = new LatLng(latLng);
    const inWorld = lng - Math.floor((lng + 180) / 360) * 360;
    // The same place has more than one longitude, and the map can show any of them.
    const lngs = partIn(view).turns.map((turn) => inWorld + turn * 360);
    const found = lngs.flatMap((one) => this.featuresNear(view.toPoint([lat, one]), tolerance));
    return [...new Set(found)];
  }
}
