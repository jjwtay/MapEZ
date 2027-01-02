// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  type InteractionEvent,
  type Interactions,
  type InteractionType,
  type InteractiveLayer,
  interactionsFor,
  type MapAdapter,
} from "../src/index.js";
import {
  AT,
  click,
  drag,
  inventedMap,
  type Level,
  pointer,
  type Spot,
  tap,
} from "./invented-map.js";

/** What happened in the layers, in order. */
let log: string[] = [];

beforeEach(() => {
  log = [];
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

function setup(changes: Partial<MapAdapter<Spot, Level>> = {}) {
  const invented = inventedMap(changes);
  return { ...invented, interactions: interactionsFor(invented.map, () => invented.adapter) };
}

type Options = Partial<Omit<InteractiveLayer<unknown, Spot>, "on">> & {
  readonly types?: readonly InteractionType[];
  readonly tell?: (event: InteractionEvent<unknown, Spot>) => void;
};

/** Adds a layer that gives `hit`, and logs what it is asked and told. */
function layer(
  interactions: Interactions<Spot, Level>,
  name: string,
  level: number,
  hit: unknown,
  { types = ["click"], tell, ...options }: Options = {},
) {
  return interactions.add({
    level,
    hitTest: () => {
      log.push(`ask ${name}`);
      return hit;
    },
    on: Object.fromEntries(
      types.map((type) => [
        type,
        (event: InteractionEvent<unknown, Spot>) => {
          log.push(`${name} ${type}`);
          tell?.(event);
        },
      ]),
    ),
    ...options,
  });
}

/** Gives an answer after some time. */
const after =
  (ms: number, hit: unknown): InteractiveLayer<unknown, Spot>["hitTest"] =>
  () =>
    new Promise((resolve) => {
      setTimeout(() => resolve(hit), ms);
    });

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("interactionsFor", () => {
  it("has one registry for a map, also for another copy of the library", async () => {
    const { map, adapter } = inventedMap();
    const adapt = vi.fn<() => typeof adapter>(() => adapter);
    const interactions = interactionsFor(map, adapt);
    expect(interactionsFor(map, adapt)).toBe(interactions);
    vi.resetModules();
    const copy = await import("../src/index.js");
    expect(copy.interactionsFor).not.toBe(interactionsFor);
    expect(copy.interactionsFor(map, adapt)).toBe(interactions);
    expect(adapt).toHaveBeenCalledTimes(1);

    const other = inventedMap();
    expect(interactionsFor(other.map, () => other.adapter)).not.toBe(interactions);
    expect(Object.keys(map)).toEqual(["name"]);
  });

  it("takes options each time, and keeps the others", async () => {
    const { map, adapter, canvas } = inventedMap();
    const onWaiting = vi.fn<(waiting: boolean) => void>();
    interactionsFor(map, () => adapter, { onWaiting });
    const interactions = interactionsFor(map, () => adapter, { giveUpAfter: 20 });
    layer(interactions, "slow", 1, undefined, { hitTest: after(100, "late") });
    click(canvas);
    expect(onWaiting.mock.calls).toEqual([[true]]);
    await wait(20);
    expect(onWaiting.mock.calls).toEqual([[true], [false]]);
    expect(log).toEqual([]);
  });

  it("knows the types of a hit, of a place on the map, and of what a layer needs", () => {
    const { interactions } = setup();
    interactions.add({
      level: 1,
      hitTest: (point, { tile, signal }) => {
        expectTypeOf(point.x).toEqualTypeOf<number>();
        expectTypeOf(tile).toEqualTypeOf<Spot["tile"]>();
        expectTypeOf(signal).toEqualTypeOf<AbortSignal>();
        return Math.random() > 2 ? { id: 1 } : undefined;
      },
      on: {
        click: (event) => {
          expectTypeOf(event.hit).toEqualTypeOf<{ id: number }>();
          expectTypeOf(event.tile).toEqualTypeOf<Spot["tile"]>();
        },
      },
    });
    interactions.add({
      level: 2,
      hitTest: async (): Promise<string | false> => false,
      on: { click: (event) => expectTypeOf(event.hit).toEqualTypeOf<string>() },
    });
    expectTypeOf<{ hitTest: () => 1; on: object }>().not.toExtend<
      Parameters<typeof interactions.add>[0]
    >();
  });
});

describe("the order", () => {
  it("is what the adapter says, and only the topmost layer with a hit gets the event", () => {
    const { interactions, canvas, noticed } = setup();
    layer(interactions, "high", 3, undefined);
    layer(interactions, "low", 1, "a");
    // What a handler throws is reported, so what it gets is looked at after it.
    const events: InteractionEvent<unknown, Spot>[] = [];
    layer(interactions, "mid", 2, "b", { tell: (event) => events.push(event) });
    layer(interactions, "gone", -1, "c");
    const originalEvent = click(canvas);
    expect(events).toEqual([
      {
        type: "click",
        hit: "b",
        tile: [2, 1],
        containerPoint: { x: 100, y: 50 },
        originalEvent,
        passOn: expect.any(Function),
      },
    ]);
    expect(log).toEqual(["ask high", "ask mid", "mid click"]);
    expect(noticed).toEqual([]);
  });

  it("asks a layer with the pixel, the place, and what it is asked for", () => {
    const { interactions, canvas } = setup();
    const hitTest = vi.fn<InteractiveLayer<unknown, Spot>["hitTest"]>();
    layer(interactions, "one", 1, undefined, { hitTest, types: ["click", "pointerover"] });
    const originalEvent = click(canvas);
    const place = { containerPoint: { x: 100, y: 50 }, tile: [2, 1] };
    const signal = expect.any(AbortSignal);
    expect(hitTest).toHaveBeenLastCalledWith(
      { x: 100, y: 50 },
      { ...place, originalEvent, type: "click", signal },
    );
    const move = pointer(canvas, "pointermove", { clientX: 150 });
    expect(hitTest).toHaveBeenLastCalledWith(
      { x: 150, y: 50 },
      {
        containerPoint: { x: 150, y: 50 },
        tile: [3, 1],
        originalEvent: move,
        type: "pointermove",
        signal,
      },
    );
  });

  it("lets the map have the browser's own event when there is no hit, or it is passed on", () => {
    const { interactions, canvas, container, noticed } = setup();
    const got: Event[] = [];
    container.addEventListener("click", (event) => got.push(event));
    layer(interactions, "high", 2, null);
    const registration = layer(interactions, "low", 1, 0, { tell: (event) => event.passOn() });
    const first = click(canvas);
    registration.remove();
    const second = click(canvas);
    expect(log).toEqual(["ask high", "ask low", "low click", "ask high"]);
    expect(got).toEqual([first, second]);
    expect(noticed).toEqual(["click", "click"]);
  });

  it("asks no layer under what is above them all, or while the map is not ready", () => {
    let isReady = true;
    const { interactions, canvas, button, noticed } = setup({
      isAboveLayers: (target) => target === button,
      isReady: () => isReady,
    });
    layer(interactions, "one", 1, "hit");
    click(button);
    expect(log).toEqual([]);
    isReady = false;
    click(canvas);
    expect(log).toEqual([]);
    expect(noticed).toEqual(["click"]);
    isReady = true;
    click(canvas);
    expect(log).toEqual(["ask one", "one click"]);
  });

  it("has a place for what the library draws itself", () => {
    const ownAt = vi.fn<NonNullable<MapAdapter<Spot, Level>["ownAt"]>>(() => ({ level: 2 }));
    const { interactions, canvas, noticed } = setup({ ownAt });
    layer(interactions, "low", 1, "hit");
    const event = click(canvas);
    expect(ownAt).toHaveBeenLastCalledWith(event, "click");
    expect(log).toEqual([]);
    expect(noticed).toEqual(["click"]);
    layer(interactions, "high", 3, "hit");
    click(canvas);
    expect(log).toEqual(["ask high", "high click"]);
  });

  it("tells nobody of a place that the library draws itself when nobody listens there", () => {
    const { interactions, canvas } = setup({
      ownAt: (_event, type) => (type?.endsWith("click") ? undefined : { level: 2 }),
    });
    layer(interactions, "low", 1, "hit", {
      types: ["click", "dblclick", "pointerdown", "pointerover"],
    });
    pointer(canvas, "pointermove");
    pointer(canvas, "pointerdown");
    expect(log).toEqual([]);
    click(canvas);
    canvas.dispatchEvent(new MouseEvent("dblclick", AT));
    expect(log).toEqual(["ask low", "low click", "ask low", "low dblclick"]);
  });

  it("leaves a click of a key to what the library has drawn, since it has no position", () => {
    const { interactions, canvas, noticed } = setup({
      ownAt: (_event, type) => (type ? undefined : { level: 1 }),
    });
    layer(interactions, "one", 2, "hit");
    click(canvas, { detail: 0 });
    expect(log).toEqual([]);
    expect(noticed).toEqual(["click"]);
  });
});

describe("layers that take their time", () => {
  it("hold the event back, and give the map a copy of it when none has a hit", async () => {
    const { interactions, canvas, container, noticed } = setup();
    const got: Event[] = [];
    container.addEventListener("click", (event) => got.push(event));
    layer(interactions, "server", 1, undefined, { hitTest: after(100, undefined) });
    const event = click(canvas, { ctrlKey: true });
    expect(interactions.waiting).toBe(true);
    await wait(99);
    expect(noticed).toEqual([]);
    await wait(1);
    expect(interactions.waiting).toBe(false);
    expect(noticed).toEqual(["click"]);
    expect(got[0]).not.toBe(event);
    expect(got[0]).toMatchObject({ clientX: 100, clientY: 50, ctrlKey: true, detail: 1 });
  });

  it("give the map nothing when the place is somewhere else by then", async () => {
    const isStillAt = vi.fn<(spot: Spot) => boolean>(() => false);
    const { interactions, canvas, noticed } = setup({ isStillAt });
    layer(interactions, "server", 1, undefined, { hitTest: after(100, undefined) });
    click(canvas);
    await wait(100);
    expect(isStillAt.mock.calls[0]?.[0].tile).toEqual([2, 1]);
    expect(noticed).toEqual([]);
  });

  it("lose to a faster one below after half a second, and have a second at most", async () => {
    const { interactions, canvas } = setup();
    layer(interactions, "slow", 2, undefined, { hitTest: after(900, "late") });
    const quick = layer(interactions, "quick", 1, "hit");
    click(canvas);
    await wait(499);
    expect(log).toEqual(["ask quick"]);
    await wait(1);
    expect(log).toEqual(["ask quick", "quick click"]);
    quick.remove();
    click(canvas);
    await wait(900);
    expect(log.at(-1)).toBe("slow click");
  });
});

describe("the events of a hit", () => {
  const ALL = ["pointerover", "pointermove", "pointerout", "pointerdown", "pointerup"] as const;

  it("are kept from the library, apart from those that it needs", () => {
    const needs = vi.fn<(event: Event) => boolean>(({ type }) => type === "pointermove");
    for (const [changes, expected] of [
      [{}, ["pointerout"]],
      [{ needs }, ["pointerout", "pointermove", "pointermove"]],
    ] as const) {
      const { interactions, canvas, noticed } = setup(changes);
      layer(interactions, "one", 1, "hit", { types: [...ALL, "click"] });
      pointer(canvas, "pointermove");
      pointer(canvas, "pointerdown", { buttons: 1 });
      pointer(canvas, "pointermove", { buttons: 1, clientX: 101 });
      pointer(canvas, "pointerup");
      click(canvas);
      // The one that is told is that the pointer is not on the map any more.
      expect(noticed).toEqual(expected);
      expect(log.filter((entry) => !entry.startsWith("ask"))).toEqual([
        "one pointerover",
        "one pointermove",
        "one pointerdown",
        "one pointermove",
        "one pointerup",
        "one click",
      ]);
      log = [];
    }
    expect(needs.mock.calls.map(([event]) => event.type)).toContain("click");
  });

  it("leave the next one alone when something else has kept one from the library", () => {
    const { interactions, canvas, container, noticed } = setup({
      needs: ({ type }) => type === "pointermove",
    });
    let hit: string | undefined = "hit";
    layer(interactions, "one", 1, undefined, { types: ["pointermove"], hitTest: () => hit });
    const around = vi.fn<(event: Event) => void>();
    container.addEventListener("pointermove", around);
    const onCanvas = vi.spyOn(canvas, "addEventListener");
    container.addEventListener("pointermove", (event) => event.stopPropagation(), {
      capture: true,
      once: true,
    });
    pointer(canvas, "pointermove");
    expect(noticed).toEqual(["pointerout"]);
    hit = undefined;
    pointer(canvas, "pointermove");
    expect(around).toHaveBeenCalledTimes(1);
    // So that there is not one more with each move.
    expect(onCanvas.mock.calls.map(([, , options]) => options)).toEqual([{ once: true }]);
  });

  it("do not go on to the elements around the map, also when the library needs them", () => {
    const { interactions, canvas, container, noticed } = setup({
      needs: ({ type }) => type === "pointermove",
    });
    const around: string[] = [];
    container.addEventListener("pointermove", () => around.push("container"));
    document.body.addEventListener("pointermove", () => around.push("body"), { once: true });
    let hit: string | undefined = "hit";
    layer(interactions, "one", 1, undefined, { types: ["pointermove"], hitTest: () => hit });
    pointer(canvas, "pointermove");
    pointer(canvas, "pointermove");
    expect(noticed).toEqual(["pointerout", "pointermove", "pointermove"]);
    expect(around).toEqual([]);
    hit = undefined;
    pointer(canvas, "pointermove");
    expect(around).toEqual(["container", "body"]);
  });

  it("are for the library again when the pointer leaves the hit", () => {
    let hit: string | undefined = "hit";
    const { interactions, canvas, noticed } = setup();
    layer(interactions, "one", 1, undefined, { types: ["pointerout"], hitTest: () => hit });
    pointer(canvas, "pointermove");
    hit = undefined;
    pointer(canvas, "pointermove");
    expect(log).toEqual(["one pointerout"]);
    expect(noticed).toEqual(["pointerout", "pointerover", "pointermove"]);
  });

  it("have no menu of the browser", () => {
    const { interactions, canvas } = setup();
    layer(interactions, "one", 1, "hit", { types: ["contextmenu"] });
    const event = new MouseEvent("contextmenu", AT);
    canvas.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(log).toEqual(["ask one", "one contextmenu"]);
  });

  it("have the cursor of a hand where a layer says that it has drawn something", () => {
    const { interactions, canvas, container } = setup();
    layer(interactions, "one", 1, "hit", { isDrawnAt: ({ x }) => x > 50 });
    pointer(canvas, "pointermove");
    expect(container.style.cursor).toBe("pointer");
    pointer(canvas, "pointermove", { clientX: 10 });
    expect(container.style.cursor).toBe("");
  });
});

describe("the order of the layers", () => {
  it("can depend on where the event is", () => {
    const { adapter } = inventedMap();
    const fromTop = vi.fn<(event: MouseEvent) => void>();
    const { interactions, canvas } = setup({
      fromTop(items, placeOf, event) {
        fromTop(event);
        // There is nothing on the left.
        return event.clientX < 50 ? [] : adapter.fromTop(items, placeOf, event);
      },
    });
    layer(interactions, "one", 1, "hit", { types: ["click", "dblclick", "pointerover"] });
    const event = click(canvas);
    expect(log).toEqual(["ask one", "one click"]);
    expect(fromTop.mock.calls).toEqual([[event]]);
    click(canvas, { clientX: 10 });
    pointer(canvas, "pointermove", { clientX: 10 });
    expect(log).toHaveLength(2);
  });
});

describe("the end of a drag", () => {
  it("is no click, as far as the adapter does not say otherwise", () => {
    const { interactions, canvas, noticed } = setup();
    layer(interactions, "one", 1, "hit");
    drag(canvas, 30);
    expect(log).toEqual([]);
    expect(noticed.at(-1)).toBe("click");
    drag(canvas, 2);
    expect(log).toEqual(["ask one", "one click"]);
  });

  it("is what the adapter says", () => {
    const endsDrag = vi.fn<NonNullable<MapAdapter<Spot, Level>["endsDrag"]>>(() => false);
    const { interactions, canvas } = setup({ endsDrag });
    layer(interactions, "one", 1, "hit");
    drag(canvas, 30);
    expect(log).toEqual(["ask one", "one click"]);
    expect(endsDrag.mock.calls.map(([event, hasMoved]) => [event.type, hasMoved])).toEqual([
      ["click", true],
    ]);
    endsDrag.mockReturnValue(true);
    drag(canvas, 0);
    expect(log).toHaveLength(2);
    expect(endsDrag.mock.lastCall?.[1]).toBe(false);
  });

  it("is no menu either, when it is one with the right button", () => {
    const { interactions, canvas } = setup();
    layer(interactions, "one", 1, "hit", { types: ["contextmenu"] });
    const menu = (button = 2) =>
      canvas.dispatchEvent(new MouseEvent("contextmenu", { ...AT, button }));
    const press = (button: number, by: number) => {
      pointer(canvas, "pointerdown", { button, buttons: button === 2 ? 2 : 1 });
      pointer(canvas, "pointermove", { buttons: button === 2 ? 2 : 1, clientX: 100 + by });
      pointer(canvas, "pointerup", { button, clientX: 100 + by });
    };
    press(2, 30);
    menu();
    expect(log).toEqual([]);
    press(2, 2);
    menu();
    expect(log).toEqual(["ask one", "one contextmenu"]);
    // A drag with the left button is over, and a key can open the menu too.
    press(0, 30);
    menu();
    press(2, 30);
    menu(0);
    expect(log).toHaveLength(6);
  });

  it("is what the adapter says for a menu too", () => {
    const endsDrag = vi.fn<NonNullable<MapAdapter<Spot, Level>["endsDrag"]>>(() => true);
    const { interactions, canvas } = setup({ endsDrag });
    layer(interactions, "one", 1, "hit", { types: ["contextmenu"] });
    canvas.dispatchEvent(new MouseEvent("contextmenu", { ...AT, button: 2 }));
    expect(log).toEqual([]);
    expect(endsDrag.mock.calls.map(([event, hasMoved]) => [event.type, hasMoved])).toEqual([
      ["contextmenu", false],
    ]);
  });

  it("is not asked of a library that has not seen the press, since a layer has taken it", () => {
    const { interactions, canvas } = setup({ endsDrag: () => true });
    layer(interactions, "one", 1, "hit", { types: ["pointerdown", "click"] });
    drag(canvas, 0);
    expect(log.at(-1)).toBe("one click");
  });
});

describe("two taps", () => {
  it("are a double click for the library too, after both clicks, when it makes none itself", async () => {
    const { interactions, canvas, noticed } = setup();
    layer(interactions, "one", 1, undefined);
    tap(canvas);
    tap(canvas);
    await wait(0);
    expect(noticed.filter((type) => type.endsWith("click"))).toEqual([
      "click",
      "click",
      "dblclick",
    ]);
  });

  it("are left to a library that makes one itself, unless a layer has had one of them", async () => {
    let hit: string | undefined;
    const { interactions, canvas, noticed } = setup({ makesDoubleClicks: true });
    layer(interactions, "one", 1, undefined, { hitTest: () => hit });
    const clicks = () => noticed.filter((type) => type.endsWith("click"));
    tap(canvas);
    tap(canvas);
    await wait(0);
    expect(clicks()).toEqual(["click", "click"]);
    hit = "hit";
    tap(canvas);
    tap(canvas);
    await wait(0);
    expect(clicks()).toEqual(["click", "click", "dblclick"]);
  });
});

describe("the end", () => {
  it("comes before the answer of a server, which is for nobody then", async () => {
    let isReady = true;
    const isStillAt = vi.fn<() => boolean>(() => true);
    const { interactions, canvas, noticed } = setup({ isReady: () => isReady, isStillAt });
    layer(interactions, "one", 1, undefined, { hitTest: async () => undefined });
    click(canvas);
    isReady = false;
    await wait(0);
    expect(noticed).toEqual([]);
    expect(isStillAt).not.toHaveBeenCalled();
  });

  it("comes with the map, and a layer that is added later starts again", () => {
    const { interactions, canvas, noticed, remove } = setup();
    layer(interactions, "one", 1, "hit");
    remove();
    click(canvas);
    expect(log).toEqual([]);
    expect(noticed).toEqual(["click"]);
    layer(interactions, "two", 2, "hit");
    click(canvas);
    expect(log).toEqual(["ask two", "two click"]);
  });

  it("needs no word of the map's removal after the last layer has left", () => {
    const forget = vi.fn<() => void>();
    const { interactions } = setup({ onRemove: () => forget });
    const first = layer(interactions, "one", 1, "hit");
    const second = layer(interactions, "two", 2, "hit");
    first.remove();
    expect(forget).not.toHaveBeenCalled();
    second.remove();
    expect(forget).toHaveBeenCalledTimes(1);
  });

  it("comes with the last layer, and works without a word of the map's removal", () => {
    const { adapter } = inventedMap();
    const { onRemove: _, ...without } = adapter;
    const interactions = interactionsFor({}, () => without);
    const listen = vi.spyOn(adapter.container, "addEventListener");
    const registration = layer(interactions, "one", 1, "hit");
    const signals = listen.mock.calls.map(([, , options]) =>
      typeof options === "object" ? options.signal : undefined,
    );
    expect(signals.length).toBeGreaterThan(5);
    expect(signals.every((signal) => signal?.aborted === false)).toBe(true);
    registration.remove();
    expect(signals.every((signal) => signal?.aborted)).toBe(true);
  });
});
