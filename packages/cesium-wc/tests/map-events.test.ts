// @vitest-environment jsdom
import type * as Cesium from "cesium";
import { Cartesian3, type CesiumWidget, SceneMode, type Viewer } from "cesium";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { MapElement, type MapPointerEvent } from "../src/index.js";
import { click, drag, pointer } from "./events.js";
import { FakeWidget, widgets } from "./fake-widget.js";
import { layerAt, settle, show } from "./helpers.js";

vi.mock("cesium", async (original) => {
  const { FakeWidget: CesiumWidget } = await import("./fake-widget.js");
  return { ...(await original<typeof Cesium>()), CesiumWidget };
});

beforeEach(() => {
  widgets.length = 0;
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const TYPES = [
  "click",
  "dblclick",
  "contextmenu",
  "pointerdown",
  "pointerup",
  "pointerover",
  "pointermove",
  "pointerout",
] as const;

/** A map that looks at 46.8, 8.2, and the events that it gets. */
function setup(html = "") {
  const shown = show(`<cesium-map>${html}</cesium-map>`);
  shown.widget.lookAt(46.8, 8.2);
  return { ...shown, canvas: shown.widget.canvas, got: listen(shown.map) };
}

function listen(map: MapElement): MapPointerEvent[] {
  const got: MapPointerEvent[] = [];
  for (const type of TYPES) {
    map.addEventListener(type, (event) => got.push(event));
  }
  return got;
}

const typesOf = (events: readonly Event[]) => events.map(({ type }) => type);

describe("the events of a map", () => {
  it("say where on the globe they are", () => {
    const { canvas, got } = setup();
    for (const type of TYPES) {
      pointer(canvas, type, { detail: 1 });
    }
    expect(typesOf(got)).toEqual(TYPES);
    for (const event of got) {
      expect(event.containerPoint).toMatchObject({ x: 400, y: 300 });
      expect(event.latlng?.lng).toBeCloseTo(8.2, 6);
      expect(event.cartesian).toBeInstanceOf(Cartesian3);
      expect(Object.keys(event)).toEqual(
        expect.arrayContaining(["latlng", "cartesian", "containerPoint"]),
      );
    }
    expectTypeOf<MapPointerEvent["cartesian"]>().toEqualTypeOf<Cartesian3 | undefined>();
  });

  it("have no place in the sky", () => {
    const { widget, canvas, got } = setup();
    widget.camera.setView({ destination: Cartesian3.fromDegrees(8.2, 46.8, 30_000_000) });
    click(canvas, { clientX: 1, clientY: 1 });
    expect(got[0]).toMatchObject({ latlng: undefined, cartesian: undefined });
    expect(got[0]?.containerPoint).toMatchObject({ x: 1, y: 1 });
  });

  it("keep the place of a click when the camera moves later", () => {
    const { widget, canvas, got } = setup();
    click(canvas);
    widget.lookAt(0, 0);
    expect(got[0]?.latlng?.lng).toBeCloseTo(8.2, 6);
  });

  it("do not look for the place of a move that nobody asks for", () => {
    const { widget, canvas, got } = setup();
    const pick = vi.spyOn(widget.camera, "pickEllipsoid");
    pointer(canvas, "pointermove");
    expect(pick).not.toHaveBeenCalled();
    expect([got[0]?.latlng?.lat, got[0]?.cartesian?.x].every(Number.isFinite)).toBe(true);
    expect(pick).toHaveBeenCalledTimes(1);
  });

  it("have no place any more once the globe is gone, if nobody has asked before", () => {
    const { map, canvas, got } = setup();
    pointer(canvas, "pointermove");
    map.remove();
    expect(got).toHaveLength(1);
    expect(got[0]?.latlng).toBeUndefined();
  });

  it("have no place while the globe turns into a flat map", () => {
    const { widget, canvas, got } = setup();
    widget.scene.mode = SceneMode.MORPHING;
    click(canvas);
    expect(got).toHaveLength(1);
    expect(got[0]?.latlng).toBeUndefined();
  });

  it("say where they are to listeners that were there before the map", () => {
    const map = new MapElement();
    const lngs: (number | undefined)[] = [];
    map.addEventListener("click", ({ latlng }) => lngs.push(latlng?.lng));
    document.body.append(map);
    widgets[0]?.lookAt(46.8, 8.2);
    if (widgets[0]) click(widgets[0].canvas);
    expect(lngs).toEqual([expect.closeTo(8.2, 6)]);
  });

  it("leave nothing behind when the map is removed", () => {
    const map = new MapElement();
    const listening = vi.spyOn(map, "addEventListener");
    const hasEnded = () =>
      listening.mock.calls.map(([, , options]) =>
        typeof options === "object" ? options.signal?.aborted : undefined,
      );
    document.body.append(map);
    expect(new Set(hasEnded())).toEqual(new Set([false]));
    map.remove();
    expect(new Set(hasEnded())).toEqual(new Set([true]));
  });

  it("have no place when they are on something else in the map", () => {
    const { map, got } = setup("<button></button>");
    const button = map.querySelector("button");
    if (!button) throw new Error("Expected a button");
    click(button);
    expect(got).toHaveLength(1);
    expect("latlng" in (got[0] ?? {})).toBe(false);
  });

  it("do not come from a drag, neither a click nor a menu", () => {
    const { canvas, got } = setup();
    const clicks = () => typesOf(got.splice(0)).filter((type) => !type.startsWith("pointer"));
    const menu = (button = 2) =>
      canvas.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, button }));
    drag(canvas, 30);
    click(canvas);
    // Neither is this one, of a key or of the app.
    click(canvas, { detail: 0 });
    menu();
    expect(clicks()).toEqual(["click", "contextmenu"]);
    drag(canvas, 2);
    click(canvas);
    expect(clicks()).toEqual(["click"]);
    const ofCesium = vi.fn<(event: Event) => void>();
    canvas.addEventListener("contextmenu", ofCesium);
    drag(canvas, 30, 2);
    menu();
    // CesiumJS prevents the browser's menu there.
    expect(ofCesium).toHaveBeenCalledTimes(1);
    menu(0);
    expect(clicks()).toEqual(["contextmenu"]);
    drag(canvas, 2, 2);
    menu();
    expect(clicks()).toEqual(["contextmenu"]);
  });

  it("do not come from a drag up or down, or of a second finger", () => {
    const { canvas, got } = setup();
    pointer(canvas, "pointerdown");
    pointer(canvas, "pointermove", { clientY: 297 });
    click(canvas);
    expect(typesOf(got)).not.toContain("click");
    pointer(canvas, "pointerdown");
    pointer(canvas, "pointermove", { clientX: 500, pointerId: 2 });
    click(canvas);
    expect(typesOf(got)).toContain("click");
  });

  it("are those that no layer has", async () => {
    const { widget, canvas, got } = setup(`<cesium-tile-layer url="a"></cesium-tile-layer>`);
    const layer = layerAt("cesium-tile-layer");
    for (const type of TYPES) {
      layer.addEventListener(type, () => {});
    }
    layer.hitTest = () => true;
    pointer(canvas, "pointermove");
    got.length = 0;
    pointer(canvas, "pointermove");
    pointer(canvas, "pointerdown", { buttons: 1 });
    pointer(canvas, "pointermove", { buttons: 1 });
    pointer(canvas, "pointerup");
    click(canvas);
    expect(typesOf(got)).toEqual([]);

    // One that had to wait for a server says where it is too.
    layer.hitTest = async () => undefined;
    widget.scene.cartesianToCanvasCoordinates.mockReturnValue({ x: 400, y: 300 } as never);
    click(canvas);
    expect(typesOf(got)).not.toContain("click");
    await settle();
    expect(got.at(-1)?.type).toBe("click");
    expect(got.at(-1)?.latlng?.lng).toBeCloseTo(8.2, 6);
  });

  it("work again when the map comes back", () => {
    const { map, got } = setup();
    map.remove();
    document.body.append(map);
    widgets[1]?.lookAt(0, 20);
    if (widgets[1]) click(widgets[1].canvas);
    expect(got).toHaveLength(1);
    expect(got[0]?.latlng?.lng).toBeCloseTo(20, 6);
  });
});

function viewerIn(container: HTMLElement) {
  const cesiumWidget = new FakeWidget(container);
  cesiumWidget.lookAt(46.8, 8.2);
  return { cesiumWidget, viewer: { cesiumWidget } as unknown as Viewer };
}

describe("the events of a viewer of the app", () => {
  it("come to the element too, which is somewhere else", () => {
    const container = document.body.appendChild(document.createElement("div"));
    const { cesiumWidget, viewer } = viewerIn(container);
    const map = new MapElement();
    map.viewer = viewer;
    document.body.append(map);
    const got = listen(map);
    const own: string[] = [];
    container.addEventListener("click", () => own.push("click"));
    map.addEventListener("click", (event) => event.preventDefault());

    const original = click(cesiumWidget.canvas);
    expect(typesOf(got)).toEqual(["click"]);
    expect(got[0]).not.toBe(original);
    expect(got[0]).toMatchObject({ target: map, bubbles: false });
    expect(got[0]?.latlng?.lng).toBeCloseTo(8.2, 6);
    expect(original.defaultPrevented).toBe(true);

    got.length = 0;
    drag(cesiumWidget.canvas, 30);
    click(cesiumWidget.canvas);
    expect(typesOf(got)).not.toContain("click");
    // The app still has the events of its viewer as they are.
    expect(own).toEqual(["click", "click"]);

    got.length = 0;
    pointer(cesiumWidget.canvas, "pointerdown");
    got.length = 0;
    click(container.appendChild(document.createElement("button")));
    expect(typesOf(got)).toEqual([]);
    click(cesiumWidget.canvas);
    expect(typesOf(got)).toEqual(["click"]);
    map.remove();
    click(cesiumWidget.canvas);
    expect(typesOf(got)).toEqual(["click"]);
  });

  it("take no time when nobody listens", () => {
    const { cesiumWidget, viewer } = viewerIn(document.body);
    const map = new MapElement();
    map.viewer = viewer;
    document.body.append(map);
    const pick = vi.spyOn(cesiumWidget.camera, "pickEllipsoid");
    pointer(cesiumWidget.canvas, "pointermove");
    expect(pick).not.toHaveBeenCalled();
    map.addEventListener("pointermove", () => {});
    pointer(cesiumWidget.canvas, "pointermove");
    expect(pick).toHaveBeenCalledTimes(1);
  });

  it("come once when the viewer is inside of the element", () => {
    const map = new MapElement();
    const { cesiumWidget } = viewerIn(map.appendChild(document.createElement("div")));
    map.viewer = cesiumWidget as unknown as CesiumWidget;
    document.body.append(map);
    const got = listen(map);
    const original = click(cesiumWidget.canvas);
    expect(got.map((event) => event === original)).toEqual([true]);
    expect(got[0]?.latlng?.lng).toBeCloseTo(8.2, 6);
  });
});
