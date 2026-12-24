// @vitest-environment jsdom
import type { LatLng } from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { type LayerPointerEvent, MarkerElement, PolygonElement } from "../src/index.js";
import { inPane, leafletOf, query, settle } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const MARKER = `<leaflet-marker latlng="0, 0"></leaflet-marker>`;
const POLYGON = `<leaflet-polygon latlngs="[[0, 0], [1, 1], [0, 1]]"></leaflet-polygon>`;

const markerIn = (html = MARKER) => {
  const { root, map } = inPane(html);
  return { map, element: query(root, "leaflet-marker", MarkerElement) };
};
const polygonIn = (html = POLYGON) => {
  const { root, map } = inPane(html);
  return { map, element: query(root, "leaflet-polygon", PolygonElement) };
};

/** What the user points at: the marker's icon or the shape's path. */
const drawn = (element: MarkerElement | PolygonElement): Element => {
  const node = element.leaflet?.getElement();
  if (!node) {
    throw new Error("The layer is not drawn");
  }
  return node;
};
const point = (target: Element, type = "click", init: PointerEventInit = {}): PointerEvent => {
  const event = new PointerEvent(type, { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
};

describe("pointer events of layer elements", () => {
  it.each([
    "click",
    "dblclick",
    "contextmenu",
    "pointerdown",
    "pointerup",
    "pointermove",
    "pointerover",
    "pointerout",
  ])("dispatches %s on the element, once", (type) => {
    for (const { element } of [markerIn(), polygonIn()]) {
      const listener = vi.fn<(event: Event) => void>();
      element.addEventListener(type, listener);
      point(drawn(element), type);
      expect(listener).toHaveBeenCalledOnce();
      expect(listener.mock.calls[0]?.[0]).toMatchObject({ type, target: element });
    }
  });

  it.each(["keydown", "keyup"])("dispatches %s on a marker", (type) => {
    const { element } = markerIn();
    const keys: string[] = [];
    element.addEventListener(type, (event) => {
      if (event instanceof KeyboardEvent) {
        keys.push(event.key);
      }
    });
    drawn(element).dispatchEvent(new KeyboardEvent(type, { key: "Enter", bubbles: true }));
    expect(keys).toEqual(["Enter"]);
  });

  it("runs the onclick attribute and property", () => {
    const { element } = markerIn(
      `<leaflet-marker latlng="0, 0" onclick="this.dataset.at = event.latlng.lat"></leaflet-marker>`,
    );
    point(drawn(element));
    expect(element.dataset["at"]).toBe("0");

    const listener = vi.fn<() => void>();
    Object.assign(element, { onclick: listener });
    point(drawn(element));
    expect(listener).toHaveBeenCalledOnce();
  });

  it("has the position, the original event and its fields", () => {
    const { element } = markerIn();
    const events: LayerPointerEvent[] = [];
    element.addEventListener("click", (event) => events.push(event));
    const originalEvent = point(drawn(element), "click", { clientX: 12, shiftKey: true });

    expect(events[0]).toBeInstanceOf(PointerEvent);
    expect(events[0]).toMatchObject({ clientX: 12, shiftKey: true, latlng: { lat: 0, lng: 0 } });
    expect(events[0]?.originalEvent).toBe(originalEvent);
    expect(events[0]?.containerPoint).toBeDefined();
    expect(events[0]?.layerPoint).toBeDefined();
    expectTypeOf<LayerPointerEvent["latlng"]>().toEqualTypeOf<LatLng>();
    expectTypeOf<LayerPointerEvent>().toExtend<PointerEvent>();
  });

  it("keeps listeners when the Leaflet object is replaced", async () => {
    const { element } = markerIn();
    const listener = vi.fn<() => void>();
    element.addEventListener("click", listener);
    const before = leafletOf(element);
    element.alt = "Pin";
    await settle();
    expect(leafletOf(element)).not.toBe(before);

    point(drawn(element));
    expect(listener).toHaveBeenCalledOnce();
  });

  it("does nothing when the layer is not interactive", () => {
    const { element } = markerIn(
      `<leaflet-marker latlng="0, 0" interactive="false"></leaflet-marker>`,
    );
    const listener = vi.fn<() => void>();
    element.addEventListener("click", listener);
    point(drawn(element));
    expect(listener).not.toHaveBeenCalled();
  });

  it("prevents the default action of the original event", () => {
    const { element } = polygonIn();
    element.addEventListener("click", (event) => event.preventDefault());
    expect(point(drawn(element)).defaultPrevented).toBe(true);
  });
});

/** Counts the clicks that reach the map, as an element and in Leaflet. */
const mapClicks = (map: ReturnType<typeof inPane>["map"]) => {
  const onElement = vi.fn<() => void>();
  const inLeaflet = vi.fn<() => void>();
  map.addEventListener("click", onElement);
  leafletOf(map).on("click", inLeaflet);
  return () => [onElement.mock.calls.length, inLeaflet.mock.calls.length];
};
const nothing = (): void => {};
const listen = (element: Element) => element.addEventListener("click", nothing);

describe("bubbling to the map", () => {
  it("keeps a marker's click from the map, as Leaflet does", () => {
    const { map, element } = markerIn();
    const clicks = mapClicks(map);
    listen(element);
    point(drawn(element));
    expect(clicks()).toEqual([0, 0]);
  });

  it("passes a shape's click to the map once, as Leaflet does", () => {
    const { map, element } = polygonIn();
    const clicks = mapClicks(map);
    listen(element);
    point(drawn(element));
    expect(clicks()).toEqual([1, 1]);
  });

  it("follows bubbling-pointer-events", async () => {
    const marker = markerIn();
    const markerClicks = mapClicks(marker.map);
    listen(marker.element);
    marker.element.setAttribute("bubbling-pointer-events", "");
    await settle();
    point(drawn(marker.element));
    expect(markerClicks()).toEqual([1, 1]);

    const polygon = polygonIn();
    const polygonClicks = mapClicks(polygon.map);
    listen(polygon.element);
    polygon.element.bubblingPointerEvents = false;
    await settle();
    point(drawn(polygon.element));
    expect(polygonClicks()).toEqual([0, 0]);
  });

  it("stops at the element on stopPropagation", () => {
    for (const stop of ["stopPropagation", "stopImmediatePropagation"] as const) {
      const { map, element } = polygonIn();
      const clicks = mapClicks(map);
      element.addEventListener("click", (event) => event[stop]());
      point(drawn(element));
      expect(clicks()).toEqual([0, 0]);
    }
  });

  it("passes a marker's click to the map while the marker has no nothing", () => {
    const { map, element } = markerIn();
    const clicks = mapClicks(map);
    const click = () => point(drawn(element));
    click();
    expect(clicks()).toEqual([1, 1]);

    element.addEventListener("click", nothing);
    element.addEventListener("click", nothing);
    click();
    expect(clicks()).toEqual([1, 1]);
    element.removeEventListener("click", nothing);
    click();
    expect(clicks()).toEqual([2, 2]);

    element.addEventListener("click", nothing, { once: true });
    click();
    expect(clicks()).toEqual([2, 2]);
    click();
    expect(clicks()).toEqual([3, 3]);

    const controller = new AbortController();
    element.addEventListener("click", nothing, { signal: controller.signal });
    click();
    expect(clicks()).toEqual([3, 3]);
    controller.abort();
    click();
    expect(clicks()).toEqual([4, 4]);

    Object.assign(element, { onclick: nothing });
    click();
    expect(clicks()).toEqual([4, 4]);
    Object.assign(element, { onclick: null });
    click();
    expect(clicks()).toEqual([5, 5]);
  });
});
