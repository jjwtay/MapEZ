import { type ContainerPlacement, Proj4Mapi, Proj4Projection } from "@mapez/mapi-proj4";
import type {
  InfoRequest,
  LayerPlugin,
  PluginHost,
  PluginImage,
  PluginMessage,
  RenderRequest,
} from "@wms-ts/worker/plugin";
import type { PolygonStats, PolygonsContract } from "../types.js";
import { fillOf, strokeOf } from "./colors.js";
import { inSlices } from "./in-slices.js";
import { decode, PolygonPacker, type PolygonSet } from "./polygon-set.js";
import { ProjectedSet } from "./projected-set.js";
import { Queue } from "./queue.js";

/** The width of an outline, in pixels of the page. */
const LINE_WIDTH = 1;
/** For how many CRSs the projected points are kept. */
const KEPT = 2;

async function load(url: string): Promise<PolygonSet> {
  const response = await fetch(url);
  // A development server gives its page for a file that is not there.
  if (!response.ok || response.headers.get("content-type")?.startsWith("text/html")) {
    throw new Error(`${url} is not there: make it with "npm run data"`);
  }
  return decode(await response.arrayBuffer());
}

function pack(areas: Exclude<PolygonsContract["options"]["source"], string>): PolygonSet {
  const packer = new PolygonPacker();
  for (const area of areas) {
    packer.add(area);
  }
  return packer.finish();
}

/** Draws each polygon on its own, and says which area is at a pixel. */
export class PolygonsPlugin implements LayerPlugin<PolygonsContract> {
  readonly infoFormats = ["application/json"] as const;
  readonly #host: PluginHost<PolygonsContract>;
  readonly #options: PolygonsContract["options"];
  readonly #queue = new Queue();
  /** The CRS that was used last is at the end. */
  readonly #projected = new Map<string, Promise<ProjectedSet>>();
  #set: PolygonSet = new PolygonPacker().finish();
  #work = { images: 0, drawn: 0, skipped: 0, projected: 0, projectedMs: 0 };

  constructor(host: PluginHost<PolygonsContract>, options: PolygonsContract["options"]) {
    this.#host = host;
    this.#options = options;
  }

  async init(): Promise<void> {
    const { source } = this.#options;
    this.#set = typeof source === "string" ? await load(source) : pack(source);
  }

  layers(): ReturnType<LayerPlugin["layers"]> {
    const { name, projections } = this.#options;
    const CRS = Object.keys(projections);
    return [{ kind: "Layer", Name: name, Title: name, queryable: true, CRS }];
  }

  render(request: RenderRequest, signal: AbortSignal): Promise<PluginImage> {
    return this.#queue.run(async () => {
      signal.throwIfAborted();
      const projected = await this.#in(request.crs);
      signal.throwIfAborted();
      return this.#draw(projected, request, signal);
    });
  }

  async featureInfo(request: InfoRequest): Promise<{ readonly name: string } | undefined> {
    const projected = await this.#in(request.crs);
    const mapi = this.#mapiOf(projected, request);
    const [x, y] = [request.i + 0.5, request.j + 0.5];
    // The last is on top.
    for (let polygon = this.#set.areas.length - 1; polygon >= 0; polygon -= 1) {
      for (const placement of mapi.placementsOf(projected.boundsOf(polygon))) {
        if (this.#contains(projected, polygon, placement, x, y)) {
          return { name: this.#set.names[this.#set.areas[polygon] ?? 0] ?? "" };
        }
      }
    }
    return undefined;
  }

  onMessage({ type }: PluginMessage): void {
    if (type === "polygons:redraw") {
      this.#host.invalidate({ layer: this.#options.name });
    }
  }

  onRequest(): PolygonStats {
    return {
      areas: this.#set.names.length,
      polygons: this.#set.areas.length,
      points: this.#set.positions.length / 2,
      ...this.#work,
      kept: [...this.#projected.keys()],
    };
  }

  /** All polygons in a CRS. Projects them the first time, and again when they were dropped. */
  #in(crs: string): Promise<ProjectedSet> {
    const kept = this.#projected.get(crs) ?? this.#project(crs);
    this.#projected.delete(crs);
    this.#projected.set(crs, kept);
    for (const oldest of this.#projected.keys()) {
      if (this.#projected.size <= KEPT) {
        break;
      }
      this.#projected.delete(oldest);
    }
    return kept;
  }

  async #project(crs: string): Promise<ProjectedSet> {
    const start = performance.now();
    this.#work.projected += 1;
    const projection = new Proj4Projection(this.#options.projections[crs] ?? crs);
    const projected = await ProjectedSet.project(this.#set, projection);
    this.#work.projectedMs = performance.now() - start;
    return projected;
  }

  #mapiOf({ projection }: ProjectedSet, { bbox, width, height }: RenderRequest): Proj4Mapi {
    return new Proj4Mapi({ projectedBounds: bbox, width, height, projection });
  }

  async #draw(
    projected: ProjectedSet,
    request: RenderRequest,
    signal: AbortSignal,
  ): Promise<PluginImage> {
    const { width, height, pixelRatio } = request;
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("There is no 2D context");
    }
    const mapi = this.#mapiOf(projected, request);
    const { areas, fills, strokes } = this.#set;
    context.lineWidth = LINE_WIDTH * pixelRatio;
    context.lineJoin = "round";
    let drawn = 0;
    const drawOne = (polygon: number): boolean => {
      const placements = mapi.placementsOf(projected.boundsOf(polygon), context.lineWidth / 2);
      if (placements.length > 0) {
        const area = areas[polygon] ?? 0;
        context.fillStyle = fills[area] ?? fillOf(area);
        context.strokeStyle = strokes[area] ?? strokeOf(area);
        drawn += 1;
      }
      for (const placement of placements) {
        this.#trace(context, projected, polygon, placement);
        context.fill("evenodd");
        context.stroke();
      }
      return placements.length > 0;
    };
    await inSlices(areas.length, drawOne, signal);
    this.#work.images += 1;
    this.#work.drawn += drawn;
    this.#work.skipped += areas.length - drawn;
    return canvas;
  }

  #trace(
    context: OffscreenCanvasRenderingContext2D,
    { points }: ProjectedSet,
    polygon: number,
    { scaleX, offsetX, scaleY, offsetY }: ContainerPlacement,
  ): void {
    context.beginPath();
    this.#eachRing(polygon, (start, end) => {
      context.moveTo(
        (points[start] ?? 0) * scaleX + offsetX,
        (points[start + 1] ?? 0) * scaleY + offsetY,
      );
      for (let i = start + 2; i < end; i += 2) {
        context.lineTo(
          (points[i] ?? 0) * scaleX + offsetX,
          (points[i + 1] ?? 0) * scaleY + offsetY,
        );
      }
      context.closePath();
    });
  }

  /** Whether a pixel is in a polygon: an odd number of its edges are to the right of it. */
  #contains(
    { points }: ProjectedSet,
    polygon: number,
    { scaleX, offsetX, scaleY, offsetY }: ContainerPlacement,
    pixelX: number,
    pixelY: number,
  ): boolean {
    const x = (pixelX - offsetX) / scaleX;
    const y = (pixelY - offsetY) / scaleY;
    let isInside = false;
    this.#eachRing(polygon, (start, end) => {
      let [fromX, fromY] = [points[end - 2] ?? 0, points[end - 1] ?? 0];
      for (let i = start; i < end; i += 2) {
        const [toX, toY] = [points[i] ?? 0, points[i + 1] ?? 0];
        if (fromY > y !== toY > y && x < ((fromX - toX) * (y - toY)) / (fromY - toY) + toX) {
          isInside = !isInside;
        }
        [fromX, fromY] = [toX, toY];
      }
    });
    return isInside;
  }

  /** Gives where the points of each ring start and end. */
  #eachRing(polygon: number, use: (start: number, end: number) => void): void {
    const { polygonEnds, ringEnds } = this.#set;
    const first = polygonEnds[polygon - 1] ?? 0;
    const last = polygonEnds[polygon] ?? first;
    for (let ring = first; ring < last; ring += 1) {
      use(2 * (ringEnds[ring - 1] ?? 0), 2 * (ringEnds[ring] ?? 0));
    }
  }
}
