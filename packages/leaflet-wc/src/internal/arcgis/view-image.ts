import { Bounds, type LeafletMap, Point } from "leaflet";
import { CanvasLayer, type CanvasLayerHost, type CanvasLayerView } from "../canvas-layer.js";

/** A part of a view that is in one copy of the world. */
interface Part {
  /** Where it is, in pixels of the world. They go on beyond it for the other copies. */
  readonly at: Bounds;
  /** The same place in the first copy of the world. */
  readonly source: Bounds;
}

/** What to ask an image for. */
export interface ImageRequest {
  readonly map: LeafletMap;
  readonly zoom: number;
  /** The area, in pixels of the world. */
  readonly area: Bounds;
  /** How many pixels of the screen there are for one of the page. */
  readonly pixelRatio: number;
}

interface Shown {
  readonly zoom: number;
  readonly images: readonly { readonly at: Bounds; readonly image: ImageBitmap }[];
}

export interface ViewImageOptions {
  readonly attribution: string;
  /** Whether the pixels are read each time the pointer moves. */
  readonly isRead: boolean;
  /** The URL of an image, or `undefined` when there is none at the zoom. */
  readonly urlOf: (request: ImageRequest) => string | undefined;
  readonly load: (url: string, signal: AbortSignal) => Promise<ImageBitmap>;
  /** Called when it starts to load, when that is done, and when it fails. */
  readonly onLoading: () => void;
  readonly onLoad: () => void;
  readonly onError: (error: unknown) => void;
}

/** What makes up for the last digits that are lost where the edge of the world is in pixels. */
const ROUNDING = 1e-6;
const roundUp = (value: number): number => Math.ceil(value - ROUNDING);
const roundDown = (value: number): number => Math.floor(value + ROUNDING);

/** The parts of a view, one for each copy of the world that it shows. */
function partsOf({ map, zoom, area, origin, pixelRatio }: CanvasLayerView): readonly Part[] {
  const shown = new Bounds(origin.add(area.min), origin.add(area.max));
  const world = map.getPixelWorldBounds(zoom);
  if (!world || !map.options.crs?.wrapLng) {
    return shown.min.x < shown.max.x ? [{ at: shown, source: shown }] : [];
  }
  /** Puts an edge on a pixel of the screen, so that no image is blurred. */
  const snap = (value: number, from: number, round: (value: number) => number): number =>
    from + round((value - from) * pixelRatio) / pixelRatio;
  const width = world.getSize().x;
  // Beyond the poles there is nothing, and a server would give another place for it.
  const top = Math.max(shown.min.y, snap(world.min.y, shown.min.y, roundUp));
  const bottom = Math.min(shown.max.y, snap(world.max.y, shown.min.y, roundDown));
  const parts: Part[] = [];
  const first = Math.floor((shown.min.x - world.min.x) / width);
  for (let copy = first; world.min.x + copy * width < shown.max.x; copy += 1) {
    const offset = new Point(copy * width, 0);
    const edge = snap(world.min.x + offset.x, shown.min.x, Math.round);
    const next = snap(world.min.x + offset.x + width, shown.min.x, Math.round);
    const left = Math.max(shown.min.x, edge);
    const right = Math.min(shown.max.x, next);
    if (left < right && top < bottom) {
      const [min, max] = [new Point(left, top), new Point(right, bottom)];
      parts.push({
        at: new Bounds(min, max),
        source: new Bounds(min.subtract(offset), max.subtract(offset)),
      });
    }
  }
  return parts;
}

/** One image of all that the map shows, which is asked for again when that has changed. */
export class ViewImage implements CanvasLayerHost {
  readonly layer: CanvasLayer;
  readonly #options: ViewImageOptions;
  /** What is asked for or shown, by its URLs. */
  #key = "";
  #loading: AbortController | undefined;
  #shown: Shown | undefined;

  constructor(options: ViewImageOptions) {
    this.#options = options;
    this.layer = new CanvasLayer(this, {
      attribution: options.attribution,
      willReadFrequently: options.isRead,
    });
  }

  draw(context: CanvasRenderingContext2D, view: CanvasLayerView): void {
    this.#update(view);
    const { zoom, images } = this.#shown ?? { zoom: 0, images: [] };
    const scale = view.map.getZoomScale(view.zoom, zoom);
    for (const { at, image } of images) {
      const { x, y } = at.min.multiplyBy(scale).subtract(view.origin);
      const size = at.getSize().multiplyBy(scale);
      context.drawImage(image, x, y, size.x, size.y);
    }
  }

  /** Forgets the images, and does not wait for others. */
  clear(): void {
    this.#loading?.abort();
    this.#loading = undefined;
    this.#key = "";
    this.#show(undefined);
  }

  #show(shown: Shown | undefined): void {
    for (const image of new Set(this.#shown?.images.map((one) => one.image))) {
      image.close();
    }
    this.#shown = shown;
  }

  /** Asks for the images of a view, unless they are the ones that there are. */
  #update(view: CanvasLayerView): void {
    const { map, zoom, pixelRatio } = view;
    const wanted = partsOf(view).flatMap(({ at, source }) => {
      const url = this.#options.urlOf({ map, zoom, area: source, pixelRatio });
      return url === undefined ? [] : [{ at, url }];
    });
    if (wanted.length === 0) {
      this.clear();
      return;
    }
    const key = wanted.map(({ url }) => url).join("\n");
    if (key !== this.#key) {
      this.#loading?.abort();
      this.#key = key;
      this.#loading = new AbortController();
      void this.#load(wanted, zoom, this.#loading.signal);
    }
  }

  async #load(
    wanted: readonly { readonly at: Bounds; readonly url: string }[],
    zoom: number,
    signal: AbortSignal,
  ): Promise<void> {
    const { load, onLoading, onLoad, onError } = this.#options;
    onLoading();
    // The copies of the world can have the same image.
    const loading = new Map<string, Promise<ImageBitmap>>();
    for (const { url } of wanted) {
      loading.set(url, loading.get(url) ?? load(url, signal));
    }
    const answers = await Promise.allSettled(
      wanted.map(async ({ at, url }) => ({ at, image: await loading.get(url) })),
    );
    const images = answers.flatMap((answer) => {
      const { at, image } = answer.status === "fulfilled" ? answer.value : {};
      return at && image ? [{ at, image }] : [];
    });
    if (signal.aborted) {
      for (const { image } of images) {
        image.close();
      }
      return;
    }
    this.#show({ zoom, images });
    this.layer.redraw();
    const failed = answers.find((answer) => answer.status === "rejected");
    if (failed) {
      onError(failed.reason);
    }
    onLoad();
  }
}
