import { type ArcGISDrawing, loadImage, RefusedError } from "@mapez/arcgis-client";
import { type ImageryTypes, RequestScheduler } from "cesium";
import { emptyImage, ServerImageryProvider, type ServerTiles } from "./server-imagery-provider.js";

/** How CesiumJS makes its own images. Otherwise they are upside down, and their clear edges are dark. */
const AS_TEXTURE: ImageBitmapOptions = { imageOrientation: "flipY", premultiplyAlpha: "none" };

/** What a layer has to know about its images. */
export interface ArcGISListeners {
  /** Tells when the images are not needed any more. */
  readonly signal: AbortSignal;
  /** Is told after each image. */
  readonly onLoad: () => void;
  /** Is told when the server wants a login. */
  readonly onRefused: (error: RefusedError) => void;
}

/** Shows images of a service of ArcGIS, with the login for it. */
export class ArcGISImageryProvider<
  D extends ArcGISDrawing = ArcGISDrawing,
> extends ServerImageryProvider {
  /** What is shown of the service, or `undefined` for nothing. */
  readonly drawing: D | undefined;
  readonly #listeners: ArcGISListeners;
  #loading = 0;

  constructor(tiles: ServerTiles, drawing: D | undefined, listeners: ArcGISListeners) {
    super(tiles);
    this.drawing = drawing;
    this.#listeners = listeners;
  }

  // CesiumJS cannot send each kind of login, and does not find errors that are called images.
  protected override loadImage(url: string): Promise<ImageryTypes> | undefined {
    return this.#loading < RequestScheduler.maximumRequestsPerServer ? this.#load(url) : undefined;
  }

  async #load(url: string): Promise<ImageryTypes> {
    const { signal, onLoad, onRefused } = this.#listeners;
    this.#loading += 1;
    try {
      return await loadImage(url, { signal, bitmap: AS_TEXTURE });
    } catch (error) {
      // Nobody needs an image of a layer that is gone, nor an error about it.
      if (signal.aborted) {
        return emptyImage();
      }
      if (!(error instanceof RefusedError)) {
        throw error;
      }
      onRefused(error);
      return emptyImage();
    } finally {
      this.#loading -= 1;
      onLoad();
    }
  }
}
