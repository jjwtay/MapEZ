/** A layer plugin that draws the polygons of a KML file as a Cesium camera sees them. */
import { parseKml, type RgbaColor } from "@kml-ts/parser";
import type {
  LayerPlugin,
  MapLayer,
  PluginHost,
  PluginImage,
  PluginMessage,
  RenderRequest,
  RequestAnswer,
} from "@map-worker/core/plugin";
import type { CesiumWorkerViewport } from "@mapez/mapi-cesium-worker";
import { saxAdapter } from "@xmlez/adapter-sax";
import { facesOf } from "./internal/faces.js";
import { Scene } from "./internal/scene.js";
import type { KmlContract } from "./kml-contract.js";
import { SCREEN, type ViewMessage } from "./view.js";

const cssOf = ({ red, green, blue, alpha }: RgbaColor, light = 1): string =>
  `rgb(${red * light} ${green * light} ${blue * light} / ${alpha})`;

const isView = (message: PluginMessage): message is ViewMessage => message.type === "view";

export default class KmlPlugin implements LayerPlugin<KmlContract> {
  readonly #options: KmlContract["options"];
  #scene = new Scene([]);
  #camera: CesiumWorkerViewport | undefined;
  #stats = { faces: 0, drawn: 0, placingMs: 0, paintingMs: 0 };

  constructor(_host: PluginHost<KmlContract>, options: KmlContract["options"]) {
    this.#options = options;
  }

  async init(): Promise<void> {
    const response = await fetch(this.#options.url);
    if (!response.ok) {
      throw new Error(`${this.#options.url} answered with status ${response.status}`);
    }
    const faces = facesOf(parseKml(await response.text(), saxAdapter));
    this.#scene = new Scene(faces);
    this.#stats = { ...this.#stats, faces: faces.length };
  }

  layers(): readonly MapLayer[] {
    return [{ name: this.#options.name, crs: [SCREEN] }];
  }

  onMessage(message: PluginMessage): void {
    if (isView(message)) {
      this.#camera = message.camera;
    }
  }

  render({ width, height }: RenderRequest): PluginImage {
    // Another one can come while other layers are drawn, so take it now.
    const camera = this.#camera;
    if (camera === undefined) {
      throw new Error("there is no camera yet: send a view first");
    }
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    if (context === null) {
      throw new Error("There is no 2D context");
    }
    const start = performance.now();
    const views = this.#scene.view(camera);
    const placed = performance.now();
    context.scale(width / camera.width, height / camera.height);
    context.lineJoin = "round";
    for (const { face, light, rings } of views) {
      context.beginPath();
      for (const ring of rings) {
        for (const [x, y] of ring) {
          context.lineTo(x, y);
        }
        context.closePath();
      }
      if (face.fill !== undefined) {
        context.fillStyle = cssOf(face.fill, light);
        context.fill("evenodd");
      }
      if (face.stroke !== undefined) {
        context.strokeStyle = cssOf(face.stroke);
        context.lineWidth = face.lineWidth;
        context.stroke();
      }
    }
    this.#stats = {
      ...this.#stats,
      drawn: views.length,
      placingMs: placed - start,
      paintingMs: performance.now() - placed,
    };
    return canvas;
  }

  onRequest(): RequestAnswer<KmlContract, "kml:stats"> {
    return this.#stats;
  }
}
