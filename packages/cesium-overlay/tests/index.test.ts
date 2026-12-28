// @vitest-environment jsdom
import type { CesiumWorkerViewport } from "@mapez/mapi-cesium-worker";
import type { CesiumWidget, Viewer } from "cesium";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  CesiumOverlay,
  type CesiumOverlayDraw,
  type CesiumOverlayOptions,
  type CesiumOverlayViewer,
} from "../src/index.js";
import { FakeViewer } from "./fake-viewer.js";

const transfer = vi.fn<(image: ImageBitmap) => void>();

const imageOf = (width = 800, height = 600): ImageBitmap => ({
  width,
  height,
  close: vi.fn<() => void>(),
});

/** One call of `draw`, which the test answers when it wants. */
interface Call {
  readonly camera: CesiumWorkerViewport;
  readonly pixelRatio: number;
  readonly signal: AbortSignal;
  readonly resolve: (image?: ImageBitmap) => Promise<void>;
  readonly reject: (error: unknown) => Promise<void>;
}

/** Longer than the default delay, with the frame of the browser after it. */
const STOPPED = 200;

const settle = async (): Promise<void> => {
  await vi.advanceTimersByTimeAsync(0);
};

function create(options: Omit<CesiumOverlayOptions, "draw"> = {}, viewer = new FakeViewer()) {
  const calls: Call[] = [];
  const draw: CesiumOverlayDraw = (camera, { pixelRatio, signal }) =>
    new Promise((resolve, reject) => {
      calls.push({
        camera,
        pixelRatio,
        signal,
        resolve: (image) => {
          resolve(image);
          return settle();
        },
        reject: (error) => {
          reject(error);
          return settle();
        },
      });
    });
  const overlay = new CesiumOverlay(viewer, { ...options, draw });
  const isShown = (): boolean => overlay.canvas.style.visibility !== "hidden";
  return { viewer, overlay, calls, isShown };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    transferFromImageBitmap: transfer,
  } as unknown as null);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  transfer.mockClear();
  document.body.replaceChildren();
});

it("accepts a Cesium Viewer or CesiumWidget", () => {
  expectTypeOf<Viewer>().toExtend<CesiumOverlayViewer>();
  expectTypeOf<CesiumWidget>().toExtend<CesiumOverlayViewer>();
  expect(create().overlay).toBeInstanceOf(CesiumOverlay);
});

describe("the canvas", () => {
  it("lies right over that of Cesium, and leaves the pointer to it", () => {
    const { viewer, overlay } = create();
    expect(viewer.canvas.nextSibling).toBe(overlay.canvas);
    expect(overlay.canvas.style.position).toBe("absolute");
    expect(overlay.canvas.style.pointerEvents).toBe("none");
  });

  it("shows the first image as soon as it is drawn", async () => {
    const { calls, overlay, isShown } = create();
    expect(calls).toHaveLength(1);
    expect(isShown()).toBe(false);
    const image = imageOf(1600, 1200);
    await calls[0]?.resolve(image);
    expect(isShown()).toBe(true);
    expect(transfer).toHaveBeenCalledExactlyOnceWith(image);
    expect([overlay.canvas.width, overlay.canvas.height]).toEqual([1600, 1200]);
  });

  it("gives the camera and the pixel ratio to the function that draws", () => {
    vi.stubGlobal("devicePixelRatio", 2);
    const { calls } = create();
    vi.unstubAllGlobals();
    expect(calls[0]?.pixelRatio).toBe(2);
    expect(calls[0]?.camera).toMatchObject({ position: { x: 7e6 }, width: 800, height: 600 });
  });

  it("is hidden when there is nothing to draw", async () => {
    const { calls, overlay, isShown } = create();
    await calls[0]?.resolve(imageOf());
    overlay.redraw();
    await calls[1]?.resolve();
    expect(isShown()).toBe(false);
  });
});

describe("when the camera moves", () => {
  it("hides the canvas, and draws once when the camera has been still", async () => {
    const { viewer, calls, isShown } = create();
    await calls[0]?.resolve(imageOf());
    viewer.move();
    expect(isShown()).toBe(false);
    vi.advanceTimersByTime(100);
    viewer.move();
    vi.advanceTimersByTime(149);
    expect(calls).toHaveLength(1);
    // Cesium draws no frame, as with its `requestRenderMode`.
    vi.advanceTimersByTime(1);
    vi.advanceTimersToNextFrame();
    expect(calls).toHaveLength(2);
    expect(calls[1]?.camera.position.x).toBe(7e6 + 200);
    await calls[1]?.resolve(imageOf());
    expect(isShown()).toBe(true);
  });

  it("does not take a slow frame for a stop", () => {
    const { viewer, calls } = create();
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) =>
      frames.push(callback),
    );
    vi.stubGlobal("cancelAnimationFrame", (id: number) => {
      frames[id - 1] = () => {};
    });
    viewer.move();
    for (let turn = 0; turn < 5; turn += 1) {
      // Cesium asks for its next frame, which comes after the delay is over.
      requestAnimationFrame(() => viewer.move());
      vi.advanceTimersByTime(300);
      for (let index = 0; index < frames.length; index += 1) {
        frames[index]?.(0);
      }
      frames.length = 0;
    }
    vi.unstubAllGlobals();
    expect(calls).toHaveLength(1);
  });

  it("cancels the drawing that is on its way, and never shows its image", async () => {
    const { viewer, calls, isShown } = create();
    viewer.move();
    expect(calls[0]?.signal.aborted).toBe(true);
    const late = imageOf();
    await calls[0]?.resolve(late);
    expect(isShown()).toBe(false);
    expect(transfer).not.toHaveBeenCalled();
    expect(late.close).toHaveBeenCalledOnce();
  });

  it("does nothing for the noise of floating point, or when nothing moves", async () => {
    const { viewer, calls, isShown } = create();
    await calls[0]?.resolve(imageOf());
    for (let turn = 0; turn < 50; turn += 1) {
      viewer.move(turn % 2 === 0 ? 1e-9 : -1e-9);
    }
    vi.advanceTimersByTime(1000);
    expect(isShown()).toBe(true);
    expect(calls).toHaveLength(1);
  });

  it("notices a slow movement, also when each step of it is tiny", () => {
    const { viewer, calls } = create();
    for (let turn = 0; turn < 50; turn += 1) {
      viewer.move(1e-5);
    }
    expect(calls[0]?.signal.aborted).toBe(true);
  });

  it.each([
    ["the size", (viewer: FakeViewer) => viewer.resize(801, 600)],
    [
      "the field of view",
      (viewer: FakeViewer) => Object.assign(viewer.scene.camera.frustum, { fov: 1.1 }),
    ],
    ["the direction", (viewer: FakeViewer) => (viewer.scene.camera.directionWC.y = 0.001)],
    ["the roll", (viewer: FakeViewer) => (viewer.scene.camera.upWC.y = 0.001)],
  ])("takes a change of %s for a movement", (_, change) => {
    const { viewer, calls } = create();
    change(viewer);
    viewer.frame();
    vi.advanceTimersByTime(STOPPED);
    expect(calls).toHaveLength(2);
  });

  it("waits as long as `delay` says", () => {
    const { viewer, calls } = create({ delay: 20 });
    viewer.move();
    vi.advanceTimersByTime(20);
    vi.advanceTimersToNextFrame();
    expect(calls).toHaveLength(2);
  });

  it("keeps the old image while it moves when it should not be hidden", async () => {
    const { viewer, overlay, calls, isShown } = create({ hideWhileMoving: false });
    await calls[0]?.resolve(imageOf());
    viewer.move();
    expect(isShown()).toBe(true);
    overlay.hideWhileMoving = true;
    viewer.move();
    expect(isShown()).toBe(false);
  });
});

describe("redraw", () => {
  it("keeps the image until the new one is there", async () => {
    const { overlay, calls, isShown } = create();
    await calls[0]?.resolve(imageOf());
    overlay.redraw();
    expect(isShown()).toBe(true);
    await calls[1]?.resolve(imageOf());
    expect(transfer).toHaveBeenCalledTimes(2);
  });

  it("cancels the drawing before it", async () => {
    const { overlay, calls } = create();
    overlay.redraw();
    expect(calls.map(({ signal }) => signal.aborted)).toEqual([true, false]);
    await calls[1]?.resolve(imageOf());
    await calls[0]?.resolve(imageOf());
    expect(transfer).toHaveBeenCalledOnce();
  });

  it("waits for the camera when it is moving", () => {
    const { viewer, overlay, calls } = create();
    viewer.move();
    overlay.redraw();
    expect(calls).toHaveLength(1);
    vi.advanceTimersByTime(STOPPED);
    expect(calls).toHaveLength(2);
  });
});

describe("when a drawing fails", () => {
  it("hides the old image, and reports the error", async () => {
    const onError = vi.fn<(error: unknown) => void>();
    const { overlay, calls, isShown } = create({ onError, hideWhileMoving: false });
    await calls[0]?.resolve(imageOf());
    overlay.redraw();
    const error = new Error("no data");
    await calls[1]?.reject(error);
    expect(isShown()).toBe(false);
    expect(onError).toHaveBeenCalledExactlyOnceWith(error);
  });

  it("logs the error without `onError`", async () => {
    const log = vi.spyOn(console, "error").mockReturnValue();
    const { calls } = create();
    const error = new Error("no data");
    await calls[0]?.reject(error);
    expect(log).toHaveBeenCalledExactlyOnceWith(error);
  });

  it("does not report a drawing that was cancelled", async () => {
    const onError = vi.fn<(error: unknown) => void>();
    const { overlay, calls } = create({ onError });
    overlay.redraw();
    await calls[0]?.reject(new Error("aborted"));
    expect(onError).not.toHaveBeenCalled();
  });

  it("reports a function that throws at once", async () => {
    const onError = vi.fn<(error: unknown) => void>();
    const error = new Error("at once");
    const overlay = new CesiumOverlay(new FakeViewer(), {
      onError,
      draw: () => {
        throw error;
      },
    });
    await settle();
    expect(onError).toHaveBeenCalledExactlyOnceWith(error);
    overlay.destroy();
  });
});

describe("what cannot be drawn", () => {
  it.each([
    ["in 2D", (viewer: FakeViewer) => (viewer.scene.mode = 2)],
    [
      "with an orthographic camera",
      (viewer: FakeViewer) => (viewer.scene.camera.frustum = { near: 1, far: 2 }),
    ],
    ["without a size", (viewer: FakeViewer) => viewer.resize(0, 0)],
  ])("is hidden %s, and drawn again after it", async (_, change) => {
    const { viewer, calls, isShown } = create({ hideWhileMoving: false });
    await calls[0]?.resolve(imageOf());
    const { mode, camera } = viewer.scene;
    const { frustum } = camera;
    change(viewer);
    viewer.frame();
    expect(isShown()).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(calls).toHaveLength(1);
    viewer.scene.mode = mode;
    camera.frustum = frustum;
    viewer.resize(800, 600);
    viewer.frame();
    vi.advanceTimersByTime(STOPPED);
    expect(calls).toHaveLength(2);
  });
});

describe("destroy", () => {
  it("takes away the canvas and stops everything, also when it is called twice", async () => {
    const { viewer, overlay, calls } = create();
    viewer.move();
    overlay.destroy();
    overlay.destroy();
    vi.advanceTimersByTime(1000);
    overlay.redraw();
    expect(viewer.listeners).toBe(0);
    expect(overlay.canvas.isConnected).toBe(false);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.signal.aborted).toBe(true);
  });
});
