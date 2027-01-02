// @vitest-environment jsdom
import type * as Cesium from "cesium";
import {
  Cartesian2,
  Cartesian3,
  type CesiumWidget,
  ImageryLayer,
  Rectangle,
  SceneMode,
  UrlTemplateImageryProvider,
  type Viewer,
} from "cesium";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  type InteractionEvent,
  type InteractionPosition,
  type Picked,
  interactionsOf,
  type InteractiveLayer,
} from "../src/interactions.js";
import { click, drag, pointer } from "./events.js";
import { FakeWidget, widgets } from "./fake-widget.js";
import { settle, show } from "./helpers.js";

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

const real = (widget: FakeWidget): CesiumWidget => widget as unknown as CesiumWidget;

/** A widget of an app, which looks at 46.8, 8.2 in the middle. */
function setup() {
  const container = document.body.appendChild(document.createElement("div"));
  const widget = new FakeWidget(container);
  widget.lookAt(46.8, 8.2);
  const interactions = interactionsOf(real(widget));
  return { container, widget, canvas: widget.canvas, scene: widget.scene, interactions };
}

function imageryOn({ scene }: FakeWidget, rectangle?: Rectangle): ImageryLayer {
  return scene.imageryLayers.addImageryProvider(
    new UrlTemplateImageryProvider({ url: "a", ...(rectangle && { rectangle }) }),
  );
}

/** What a layer with a name logs, and that it has a hit everywhere. */
const named = (name: string): Pick<InteractiveLayer<string>, "hitTest" | "on"> => ({
  hitTest: () => name,
  on: { click: ({ hit }) => log.push(hit) },
});

describe("interactionsOf", () => {
  it("has one registry for a globe, by its widget and by its viewer", () => {
    const { widget, interactions } = setup();
    expect(interactionsOf(real(widget))).toBe(interactions);
    expect(interactionsOf({ cesiumWidget: real(widget) } as unknown as Viewer)).toBe(interactions);
    expect(setup().interactions).not.toBe(interactions);
  });

  it("takes options for the whole map", () => {
    const { widget, canvas, interactions } = setup();
    const onError = vi.fn<(error: unknown) => void>();
    interactionsOf(real(widget), { onError });
    const error = new Error("wrong");
    interactions.add({
      scene: true,
      hitTest: () => {
        throw error;
      },
      on: { click: () => {} },
    });
    click(canvas);
    expect(onError.mock.calls).toEqual([[error]]);
  });
});

describe("the order of the layers", () => {
  it("is that of the imagery, whenever it changes", () => {
    const { widget, canvas, scene, interactions } = setup();
    const [low, high] = [imageryOn(widget), imageryOn(widget)];
    interactions.add({ imagery: high, ...named("high") });
    interactions.add({ imagery: () => low, ...named("low") });
    click(canvas);
    scene.imageryLayers.raiseToTop(low);
    click(canvas);
    expect(log).toEqual(["high", "low"]);
  });

  it("has what is drawn on the page above what is in the scene, and that above all imagery", () => {
    const { container, widget, canvas, interactions } = setup();
    const overlay = container.appendChild(document.createElement("canvas"));
    const registrations = [
      interactions.add({ imagery: imageryOn(widget), ...named("imagery") }),
      interactions.add({ element: overlay, ...named("page") }),
      interactions.add({ scene: true, ...named("scene") }),
      interactions.add({ scene: true, ...named("scene, added later") }),
    ];
    for (const index of [1, 3, 2, 0]) {
      click(canvas);
      registrations[index]?.remove();
    }
    expect(log).toEqual(["page", "scene, added later", "scene", "imagery"]);
  });

  it("is that of the page for elements", () => {
    const { container, canvas, interactions } = setup();
    const [below, above] = ["1", "2"].map((zIndex) => {
      const element = container.appendChild(document.createElement("canvas"));
      element.style.zIndex = zIndex;
      return element;
    });
    if (!below || !above) throw new Error("Expected two");
    interactions.add({ element: above, ...named("above") });
    interactions.add({ element: below, ...named("below") });
    click(canvas);
    expect(log).toEqual(["above"]);
  });

  it("leaves out imagery that is not shown there", () => {
    const { widget, canvas, scene, interactions } = setup();
    const country = imageryOn(widget, Rectangle.fromDegrees(5, 45, 11, 48));
    interactions.add({ imagery: country, ...named("country") });
    click(canvas);
    expect(log).toEqual(["country"]);
    country.show = false;
    click(canvas);
    country.show = true;
    widget.lookAt(40, 8.2);
    click(canvas);
    widget.lookAt(46.8, 8.2);
    scene.imageryLayers.remove(country, false);
    click(canvas);
    expect(log).toEqual(["country"]);
    scene.imageryLayers.add(country);
    click(canvas);
    expect(log).toEqual(["country", "country"]);
  });

  it("leaves out imagery that is not loaded yet, or outside of its own rectangle", () => {
    const { widget, canvas, scene, interactions } = setup();
    const provider = new UrlTemplateImageryProvider({ url: "a" });
    const coming = new ImageryLayer();
    const part = new ImageryLayer(provider, { rectangle: Rectangle.fromDegrees(5, 45, 11, 48) });
    for (const [imagery, name] of [
      [coming, "coming"],
      [part, "part"],
    ] as const) {
      scene.imageryLayers.add(imagery);
      interactions.add({ imagery, ...named(name) });
    }
    click(canvas);
    widget.lookAt(40, 8.2);
    click(canvas);
    expect(log).toEqual(["part"]);
  });

  it("leaves out all imagery in the sky, and no other layer", () => {
    const { widget, canvas, scene, interactions } = setup();
    scene.camera.setView({ destination: Cartesian3.fromDegrees(8.2, 46.8, 30_000_000) });
    interactions.add({ imagery: imageryOn(widget), ...named("imagery") });
    click(canvas, { clientX: 1, clientY: 1 });
    expect(log).toEqual([]);
    interactions.add({
      scene: true,
      hitTest: () => "satellite",
      on: {
        click: ({ hit, latlng, cartesian }) => log.push(hit, String(latlng), String(cartesian)),
      },
    });
    click(canvas, { clientX: 1, clientY: 1 });
    expect(log).toEqual(["satellite", "undefined", "undefined"]);
  });

  it("is not asked for elements above the globe, such as buttons", () => {
    const { container, interactions } = setup();
    interactions.add({ scene: true, ...named("scene") });
    click(container.appendChild(document.createElement("button")));
    expect(log).toEqual([]);
  });

  it("goes without a globe", () => {
    const { canvas, scene, interactions, widget } = setup();
    const imagery = imageryOn(widget);
    interactions.add({ imagery, ...named("imagery") });
    scene.globe = undefined;
    Object.assign(scene, { imageryLayers: undefined });
    click(canvas);
    expect(log).toEqual([]);
    interactions.add({ scene: true, ...named("scene") });
    click(canvas);
    expect(log).toEqual(["scene"]);
  });
});

function where(init: MouseEventInit = {}, change: (widget: FakeWidget) => void = () => {}) {
  const { widget, canvas, interactions } = setup();
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(new DOMRect(10, 20, 800, 600));
  change(widget);
  const got: InteractionEvent<true>[] = [];
  interactions.add({
    scene: true,
    hitTest: () => true,
    on: { click: (event) => void got.push(event) },
  });
  const originalEvent = click(canvas, { clientX: 410, clientY: 320, ...init });
  const [event] = got;
  if (!event) throw new Error("Expected an event");
  expect(event).toMatchObject({ widget, originalEvent });
  return { event, widget };
}

describe("where an event is", () => {
  it("is in pixels, in degrees and as a place of CesiumJS", () => {
    const { event } = where();
    expect(event.containerPoint).toEqual(new Cartesian2(400, 300));
    expect(event.latlng?.lat).toBeCloseTo(46.8, 2);
    expect(event.latlng?.lng).toBeCloseTo(8.2, 6);
    expect(event.latlng?.alt).toBeCloseTo(0, 3);
    expect(event.cartesian).toBeInstanceOf(Cartesian3);
    const right = where({ clientX: 510 }).event;
    expect(right.latlng?.lng).toBeGreaterThan(8.3);
    expectTypeOf(event.cartesian).toEqualTypeOf<Cartesian3 | undefined>();
    expectTypeOf(event.containerPoint).toEqualTypeOf<Cartesian2>();
    expectTypeOf(event.hit).toEqualTypeOf<true>();
  });

  it("is on the ground, as far as that is loaded", () => {
    const { event } = where({}, ({ scene: { globe } }) => {
      vi.mocked(globe?.pick)?.mockReturnValue(Cartesian3.fromDegrees(8, 46, 2000));
    });
    expect(event.latlng?.lat).toBeCloseTo(46, 9);
    expect(event.latlng?.alt).toBeCloseTo(2000, 3);
  });

  it("is nowhere while the globe turns into a flat map, and all is for CesiumJS", () => {
    const { widget, canvas, scene, interactions } = setup();
    interactions.add({ scene: true, ...named("scene") });
    scene.mode = SceneMode.MORPHING;
    click(canvas);
    expect(log).toEqual([]);
    scene.mode = SceneMode.SCENE3D;
    click(canvas);
    expect(log).toEqual(["scene"]);
    widget.destroy();
    click(canvas);
    expect(log).toEqual(["scene"]);
  });

  it("is worked out once for an event, with what CesiumJS has drawn there", () => {
    const { widget, canvas, scene, interactions } = setup();
    scene.pick.mockReturnValue({ id: "plane" });
    const pick = vi.spyOn(scene.camera, "pickEllipsoid");
    const places: InteractionPosition[] = [];
    for (const hit of ["hit", undefined, undefined]) {
      interactions.add({
        scene: true,
        hitTest: (_point, context) => {
          places.push(context);
          return hit;
        },
        on: { click: () => {}, pointermove: () => {} },
      });
    }
    interactions.add({ imagery: imageryOn(widget), ...named("imagery") });
    click(canvas);
    pointer(canvas, "pointermove");
    expect(places).toHaveLength(6);
    expect(pick).toHaveBeenCalledTimes(2);
    expect(scene.pick).not.toHaveBeenCalled();
    expect(places.map((place) => place.pick())).toEqual(places.map(() => ({ id: "plane" })));
    expectTypeOf<InteractionPosition["pick"]>().returns.toEqualTypeOf<Picked | undefined>();
    expect(places[0]?.pick()?.id).toBe("plane");
    expect(scene.pick.mock.calls).toEqual([[new Cartesian2(400, 300)], [new Cartesian2(400, 300)]]);
  });
});

/** Says where the place of the event is on the canvas now. */
const at = (x: number, y: number) => (widget: FakeWidget) => {
  widget.scene.cartesianToCanvasCoordinates.mockReturnValue(new Cartesian2(x, y));
};

/** Gives how many clicks CesiumJS gets after a server had nothing. */
async function waits(change: (widget: FakeWidget) => void): Promise<number> {
  const { widget, canvas, interactions } = setup();
  interactions.add({ scene: true, hitTest: async () => undefined, on: { click: () => {} } });
  const clicks = vi.fn<(event: Event) => void>();
  canvas.addEventListener("click", clicks);
  click(canvas);
  expect(clicks).not.toHaveBeenCalled();
  change(widget);
  await settle();
  return clicks.mock.calls.length;
}

describe("a slow server", () => {
  it("lets CesiumJS and the page have the click later, if the place is still there", async () => {
    await expect(waits(at(400.5, 300.5))).resolves.toBe(1);
    await expect(waits(at(402, 300))).resolves.toBe(0);
    await expect(waits(at(400, 298))).resolves.toBe(0);
    // Behind the camera.
    await expect(waits(() => {})).resolves.toBe(0);
  });

  it("does so for the sky too, which has no place", async () => {
    const { canvas, scene, interactions } = setup();
    scene.camera.setView({ destination: Cartesian3.fromDegrees(8.2, 46.8, 30_000_000) });
    interactions.add({ scene: true, hitTest: async () => undefined, on: { click: () => {} } });
    const clicks = vi.fn<(event: Event) => void>();
    canvas.addEventListener("click", clicks);
    click(canvas, { clientX: 1, clientY: 1 });
    await settle();
    expect(clicks).toHaveBeenCalledTimes(1);
  });
});

describe("CesiumJS", () => {
  it("gets each move of the pointer, which it zooms to, and no press that a layer has", () => {
    const { canvas, interactions } = setup();
    interactions.add({
      scene: true,
      hitTest: () => true,
      on: { pointerdown: () => log.push("down"), pointermove: () => log.push("move") },
    });
    const got: string[] = [];
    for (const type of ["pointerdown", "pointermove", "pointerup"]) {
      canvas.addEventListener(type, () => got.push(type));
    }
    pointer(canvas, "pointermove");
    drag(canvas, 20);
    expect(log).toEqual(["move", "down", "move"]);
    expect(got).toEqual(["pointermove", "pointermove"]);
  });

  it("turns the globe without a click for a layer, and zooms without a menu", () => {
    const { canvas, interactions } = setup();
    interactions.add({
      scene: true,
      hitTest: () => true,
      on: { click: () => log.push("click"), contextmenu: () => log.push("menu") },
    });
    drag(canvas, 20);
    click(canvas, { clientX: 420 });
    drag(canvas, 20, 2);
    const menu = { bubbles: true, button: 2, clientX: 420, clientY: 300 };
    canvas.dispatchEvent(new MouseEvent("contextmenu", menu));
    expect(log).toEqual([]);
    drag(canvas, 0, 2);
    canvas.dispatchEvent(new MouseEvent("contextmenu", menu));
    expect(log).toEqual(["menu"]);
  });
});

describe("a canvas of the app over the globe", () => {
  it("can be anywhere in the container of a viewer", () => {
    const container = document.body.appendChild(document.createElement("div"));
    container.innerHTML = `<div class="cesium-viewer"><div></div><button></button></div><canvas></canvas>`;
    const [inner, overlay, button] = ["div div", "canvas", "button"].map((selector) =>
      container.querySelector<HTMLElement>(selector),
    );
    if (!inner || !overlay || !button) throw new Error("Expected a viewer");
    const widget = new FakeWidget(inner);
    interactionsOf(real(widget)).add({ element: overlay, ...named("overlay") });
    click(widget.canvas);
    expect(log).toEqual(["overlay"]);
    click(button);
    expect(log).toEqual(["overlay"]);
  });

  it("can be in a <cesium-map>", () => {
    const { map, widget } = show(`<cesium-map><canvas></canvas></cesium-map>`);
    const element = () => map.querySelector(":scope > canvas");
    if (!map.cesium) throw new Error("Expected a globe");
    interactionsOf(map.cesium).add({ element, ...named("overlay") });
    click(widget.canvas);
    expect(log).toEqual(["overlay"]);
  });

  it("can be in the shadow of another element, and counts only while it is on the page", () => {
    const host = document.body.appendChild(document.createElement("div"));
    const shadow = host.attachShadow({ mode: "open" });
    const widget = new FakeWidget(shadow.appendChild(document.createElement("div")));
    const element = shadow.appendChild(document.createElement("canvas"));
    interactionsOf(real(widget)).add({ element, ...named("overlay") });
    click(widget.canvas);
    element.remove();
    click(widget.canvas);
    expect(log).toEqual(["overlay"]);
  });
});

describe("the end of a globe", () => {
  it("ends an event that waits for a server", async () => {
    const { map, widget } = show(`<cesium-map></cesium-map>`);
    if (!map.cesium) throw new Error("Expected a globe");
    const error = vi.spyOn(console, "error");
    const clicks = vi.fn<(event: Event) => void>();
    widget.canvas.addEventListener("click", clicks);
    interactionsOf(map.cesium).add({
      scene: true,
      hitTest: async () => undefined,
      on: { click: () => {} },
    });
    click(widget.canvas);
    map.remove();
    await settle();
    expect([clicks, error].map(({ mock }) => mock.calls)).toEqual([[], []]);
  });
});
