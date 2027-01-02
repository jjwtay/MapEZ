import { defineOptions, parseBoolean, parseString } from "@mapez/element-core";
import { VideoOverlay, type VideoOverlayOptions } from "leaflet";
import { ImageOverlayElement } from "./image-overlay-element.js";

/** The videos that were given to an overlay. Leaflet has them only once the overlay is on a map. */
const givenVideos = new WeakMap<VideoOverlay, HTMLVideoElement>();

/** Changes an option of an overlay, and its video if there is one yet. */
function changeVideo(
  overlay: VideoOverlay,
  options: Partial<VideoOverlayOptions>,
  change: (video: HTMLVideoElement) => void,
): void {
  Object.assign(overlay.options, options);
  const video: HTMLVideoElement | undefined = overlay.getElement() ?? givenVideos.get(overlay);
  if (video) {
    change(video);
  }
}

/**
 * `<leaflet-video-overlay>`: a Leaflet `VideoOverlay`, a video stretched over
 * geographic bounds. Needs `bounds`, and either a `url` or a child `<video>`
 * element. Use a child `<video>` with `<source>` children to offer several
 * formats. The video options the element has, such as `muted`, apply to the
 * child `<video>`; those it doesn't have leave the video's own attributes.
 * The element puts the `<video>` back when the overlay is removed.
 *
 * `autoplay`, `controls`, `loop`, `muted`, `plays-inline` and
 * `keep-aspect-ratio` update the existing video element; `url` and other
 * options replace the overlay.
 *
 * @example
 * ```html
 * <leaflet-video-overlay bounds="32, -130, 13, -100" muted loop>
 *   <video>
 *     <source src="https://example.com/storm.webm" type="video/webm">
 *     <source src="https://example.com/storm.mp4" type="video/mp4">
 *   </video>
 * </leaflet-video-overlay>
 * ```
 */
export class VideoOverlayElement extends ImageOverlayElement {
  /** The element's tag name. */
  static override readonly elementName: string = "leaflet-video-overlay";

  /** Attribute `autoplay`. */
  declare autoplay: VideoOverlayOptions["autoplay"];
  /** Attribute `controls`. */
  declare controls: VideoOverlayOptions["controls"];
  /** Attribute `loop`. */
  declare loop: VideoOverlayOptions["loop"];
  /** Attribute `keep-aspect-ratio`. */
  declare keepAspectRatio: VideoOverlayOptions["keepAspectRatio"];
  /** Attribute `muted`. */
  declare muted: VideoOverlayOptions["muted"];
  /** Attribute `plays-inline`. */
  declare playsInline: VideoOverlayOptions["playsInline"];

  static {
    defineOptions<VideoOverlayElement, VideoOverlay>(this, {
      url: { parse: parseString, option: false },
      autoplay: {
        parse: parseBoolean,
        update: (overlay, autoplay) => {
          changeVideo(overlay, { autoplay }, (video) => {
            video.autoplay = autoplay;
          });
        },
      },
      controls: {
        parse: parseBoolean,
        update: (overlay, controls) => {
          changeVideo(overlay, { controls }, (video) => {
            video.controls = controls;
          });
        },
      },
      loop: {
        parse: parseBoolean,
        update: (overlay, loop) => {
          changeVideo(overlay, { loop }, (video) => {
            video.loop = loop;
          });
        },
      },
      keepAspectRatio: {
        parse: parseBoolean,
        update: (overlay, keep) => {
          changeVideo(overlay, { keepAspectRatio: keep }, (video) => {
            video.style.objectFit = keep ? "" : "fill";
          });
        },
      },
      muted: {
        parse: parseBoolean,
        update: (overlay, muted) => {
          changeVideo(overlay, { muted }, (video) => {
            video.muted = muted;
          });
        },
      },
      playsInline: {
        parse: parseBoolean,
        update: (overlay, playsInline) => {
          changeVideo(overlay, { playsInline }, (video) => {
            video.playsInline = playsInline;
          });
        },
      },
    });
  }

  #video: HTMLVideoElement | undefined;
  readonly #observer = new MutationObserver(() => {
    if (!this.leaflet) {
      this.rebuild();
    }
  });

  /** The video overlay, while the element is in a map with a video and bounds. */
  override get leaflet(): VideoOverlay | undefined {
    const overlay = super.leaflet;
    return overlay instanceof VideoOverlay ? overlay : undefined;
  }

  /** Creates the overlay and watches for a child `<video>`. Called by the browser. */
  override connectedCallback(): void {
    super.connectedCallback();
    this.#observer.observe(this, { childList: true });
  }

  /** Removes the overlay. Called by the browser. */
  override disconnectedCallback(): void {
    this.#observer.disconnect();
    super.disconnectedCallback();
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The video overlay, or `undefined` without a video or `bounds`.
   */
  protected override createLayer(): VideoOverlay | undefined {
    const video = [...this.children].find((child) => child instanceof HTMLVideoElement);
    const source = video ?? this.url;
    const { bounds } = this;
    if (source === undefined || bounds === undefined) {
      return undefined;
    }
    this.#video = video;
    if (video) {
      this.#applyOptionsTo(video);
    }
    const overlay = new VideoOverlay(source, bounds, this.layerOptions<VideoOverlayOptions>());
    if (video) {
      givenVideos.set(overlay, video);
    }
    return overlay;
  }

  /**
   * Leaflet sets the video options only on a `<video>` it creates, so give a
   * child `<video>` the options this element has, leaving the rest to the
   * video's own attributes.
   */
  #applyOptionsTo(video: HTMLVideoElement): void {
    const { autoplay, controls, loop, muted, playsInline, keepAspectRatio } = this;
    if (autoplay !== undefined) {
      video.autoplay = autoplay;
    }
    if (controls !== undefined) {
      video.controls = controls;
    }
    if (loop !== undefined) {
      video.loop = loop;
    }
    if (muted !== undefined) {
      video.muted = muted;
    }
    if (playsInline !== undefined) {
      video.playsInline = playsInline;
    }
    if (keepAspectRatio !== undefined) {
      video.style.objectFit = keepAspectRatio ? "" : "fill";
    }
  }

  /**
   * Removes the overlay and puts its child `<video>` back in the element.
   *
   * @param overlay - The overlay to remove.
   */
  protected override detach(overlay: VideoOverlay): void {
    super.detach(overlay);
    if (this.#video) {
      this.append(this.#video);
      this.#video = undefined;
    }
  }
}
