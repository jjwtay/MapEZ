import type { PerspectiveView, ShapeFeature } from "@mapez/client-core";
import { type ShownFeatures, SourceCanvas } from "@mapez/feature-canvas";
import type { ContainerPoint } from "@mapez/mapi";
import { type CesiumWidget, Event, type Scene, SceneMode } from "cesium";
import { Ground } from "./ground.js";
import { Heights } from "./heights.js";
import { GroundProjector } from "./projector.js";
import { isSameSight, type Sight, sightOf } from "./sight.js";
import { viewOf } from "./view.js";

/** Features on a canvas over a globe, which is what an element for them has as its `cesium`. */
export interface FeatureOverlay {
  /** The canvas. It lies over that of CesiumJS, and is hidden while it does not fit what the camera sees. */
  readonly canvas: HTMLCanvasElement;
  /** Is raised with each error. Without a listener, errors are in the console. */
  readonly errorEvent: Event<(error: unknown) => void>;
}

/** What an overlay shows. */
export interface OverlayFeatures extends ShownFeatures {
  /** Whether places with pixels of a size are shown, in degrees of longitude. */
  readonly isShownAt: (resolution: number) => boolean;
}

/** What can change while an overlay stays. */
interface OverlayOptions {
  /** Whether to draw in each frame while the camera moves. By default, if that is fast. */
  readonly continuous?: boolean | undefined;
}

const STYLE: Partial<CSSStyleDeclaration> = {
  position: "absolute",
  top: "0",
  left: "0",
  width: "100%",
  height: "100%",
  // The pointer belongs to the map below.
  pointerEvents: "none",
  visibility: "hidden",
};

/** How long the camera has to be still, in milliseconds. */
const STILL = 150;
/** A drawing that takes longer would make the globe slow. A frame has 16 milliseconds. */
const FAST = 8;
/** How long to measure heights for a drawing. */
const MEASURING = 6;

/** Draws the features of a source over a globe, and loads those that the camera sees. */
export class GlobeCanvas implements FeatureOverlay {
  readonly canvas: HTMLCanvasElement = document.createElement("canvas");
  readonly errorEvent = new Event<(error: unknown) => void>();
  readonly #options: () => OverlayOptions;
  readonly #features = new SourceCanvas({
    onChange: () => this.redraw(),
    onError: (error) => this.#onError(error),
  });
  readonly #onError: (error: unknown) => void;
  #isShownAt: OverlayFeatures["isShownAt"] | undefined;
  #scene: Scene | undefined;
  #listening: readonly (() => void)[] = [];

  #sight: Sight | undefined;
  #ground: Ground | undefined;
  #heights: Heights | undefined;
  /** What to load for the sight. It is another one when something else is to be loaded. */
  #view: PerspectiveView | undefined;
  #projector: GroundProjector | undefined;

  #isMoving = false;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #frame: number | undefined;
  /** How long the last drawing took. */
  #cost = 0;

  /**
   * @param options - Gives the options that are valid then.
   * @param onError - Gets the errors of what is shown.
   */
  constructor(options: () => OverlayOptions, onError: (error: unknown) => void) {
    this.#options = options;
    this.#onError = onError;
    Object.assign(this.canvas.style, STYLE);
  }

  /** Tells an error to those who listen. */
  tell(error: unknown): void {
    if (this.errorEvent.numberOfListeners > 0) {
      this.errorEvent.raiseEvent(error);
    } else {
      console.error(error);
    }
  }

  /** Begins to draw over a globe, right above an element in it. */
  add({ scene }: CesiumWidget, below: Element): void {
    below.after(this.canvas);
    this.#scene = scene;
    this.#heights = scene.globe && new Heights(scene.globe);
    this.#listening = [
      scene.postRender.addEventListener(() => this.#check(scene)),
      scene.globe?.tileLoadProgressEvent.addEventListener((count: number) => {
        if (count === 0) {
          this.#renewHeights();
        }
      }) ?? (() => {}),
    ];
    this.#sight = sightOf(scene);
    this.redraw();
  }

  /** Stops all. The globe can be destroyed already. */
  remove(): void {
    for (const stopListening of this.#listening) {
      stopListening();
    }
    this.#listening = [];
    this.#scene = undefined;
    this.#sight = undefined;
    this.#projector = undefined;
    this.#cancel();
    this.#features.stop();
    this.canvas.remove();
  }

  /** Shows other features, as soon as they are loaded, or none. */
  show(features: OverlayFeatures | undefined): void {
    this.#isShownAt = features?.isShownAt;
    this.#view = undefined;
    this.#features.show(features);
  }

  /** Draws again, as soon as the camera is still. */
  redraw(): void {
    if (this.#sight && !this.#isMoving) {
      this.#frame ??= requestAnimationFrame(() => {
        this.#frame = undefined;
        this.#settle();
      });
    }
  }

  /** Draws again, and finds out again what is shown from how far away. */
  review(): void {
    this.#view = undefined;
    this.redraw();
  }

  // The camera ---------------------------------------------------------------

  /** After each frame: finds out whether the camera has moved. */
  #check(scene: Scene): void {
    const sight = sightOf(scene);
    if (sight && this.#sight && isSameSight(this.#sight, sight)) {
      return;
    }
    this.#sight = sight;
    this.#view = undefined;
    this.#cancel();
    if (!sight) {
      this.#hide();
      return;
    }
    this.#isMoving = true;
    if (this.#options().continuous ?? this.#cost <= FAST) {
      this.#draw(scene, sight, 0);
    } else {
      this.#hide();
    }
    // Not by the frames of CesiumJS: there can be none when nothing moves.
    this.#timer = setTimeout(() => this.#stop(), STILL);
  }

  /**
   * The time is over, but a slow frame can take longer than that. If one is due, it comes before this
   * one, and cancels it when the camera is still moving.
   */
  #stop(): void {
    this.#isMoving = false;
    this.redraw();
  }

  #cancel(): void {
    clearTimeout(this.#timer);
    if (this.#frame !== undefined) {
      cancelAnimationFrame(this.#frame);
    }
    this.#frame = undefined;
    this.#isMoving = false;
  }

  #hide(): void {
    this.canvas.style.visibility = "hidden";
  }

  get #isHidden(): boolean {
    return this.canvas.style.visibility === "hidden";
  }

  // Drawing ------------------------------------------------------------------

  /** Loads and draws what the camera sees, now that it is still. */
  #settle(): void {
    const sight = this.#sight;
    if (!this.#scene || !sight) {
      return;
    }
    const view = this.#viewOf(this.#scene, sight);
    void this.#features.load(view);
    this.#draw(this.#scene, sight, MEASURING);
    if (this.#heights?.isMissing) {
      this.redraw();
    }
  }

  #groundOf(scene: Scene): Ground {
    if (!this.#ground?.isOf(scene)) {
      this.#ground = new Ground(scene);
    }
    return this.#ground;
  }

  /** The heights of the ground, unless a scene shows none. */
  #heightsOf({ mode }: Scene): Heights | undefined {
    return mode === SceneMode.SCENE2D || this.#heights?.isFlat ? undefined : this.#heights;
  }

  /** How high the ground is below the camera. */
  #baseOf(scene: Scene, { place }: Sight): number {
    return this.#heightsOf(scene)?.at(place.longitude, place.latitude) ?? 0;
  }

  #viewOf(scene: Scene, sight: Sight): PerspectiveView {
    const isShownAt = (resolution: number): boolean => this.#isShownAt?.(resolution) !== false;
    return (this.#view ??= viewOf(
      sight,
      this.#groundOf(scene),
      this.#baseOf(scene, sight),
      isShownAt,
    ));
  }

  #draw(scene: Scene, sight: Sight, measuring: number): void {
    const { canvas } = this;
    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }
    const start = performance.now();
    const { width, height } = sight;
    const ratio = devicePixelRatio;
    const size = [Math.round(width * ratio), Math.round(height * ratio)] as const;
    if (canvas.width !== size[0] || canvas.height !== size[1]) {
      [canvas.width, canvas.height] = size;
    }
    const heights = this.#heightsOf(scene);
    heights?.start(measuring);
    this.#projector = new GroundProjector(sight, {
      ground: this.#groundOf(scene),
      heights,
      base: this.#baseOf(scene, sight),
    });
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    this.#features.draw(context, this.#viewOf(scene, sight), {
      mapi: this.#projector,
      area: [0, 0, width, height],
    });
    canvas.style.visibility = "";
    this.#cost = performance.now() - start - (heights?.spent ?? 0);
  }

  /** More exact ground is there, or another one. */
  #renewHeights(): void {
    const heights = this.#heights;
    const wasHigh = this.#projector?.hasHeights === true;
    if (heights && (wasHigh || !heights.isFlat)) {
      heights.renew();
      this.redraw();
    }
  }

  // What is where ------------------------------------------------------------

  /** The features at a pixel, the topmost first. There are none while the canvas is hidden. */
  featuresNear(point: ContainerPoint, tolerance: number | undefined): readonly ShapeFeature[] {
    return this.#isHidden ? [] : this.#features.featuresAt(point, tolerance);
  }

  /** The features at a place as it was last drawn, the topmost first. */
  featuresAt(lng: number, lat: number, tolerance: number | undefined): readonly ShapeFeature[] {
    const inWorld = lng - Math.floor((lng + 180) / 360) * 360;
    // The last drawing can have taken all of the time for heights.
    this.#heights?.start(MEASURING);
    const pixels = this.#projector?.pointsOf([[inWorld, lat]]) ?? [];
    const found: ShapeFeature[] = [];
    for (let index = 0; index < pixels.length; index += 2) {
      const [x = 0, y = 0] = [pixels[index], pixels[index + 1]];
      found.push(...this.featuresNear({ x, y }, tolerance));
    }
    return [...new Set(found)];
  }
}
