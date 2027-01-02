// @vitest-environment jsdom
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  askOnClick,
  copyEvent,
  dispatchOn,
  type DrawnOnPage,
  fromTop,
  handlersFor,
  type InteractionType,
  interactionsFor,
} from "../src/index.js";

afterEach(() => {
  document.body.innerHTML = "";
});

function byId(id: string): Element {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Expected ${id}`);
  return element;
}

function show(html: string): void {
  document.body.innerHTML = `<div id="map">${html}</div><p id="outside"></p>`;
}

const order = (...ids: readonly string[]) =>
  fromTop(ids, (id): DrawnOnPage => ({ element: byId(id) }), byId("map"));

describe("fromTop", () => {
  it("goes by the z-index where two elements part, and then by the order on the page", () => {
    show(`
      <div style="position: absolute; z-index: 2"><i id="a" style="z-index: 1"></i></div>
      <div style="position: absolute; z-index: 1"><i id="b" style="z-index: 9"></i><i id="c" style="z-index: 9"></i></div>
      <i id="d"></i>`);
    expect(order("d", "b", "a", "c")).toEqual(["a", "c", "b", "d"]);
  });

  it("has what is inside of another element above it", () => {
    show(`<div id="a"><i id="b"></i></div>`);
    expect(order("a", "b")).toEqual(["b", "a"]);
    expect(order("b", "a")).toEqual(["b", "a"]);
  });

  it("can go by the whole page, or by a part that is hidden from it", () => {
    show(`<i id="a"></i><i id="b"></i>`);
    const ids = (root: Node) => fromTop(["a", "b"], (id) => ({ element: byId(id) }), root);
    expect(ids(document)).toEqual(["b", "a"]);
    const shadow = byId("outside").attachShadow({ mode: "open" });
    expect(ids(shadow)).toEqual([]);
    const element = shadow.appendChild(document.createElement("i"));
    expect(fromTop([1], () => ({ element }), shadow)).toEqual([1]);
  });

  it("leaves out what is not in the map, and asks for an element that can change", () => {
    show(`<i id="a"></i>`);
    expect(order("outside", "a")).toEqual(["a"]);
    let element: Element | null | undefined = byId("a");
    const places: readonly DrawnOnPage[] = [{ element: () => element }];
    const find = () => fromTop(places, (place) => place, byId("map")).length;
    expect(find()).toBe(1);
    element = undefined;
    expect(find()).toBe(0);
    element = null;
    expect(find()).toBe(0);
  });
});

describe("an adapter for elements on the page", () => {
  it("needs no types, and its layers need an element", () => {
    show(`<i id="a"></i><i id="b"></i>`);
    const container = byId("map");
    if (!(container instanceof HTMLElement)) throw new Error("Expected an element");
    const interactions = interactionsFor({}, () => ({
      container,
      positionOf: (originalEvent) => ({
        originalEvent,
        containerPoint: { x: originalEvent.clientX, y: originalEvent.clientY },
        country: "nl",
      }),
      fromTop: (items, placeOf) => fromTop(items, placeOf, container),
      isStillAt: ({ country }) => country === "nl",
    }));
    const got: string[] = [];
    for (const name of ["b", "a"]) {
      interactions.add({
        element: byId(name),
        hitTest: () => name,
        on: {
          click: ({ hit, country }) => {
            expectTypeOf(hit).toEqualTypeOf<string>();
            got.push(`${hit} ${country}`);
          },
        },
      });
    }
    container.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    expect(got).toEqual(["b nl"]);
    expectTypeOf<Parameters<typeof interactions.add>[0]>().toExtend<DrawnOnPage>();
  });
});

describe("copyEvent", () => {
  it("copies the kind of event with all that it says", () => {
    const pointer = new PointerEvent("pointermove", {
      bubbles: true,
      clientX: 3,
      pointerId: 7,
      pointerType: "pen",
      shiftKey: true,
      relatedTarget: document.body,
    });
    const copy = copyEvent("pointerout", pointer, { relatedTarget: null });
    expect(copy).toBeInstanceOf(PointerEvent);
    expect(copy).toMatchObject({
      type: "pointerout",
      bubbles: true,
      clientX: 3,
      pointerId: 7,
      pointerType: "pen",
      shiftKey: true,
      relatedTarget: null,
    });
    const click = copyEvent("dblclick", new MouseEvent("click", { bubbles: true, clientY: 4 }));
    expect(click).not.toBeInstanceOf(PointerEvent);
    expect(click).toMatchObject({ type: "dblclick", bubbles: true, clientY: 4 });
    const key = copyEvent("keyup", new KeyboardEvent("keydown", { key: "Enter" }));
    expect(key).toMatchObject({ type: "keyup", key: "Enter" });
    expect(key).toBeInstanceOf(KeyboardEvent);
  });
});

function copied(listener: (event: Event) => void, original?: Event, stop?: () => void) {
  const element = document.createElement("div");
  const parent = document.createElement("div");
  parent.append(element);
  const around = vi.fn<(event: Event) => void>();
  parent.addEventListener("click", around);
  element.addEventListener("click", listener);
  dispatchOn(element, "click", original, { hit: "ship", latlng: undefined }, stop);
  expect(around).not.toHaveBeenCalled();
}

describe("dispatchOn", () => {
  it("tells an element of an event somewhere else, with more that is known of it", () => {
    const original = new PointerEvent("pointerup", { bubbles: true, composed: true, clientX: 3 });
    const got = vi.fn<(event: Event) => void>();
    copied(got, original);
    expect(got.mock.calls[0]?.[0]).toBeInstanceOf(PointerEvent);
    expect(Object.keys(got.mock.calls[0]?.[0] ?? {})).toEqual(
      expect.arrayContaining(["hit", "latlng"]),
    );
    expect(got.mock.calls[0]?.[0]).toMatchObject({
      type: "click",
      clientX: 3,
      hit: "ship",
      latlng: undefined,
      bubbles: false,
      composed: false,
    });
    expect("latlng" in (got.mock.calls[0]?.[0] ?? {})).toBe(true);
  });

  it("does to the original what a listener does to the copy", () => {
    const original = new MouseEvent("click", { bubbles: true, cancelable: true });
    const stop = vi.spyOn(original, "stopPropagation");
    copied(() => {}, original);
    expect([original.defaultPrevented, stop.mock.calls.length]).toEqual([false, 0]);
    copied((event) => event.stopPropagation(), original);
    copied((event) => event.stopImmediatePropagation(), original);
    copied((event) => event.preventDefault(), original);
    expect([original.defaultPrevented, stop.mock.calls.length]).toEqual([true, 2]);
    const own = vi.fn<() => void>();
    copied((event) => event.stopPropagation(), original, own);
    expect([own.mock.calls.length, stop.mock.calls.length]).toEqual([1, 2]);
  });

  it("stops the other listeners of the element", () => {
    const element = document.createElement("div");
    const second = vi.fn<(event: Event) => void>();
    element.addEventListener("click", (event) => event.stopImmediatePropagation());
    element.addEventListener("click", second);
    dispatchOn(element, "click", new MouseEvent("click"), {});
    expect(second).not.toHaveBeenCalled();
  });

  it("works without an original", () => {
    const got = vi.fn<(event: Event) => void>((event) => event.preventDefault());
    copied(got);
    expect(got.mock.calls[0]?.[0]).toMatchObject({ hit: "ship", defaultPrevented: true });
  });
});

describe("handlersFor", () => {
  it("has a handler for what somebody listens to at the time", () => {
    const heard = new Set<InteractionType>(["click"]);
    const tell = vi.fn<(event: { readonly type: string }) => void>();
    const on = handlersFor((type) => heard.has(type), tell);
    expect([on.click, on.pointerout]).toEqual([tell, undefined]);
    heard.add("pointerout");
    heard.delete("click");
    expect([on.click, on.pointerout]).toEqual([undefined, tell]);
    expect(Object.keys(on)).toEqual([
      "click",
      "dblclick",
      "contextmenu",
      "pointerdown",
      "pointerup",
      "pointerover",
      "pointermove",
      "pointerout",
    ]);
  });
});

describe("askOnClick", () => {
  it("asks for the two events that can wait, and takes an empty list for no hit", async () => {
    const ask = vi.fn<() => Promise<readonly string[]> | undefined>(async () => ["a"]);
    await expect(askOnClick("click", ask)).resolves.toEqual(["a"]);
    await expect(askOnClick("contextmenu", ask)).resolves.toEqual(["a"]);
    ask.mockClear();
    for (const type of ["dblclick", "pointerdown", "pointermove"] as const) {
      expect(askOnClick(type, ask)).toBeUndefined();
    }
    expect(ask).not.toHaveBeenCalled();
    await expect(askOnClick("click", async () => [])).resolves.toBeUndefined();
    await expect(askOnClick("click", async () => 0)).resolves.toBe(0);
    expect(askOnClick("click", () => undefined)).toBeUndefined();
  });
});
