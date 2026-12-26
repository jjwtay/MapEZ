/** The half of the view protocol on the page: images of the whole screen for a Cesium camera. */
import type {
  DrawAnswer,
  PluginContract,
  PluginHandle,
  Protocol,
  ProtocolLink,
} from "@map-worker/core/protocol";
import type { CesiumWorkerViewport } from "@mapez/mapi-cesium-worker";
import { SCREEN, type ViewMessage } from "./view.js";
import type { ViewRequest } from "./view-server.js";

/** A plugin that knows the message about the camera. */
interface ViewContract extends PluginContract {
  readonly messages: ViewMessage;
}

export interface GetViewOptions {
  /** The names of the layers, the first at the bottom. */
  readonly layers: readonly string[];
  readonly camera: CesiumWorkerViewport;
  /** @defaultValue `1` */
  readonly pixelRatio?: number;
  readonly signal?: AbortSignal;
}

export class ViewClient {
  readonly #link: ProtocolLink;
  /** What sends the camera to each plugin. */
  readonly #cameras: ((message: ViewMessage) => void)[] = [];

  constructor(link: ProtocolLink) {
    this.#link = link;
  }

  async addLayers<C extends ViewContract>(plugin: PluginHandle<C>): Promise<void> {
    await this.#link.addLayers(plugin);
    this.#cameras.push((message) => plugin.send(message));
  }

  /** The image of the whole screen. The messages arrive before the request, in this order. */
  async getView({ layers, camera, pixelRatio = 1, signal }: GetViewOptions): Promise<ImageBitmap> {
    for (const send of this.#cameras) {
      send({ type: "view", camera });
    }
    const request: ViewRequest = {
      layers,
      crs: SCREEN,
      bbox: [0, 0, camera.width, camera.height],
      width: Math.round(camera.width * pixelRatio),
      height: Math.round(camera.height * pixelRatio),
      pixelRatio,
    };
    const answer = (await this.#link.request(request, { signal })) as DrawAnswer;
    // Without a format, the image is always one of these.
    return answer.image as ImageBitmap;
  }
}

export function view(): Protocol<ViewClient> {
  return {
    url: import.meta.env.VITE_VIEW_SERVER,
    connect: (link) => new ViewClient(link),
  };
}
