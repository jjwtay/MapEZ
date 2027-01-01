// @vitest-environment jsdom
import { type LatLng, Map as LeafletMap } from "leaflet";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  type InteractionEvent,
  type InteractionType,
  type InteractiveLayer,
  interactionsOf,
} from "../src/interactions.js";
import { MarkerElement } from "../src/index.js";
import { leafletOf, mount, query, settle } from "./helpers.js";

/** What happened, in order: who was asked, who got an event, and whose signal was aborted. */
let log: string[] = [];
const got = () => log.filter((entry) => !entry.startsWith("ask ") && !entry.startsWith("abort "));

beforeEach(() => {
  log = [];
  // jsdom gives a map no size.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(256);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(256);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

function setup(inside = "") {
  const root = mount(
    `<leaflet-map center="0, 0" zoom="3">
      <leaflet-pane name="low"></leaflet-pane>
      <leaflet-pane name="mid">${inside}</leaflet-pane>
      <leaflet-pane name="high"></leaflet-pane>
    </leaflet-map>`,
  );
  const element = root.querySelector("leaflet-map");
  if (!element || !("leaflet" in element)) throw new Error("Expected a map");
  const map = element.leaflet as LeafletMap;
  // Leaflet remembers taps of earlier tests, until there is a mouse.
  pointer(map.getContainer(), "pointerdown");
  pointer(map.getContainer(), "pointerup");
  for (const type of ["click", "dblclick", "contextmenu", "pointerdown"] as const) {
    map.on(type, () => log.push(`map ${type}`));
  }
  return { root, element, map, ground: map.getContainer() };
}

function canvasIn(map: LeafletMap, pane: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  map.getPane(pane)?.append(canvas);
  return canvas;
}

type Options = Partial<Omit<InteractiveLayer<unknown>, "element" | "on">> & {
  readonly types?: readonly InteractionType[];
  readonly tell?: (event: InteractionEvent<unknown>) => void;
};

/** Registers a canvas that gives `hit`, and logs what it is asked and told. */
function layer(
  map: LeafletMap,
  name: string,
  pane: string,
  hit: unknown,
  { types = ["click"], tell, ...options }: Options = {},
) {
  return interactionsOf(map).add({
    element: canvasIn(map, pane),
    hitTest: () => {
      log.push(`ask ${name}`);
      return hit;
    },
    on: Object.fromEntries(
      types.map((type) => [
        type,
        (event: InteractionEvent<unknown>) => {
          log.push(`${name} ${type}`);
          tell?.(event);
        },
      ]),
    ),
    ...options,
  });
}

/** Registers a canvas whose server answers after some time. */
function server(
  map: LeafletMap,
  name: string,
  pane: string,
  ms: number,
  hit: unknown,
  options: Options = {},
) {
  return layer(map, name, pane, undefined, {
    hitTest: (_point, { signal }) => {
      log.push(`ask ${name}`);
      signal.addEventListener("abort", () => log.push(`abort ${name}`));
      return new Promise((resolve, reject) => {
        setTimeout(() => (hit instanceof Error ? reject(hit) : resolve(hit)), ms);
      });
    },
    ...options,
  });
}

const AT = { bubbles: true, cancelable: true, composed: true, clientX: 100, clientY: 50 };

function click(on: Element, init: MouseEventInit = {}): MouseEvent {
  const event = new MouseEvent("click", { ...AT, detail: 1, ...init });
  on.dispatchEvent(event);
  return event;
}

function pointer(on: Element, type: string, init: PointerEventInit = {}): PointerEvent {
  const event = new PointerEvent(type, { ...AT, pointerId: 1, pointerType: "mouse", ...init });
  on.dispatchEvent(event);
  return event;
}

/** Presses, moves by some pixels, releases, and clicks as the browser does after that. */
const drag = (on: Element, by: number) => {
  pointer(on, "pointerdown", { buttons: 1 });
  pointer(on, "pointermove", { buttons: 1, clientX: 100 + by });
  pointer(on, "pointerup", { clientX: 100 + by });
  click(on, { clientX: 100 + by });
};

const tap = (on: Element) => {
  pointer(on, "pointerdown", { pointerType: "touch" });
  pointer(on, "pointerup", { pointerType: "touch" });
  click(on);
};

const passOn = (event: InteractionEvent<unknown>) => event.passOn();

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("interactionsOf", () => {
  it("gives the same registry for a map, also to another copy of the library", async () => {
    const { map } = setup();
    const registry = interactionsOf(map);
    expect(interactionsOf(map)).toBe(registry);
    vi.resetModules();
    const copy = await import("../src/interactions.js");
    expect(copy.interactionsOf).not.toBe(interactionsOf);
    expect(copy.interactionsOf(map)).toBe(registry);
    expect(interactionsOf(setup().map)).not.toBe(registry);
  });

  it("knows the type of a hit, from an answer and from a promise", () => {
    const { map } = setup();
    const element = canvasIn(map, "low");
    interactionsOf(map).add({
      element,
      hitTest: (point, context) => {
        expectTypeOf(point.x).toEqualTypeOf<number>();
        expectTypeOf(context.signal).toEqualTypeOf<AbortSignal>();
        return Math.random() > 2 ? { id: 1 } : undefined;
      },
      on: {
        click: (event) => {
          expectTypeOf(event.hit).toEqualTypeOf<{ id: number }>();
          expectTypeOf(event.latlng).toEqualTypeOf<LatLng>();
        },
      },
    });
    interactionsOf(map).add({
      element: () => element,
      hitTest: async (): Promise<string | false> => false,
      on: { click: (event) => expectTypeOf(event.hit).toEqualTypeOf<string>() },
    });
  });
});

describe("the order of the layers", () => {
  it("gives a click to the topmost layer with a hit, and to nothing else", () => {
    const { map, ground } = setup();
    layer(map, "low", "low", "a");
    layer(map, "high", "high", "b");
    layer(map, "mid", "mid", "c");
    click(ground);
    expect(log).toEqual(["ask high", "high click"]);
  });

  it("goes on to lower layers, and then to Leaflet, when there is no hit", () => {
    const { map, ground } = setup();
    layer(map, "low", "low", "a");
    const high = layer(map, "high", "high", undefined);
    click(ground);
    expect(log).toEqual(["ask high", "ask low", "low click"]);
    high.remove();
    log = [];
    for (const nothing of [undefined, null, false]) layer(map, "none", "high", nothing);
    interactionsOf(map);
    click(ground);
    expect(got()).toEqual(["low click"]);
  });

  it("takes any other value for a hit, such as the index 0", () => {
    const { map, ground } = setup();
    const hits: unknown[] = [];
    layer(map, "low", "low", 0, { tell: ({ hit }) => hits.push(hit) });
    click(ground);
    expect(hits).toEqual([0]);
  });

  it("follows the page: later ones in a pane are higher, and panes can move", async () => {
    const { map, element, ground } = setup();
    const first = canvasIn(map, "mid");
    const add = (name: string, canvas: Element | (() => Element | undefined)) =>
      interactionsOf(map).add({
        element: canvas,
        hitTest: () => true,
        on: { click: () => log.push(name) },
      });
    const second = canvasIn(map, "mid");
    add("second", second);
    add("first", first);
    click(ground);
    expect(got()).toEqual(["second"]);
    second.after(first);
    click(ground);
    expect(got()).toEqual(["second", "first"]);
    second.style.zIndex = "5";
    click(ground);
    expect(got()).toEqual(["second", "first", "second"]);

    vi.useRealTimers();
    add("low", () => map.getPane("low"));
    element.append(query(element, '[name="low"]', HTMLElement));
    await settle();
    click(ground);
    expect(got().at(-1)).toBe("low");
  });

  it("leaves out layers that were removed, or are not on the page", () => {
    const { map, ground } = setup();
    layer(map, "low", "low", "a");
    const high = layer(map, "high", "high", "b");
    high.remove();
    high.remove();
    interactionsOf(map).add({ element: () => undefined, hitTest: () => true, on: { click() {} } });
    interactionsOf(map).add({
      element: document.createElement("canvas"),
      hitTest: () => true,
      on: { click() {} },
    });
    click(ground);
    expect(got()).toEqual(["low click"]);
  });

  it("does nothing to a map without layers, also after the last one has left", () => {
    const { map, ground } = setup();
    const add = vi.spyOn(ground, "addEventListener");
    interactionsOf(map);
    expect(add).not.toHaveBeenCalled();
    const registration = layer(map, "low", "low", "a");
    expect(add).toHaveBeenCalled();
    registration.remove();
    for (const [, , options] of add.mock.calls) {
      expect(options).toMatchObject({ signal: { aborted: true } });
    }
    click(ground);
    expect(log).toEqual(["map click"]);
  });

  it("leaves no listener on the map, and does nothing while the map has no view", () => {
    const { map } = setup();
    const listeners = { on: vi.spyOn(map, "on"), off: vi.spyOn(map, "off") };
    layer(map, "one", "low", "a").remove();
    expect(listeners.on.mock.calls).toHaveLength(1);
    expect(listeners.off.mock.calls).toEqual(listeners.on.mock.calls);

    const container = document.createElement("div");
    document.body.append(container);
    const bare = new LeafletMap(container);
    const onError = vi.fn<(error: unknown) => void>();
    interactionsOf(bare, { onError }).add({
      element: () => container.querySelector(".leaflet-overlay-pane"),
      hitTest: () => log.push("asked"),
      on: { click: () => log.push("bare click") },
    });
    const failed = vi.fn<(event: Event) => void>();
    addEventListener("error", failed);
    click(container);
    removeEventListener("error", failed);
    expect(failed).not.toHaveBeenCalled();
    expect(log).toEqual([]);
    bare.setView([0, 0], 3);
    click(container);
    expect(log).toEqual(["asked", "bare click"]);
    bare.remove();
  });

  it("asks only the layers that take the event", () => {
    const { map, ground } = setup();
    layer(map, "high", "high", "a", { types: ["dblclick"] });
    layer(map, "low", "low", "b");
    click(ground);
    expect(log).toEqual(["ask low", "low click"]);
    log = [];
    ground.dispatchEvent(new MouseEvent("dblclick", { ...AT, detail: 2 }));
    expect(log).toEqual(["ask high", "high dblclick"]);
  });

  it("says where the event is, when it asks and when it tells", () => {
    const { map, ground } = setup();
    const hitTest = vi.fn<InteractiveLayer<string>["hitTest"]>(() => "a");
    const told = vi.fn<(event: InteractionEvent<string>) => void>();
    interactionsOf(map).add({
      element: canvasIn(map, "low"),
      hitTest,
      on: { click: told },
    });
    const originalEvent = click(ground);
    const latlng = map.containerPointToLatLng([100, 50]);
    const [point, context] = hitTest.mock.calls[0] ?? [];
    expect(point).toMatchObject({ x: 100, y: 50 });
    expect(context).toMatchObject({ type: "click", map, latlng, originalEvent });
    expect(told).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ type: "click", hit: "a", map, latlng, originalEvent }),
    );
    expect(told.mock.calls[0]?.[0].containerPoint).toMatchObject({ x: 100, y: 50 });
  });

  it("lets a handler remove its own layer, and the map", () => {
    const { map, element, ground } = setup();
    const high = layer(map, "high", "high", "a", { tell: () => high.remove() });
    layer(map, "low", "low", "b", { tell: () => element.remove() });
    click(ground);
    expect(log).toEqual(["ask high", "high click"]);
    log = [];
    click(ground);
    expect(log).toEqual(["ask low", "low click"]);
  });

  it("does not ask a layer that a handler has removed before it passes the event on", () => {
    const { map, ground } = setup();
    const low = layer(map, "low", "low", "b");
    layer(map, "high", "high", "a", {
      tell: (event) => {
        low.remove();
        event.passOn();
      },
    });
    click(ground);
    expect(log).toEqual(["ask high", "high click", "map click"]);
  });

  it("asks no other layer when a handler removes the map and passes the event on", () => {
    const { map, element, ground } = setup();
    layer(map, "low", "low", "b");
    layer(map, "high", "high", "a", {
      tell: (event) => {
        element.remove();
        event.passOn();
      },
    });
    click(ground);
    expect(log).toEqual(["ask high", "high click"]);
  });

  it("lets an event go on with passOn, also to Leaflet", () => {
    const { map, ground } = setup();
    layer(map, "high", "high", "a", { tell: passOn });
    const mid = layer(map, "mid", "mid", "b");
    layer(map, "low", "low", "c", { tell: passOn });
    click(ground);
    expect(log).toEqual(["ask high", "high click", "ask mid", "mid click"]);
    mid.remove();
    log = [];
    click(ground);
    expect(got()).toEqual(["high click", "low click", "map click"]);
  });

  it("keeps the browser's menu away when a layer takes the contextmenu event", () => {
    const { map, ground } = setup();
    layer(map, "low", "low", "a", { types: ["contextmenu"] });
    const event = new MouseEvent("contextmenu", AT);
    ground.dispatchEvent(event);
    expect(got()).toEqual(["low contextmenu"]);
    expect(event.defaultPrevented).toBe(true);
  });

  it("reports errors, and takes an error in hitTest for no hit", () => {
    const { map, ground } = setup();
    const onError = vi.fn<(error: unknown) => void>();
    interactionsOf(map, { onError });
    const broken = new Error("hitTest");
    const handler = new Error("handler");
    layer(map, "high", "high", "a", {
      hitTest: () => {
        throw broken;
      },
    });
    layer(map, "low", "low", "b", {
      tell: () => {
        throw handler;
      },
    });
    click(ground);
    expect(got()).toEqual(["low click"]);
    expect(onError.mock.calls).toEqual([[broken], [handler]]);
  });
});

/** Moves the pointer on the map, and gives its cursor. */
const over = (ground: HTMLElement, type = "pointermove", init: PointerEventInit = {}) => {
  pointer(ground, type, init);
  return ground.style.cursor;
};

const fail = (): never => {
  throw new Error("broken");
};

describe("layers that know what they have drawn", () => {
  it("are asked only where they have", () => {
    const { map, ground } = setup();
    let isDrawn: boolean | undefined = false;
    const isDrawnAt = vi.fn<NonNullable<InteractiveLayer["isDrawnAt"]>>(() => isDrawn);
    layer(map, "low", "low", "a");
    layer(map, "high", "high", "b", { isDrawnAt });
    click(ground);
    expect(log).toEqual(["ask low", "low click"]);
    const [point, position] = isDrawnAt.mock.calls[0] ?? [];
    expect(point).toMatchObject({ x: 100, y: 50 });
    expect(position?.latlng.equals(map.containerPointToLatLng([100, 50]))).toBe(true);
    isDrawn = true;
    log = [];
    click(ground);
    expect(log).toEqual(["ask high", "high click"]);
    // It does not know.
    isDrawn = undefined;
    log = [];
    click(ground);
    expect(log).toEqual(["ask high", "high click"]);
  });

  it("make the layers below wait for no server where they have nothing", () => {
    const { map, ground } = setup();
    layer(map, "low", "low", "a");
    server(map, "high", "high", 100, "b", { isDrawnAt: () => false });
    click(ground);
    expect(log).toEqual(["ask low", "low click"]);
  });

  it("are asked when they fail to tell, which is reported", () => {
    const { map, ground } = setup();
    const onError = vi.fn<(error: unknown) => void>();
    interactionsOf(map, { onError });
    layer(map, "low", "low", "a", { isDrawnAt: fail });
    click(ground);
    expect(log).toEqual(["ask low", "low click"]);
    expect(onError).toHaveBeenCalledWith(new Error("broken"));
    expect(over(ground)).toBe("");
  });

  it("have a hand over what can be clicked, which Leaflet notices nothing of", () => {
    const { map, ground } = setup();
    map.on("pointermove", () => log.push("map pointermove"));
    let isDrawn: boolean | undefined = true;
    layer(map, "low", "low", "a", { isDrawnAt: () => isDrawn });
    expect(over(ground)).toBe("pointer");
    expect(log).toEqual(["map pointermove"]);
    isDrawn = undefined;
    expect(over(ground)).toBe("");
    isDrawn = true;
    expect(over(ground, "pointerover")).toBe("pointer");
    expect(over(ground, "pointerout", { relatedTarget: document.body })).toBe("");
  });

  it("have no hand when they do not take clicks, or are below a control", () => {
    const { map, ground } = setup();
    layer(map, "low", "low", "a", { types: ["contextmenu"], isDrawnAt: () => true });
    expect(over(ground)).toBe("");
    layer(map, "high", "high", "a", { isDrawnAt: () => true });
    expect(over(ground)).toBe("pointer");
    const control = ground.querySelector(".leaflet-control");
    if (!control) throw new Error("Expected a control");
    pointer(control, "pointerover");
    expect(ground.style.cursor).toBe("");
  });

  it("have no hand while the map is dragged", () => {
    const { map, ground } = setup();
    layer(map, "low", "low", "a", { isDrawnAt: () => true });
    expect(over(ground)).toBe("pointer");
    pointer(ground, "pointerdown", { buttons: 1 });
    expect(over(ground, "pointermove", { buttons: 1, clientX: 110 })).toBe("");
    pointer(ground, "pointerup");
    expect(over(ground)).toBe("pointer");
  });

  it("have no hand any more when they leave", () => {
    const { map, ground } = setup();
    const low = layer(map, "low", "low", "a", { isDrawnAt: () => true });
    layer(map, "high", "high", "a");
    over(ground);
    low.remove();
    expect(ground.style.cursor).toBe("");
  });

  it("have no hand any more when the map is removed", () => {
    const { map, ground, element } = setup();
    layer(map, "low", "low", "a", { isDrawnAt: () => true });
    over(ground);
    element.remove();
    expect(ground.style.cursor).toBe("");
  });

  it("leave the cursor of the app alone", () => {
    const { map, ground } = setup();
    let isDrawn = true;
    layer(map, "low", "low", "a", { isDrawnAt: () => isDrawn });
    ground.style.cursor = "crosshair";
    expect(over(ground)).toBe("crosshair");
    isDrawn = false;
    expect(over(ground)).toBe("crosshair");
    // The app can have a hand of its own.
    ground.style.cursor = "pointer";
    expect(over(ground)).toBe("pointer");
    ground.style.cursor = "";
    isDrawn = true;
    over(ground);
    ground.style.cursor = "wait";
    isDrawn = false;
    expect(over(ground)).toBe("wait");
  });
});

describe("with Leaflet's own layers", () => {
  const MARKER = `<leaflet-marker latlng="0, 0"></leaflet-marker>`;

  function withMarker() {
    const page = setup(MARKER);
    const marker = query(page.root, "leaflet-marker", MarkerElement);
    const icon = leafletOf(marker).getElement();
    if (!icon) throw new Error("Expected an icon");
    return { ...page, marker, icon };
  }

  it("puts markers in the order too", () => {
    const { map, marker, icon } = withMarker();
    marker.addEventListener("click", () => log.push("marker click"));
    layer(map, "low", "low", "a");
    const high = layer(map, "high", "high", "b");
    click(icon);
    expect(got()).toEqual(["high click"]);
    high.remove();
    log = [];
    click(icon);
    expect(log).toEqual(["marker click"]);
  });

  it("takes a marker that nobody listens to for nothing", () => {
    const { map, icon } = withMarker();
    layer(map, "low", "low", "a");
    click(icon);
    expect(got()).toEqual(["low click"]);
  });

  it("counts what it does not know, such as a shape of a plugin, as something that listens", () => {
    const { map } = setup();
    const shape = document.createElement("div");
    shape.className = "leaflet-interactive";
    map.getPane("mid")?.append(shape);
    layer(map, "low", "low", "a");
    click(shape);
    expect(got()).toEqual(["map click"]);
  });

  it("does not take the map itself for a shape, over one on Leaflet's own canvas", () => {
    const { map, ground } = setup();
    ground.classList.add("leaflet-interactive");
    layer(map, "low", "low", "a");
    click(ground);
    // As `element.click()` makes it.
    click(ground, { detail: 0 });
    expect(got()).toEqual(["low click", "low click"]);
  });

  it("leaves a click from the keyboard to the marker, since it has no position", () => {
    const { map, marker, icon } = withMarker();
    marker.addEventListener("click", () => log.push("marker click"));
    layer(map, "high", "high", "a");
    click(icon, { detail: 0, clientX: 0, clientY: 0 });
    expect(log).toEqual(["marker click"]);
  });

  it("leaves controls and popups alone", () => {
    const { map } = setup();
    layer(map, "high", "high", "a", { types: ["click", "pointerdown", "pointermove"] });
    const popup = map.openPopup("text", [0, 0]).getPane("popupPane");
    const control = query(map.getContainer(), ".leaflet-control-zoom", HTMLElement);
    for (const element of [
      control,
      query(popup ?? control, ".leaflet-popup-content", HTMLElement),
    ]) {
      pointer(element, "pointermove");
      pointer(element, "pointerdown");
      click(element);
    }
    expect(log.filter((entry) => entry.includes("high"))).toEqual([]);
  });
});

describe("layers that ask a server", () => {
  it("asks all of them at once, and waits for the higher ones", async () => {
    const { map, ground } = setup();
    server(map, "low", "low", 50, "a");
    server(map, "high", "high", 100, "b");
    click(ground);
    expect(log).toEqual(["ask high", "ask low"]);
    await wait(50);
    expect(got()).toEqual([]);
    await wait(50);
    expect(got()).toEqual(["high click"]);
  });

  it("gives the answer as the hit, and goes on without one", async () => {
    const { map, ground } = setup();
    const hits: unknown[] = [];
    server(map, "high", "high", 50, undefined);
    server(map, "low", "low", 20, ["feature"], { tell: ({ hit }) => hits.push(hit) });
    click(ground);
    await wait(50);
    expect(got()).toEqual(["low click"]);
    expect(hits).toEqual([["feature"]]);
  });

  it("asks no server below a hit that is there at once", () => {
    const { map, ground } = setup();
    server(map, "low", "low", 50, "a");
    layer(map, "high", "high", "b");
    click(ground);
    expect(log).toEqual(["ask high", "high click"]);
  });

  it("lets a lower layer go first after yieldAfter, and aborts the slow one", async () => {
    const { map, ground } = setup();
    server(map, "high", "high", 800, "a");
    layer(map, "low", "low", "b");
    click(ground);
    await wait(499);
    expect(got()).toEqual([]);
    await wait(1);
    expect(log.slice(2)).toEqual(["low click", "abort high"]);
    await wait(1000);
    expect(got()).toEqual(["low click"]);
  });

  it("still gives a slow layer the event when no other has a hit", async () => {
    const { map, ground } = setup();
    server(map, "high", "high", 800, "a");
    layer(map, "low", "low", undefined);
    click(ground);
    await wait(800);
    expect(got()).toEqual(["high click"]);
  });

  it("gives up after a second, and then tells Leaflet", async () => {
    const { map, ground } = setup();
    const latlngs: LatLng[] = [];
    map.on("click", ({ latlng }) => latlngs.push(latlng));
    server(map, "high", "high", 5000, "a");
    click(ground);
    await wait(999);
    expect(got()).toEqual([]);
    await wait(1);
    expect(log).toEqual(["ask high", "abort high", "map click"]);
    expect(latlngs).toEqual([map.containerPointToLatLng([100, 50])]);
    await wait(5000);
    expect(got()).toEqual(["map click"]);
  });

  it("has both times for the map and for a layer", async () => {
    const { map, ground } = setup();
    interactionsOf(map, { yieldAfter: 100, giveUpAfter: 200 });
    const high = server(map, "high", "high", 5000, "a");
    click(ground);
    await wait(200);
    expect(got()).toEqual(["map click"]);
    high.remove();
    log = [];
    const own = server(map, "own", "high", 400, "b", { yieldAfter: 300, giveUpAfter: 500 });
    layer(map, "low", "low", "c");
    click(ground);
    await wait(299);
    expect(got()).toEqual([]);
    await wait(1);
    expect(got()).toEqual(["low click"]);
    own.remove();
    log = [];
    server(map, "patient", "high", 60_000, "d", { yieldAfter: Infinity, giveUpAfter: Infinity });
    click(ground);
    await wait(59_999);
    expect(got()).toEqual([]);
    await wait(1);
    expect(got()).toEqual(["patient click"]);
  });

  it("gives a marker below the click after yieldAfter", async () => {
    const { root, map } = setup(`<leaflet-marker latlng="0, 0"></leaflet-marker>`);
    const marker = query(root, "leaflet-marker", MarkerElement);
    marker.addEventListener("click", ({ latlng }) => log.push(`marker ${latlng.lat}`));
    server(map, "high", "high", 800, "a");
    click(leafletOf(marker).getElement() ?? root);
    await wait(500);
    expect(got()).toEqual(["marker 0"]);
  });

  it("takes a failed request for no hit, and reports it", async () => {
    const { map, ground } = setup();
    const onError = vi.fn<(error: unknown) => void>();
    interactionsOf(map, { onError });
    const failure = new Error("500");
    server(map, "high", "high", 50, failure);
    layer(map, "low", "low", "a");
    click(ground);
    await wait(50);
    expect(got()).toEqual(["low click"]);
    expect(onError).toHaveBeenCalledExactlyOnceWith(failure);
  });

  it("does not report what fails because it was aborted", async () => {
    const { map, ground } = setup();
    const onError = vi.fn<(error: unknown) => void>();
    interactionsOf(map, { onError });
    layer(map, "high", "high", undefined, {
      hitTest: (_point, { signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason));
        }),
    });
    click(ground);
    await wait(2000);
    expect(got()).toEqual(["map click"]);
    expect(onError).not.toHaveBeenCalled();
  });

  it("forgets a click that waits when there is a new one", async () => {
    const { map, ground } = setup();
    server(map, "high", "high", 100, "a");
    click(ground);
    await wait(50);
    click(ground);
    expect(log).toEqual(["ask high", "abort high", "ask high"]);
    await wait(2000);
    expect(got()).toEqual(["high click"]);
  });

  it("forgets a click that waits when it becomes a double click", async () => {
    const { map, ground } = setup();
    server(map, "high", "high", 100, "a");
    click(ground);
    click(ground, { detail: 2 });
    ground.dispatchEvent(new MouseEvent("dblclick", { ...AT, detail: 2 }));
    await wait(2000);
    expect(got()).toEqual(["map dblclick"]);
  });

  it("goes on when a layer leaves while it is waited for", async () => {
    const { map, ground } = setup();
    const high = server(map, "high", "high", 100, "a");
    const mid = server(map, "mid", "mid", 200, "b");
    layer(map, "low", "low", "c");
    click(ground);
    high.remove();
    expect(got()).toEqual([]);
    mid.remove();
    expect(got()).toEqual(["low click"]);
    await wait(2000);
    expect(got()).toEqual(["low click"]);
  });

  it("does not tell Leaflet of a click whose place has moved, or whose target is gone", async () => {
    const { root, map, ground } = setup(`<leaflet-marker latlng="0, 0"></leaflet-marker>`);
    server(map, "high", "high", 5000, "a");
    click(ground);
    map.panBy([40, 0], { animate: false });
    await wait(1000);
    expect(got()).toEqual([]);
    const marker = query(root, "leaflet-marker", MarkerElement);
    marker.addEventListener("click", () => log.push("marker click"));
    click(leafletOf(marker).getElement() ?? root);
    marker.remove();
    await wait(1000);
    expect(got()).toEqual([]);
  });

  it("lets a late hit pass on to the layers below", async () => {
    const { map, ground } = setup();
    server(map, "high", "high", 100, "a", { tell: (event) => event.passOn() });
    layer(map, "mid", "mid", "b", { tell: (event) => event.passOn() });
    server(map, "low", "low", 100, undefined);
    click(ground);
    await wait(100);
    expect(log).toEqual(["ask high", "ask mid", "high click", "mid click", "ask low"]);
    await wait(100);
    expect(got()).toEqual(["high click", "mid click", "map click"]);
  });

  it("tells no other layer when a handler removes its own layer after a wait", async () => {
    const { map, ground } = setup();
    const high = server(map, "high", "high", 100, "a", { tell: () => high.remove() });
    server(map, "low", "low", 50, "b");
    click(ground);
    await wait(2000);
    expect(got()).toEqual(["high click"]);
  });

  describe("that let every event go on", () => {
    const passesOn = true;

    it("tells each layer with a hit, from top to bottom, and then Leaflet", () => {
      const { map, ground } = setup();
      layer(map, "low", "low", "b", { passesOn });
      layer(map, "mid", "mid", undefined, { passesOn });
      layer(map, "high", "high", "a", { passesOn });
      click(ground);
      expect(got()).toEqual(["high click", "low click", "map click"]);
    });

    it("tells them of events that cannot wait too", () => {
      const { map, ground } = setup();
      layer(map, "low", "low", "b", { types: ["dblclick"] });
      layer(map, "high", "high", "a", { types: ["dblclick"], passesOn });
      ground.dispatchEvent(new MouseEvent("dblclick", { ...AT, detail: 2 }));
      expect(got()).toEqual(["high dblclick", "low dblclick"]);
    });

    it("does not let a slow one hold back the layers below", async () => {
      const { map, ground } = setup();
      layer(map, "low", "low", "b");
      server(map, "high", "high", 800, "a", { passesOn });
      click(ground);
      expect(got()).toEqual(["low click"]);
      await wait(2000);
      expect(log).toEqual(["ask high", "ask low", "low click", "high click"]);
    });

    it("does not let a slow one hold back Leaflet", async () => {
      const { map, ground } = setup();
      const registry = interactionsOf(map);
      server(map, "high", "high", 100, "a", { passesOn });
      const event = click(ground);
      expect(event.defaultPrevented).toBe(false);
      expect(got()).toEqual(["map click"]);
      expect(registry.waiting).toBe(true);
      await wait(2000);
      expect(got()).toEqual(["map click", "high click"]);
      expect(registry.waiting).toBe(false);
    });

    it("tells none below the layer that takes the event", async () => {
      const { map, ground } = setup();
      server(map, "low", "low", 50, "b", { passesOn });
      server(map, "high", "high", 100, "a");
      server(map, "slow", "low", 200, "c", { passesOn });
      click(ground);
      await wait(2000);
      expect(got()).toEqual(["high click"]);
      expect(log).toContain("abort slow");
    });

    it("tells those below a layer that has no hit after all", async () => {
      const { map, ground } = setup();
      server(map, "low", "low", 50, "b", { passesOn });
      server(map, "high", "high", 100, undefined);
      click(ground);
      await wait(75);
      expect(got()).toEqual([]);
      await wait(2000);
      expect(got()).toEqual(["low click", "map click"]);
    });

    it("asks the layers below at once, also while one above is waited for", async () => {
      const { map, ground } = setup();
      layer(map, "low", "low", "c");
      layer(map, "mid", "mid", "b", { passesOn });
      server(map, "high", "high", 100, undefined);
      click(ground);
      expect(log).toEqual(["ask high", "ask mid", "ask low"]);
      await wait(200);
      expect(got()).toEqual(["mid click", "low click"]);
    });

    it("stops waiting for one at a new click, when it takes too long, or when it leaves", async () => {
      const { map, ground } = setup();
      const registry = interactionsOf(map);
      const high = server(map, "high", "high", 2000, "a", { passesOn });
      click(ground);
      click(ground);
      expect(log).toEqual(["ask high", "map click", "abort high", "ask high", "map click"]);
      await wait(1100);
      expect(log.slice(5)).toEqual(["abort high"]);
      expect(registry.waiting).toBe(false);
      click(ground);
      expect(registry.waiting).toBe(true);
      high.remove();
      expect(registry.waiting).toBe(false);
      await wait(4000);
      expect(got()).toEqual(["map click", "map click", "map click"]);
    });
  });

  it("reads the times of a layer when it asks", async () => {
    const { map, ground } = setup();
    const times = { giveUpAfter: 2000 };
    interactionsOf(map).add({
      element: canvasIn(map, "high"),
      hitTest: () => new Promise(() => {}),
      on: { click: () => {} },
      get giveUpAfter() {
        return times.giveUpAfter;
      },
    });
    times.giveUpAfter = 10;
    click(ground);
    await wait(20);
    expect(got()).toEqual(["map click"]);
  });

  it("says when it waits", async () => {
    const { map, ground } = setup();
    const onWaiting = vi.fn<(waiting: boolean) => void>();
    const registry = interactionsOf(map, { onWaiting });
    const low = layer(map, "low", "low", "a");
    click(ground);
    expect(onWaiting).not.toHaveBeenCalled();
    low.remove();
    server(map, "high", "high", 100, "b");
    click(ground);
    expect(onWaiting.mock.calls).toEqual([[true]]);
    expect(registry.waiting).toBe(true);
    await wait(100);
    expect(onWaiting.mock.calls).toEqual([[true], [false]]);
    expect(registry.waiting).toBe(false);
  });

  it("stops when the map is removed", async () => {
    const { map, element, ground } = setup();
    server(map, "high", "high", 100, "a");
    click(ground);
    element.remove();
    await wait(2000);
    expect(log).toEqual(["ask high", "abort high"]);
  });

  it("has no time to wait for a double click, a press or a hover, and says so", () => {
    const { map, ground } = setup();
    const onError = vi.fn<(error: unknown) => void>();
    interactionsOf(map, { onError });
    server(map, "high", "high", 1, "a", { types: ["dblclick", "pointerdown", "pointermove"] });
    ground.dispatchEvent(new MouseEvent("dblclick", AT));
    pointer(ground, "pointerdown", { buttons: 1 });
    expect(got()).toEqual(["map dblclick", "map pointerdown"]);
    expect(onError).toHaveBeenCalledTimes(2);
    expect(onError.mock.calls[0]?.[0]).toMatchObject({
      message: expect.stringContaining("dblclick"),
    });
  });
});

describe("double taps", () => {
  it("makes a double click where the browser has none, as Leaflet does", async () => {
    const { map, ground } = setup();
    server(map, "high", "high", 400, "a");
    tap(ground);
    await wait(150);
    tap(ground);
    await wait(2000);
    expect(got().filter((entry) => !entry.includes("pointerdown"))).toEqual(["map dblclick"]);
  });

  it("does not make a second one when Leaflet makes it, or for slow taps", async () => {
    const { map, ground } = setup();
    layer(map, "low", "low", undefined);
    tap(ground);
    await wait(100);
    tap(ground);
    expect(got().filter((entry) => entry === "map dblclick")).toHaveLength(1);
    log = [];
    server(map, "high", "high", 10, "a");
    tap(ground);
    await wait(300);
    tap(ground);
    await wait(300);
    expect(got().filter((entry) => entry === "map dblclick")).toHaveLength(0);
  });
});

describe("presses and drags", () => {
  it("leaves presses to the map, so that it can be dragged from a hit", () => {
    const { map, ground } = setup();
    const dragged = vi.fn<() => void>();
    map.on("drag", dragged);
    layer(map, "low", "low", "a", { types: ["click", "pointermove"] });
    drag(ground, 40);
    expect(dragged).toHaveBeenCalled();
    // The click at the end of a drag is none.
    expect(got()).toEqual(["map pointerdown"]);
  });

  it("gives a layer that takes the press all of it, and the map nothing", () => {
    const { map, ground } = setup();
    const dragged = vi.fn<() => void>();
    map.on("drag", dragged);
    const hits: unknown[] = [];
    layer(map, "low", "low", "a", {
      types: ["pointerdown", "pointermove", "pointerup", "click"],
      tell: ({ hit, latlng }) => hits.push([hit, latlng.lng > 0]),
    });
    drag(ground, 100);
    expect(got()).toEqual(["low pointerdown", "low pointermove", "low pointerup"]);
    expect(log.filter((entry) => entry === "ask low")).toHaveLength(1);
    expect(hits.at(-1)).toEqual(["a", true]);
    expect(dragged).not.toHaveBeenCalled();
    log = [];
    drag(ground, 0);
    expect(got().at(-1)).toBe("low click");
  });

  it("still gives a click after an earlier drag of the map", () => {
    const { map, ground } = setup();
    layer(map, "low", "low", "a", { types: ["click"] });
    drag(ground, 40);
    log = [];
    drag(ground, 0);
    expect(got()).toEqual(["map pointerdown", "low click"]);
  });

  it("gives a click of a press that a layer has taken, after an earlier drag of the map", () => {
    const { map, ground } = setup();
    let hit = false;
    layer(map, "low", "low", undefined, {
      types: ["pointerdown", "click"],
      hitTest: () => hit,
    });
    drag(ground, 40);
    hit = true;
    log = [];
    drag(ground, 0);
    expect(got()).toEqual(["low pointerdown", "low click"]);
  });

  it("takes the end of the drag of a marker for no click", () => {
    const { root, map } = setup(
      `<leaflet-marker latlng="0, 0" leaflet-draggable></leaflet-marker>`,
    );
    const marker = query(root, "leaflet-marker", MarkerElement);
    const dragged = vi.fn<() => void>();
    leafletOf(marker).on("dragend", dragged);
    layer(map, "high", "high", "a");
    drag(leafletOf(marker).getElement() ?? root, 40);
    expect(dragged).toHaveBeenCalled();
    expect(got()).not.toContain("high click");
  });

  it("keeps a press until its own pointer is released", () => {
    const { map, ground } = setup();
    layer(map, "low", "low", "a", { types: ["pointerdown", "pointermove", "pointerup"] });
    pointer(ground, "pointerdown", { buttons: 1 });
    pointer(ground, "pointerdown", { buttons: 1, pointerId: 2 });
    pointer(ground, "pointerup", { pointerId: 2 });
    pointer(ground, "lostpointercapture", { buttons: 1 });
    pointer(ground, "pointermove", { buttons: 1 });
    pointer(ground, "lostpointercapture");
    pointer(ground, "pointermove", { buttons: 1 });
    expect(got()).toEqual([
      "low pointerdown",
      "map pointerdown",
      "low pointermove",
      "low pointerup",
    ]);
  });

  it("takes a shaky press for a click when the map cannot be dragged", () => {
    const { map, ground } = setup();
    map.dragging.disable();
    layer(map, "low", "low", "a");
    drag(ground, 10);
    expect(got()).toEqual(["map pointerdown", "low click"]);
  });

  it("takes the end of a box for no click", () => {
    const { map, ground } = setup();
    layer(map, "low", "low", "a");
    if (!map.boxZoom) throw new Error("Expected a box zoom");
    const moved = vi.spyOn(map.boxZoom, "moved").mockReturnValue(true);
    click(ground);
    expect(got()).toEqual([]);
    moved.mockReturnValue(false);
    click(ground);
    expect(got()).toEqual(["low click"]);
  });

  it("ends a press that the browser cancels, and can pass one on", () => {
    const { map, ground } = setup();
    const high = layer(map, "high", "high", "a", {
      types: ["pointerdown", "pointerup"],
      tell: (event) => event.passOn(),
    });
    pointer(ground, "pointerdown", { buttons: 1 });
    pointer(ground, "pointerup");
    expect(got()).toEqual(["high pointerdown", "map pointerdown"]);
    high.remove();
    log = [];
    layer(map, "low", "low", "a", { types: ["pointerdown", "pointerup", "pointermove"] });
    pointer(ground, "pointerdown", { buttons: 1 });
    pointer(ground, "pointercancel");
    pointer(ground, "pointermove", { buttons: 1 });
    expect(got()).toEqual(["low pointerdown", "low pointerup"]);
  });
});

describe("hover", () => {
  const HOVER = ["pointerover", "pointermove", "pointerout"] as const;
  const listen = (map: LeafletMap) => {
    for (const type of HOVER) map.on(type, () => log.push(`map ${type}`));
  };

  it("tells a layer when the pointer comes, moves and goes, and Leaflet only when it is free", () => {
    const { map, ground } = setup();
    listen(map);
    let hit: unknown;
    layer(map, "low", "low", undefined, { types: HOVER, hitTest: () => hit });
    pointer(ground, "pointerover");
    pointer(ground, "pointermove");
    expect(got()).toEqual(["map pointerover", "map pointermove"]);
    log = [];
    hit = "a";
    pointer(ground, "pointermove");
    pointer(ground, "pointermove");
    expect(got()).toEqual([
      "map pointerout",
      "low pointerover",
      "low pointermove",
      "low pointermove",
    ]);
    log = [];
    hit = undefined;
    pointer(ground, "pointermove");
    expect(got()).toEqual(["low pointerout", "map pointerover", "map pointermove"]);
    log = [];
    hit = "a";
    pointer(ground, "pointermove");
    pointer(ground, "pointerout", { relatedTarget: document.body });
    expect(got().slice(-1)).toEqual(["low pointerout"]);
  });

  it("tells Leaflet nothing when the pointer comes into the map on a hit", () => {
    const { map, ground } = setup();
    listen(map);
    layer(map, "low", "low", "a", { types: HOVER });
    pointer(ground, "pointerover", { relatedTarget: document.body });
    expect(got()).toEqual(["low pointerover"]);
  });

  it("tells the layer below that the pointer is gone when a higher one takes it", () => {
    const { map, ground } = setup();
    let high = false;
    layer(map, "low", "low", "a", { types: HOVER });
    layer(map, "high", "high", undefined, { types: HOVER, hitTest: () => high });
    pointer(ground, "pointermove");
    high = true;
    log = [];
    pointer(ground, "pointermove");
    expect(got()).toEqual(["low pointerout", "high pointerover", "high pointermove"]);
  });

  it("tells a layer when its hit becomes another one", () => {
    const { map, ground } = setup();
    let hit = "a";
    const told: string[] = [];
    layer(map, "low", "low", undefined, {
      types: ["pointerover", "pointerout"],
      hitTest: () => hit,
      tell: (event) => told.push(`${event.type} ${event.hit}`),
    });
    pointer(ground, "pointermove");
    hit = "b";
    pointer(ground, "pointermove");
    expect(told).toEqual(["pointerover a", "pointerout a", "pointerover b"]);
  });

  it("keeps the hover from a marker that is below a hit, and gives it back", () => {
    const { root, map } = setup(`<leaflet-marker latlng="0, 0"></leaflet-marker>`);
    const marker = query(root, "leaflet-marker", MarkerElement);
    const icon = leafletOf(marker).getElement() ?? root;
    marker.addEventListener("pointerover", () => log.push("marker pointerover"));
    marker.addEventListener("pointerout", () => log.push("marker pointerout"));
    let hit = false;
    layer(map, "low", "low", "a", { types: HOVER });
    layer(map, "high", "high", undefined, { types: HOVER, hitTest: () => hit });
    pointer(icon, "pointerover", { relatedTarget: map.getContainer() });
    hit = true;
    pointer(icon, "pointermove");
    hit = false;
    pointer(icon, "pointermove");
    expect(got()).toEqual([
      "marker pointerover",
      "marker pointerout",
      "high pointerover",
      "high pointermove",
      "high pointerout",
      "marker pointerover",
    ]);
  });

  it("does not ask while a button is down, or when no layer takes it", () => {
    const { map, ground } = setup();
    const low = layer(map, "low", "low", "a", { types: HOVER });
    pointer(ground, "pointermove", { buttons: 1 });
    expect(log).toEqual([]);
    low.remove();
    layer(map, "other", "low", "b");
    pointer(ground, "pointermove");
    expect(log).toEqual([]);
  });

  it("forgets a layer that leaves while the pointer is on it", () => {
    const { map, ground } = setup();
    listen(map);
    layer(map, "other", "low", undefined, { types: HOVER });
    const high = layer(map, "high", "high", "a", { types: HOVER });
    pointer(ground, "pointermove");
    high.remove();
    log = [];
    pointer(ground, "pointermove");
    expect(got()).toEqual(["map pointerover", "map pointermove"]);
  });
});
