/** One image for the whole map, drawn again after each move: what tiles are compared with. */
import type { GetMapOptions, WmsWorkerClient } from "@wms-ts/worker";
import { Bounds, DomUtil, Layer, type LeafletMap } from "leaflet";

export class WholeScreenLayer extends Layer {
  readonly #getMap: WmsWorkerClient["getMap"];
  readonly #onError: (error: unknown) => void;
  readonly #canvas = document.createElement("canvas");
  readonly #pane: string;
  #layers: readonly string[];
  #shown: LeafletMap | undefined;
  #asking = new AbortController();

  constructor(
    getMap: WmsWorkerClient["getMap"],
    layers: readonly string[],
    pane: string,
    onError: (error: unknown) => void,
  ) {
    super();
    this.#pane = pane;
    this.#getMap = getMap;
    this.#layers = layers;
    this.#onError = onError;
    this.#canvas.classList.add("leaflet-zoom-hide");
    this.#canvas.style.position = "absolute";
  }

  setLayers(layers: readonly string[]): void {
    this.#layers = layers;
    void this.#draw();
  }

  override onAdd(map: LeafletMap): this {
    this.#shown = map;
    map.getPane(this.#pane)?.append(this.#canvas);
    void this.#draw();
    return this;
  }

  override onRemove(): this {
    this.#asking.abort();
    this.#shown = undefined;
    this.#canvas.remove();
    return this;
  }

  override getEvents(): Record<string, () => void> {
    return { moveend: () => void this.#draw(), resize: () => void this.#draw() };
  }

  /** Until the image is there, the old one stays where it was on the map. */
  async #draw(): Promise<void> {
    const map = this.#shown;
    const crs = map?.options.crs;
    if (!map || !crs?.code) {
      return;
    }
    this.#asking.abort();
    this.#asking = new AbortController();
    const { signal } = this.#asking;
    const { min, max } = map.getPixelBounds();
    const zoom = map.getZoom();
    const corners = new Bounds(
      crs.project(map.unproject(min, zoom)),
      crs.project(map.unproject(max, zoom)),
    );
    const { x, y } = map.getSize();
    const request: GetMapOptions & { readonly format?: never } = {
      layers: this.#layers,
      crs: crs.code,
      bbox: [corners.min.x, corners.min.y, corners.max.x, corners.max.y],
      width: Math.round(x * devicePixelRatio),
      height: Math.round(y * devicePixelRatio),
      pixelRatio: devicePixelRatio,
      cache: false,
      signal,
    };
    const topLeft = map.containerPointToLayerPoint([0, 0]);
    try {
      const { image } = await this.#getMap(request);
      if (signal.aborted) {
        image.close();
        return;
      }
      const canvas = this.#canvas;
      [canvas.width, canvas.height] = [image.width, image.height];
      [canvas.style.width, canvas.style.height] = [`${x}px`, `${y}px`];
      DomUtil.setPosition(canvas, topLeft);
      canvas.getContext("bitmaprenderer")?.transferFromImageBitmap(image);
    } catch (error) {
      if (!signal.aborted) {
        this.#onError(error);
      }
    }
  }
}
