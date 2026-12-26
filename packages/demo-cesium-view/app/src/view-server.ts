/**
 * The half of the view protocol in the worker. It only imports types, since bundlers copy it as
 * it is. The core knows nothing of the camera, so it cannot tell two images apart: never cache.
 */
import type {
  DrawAnswer,
  DrawOptions,
  RequestContext,
  ServerHost,
  ServerPlugin,
} from "@map-worker/core/protocol";

export type ViewRequest = Pick<
  DrawOptions,
  "layers" | "crs" | "bbox" | "width" | "height" | "pixelRatio"
>;

export default class ViewServer implements ServerPlugin<ViewRequest> {
  readonly #host: ServerHost;

  constructor(host: ServerHost) {
    this.#host = host;
  }

  onRequest(request: ViewRequest, context: RequestContext): Promise<DrawAnswer> {
    return this.#host.draw({ ...request, cache: false }, context);
  }
}
