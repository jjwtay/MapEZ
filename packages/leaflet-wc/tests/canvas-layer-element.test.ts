// @vitest-environment jsdom
import { LatLng, type LeafletMap, Point } from "leaflet";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  CanvasLayerElement,
  type LayerHitEvent,
  type CanvasLayerView,
  LayerElement,
  PopupElement,
  TooltipElement,
} from "../src/index.js";
import { type HitTestContext, interactionsOf } from "../src/interactions.js";
import { leafletOf, mount, query } from "./helpers.js";

let log: string[] = [];
/** The views that were drawn. */
let views: CanvasLayerView[] = [];
/** The transform of the context for each drawing, as `setTransform` gets it. */
let transforms: number[][] = [];
const context = {
  canvas: { width: 0, height: 0 },
  clearRect: vi.fn<(...area: number[]) => void>(),
  save: vi.fn<() => void>(),
  restore: vi.fn<() => void>(),
  setTransform: (...transform: number[]) => void transforms.push(transform),
};

const draw = (_context: CanvasRenderingContext2D, view: CanvasLayerView): void => {
  log.push("draw");
  views.push(view);
};

class TestLayer extends CanvasLayerElement<string> {
  name = "test";

  override draw(_context: CanvasRenderingContext2D, view: CanvasLayerView): void {
    log.push(`draw ${this.name}`);
    views.push(view);
  }

  override hitTest(point: Point): string | undefined {
    log.push(`ask ${this.name} ${point.x},${point.y}`);
    return point.x < 128 ? "left" : undefined;
  }
}
customElements.define("test-layer", TestLayer);

let size = 200;

beforeEach(() => {
  log = [];
  views = [];
  transforms = [];
  size = 200;
  vi.clearAllMocks();
  // jsdom gives a map no size, and has no canvas to draw on.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => size);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(() => 100);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (
    this: HTMLCanvasElement,
  ) {
    context.canvas = this;
    return context as never;
  });
  vi.useFakeTimers();
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const frame = () => vi.advanceTimersToNextFrame();
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

function setup(inside = "<leaflet-canvas-layer></leaflet-canvas-layer>") {
  const root = mount(
    `<leaflet-map center="0, 0" zoom="3">
      <leaflet-pane name="low"></leaflet-pane>
      <leaflet-pane name="mid">${inside}</leaflet-pane>
    </leaflet-map>`,
  );
  const element = root.querySelector("leaflet-map");
  if (!element || !("leaflet" in element)) throw new Error("Expected a map");
  const map = element.leaflet as LeafletMap;
  const ground = map.getContainer();
  // Leaflet remembers taps of earlier tests, until there is a mouse.
  pointer(ground, "pointerdown");
  pointer(ground, "pointerup");
  map.on("click", () => log.push("map click"));
  return {
    root,
    element,
    map,
    ground,
    canvasOf: () => map.getPane("mid")?.querySelector("canvas"),
  };
}

/** A map with a `<leaflet-canvas-layer>` that draws, after its first frame. */
function drawn(attributes = "") {
  const all = setup(`<leaflet-canvas-layer ${attributes}></leaflet-canvas-layer>`);
  const layer = query(all.root, "leaflet-canvas-layer", CanvasLayerElement);
  layer.draw = draw;
  frame();
  log = [];
  return { ...all, layer };
}

const AT = { bubbles: true, cancelable: true, composed: true, clientX: 50, clientY: 40 };

function click(on: Element, init: MouseEventInit = {}): void {
  on.dispatchEvent(new MouseEvent("click", { ...AT, detail: 1, ...init }));
}

function pointer(on: Element, type: string, init: PointerEventInit = {}): void {
  on.dispatchEvent(new PointerEvent(type, { ...AT, pointerId: 1, pointerType: "mouse", ...init }));
}

const last = <T>(values: readonly T[]): T => {
  const value = values.at(-1);
  if (value === undefined) throw new Error("Expected a value");
  return value;
};

describe("<leaflet-canvas-layer> drawing", () => {
  it("is a layer element with a canvas in its pane", () => {
    const { layer, canvasOf } = drawn();
    expect(layer).toBeInstanceOf(LayerElement);
    expect(canvasOf()).toBeInstanceOf(HTMLCanvasElement);
  });

  it("keeps its size on a page whose styles limit that of a canvas", () => {
    const { canvasOf } = drawn();
    expect(canvasOf()?.style).toMatchObject({ maxWidth: "none", maxHeight: "none" });
  });

  it("has no layer until it can draw", () => {
    const { root, canvasOf } = setup();
    const layer = query(root, "leaflet-canvas-layer", CanvasLayerElement);
    expect(layer.leaflet).toBeUndefined();
    layer.draw = draw;
    expect(layer.leaflet).toBeDefined();
    expect(canvasOf()).toBeInstanceOf(HTMLCanvasElement);
  });

  it("draws in the next frame, once however often it is asked to", () => {
    const { root, map } = setup();
    const layer = query(root, "leaflet-canvas-layer", CanvasLayerElement);
    layer.draw = draw;
    layer.redraw();
    layer.redraw();
    map.setView([10, 10], 5, { animate: false });
    expect(log).toEqual([]);
    frame();
    expect(log).toEqual(["draw"]);
    expect(last(views).zoom).toBe(5);
    frame();
    frame();
    expect(log).toEqual(["draw"]);
  });

  it("draws in the pixels of the container, and beyond its edges by the padding", () => {
    const { map } = drawn("padding=0.25");
    const view = last(views);
    expect(view.map).toBe(map);
    expect(view.zoom).toBe(3);
    expect(view.area.min).toEqual(new Point(-50, -25));
    expect(view.area.max).toEqual(new Point(250, 125));
    expect(view.toPoint([0, 0])).toEqual(new Point(100, 50));
    expect(view.toPoint(view.bounds.getNorthWest()).distanceTo(new Point(-50, -25))).toBeCloseTo(0);
    expect(map.project([20, 30], 3).subtract(view.origin)).toEqual(view.toPoint([20, 30]));
    expect(last(transforms)).toEqual([1, 0, 0, 1, 50, 25]);
    expect(context.clearRect).toHaveBeenLastCalledWith(0, 0, 300, 150);
  });

  it("is sharp on dense screens", () => {
    vi.stubGlobal("devicePixelRatio", 1.5);
    const { canvasOf } = drawn("padding=0.005");
    // The canvas covers whole pixels of the screen: from -2 to 302, and from -1 to 151.
    expect(canvasOf()?.width).toBe(304);
    expect(canvasOf()?.height).toBe(152);
    expect(Number.parseFloat(canvasOf()?.style.width ?? "")).toBeCloseTo(304 / 1.5);
    expect(last(views).area.min.distanceTo([-2 / 1.5, -1 / 1.5])).toBeCloseTo(0);
    expect(last(views).pixelRatio).toBe(1.5);
    expect(last(transforms).slice(0, 4)).toEqual([1.5, 0, 0, 1.5]);
  });

  it("draws again after the map has moved, and not while it moves", () => {
    const { map } = drawn();
    map.fire("move");
    frame();
    expect(log).toEqual([]);
    map.panBy([30, 0], { animate: false });
    frame();
    expect(log).toEqual(["draw"]);
    expect(last(views).toPoint([0, 0])).toEqual(new Point(70, 50));
  });

  it("draws while the map moves when it is continuous", () => {
    const { map } = drawn("continuous");
    map.fire("move");
    map.fire("move");
    frame();
    expect(log).toEqual(["draw"]);
  });

  it("leaves the old drawing where it was until it draws again", () => {
    const { map, canvasOf } = drawn();
    const before = canvasOf()?.style.transform;
    map.panBy([30, 0], { animate: false });
    expect(canvasOf()?.style.transform).toBe(before);
    frame();
    expect(canvasOf()?.style.transform).not.toBe(before);
  });

  it("draws the new size of the map", () => {
    const { map, canvasOf } = drawn("padding=0");
    expect(canvasOf()?.width).toBe(200);
    size = 300;
    // As when the browser resizes the map, whose moveend comes later.
    map.invalidateSize({ debounceMoveend: true });
    frame();
    expect(canvasOf()?.width).toBe(300);
    expect(last(views).area.max).toEqual(new Point(300, 100));
  });

  it("keeps the old drawing at its place in a new view, and scales it", () => {
    const { map, canvasOf } = drawn("padding=0");
    const placed = () => canvasOf()?.style.transform.replaceAll(/[a-z]+3?d?\(|px|\)|,/g, "");
    map.setView([0, 0], 4, { animate: false });
    // Twice as large around the middle of the map, which is at 100, 50.
    expect(placed()).toBe("-100 -50 0 2");
    frame();
    expect(placed()).toBe("0 0 0 1");
    map.fire("zoomanim", { center: map.getCenter(), zoom: 3 });
    expect(placed()).toBe("50 25 0 0.5");
  });

  it("keeps the old drawing at its place when the map jumps at the same zoom", () => {
    const { map, canvasOf } = drawn("padding=0");
    // At zoom 3 the world is 2048 pixels wide.
    map.setView([0, 90], 3, { animate: false });
    expect(canvasOf()?.style.transform).toContain("translate3d(-512px,");
  });

  it("scales the old drawing along with a flight, and draws at its end", async () => {
    const { map, canvasOf } = drawn();
    map.flyTo([0, 0], 4, { duration: 0.2 });
    await wait(100);
    const scale = Number(/scale\((.*)\)/.exec(canvasOf()?.style.transform ?? "")?.[1]);
    expect(scale).toBeGreaterThan(1);
    expect(scale).toBeLessThan(2);
    expect(log).toEqual([]);
    await wait(200);
    expect(log).toEqual(["draw"]);
  });

  it("draws when its Leaflet layer is added again, also after a zoom that it has not seen end", () => {
    const { map, layer } = drawn();
    const leaflet = leafletOf(layer);
    map.fire("zoomanim", { center: new LatLng(0, 0), zoom: 4 });
    map.removeLayer(leaflet);
    map.addLayer(leaflet);
    frame();
    expect(log).toEqual(["draw"]);
  });

  it("starts a zoom animation where it is, also when it was drawn in the same frame", () => {
    const { map, canvasOf } = drawn();
    const canvas = canvasOf();
    if (!canvas) throw new Error("Expected a canvas");
    const { transform } = canvas.style;
    // The browser takes note of the styles when it is asked for the place of an element.
    const noted: string[][] = [];
    vi.spyOn(canvas, "getBoundingClientRect").mockImplementation(() => {
      noted.push([canvas.style.transition, canvas.style.transform]);
      return new DOMRect();
    });
    map.fire("zoomanim", { center: new LatLng(0, 0), zoom: 4 });
    expect(noted).toEqual([["none", transform]]);
    expect(canvas.style.transition).toBe("");
    expect(canvas.style.transform).not.toBe(transform);
  });

  it("waits for the end of a zoom animation", () => {
    const { map, layer } = drawn();
    map.fire("zoomanim", { center: new LatLng(0, 0), zoom: 4 });
    layer.redraw();
    frame();
    expect(log).toEqual([]);
    map.fire("zoomend");
    map.fire("moveend");
    frame();
    expect(log).toEqual(["draw"]);
  });

  it("draws again with a new draw, without a new layer", () => {
    const { layer } = drawn();
    const { leaflet } = layer;
    layer.draw = () => log.push("new");
    expect(layer.leaflet).toBe(leaflet);
    frame();
    expect(log).toEqual(["new"]);
  });

  it("does not draw after it is removed", () => {
    const { layer, canvasOf } = drawn();
    layer.redraw();
    layer.remove();
    layer.redraw();
    frame();
    expect(log).toEqual([]);
    expect(canvasOf()).toBeNull();
  });

  it("draws again after an error", () => {
    const { layer } = drawn();
    layer.draw = () => {
      throw new Error("no");
    };
    expect(frame).toThrow("no");
    expect(context.restore).toHaveBeenCalledTimes(context.save.mock.calls.length);
    layer.draw = draw;
    frame();
    expect(log).toEqual(["draw"]);
  });

  it("is a class to extend, with methods or fields", () => {
    class FieldLayer extends CanvasLayerElement {
      override draw = draw;
    }
    customElements.define("field-layer", FieldLayer);
    setup("<test-layer></test-layer><field-layer></field-layer>");
    frame();
    expect(new Set(log)).toEqual(new Set(["draw", "draw test"]));
  });
});

describe("<leaflet-canvas-layer> events", () => {
  it("dispatches an event with its hit, and keeps it from the map", () => {
    const { root, map, ground } = setup("<test-layer></test-layer>");
    const layer = query(root, "test-layer", TestLayer);
    const events: LayerHitEvent<string>[] = [];
    layer.addEventListener("click", (event) => events.push(event));
    frame();
    log = [];
    click(ground);
    expect(log).toEqual(["ask test 50,40"]);
    const event = last(events);
    expect(event.hit).toBe("left");
    expect(event.target).toBe(layer);
    expect(event.containerPoint).toEqual(new Point(50, 40));
    expect(map.latLngToContainerPoint(event.latlng).distanceTo([50, 40])).toBeLessThan(1);
    click(ground, { clientX: 150 });
    expect(log.slice(1)).toEqual(["ask test 150,40", "map click"]);
    expect(events).toHaveLength(1);
  });

  it("is only asked for events that somebody listens to", () => {
    const { root, ground } = setup("<test-layer></test-layer>");
    const layer = query(root, "test-layer", TestLayer);
    frame();
    log = [];
    pointer(ground, "pointermove");
    click(ground);
    expect(log).toEqual(["map click"]);
    Object.assign(layer, { onclick: () => log.push("on click") });
    click(ground);
    expect(log.slice(1)).toEqual(["ask test 50,40", "on click"]);
    Object.assign(layer, { onclick: null });
    click(ground);
    expect(log.slice(3)).toEqual(["map click"]);
  });

  it("leaves all events to the map without a hitTest, and takes them when it gets one", () => {
    const { layer, map, ground } = drawn();
    const added = vi.spyOn(interactionsOf(map), "add");
    layer.addEventListener("click", ({ hit }) => log.push(`hit ${String(hit)}`));
    click(ground);
    layer.redraw();
    expect(added).not.toHaveBeenCalled();
    layer.hitTest = () => 0;
    click(ground);
    layer.hitTest = () => 1;
    click(ground);
    expect(log).toEqual(["map click", "hit 0", "hit 1"]);
    expect(added).toHaveBeenCalledOnce();
  });

  it("gives its Leaflet layer the events too", () => {
    const { layer, ground } = drawn();
    layer.hitTest = () => "a";
    leafletOf(layer).on("click", (event) => log.push(`leaflet ${event.hit}`));
    click(ground);
    expect(log).toEqual(["leaflet a"]);
  });

  it("is asked from top to bottom, and with passOn from the one to the next", () => {
    const { root, ground } = setup("<test-layer></test-layer>");
    const high = query(root, "test-layer", TestLayer);
    const low = document.createElement("test-layer");
    if (!(low instanceof TestLayer)) throw new Error("Expected a TestLayer");
    low.name = "low";
    root.querySelector("leaflet-pane")?.append(low);
    low.addEventListener("click", () => log.push("low click"));
    high.addEventListener("click", () => log.push("click"));
    frame();
    log = [];
    click(ground);
    expect(log).toEqual(["ask test 50,40", "click"]);
    log = [];
    high.addEventListener("click", (event) => event.passOn(), { once: true });
    click(ground);
    expect(log).toEqual(["ask test 50,40", "click", "ask low 50,40", "low click"]);
    log = [];
    low.remove();
    high.addEventListener("click", (event) => event.passOn(), { once: true });
    click(ground);
    expect(log).toEqual(["ask test 50,40", "click", "map click"]);
  });

  it("lets all events go on with bubbling-pointer-events", () => {
    const { layer, ground } = drawn("bubbling-pointer-events");
    layer.hitTest = () => "a";
    layer.addEventListener("click", () => log.push("click"));
    click(ground);
    expect(log).toEqual(["click", "map click"]);
  });

  it("asks for the pixel of what it has drawn, also when the map has moved since", () => {
    const { layer, map, ground } = drawn();
    const points: Point[] = [];
    layer.hitTest = (point) => void points.push(point);
    layer.addEventListener("click", () => {});
    const { latlng, before } = { latlng: last(views), before: last(views).toPoint([5, 5]) };
    map.panBy([30, 10], { animate: false });
    click(ground);
    expect(last(points)).toEqual(new Point(80, 50));
    map.setView([0, 0], 4, { animate: false });
    // The middle of the map is still the middle of the drawing, at half the size.
    click(ground, { clientX: 120, clientY: 70 });
    expect(last(points).distanceTo([110, 60])).toBeLessThan(0.01);
    expect(latlng.toPoint([5, 5])).toEqual(before);
    frame();
    click(ground);
    expect(last(points)).toEqual(new Point(50, 40));
  });

  it("has no hit before it has drawn", () => {
    const { root, ground } = setup("<test-layer></test-layer>");
    query(root, "test-layer", TestLayer).addEventListener("click", () => {});
    click(ground);
    expect(log).toEqual(["map click"]);
  });

  it("waits for an answer as long as it says", async () => {
    const { layer, ground } = drawn("give-up-after=50");
    const signals: AbortSignal[] = [];
    layer.addEventListener("click", ({ hit }) => log.push(`hit ${String(hit)}`));
    layer.hitTest = (_point, { signal }) => {
      signals.push(signal);
      return new Promise((resolve) => {
        setTimeout(() => resolve("late"), 40);
      });
    };
    click(ground);
    await wait(45);
    expect(log).toEqual(["hit late"]);
    layer.giveUpAfter = 20;
    await wait(0);
    frame();
    log = [];
    click(ground);
    await wait(25);
    expect(last(signals).aborted).toBe(true);
    await wait(100);
    expect(log).toEqual(["map click"]);
  });

  it("lets a layer below go first after its yield-after", async () => {
    const { layer, map, ground } = drawn("yield-after=20");
    layer.addEventListener("click", () => log.push("click"));
    layer.hitTest = () => new Promise(() => {});
    const element = map.getPane("low");
    interactionsOf(map).add({
      element: () => element,
      hitTest: () => 1,
      on: { click: () => log.push("low") },
    });
    click(ground);
    await wait(15);
    expect(log).toEqual([]);
    await wait(10);
    expect(log).toEqual(["low"]);
  });

  it("is not asked after it is removed", () => {
    const { layer, ground } = drawn();
    layer.hitTest = () => 1;
    layer.addEventListener("click", () => log.push("click"));
    layer.remove();
    click(ground);
    expect(log).toEqual(["map click"]);
  });

  it("lets the event go on when it is removed before it has answered", () => {
    const { layer, ground } = drawn();
    layer.hitTest = () => new Promise(() => {});
    layer.addEventListener("click", () => log.push("click"));
    click(ground);
    expect(log).toEqual([]);
    layer.remove();
    expect(log).toEqual(["map click"]);
  });

  it("tells when the pointer comes over a hit, and leaves it", () => {
    const { root, ground } = setup("<test-layer></test-layer>");
    const layer = query(root, "test-layer", TestLayer);
    for (const type of ["pointerover", "pointerout"] as const) {
      layer.addEventListener(type, ({ hit }) => log.push(`${type} ${hit}`));
    }
    frame();
    log = [];
    pointer(ground, "pointermove");
    pointer(ground, "pointermove", { clientX: 150 });
    expect(log.filter((entry) => !entry.startsWith("ask"))).toEqual([
      "pointerover left",
      "pointerout left",
    ]);
  });

  it("opens its popup where it is clicked, each time", async () => {
    const { root, map, ground } = setup(
      "<leaflet-canvas-layer><leaflet-popup>Hi</leaflet-popup></leaflet-canvas-layer>",
    );
    const layer = query(root, "leaflet-canvas-layer", CanvasLayerElement);
    layer.hitTest = () => 1;
    layer.draw = draw;
    frame();
    const popup = query(document, "leaflet-popup", PopupElement);
    const clickAt = async (clientX: number) => {
      click(ground, { clientX });
      await wait(0);
      const at = leafletOf(popup).getLatLng();
      expect(at && map.latLngToContainerPoint(at).x).toBeCloseTo(clientX, 0);
      expect(popup.open).toBe(true);
    };
    await clickAt(50);
    await clickAt(90);
  });

  it("opens its tooltip where the pointer comes over a hit", async () => {
    const { root, map, ground } = setup(
      "<leaflet-canvas-layer><leaflet-tooltip>Hi</leaflet-tooltip></leaflet-canvas-layer>",
    );
    const layer = query(root, "leaflet-canvas-layer", CanvasLayerElement);
    layer.hitTest = ({ x }) => x < 100;
    layer.draw = draw;
    frame();
    const tooltip = query(document, "leaflet-tooltip", TooltipElement);
    pointer(ground, "pointermove");
    await wait(0);
    expect(tooltip.open).toBe(true);
    const at = leafletOf(tooltip).getLatLng();
    expect(at && map.latLngToContainerPoint(at).x).toBeCloseTo(50, 0);
    pointer(ground, "pointermove", { clientX: 150 });
    await wait(0);
    expect(leafletOf(tooltip).isOpen()).toBe(false);
  });
});

describe("the types of CanvasLayerElement", () => {
  it("types the hit by the class", () => {
    expectTypeOf<Parameters<NonNullable<CanvasLayerElement["draw"]>>>().toEqualTypeOf<
      [context: CanvasRenderingContext2D, view: CanvasLayerView]
    >();
    expectTypeOf<Parameters<NonNullable<CanvasLayerElement["hitTest"]>>>().toEqualTypeOf<
      [point: Point, context: HitTestContext]
    >();
    expectTypeOf<LayerHitEvent["hit"]>().toEqualTypeOf<unknown>();
    new TestLayer().addEventListener("click", (event) => {
      expectTypeOf(event).toEqualTypeOf<LayerHitEvent<string>>();
      expectTypeOf(event.latlng).toEqualTypeOf<LatLng>();
    });
    new CanvasLayerElement().addEventListener("click", ({ hit }) =>
      expectTypeOf(hit).toEqualTypeOf<unknown>(),
    );
    expectTypeOf<CanvasLayerElement>().toExtend<LayerElement>();
  });
});
