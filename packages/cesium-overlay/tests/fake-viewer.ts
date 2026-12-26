import type { Vector3 } from "@mapez/mapi-cesium-worker";
import type { CesiumOverlayViewer } from "../src/index.js";

/** What a test can change of a viewer, whose frames it draws by hand. */
export class FakeViewer implements CesiumOverlayViewer {
  readonly #listeners = new Set<() => void>();
  readonly container = document.createElement("div");
  readonly canvas = document.createElement("canvas");
  readonly scene;

  constructor(width = 800, height = 600) {
    this.container.append(this.canvas);
    document.body.append(this.container);
    this.resize(width, height);
    this.scene = {
      mode: 3,
      canvas: this.canvas,
      camera: {
        positionWC: { x: 7e6, y: 0, z: 0 } as Vector3,
        directionWC: { x: -1, y: 0, z: 0 },
        upWC: { x: 0, y: 0, z: 1 },
        rightWC: { x: 0, y: 1, z: 0 },
        frustum: { fov: 1, near: 1, far: 1e8 } as { near: number; far: number },
      },
      postRender: {
        addEventListener: (listener: () => void) => {
          this.#listeners.add(listener);
          return () => this.#listeners.delete(listener);
        },
      },
    };
  }

  get listeners(): number {
    return this.#listeners.size;
  }

  resize(width: number, height: number): void {
    for (const [name, value] of Object.entries({ clientWidth: width, clientHeight: height })) {
      Object.defineProperty(this.canvas, name, { value, configurable: true });
    }
  }

  frame(): void {
    for (const listener of this.#listeners) {
      listener();
    }
  }

  /** Moves the camera by some metres, and draws the frame that shows it. */
  move(metres = 100): void {
    const { positionWC } = this.scene.camera;
    this.scene.camera.positionWC = { ...positionWC, x: positionWC.x + metres };
    this.frame();
  }
}
