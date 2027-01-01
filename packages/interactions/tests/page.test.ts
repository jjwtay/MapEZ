// @vitest-environment jsdom
import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import { copyEvent, type DrawnOnPage, fromTop, interactionsFor } from "../src/index.js";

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
