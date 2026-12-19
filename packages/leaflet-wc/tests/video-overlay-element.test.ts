// @vitest-environment jsdom
import { VideoOverlay } from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import { ImageOverlayElement, VideoOverlayElement } from "../src/index.js";
import { inPane, leafletOf, query, settle } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
});

const setup = (attributes: string, children = "") => {
  const { root, map } = inPane(
    `<leaflet-video-overlay bounds="0, 0, 1, 1" ${attributes}>${children}</leaflet-video-overlay>`,
  );
  return { map, element: query(root, "leaflet-video-overlay", VideoOverlayElement) };
};

const videoOf = (element: VideoOverlayElement): HTMLVideoElement => leafletOf(element).getElement();

describe("VideoOverlayElement", () => {
  it("is registered as <leaflet-video-overlay> and extends ImageOverlayElement", () => {
    expect(VideoOverlayElement.elementName).toBe("leaflet-video-overlay");
    expect(customElements.get("leaflet-video-overlay")).toBe(VideoOverlayElement);
    expect(document.createElement("leaflet-video-overlay")).toBeInstanceOf(ImageOverlayElement);
    expectTypeOf<VideoOverlayElement["leaflet"]>().toEqualTypeOf<VideoOverlay | undefined>();
  });

  it("adds a VideoOverlay from a url with the video options", () => {
    const { element } = setup(
      `url="https://v.example/a.mp4" autoplay="false" controls loop="false" muted`,
    );
    const video = videoOf(element);

    expect(element.leaflet).toBeInstanceOf(VideoOverlay);
    expect(video.querySelector("source")?.getAttribute("src")).toBe("https://v.example/a.mp4");
    expect(video).toMatchObject({ autoplay: false, controls: true, loop: false, muted: true });
  });

  it("uses a child <video> element, for several sources", () => {
    const { element } = setup(
      "",
      `<video><source src="https://v.example/a.webm"><source src="https://v.example/a.mp4"></video>`,
    );

    const video = videoOf(element);
    expect(video.querySelectorAll("source")).toHaveLength(2);
    expect(element.contains(video)).toBe(false);
  });

  it("applies the options it has to a child <video>, leaving the video's own for the rest", () => {
    const { element } = setup(
      `muted loop="false" controls keep-aspect-ratio="false"`,
      `<video loop autoplay><source src="https://v.example/a.mp4"></video>`,
    );
    const video = videoOf(element);

    expect(video.muted).toBe(true);
    expect(video.loop).toBe(false);
    expect(video.controls).toBe(true);
    expect(video.style.objectFit).toBe("fill");
    expect(video.autoplay).toBe(true);
    expect(video.playsInline).toBe(false);
  });

  it("puts the child <video> back when removed from the map", () => {
    const { element } = setup("", `<video><source src="https://v.example/a.mp4"></video>`);
    const video = videoOf(element);

    element.remove();

    expect(video.parentElement).toBe(element);
  });

  it("updates the video element's settings in place", () => {
    const { element } = setup(`url="https://v.example/a.mp4"`);
    const layer = leafletOf(element);

    element.setAttribute("loop", "false");
    element.controls = true;
    element.muted = true;
    element.autoplay = false;
    element.playsInline = false;
    element.keepAspectRatio = false;

    expect(element.leaflet).toBe(layer);
    expect(videoOf(element)).toMatchObject({
      loop: false,
      controls: true,
      muted: true,
      autoplay: false,
      playsInline: false,
    });
    expect(videoOf(element).style.objectFit).toBe("fill");
  });

  it("replaces the overlay when the url changes", async () => {
    const { element } = setup(`url="https://v.example/a.mp4"`);
    const before = element.leaflet;

    element.url = "https://v.example/b.mp4";
    await settle();

    expect(element.leaflet).not.toBe(before);
    expect(videoOf(element).querySelector("source")?.getAttribute("src")).toBe(
      "https://v.example/b.mp4",
    );
  });
});
