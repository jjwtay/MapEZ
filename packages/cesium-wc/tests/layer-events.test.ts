// @vitest-environment jsdom
import type * as Cesium from "cesium";
import { type Cartesian2, Cartesian3, type ImageryLayer } from "cesium";
import type { LatLngAlt } from "@mapez/mapi";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  type HitTestContext,
  ImageryLayerElement,
  LayerElement,
  type LayerHitEvent,
  type LayerPlace,
  TileLayerElement,
} from "../src/index.js";
import { interactionsOf } from "../src/interactions.js";
import { click, drag, pointer } from "./events.js";
import { widgets } from "./fake-widget.js";
import { layerAt, settle, show } from "./helpers.js";

vi.mock("cesium", async (original) => {
  const { FakeWidget: CesiumWidget } = await import("./fake-widget.js");
  return { ...(await original<typeof Cesium>()), CesiumWidget };
});

let log: string[] = [];

beforeEach(() => {
  widgets.length = 0;
  log = [];
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const tile = (id: string, more = "") =>
  `<cesium-tile-layer id="${id}" url="${id}" ${more}></cesium-tile-layer>`;

/** A map that looks at 46.8, 8.2 with layers in it, the last one on top. */
function setup(...tiles: readonly string[]) {
  const { map, widget } = show(`<cesium-map>${tiles.join("")}</cesium-map>`);
  widget.lookAt(46.8, 8.2);
  return { map, widget, canvas: widget.canvas };
}

/** Gives a layer a hit, and logs its events. */
function hitting(id: string, hit: unknown = id, types: readonly string[] = ["click"]) {
  const layer = layerAt(`#${id}`);
  layer.hitTest = () => hit;
  for (const type of types) {
    layer.addEventListener(type, () => log.push(`${id} ${type}`));
  }
  return layer;
}

const passOn = (event: LayerHitEvent) => event.passOn();

describe("the events of a layer", () => {
  it("are for the topmost one with a hit, and not for the map", () => {
    const { map, canvas } = setup(tile("a"), tile("b"), tile("c"));
    map.addEventListener("click", () => log.push("map"));
    hitting("a");
    const b = hitting("b");
    hitting("c", false);
    click(canvas);
    expect(log).toEqual(["b click"]);
    map.prepend(b);
    click(canvas);
    expect(log).toEqual(["b click", "a click"]);
    hitting("a", false);
    hitting("b", null);
    click(canvas);
    expect(log.slice(2)).toEqual(["map"]);
  });

  it("have the hit, and where they are", () => {
    const { canvas } = setup(tile("a"));
    const layer = layerAt("#a");
    const hitTest = vi.fn<(point: Cartesian2, context: HitTestContext) => number>(() => 0);
    layer.hitTest = hitTest;
    const got: LayerHitEvent[] = [];
    layer.addEventListener("click", (event) => got.push(event));
    const originalEvent = click(canvas, { shiftKey: true });
    const [event] = got;
    expect(event).toMatchObject({
      type: "click",
      hit: 0,
      shiftKey: true,
      bubbles: false,
      target: layer,
      originalEvent,
      containerPoint: { x: 400, y: 300 },
    });
    expect(event?.latlng?.lng).toBeCloseTo(8.2, 6);
    expect(event?.cartesian).toBeInstanceOf(Cartesian3);
    expect(hitTest.mock.calls[0]?.[0]).toMatchObject({ x: 400, y: 300 });
    expect(hitTest.mock.calls[0]?.[1]).toMatchObject({ type: "click", latlng: event?.latlng });
    expectTypeOf<LayerHitEvent["latlng"]>().toEqualTypeOf<LatLngAlt | undefined>();
  });

  it("are all those of Leaflet", () => {
    const types = ["pointerover", "pointermove", "pointerdown", "pointerup", "click", "dblclick"];
    const { canvas } = setup(tile("a"));
    hitting("a", "hit", [...types, "contextmenu", "pointerout"]);
    pointer(canvas, "pointermove");
    pointer(canvas, "pointerdown", { buttons: 1 });
    pointer(canvas, "pointerup");
    click(canvas);
    canvas.dispatchEvent(
      new MouseEvent("dblclick", { bubbles: true, clientX: 400, clientY: 300, detail: 2 }),
    );
    canvas.dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, clientX: 400, clientY: 300, button: 2 }),
    );
    pointer(canvas, "pointerout");
    expect(log).toEqual([...types, "contextmenu", "pointerout"].map((type) => `a ${type}`));
  });

  it("are asked for only while somebody listens, also with a property", () => {
    const { canvas } = setup(tile("a"));
    const layer = layerAt("#a");
    const hitTest = vi.fn<() => boolean>(() => true);
    layer.hitTest = hitTest;
    click(canvas);
    expect(hitTest).not.toHaveBeenCalled();
    Object.assign(layer, { onclick: () => log.push("property") });
    click(canvas);
    Object.assign(layer, { onclick: null });
    click(canvas);
    expect(log).toEqual(["property"]);
    expect(hitTest).toHaveBeenCalledTimes(1);
  });

  it("need nothing of the globe before there is a hitTest, or after the layer", () => {
    const { widget } = setup();
    const listening = vi.spyOn(widget.container, "addEventListener");
    const layer = new TileLayerElement();
    layer.url = "a";
    layer.addEventListener("click", () => {});
    document.querySelector("cesium-map")?.append(layer);
    expect(listening).not.toHaveBeenCalled();
    layer.hitTest = () => true;
    expect(listening).toHaveBeenCalled();
    layer.remove();
    widget.scene.requestRender.mockClear();
    layer.opacity = 0.5;
    expect(widget.scene.requestRender).not.toHaveBeenCalled();
  });

  it("go on with passOn, or from every listener with bubbling-pointer-events", () => {
    const { map, canvas } = setup(tile("a"), tile("b"));
    map.addEventListener("click", () => log.push("map"));
    hitting("a");
    const b = hitting("b");
    b.addEventListener("click", passOn);
    click(canvas);
    expect(log).toEqual(["b click", "a click"]);
    b.removeEventListener("click", passOn);
    click(canvas);
    expect(log.slice(2)).toEqual(["b click"]);
    layerAt("#a").setAttribute("bubbling-pointer-events", "");
    b.bubblingPointerEvents = true;
    click(canvas);
    expect(log.slice(3)).toEqual(["b click", "a click", "map"]);
  });

  it("stay with a layer that is replaced or moved to another map, and end with it", async () => {
    const { map, canvas } = setup(tile("a"));
    const layer = hitting("a");
    layer.url = "new";
    await settle();
    click(canvas);
    expect(log).toEqual(["a click"]);
    layer.remove();
    click(canvas);
    expect(log).toEqual(["a click"]);
    document.body.append(document.createElement("cesium-map"));
    document.querySelector("cesium-map:last-child")?.append(layer);
    widgets[1]?.lookAt(46.8, 8.2);
    click(canvas);
    expect(log).toEqual(["a click"]);
    if (widgets[1]) click(widgets[1].canvas);
    expect(log).toEqual(["a click", "a click"]);
    map.remove();
  });

  it("are not asked for outside of the bounds of the layer", () => {
    const { widget, canvas } = setup(tile("a", `bounds="45, 5, 48, 11"`));
    hitting("a");
    click(canvas);
    widget.lookAt(40, 8.2);
    click(canvas);
    expect(log).toEqual(["a click"]);
  });

  it("share their order with the layers of the app", () => {
    const { map, canvas } = setup(tile("a"));
    hitting("a");
    if (!map.cesium) throw new Error("Expected a globe");
    const registration = interactionsOf(map.cesium).add({
      scene: true,
      hitTest: () => true,
      on: { click: () => log.push("scene") },
    });
    click(canvas);
    registration.remove();
    click(canvas);
    expect(log).toEqual(["scene", "a click"]);
  });
});

describe("a layer that asks a server", () => {
  class AskingElement extends TileLayerElement<readonly string[]> {
    answer: Promise<readonly string[]> | undefined = Promise.resolve(["town"]);
    readonly asked: unknown[] = [];
    drawn: boolean | undefined;
    #signal: AbortSignal | undefined;
    readonly signal = (): AbortSignal | undefined => this.#signal;
    protected override askServer(
      latlng: { lat: number; lng: number },
      signal: AbortSignal,
    ): Promise<readonly string[]> | undefined {
      this.#signal = signal;
      this.asked.push([Math.round(latlng.lng * 1e6) / 1e6, signal.aborted]);
      return this.answer;
    }
    protected override isThereAt(_layer: ImageryLayer, { latlng }: { latlng?: unknown }) {
      return latlng ? this.drawn : undefined;
    }
  }
  customElements.define("asking-layer", AskingElement);

  function asking() {
    const shown = setup(tile("below"), `<asking-layer id="asking" url="x"></asking-layer>`);
    const element = document.querySelector("asking-layer");
    if (!(element instanceof AskingElement)) throw new Error("Expected a layer");
    element.addEventListener("click", ({ hit }) => {
      expectTypeOf(hit).toEqualTypeOf<readonly string[]>();
      log.push(hit.join());
    });
    element.addEventListener("pointermove", () => log.push("move"));
    hitting("below");
    return { ...shown, element };
  }

  it("waits for the answer, and has no hit for an empty one", async () => {
    const { canvas, element } = asking();
    click(canvas);
    expect(log).toEqual([]);
    await settle();
    expect(log).toEqual(["town"]);
    expect(element.asked).toEqual([[8.2, false]]);
    element.answer = Promise.resolve([]);
    click(canvas);
    await settle();
    element.answer = undefined;
    click(canvas);
    expect(log).toEqual(["town", "below click", "below click"]);
    pointer(canvas, "pointermove");
    expect(element.asked).toHaveLength(3);
  });

  it("does not ask with a hitTest of the app", () => {
    const { canvas, element } = asking();
    element.hitTest = () => ["own"];
    click(canvas);
    expect([log, element.asked]).toEqual([["own"], []]);
  });

  it("is waited for as long as its options say", async () => {
    vi.useFakeTimers();
    try {
      const { canvas, element } = asking();
      element.answer = new Promise(() => {});
      element.setAttribute("yield-after", "30");
      click(canvas);
      await vi.advanceTimersByTimeAsync(29);
      expect(log).toEqual([]);
      await vi.advanceTimersByTimeAsync(1);
      expect(log).toEqual(["below click"]);
      log = [];
      layerAt("#below").hitTest = () => undefined;
      const { signal } = element;
      element.giveUpAfter = 50;
      click(canvas);
      await vi.advanceTimersByTimeAsync(49);
      expect(signal()?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(signal()?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("has the cursor of a hand where it knows that it has something", () => {
    const { widget, canvas, element } = asking();
    pointer(canvas, "pointermove");
    expect(widget.container.style.cursor).toBe("");
    element.drawn = true;
    pointer(canvas, "pointermove");
    expect(widget.container.style.cursor).toBe("pointer");
    element.drawn = false;
    click(canvas);
    expect([element.asked, log.at(-1)]).toEqual([[], "below click"]);
  });
});

describe("LayerElement", () => {
  it("is the base of layers that are not imagery, with a place of their own", () => {
    class CanvasElement extends LayerElement<HTMLCanvasElement, string> {
      protected override createLayer(): HTMLCanvasElement {
        return document.createElement("canvas");
      }
      protected override addLayer(canvas: HTMLCanvasElement, { container }: Cesium.CesiumWidget) {
        container.append(canvas);
      }
      protected override removeLayer(canvas: HTMLCanvasElement): void {
        canvas.remove();
      }
      protected override placeOf(canvas: HTMLCanvasElement) {
        return { element: canvas };
      }
    }
    customElements.define("canvas-layer", CanvasElement);
    const { widget, canvas } = setup(`<canvas-layer></canvas-layer>`, tile("a"));
    hitting("a");
    const element = document.querySelector("canvas-layer");
    if (!(element instanceof CanvasElement)) throw new Error("Expected a layer");
    expect(widget.container.lastElementChild).toBe(element.cesium);
    element.hitTest = () => "drawn";
    element.addEventListener("click", ({ hit }) => log.push(hit));
    click(canvas);
    expect(log).toEqual(["drawn"]);
    element.remove();
    expect(widget.container.children).toHaveLength(1);
    click(canvas);
    expect(log).toEqual(["drawn", "a click"]);
    expect(layerAt("#a")).toBeInstanceOf(ImageryLayerElement);
    expect(layerAt("#a")).toBeInstanceOf(LayerElement);
  });
});

describe("a layer in the scene", () => {
  const asked: unknown[] = [];

  class PlanesElement extends LayerElement<object, string> {
    protected override createLayer(): object {
      return {};
    }
    protected override addLayer(): void {}
    protected override removeLayer(): void {}
    protected override placeOf(): LayerPlace {
      return { scene: true };
    }
    protected override async askServer(latlng: LatLngAlt): Promise<string> {
      asked.push(latlng);
      return "plane";
    }
  }
  customElements.define("planes-layer", PlanesElement);

  it("gets events everywhere, and asks its server only for places on the ground", async () => {
    const { widget, canvas } = setup(`<planes-layer></planes-layer>`);
    const element = document.querySelector("planes-layer");
    if (!(element instanceof PlanesElement)) throw new Error("Expected a layer");
    element.addEventListener("click", ({ hit }) => log.push(hit));
    click(canvas);
    await settle();
    expect(log).toEqual(["plane"]);
    widget.camera.setView({ destination: Cartesian3.fromDegrees(8.2, 46.8, 30_000_000) });
    click(canvas, { clientX: 1, clientY: 1 });
    await settle();
    expect([log, asked.length]).toEqual([["plane"], 1]);
    element.remove();
    widget.lookAt(46.8, 8.2);
    click(canvas);
    await settle();
    expect([log, asked.length]).toEqual([["plane"], 1]);
  });
});

describe("a class with a hitTest of its own", () => {
  class CountingElement extends TileLayerElement<number> {
    count = 0;
    override hitTest(): number {
      return ++this.count;
    }
  }
  customElements.define("counting-layer", CountingElement);

  it("has events, unless the app sets another one", () => {
    const { canvas } = setup(`<counting-layer url="x"></counting-layer>`);
    const element = document.querySelector("counting-layer");
    if (!(element instanceof CountingElement)) throw new Error("Expected a layer");
    element.addEventListener("click", ({ hit }) => log.push(`${hit}`));
    click(canvas);
    click(canvas);
    element.hitTest = () => 10;
    click(canvas);
    expect(log).toEqual(["1", "2", "10"]);
  });
});

describe("a drag", () => {
  it("is no click of a layer", () => {
    const { canvas } = setup(tile("a"));
    hitting("a");
    drag(canvas, 20);
    click(canvas, { clientX: 420 });
    expect(log).toEqual([]);
  });
});
