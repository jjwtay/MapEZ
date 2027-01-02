// @vitest-environment jsdom
import type * as Cesium from "cesium";
import { Cartesian3, type CesiumWidget, Math as CesiumMath, type Viewer } from "cesium";
import { SYNC } from "@mapez/element-core";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { CesiumElement, MapElement } from "../src/index.js";
import { failure, FakeWidget, widgets } from "./fake-widget.js";
import { settle, show } from "./helpers.js";

vi.mock("cesium", async (original) => {
  const { FakeWidget: CesiumWidget } = await import("./fake-widget.js");
  return { ...(await original<typeof Cesium>()), CesiumWidget };
});

beforeEach(() => {
  widgets.length = 0;
});

afterEach(() => {
  failure.error = undefined;
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const view = ({ position, height, heading, pitch, roll }: MapElement) => ({
  position,
  height,
  heading,
  pitch,
  roll,
});

/** Where the camera really is, in degrees. */
function cameraOf({ scene: { camera } }: FakeWidget) {
  const { latitude, longitude, height } = camera.positionCartographic;
  const degrees = [latitude, longitude, camera.heading, camera.pitch, camera.roll].map((angle) =>
    CesiumMath.toDegrees(angle),
  );
  return [...degrees.map((angle) => Math.round(angle * 1e6) / 1e6), Math.round(height * 1e3) / 1e3];
}

describe("<cesium-map>", () => {
  it("shows a globe that fills it, without imagery that needs an account", () => {
    const ready = vi.fn<(event: Event) => void>();
    document.body.addEventListener("cesium-ready", ready, { capture: true, once: true });
    const { map, widget } = show(`<cesium-map><p></p></cesium-map>`);
    expect(widgets).toHaveLength(1);
    expect(widget.options).toEqual({ baseLayer: false });
    expect(map.cesium).toBe(widget);
    expect(map).toBeInstanceOf(CesiumElement);
    expect(map.firstElementChild).toBe(widget.container);
    expect(widget.container.style).toMatchObject({ width: "100%", height: "100%" });
    expect(map.style.display).toBe("block");
    expect(ready.mock.calls[0]?.[0]).toMatchObject({ detail: widget });
    expectTypeOf(map.cesium).toEqualTypeOf<CesiumWidget | undefined>();
  });

  it("leaves a display alone that the page has set", () => {
    const { map } = show(`<cesium-map style="display: flex"></cesium-map>`);
    expect(map.style.display).toBe("flex");
  });

  it("leaves the camera where CesiumJS has it, as long as nothing is set", () => {
    const { widget } = show(`<cesium-map></cesium-map>`);
    const other = new FakeWidget(document.createElement("div"));
    expect(cameraOf(widget)).toEqual(cameraOf(other));
  });

  it("puts the camera at a place, and looks straight down with the north on top", () => {
    const { map, widget } = show(`<cesium-map position="46.8, 8.2" height="400000"></cesium-map>`);
    expect(cameraOf(widget)).toEqual([46.8, 8.2, 360, -90, 0, 400000]);
    expect(view(map)).toEqual({
      position: [46.8, 8.2],
      height: 400000,
      heading: 0,
      pitch: -90,
      roll: 0,
    });
  });

  it("turns the camera", () => {
    const { map, widget } = show(
      `<cesium-map position="[46.8, 8.2]" height="3000" heading="-30" pitch="-20" roll="-5"></cesium-map>`,
    );
    expect(cameraOf(widget)).toEqual([46.8, 8.2, 330, -20, 355, 3000]);
    expect(view(map)).toMatchObject({ heading: 330, pitch: -20, roll: -5 });
  });

  it("moves the same camera for a change, and keeps the rest of the view", () => {
    const { map, widget } = show(
      `<cesium-map position="46.8, 8.2" height="3000" heading="30" pitch="-20"></cesium-map>`,
    );
    const cancel = vi.spyOn(widget.scene.camera, "cancelFlight");
    map.height = 5000;
    expect(cancel).toHaveBeenCalledTimes(1);
    map.setAttribute("position", "-10, 170");
    map.pitch = -45;
    map.heading = 90;
    map.roll = 10;
    expect(widgets).toHaveLength(1);
    expect(cameraOf(widget)).toEqual([-10, 170, 90, -45, 10, 5000]);
  });

  it("gives what the camera sees now, in round numbers", () => {
    const { map, widget } = show(`<cesium-map position="46.8, 8.2" height="1000"></cesium-map>`);
    for (const heading of [0, 30, 359.9999998]) {
      widget.scene.camera.setView({
        destination: Cartesian3.fromDegrees(-180, 0, 400000),
        orientation: {
          heading: CesiumMath.toRadians(heading),
          pitch: CesiumMath.toRadians(-45),
          roll: 0,
        },
      });
      expect(view(map)).toEqual({
        position: [0, -180],
        height: 400000,
        heading: heading === 30 ? 30 : 0,
        pitch: -45,
        roll: 0,
      });
    }
    expect([Object.is(map.heading, 0), Object.is(map.roll, 0)]).toEqual([true, true]);
    widget.scene.camera.setView({ destination: Cartesian3.fromDegrees(-1e-11, -1e-11, 1000) });
    expect(map.position?.map((value) => Object.is(value, 0))).toEqual([true, true]);
  });

  it("looks straight down again without the options of the direction, with the same globe", async () => {
    const { map, widget } = show(
      `<cesium-map position="46.8, 8.2" height="3000" heading="30" pitch="-20" roll="5"></cesium-map>`,
    );
    map.roll = undefined;
    expect(cameraOf(widget)).toEqual([46.8, 8.2, 30, -20, 360, 3000]);
    map.heading = undefined;
    expect(cameraOf(widget)).toEqual([46.8, 8.2, 360, -20, 360, 3000]);
    map.removeAttribute("pitch");
    map.position = undefined;
    map.height = undefined;
    await settle();
    expect(widgets).toHaveLength(1);
    expect(cameraOf(widget)).toEqual([46.8, 8.2, 360, -90, 0, 3000]);
  });

  it("does not take a place for something else", () => {
    const warn = vi.spyOn(console, "warn").mockReturnValue();
    show(`<cesium-map position="46.8, 8.2, 3000" height="high"></cesium-map>`);
    expect(warn.mock.calls.flat()).toEqual([
      `<cesium-map>: ignoring invalid position="46.8, 8.2, 3000"`,
      `<cesium-map>: ignoring invalid height="high"`,
    ]);
  });

  it("destroys its globe when it leaves the page, and has the same view when it is back", () => {
    const { map, widget } = show(`<cesium-map position="46.8, 8.2"></cesium-map>`);
    map.height = 7000;
    widget.scene.camera.setView({
      destination: Cartesian3.fromDegrees(5, 50, 2000),
      orientation: { heading: 1, pitch: -1, roll: 0 },
    });
    const before = cameraOf(widget);
    map.remove();
    expect(widget.isDestroyed()).toBe(true);
    expect(map.cesium).toBeUndefined();
    expect(map.children).toHaveLength(0);
    document.body.append(map);
    expect(widgets).toHaveLength(2);
    const after = widgets[1] && cameraOf(widgets[1]);
    expect(after).toEqual(before);
  });

  it("does not stumble over a globe that the app has destroyed", () => {
    const { map, widget } = show(`<cesium-map height="2000"></cesium-map>`);
    widget.destroy();
    expect(map.height).toBe(2000);
    map.height = 3000;
    map.remove();
    document.body.append(map);
    expect(map.cesium).toBe(widgets[1]);
    expect(map.height).toBe(3000);
    map.cesium?.destroy();
    map.append(document.createElement("p"));
    map[SYNC]();
    expect(map.cesium).toBe(widgets[2]);
  });

  it("says once that there is no WebGL, and leaves the message of CesiumJS", async () => {
    const error = vi.spyOn(console, "error").mockReturnValue();
    failure.error = new Error("no WebGL");
    document.body.innerHTML = `<cesium-map position="46.8, 8.2"><cesium-tile-layer url="a"></cesium-tile-layer></cesium-map>`;
    const map = document.querySelector("cesium-map");
    if (!(map instanceof MapElement)) throw new Error("Expected a map");
    map.height = 3000;
    map.append(document.createElement("p"));
    await settle();
    expect(error.mock.calls).toEqual([[failure.error]]);
    expect(map.cesium).toBeUndefined();
    expect(map.querySelectorAll(".cesium-widget")).toHaveLength(1);
    expect(map.height).toBe(3000);

    failure.error = undefined;
    map.remove();
    expect(map.querySelectorAll(".cesium-widget")).toHaveLength(0);
    document.body.append(map);
    expect(map.cesium).toBe(widgets[0]);
    expect(widgets[0]?.scene.imageryLayers.length).toBe(1);
  });

  it("lets a class of the app make the globe", () => {
    class OwnMapElement extends MapElement {
      protected override createWidget(container: HTMLElement): CesiumWidget {
        return new FakeWidget(container, { own: true }) as unknown as CesiumWidget;
      }
    }
    // The layer is there before the map is defined.
    document.body.innerHTML = `<own-map><cesium-tile-layer url="a"></cesium-tile-layer></own-map>`;
    customElements.define("own-map", OwnMapElement);
    expect(widgets.map(({ options }) => options)).toEqual([{ own: true }]);
    expect(widgets[0]?.scene.imageryLayers.length).toBe(1);
  });
});

function viewerOfApp() {
  const cesiumWidget = new FakeWidget(document.createElement("div"));
  return { cesiumWidget, viewer: { cesiumWidget } as unknown as Viewer };
}

const goTo = ({ camera }: FakeWidget, lng: number) =>
  camera.setView({ destination: Cartesian3.fromDegrees(lng, 50, 2000) });

describe("a viewer of the app", () => {
  it("is used in place of a globe of its own, and is not destroyed", async () => {
    const { map, widget } = show(
      `<cesium-map position="46.8, 8.2" height="3000"><cesium-tile-layer url="a"></cesium-tile-layer></cesium-map>`,
    );
    const { cesiumWidget, viewer } = viewerOfApp();
    map.viewer = viewer;
    await settle();
    expect(widget.isDestroyed()).toBe(true);
    expect(map.cesium).toBe(cesiumWidget);
    expect(map.querySelectorAll("div")).toHaveLength(0);
    expect(cameraOf(cesiumWidget)).toEqual([46.8, 8.2, 360, -90, 0, 3000]);
    expect(cesiumWidget.scene.imageryLayers.length).toBe(1);

    map.remove();
    expect(cesiumWidget.isDestroyed()).toBe(false);
    expect(cesiumWidget.scene.imageryLayers.length).toBe(0);
  });

  it("can be only the widget, and is not touched once it is destroyed", () => {
    const { cesiumWidget } = viewerOfApp();
    const map = new MapElement();
    map.viewer = cesiumWidget as unknown as CesiumWidget;
    const before = cameraOf(cesiumWidget);
    document.body.append(map);
    expect(widgets).toEqual([cesiumWidget]);
    expect(cameraOf(cesiumWidget)).toEqual(before);
    map.remove();
    cesiumWidget.destroy();
    document.body.append(map);
    expect(map.cesium).toBeUndefined();
  });

  it("keeps its own view, as long as the element has not been given one", async () => {
    const { cesiumWidget, viewer } = viewerOfApp();
    const { map } = show(`<cesium-map></cesium-map>`);
    goTo(cesiumWidget, 5);
    const before = cameraOf(cesiumWidget);
    map.viewer = viewer;
    await settle();
    expect(map.cesium).toBe(cesiumWidget);
    expect(cameraOf(cesiumWidget)).toEqual(before);

    map.remove();
    goTo(cesiumWidget, 6);
    document.body.append(map);
    expect(map.position).toEqual([50, 6]);
  });

  it("is where it was when the element comes back, if the element has been given a view", () => {
    const { cesiumWidget, viewer } = viewerOfApp();
    const map = Object.assign(new MapElement(), { viewer, position: [46.8, 8.2] });
    document.body.append(map);
    goTo(cesiumWidget, 5);
    map.remove();
    goTo(cesiumWidget, 6);
    document.body.append(map);
    expect(map).toMatchObject({ position: [50, 5], height: 2000 });
  });

  it("leaves its view to a globe of the element", async () => {
    const { cesiumWidget, viewer } = viewerOfApp();
    const map = new MapElement();
    map.viewer = viewer;
    document.body.append(map);
    goTo(cesiumWidget, 5);
    map.viewer = undefined;
    await settle();
    expect(map.cesium).not.toBe(cesiumWidget);
    expect(map.position).toEqual([50, 5]);
  });
});
