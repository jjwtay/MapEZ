import { pixelAt } from "@mapez/client-core";
import { Bounds, type Coords, type GridLayerOptions, type LatLngExpression, Point } from "leaflet";
import type { TilePoint } from "./feature-info.js";
import {
  type InfoAnswer,
  type InfoQuestion,
  type View,
  type WorkerEvents,
  WorkerLayer,
  type WorkerLayerParams,
} from "./worker-layer.js";

/** A map around a point, to ask what is there: add an `infoFormat`. */
export interface WMSWorkerPointMap extends WorkerLayerParams, View {
  /** The column of the pixel of the point, from 0 at the left. */
  readonly i: number;
  /** The row of the pixel of the point, from 0 at the top. */
  readonly j: number;
}

/** The image of a map. */
interface MapAnswer {
  /** The image. The layer takes it over, so it cannot be used after that. */
  readonly image: ImageBitmap;
}

/** What the layers have at a pixel. */
interface InfoAnswers {
  /** What each layer has there, the topmost first. */
  readonly answers: readonly InfoAnswer[];
}

/** What the layer needs of a client. That of `@map-worker/wms` has it. */
export interface WMSWorkerLayerClient extends WorkerEvents {
  /** Draws a map. */
  getMap(options: WorkerLayerParams & View & { readonly signal?: AbortSignal }): Promise<MapAnswer>;
  /** Says what each layer has at a pixel of a map, the topmost first. Only clicks need it. */
  getFeatureInfo?(options: WMSWorkerPointMap & InfoQuestion): Promise<InfoAnswers>;
}

/** How large the map around a point is, in pixels. It is odd, so the point is in the middle of one. */
const POINT_MAP_SIZE = 101;

/** A grid of tiles that a WMS server in a web worker draws. */
export class WMSWorkerLayer extends WorkerLayer {
  readonly #client: WMSWorkerLayerClient;

  constructor(
    client: WMSWorkerLayerClient,
    params: WorkerLayerParams,
    options: Partial<GridLayerOptions>,
  ) {
    super(client, params, options);
    this.#client = client;
  }

  protected override load(_coords: Coords, view: View, signal: AbortSignal): Promise<ImageBitmap> {
    return this.#client.getMap({ ...this.params, ...view, signal }).then(({ image }) => image);
  }

  protected override ask({ at }: TilePoint, view: View, question: InfoQuestion) {
    return this.#client
      .getFeatureInfo?.({
        ...this.params,
        ...view,
        i: pixelAt(at[0], view.width),
        j: pixelAt(at[1], view.height),
        ...question,
      })
      .then(({ answers }) => answers);
  }

  /** The map around a point as it is shown now, with the pixel of the point. */
  mapAt(latLng: LatLngExpression): WMSWorkerPointMap | undefined {
    const { map } = this;
    if (!map) {
      return undefined;
    }
    const zoom = map.getZoom();
    const point = map.project(map.wrapLatLng(latLng), zoom);
    const half = new Point(POINT_MAP_SIZE / 2, POINT_MAP_SIZE / 2);
    const middle = Math.floor(POINT_MAP_SIZE / 2);
    return {
      ...this.params,
      ...this.viewOf(new Bounds(point.subtract(half), point.add(half)), zoom, 1),
      i: middle,
      j: middle,
    };
  }
}
