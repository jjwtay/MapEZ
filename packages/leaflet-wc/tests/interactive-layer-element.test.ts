// @vitest-environment jsdom
import { type LeafletMap, Point } from "leaflet";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  CanvasLayerElement,
  GridLayerElement,
  InteractiveLayerElement,
  type LayerHitEvent,
  type LayerHitEventMap,
  PopupElement,
  TileLayerElement,
  TooltipElement,
  WMSTileLayerElement,
  WMSWorkerLayerElement,
} from "../src/index.js";
import { interactionsOf } from "../src/interactions.js";
import { leafletOf, mount, query } from "./helpers.js";

interface Town {
  readonly name: string;
}

class TownLayer extends TileLayerElement<Town> {
  override hitTest(point: Point): Town | undefined {
    return point.x < 100 ? { name: "here" } : undefined;
  }
}
customElements.define("town-layer", TownLayer);

let log: string[] = [];

beforeEach(() => {
  log = [];
  // jsdom gives a map no size.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
  vi.useFakeTimers();
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const URL = `url="https://tiles.example/{z}/{x}/{y}.png"`;
const AT = { bubbles: true, cancelable: true, composed: true, clientX: 50, clientY: 40 };
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

function click(on: Element, init: MouseEventInit = {}): void {
  on.dispatchEvent(new MouseEvent("click", { ...AT, detail: 1, ...init }));
}

function pointer(on: Element, type: string, init: PointerEventInit = {}): void {
  on.dispatchEvent(new PointerEvent(type, { ...AT, pointerId: 1, pointerType: "mouse", ...init }));
}

/** A map with a low and a high tile layer. */
function setup(inHigh = "", tag = "leaflet-tile-layer") {
  const root = mount(
    `<leaflet-map center="0, 0" zoom="3">
      <leaflet-pane name="low"><leaflet-tile-layer id="low" ${URL}></leaflet-tile-layer></leaflet-pane>
      <leaflet-pane name="high"><${tag} id="high" ${URL}>${inHigh}</${tag}></leaflet-pane>
    </leaflet-map>`,
  );
  const element = root.querySelector("leaflet-map");
  if (!element || !("leaflet" in element)) throw new Error("Expected a map");
  const map = element.leaflet as LeafletMap;
  const ground = map.getContainer();
  // Leaflet remembers taps of earlier tests, until there is a mouse.
  pointer(ground, "pointerdown");
  pointer(ground, "pointerup");
  map.on("click", () => log.push("map"));
  return {
    map,
    ground,
    low: query(root, "#low", TileLayerElement),
    high: query(root, "#high", TileLayerElement),
  };
}

/** Listens to clicks, and logs them with their hit. */
const listen = (layer: TileLayerElement): void =>
  layer.addEventListener("click", ({ hit }) => log.push(`${layer.id} ${String(hit)}`));

describe("a tile layer with a hitTest", () => {
  it("gets clicks with the hit, which the map does not get", () => {
    const { map, ground, high } = setup();
    const events: LayerHitEvent[] = [];
    const points: Point[] = [];
    high.addEventListener("click", (event) => events.push(event));
    high.hitTest = (point, { type, latlng }) => {
      points.push(point);
      return { type, latlng };
    };
    click(ground);
    expect(points).toEqual([new Point(50, 40)]);
    expect(log).toEqual([]);
    expect(events[0]?.target).toBe(high);
    expect(events[0]?.hit).toEqual({ type: "click", latlng: events[0]?.latlng });
    const at = events[0] && map.latLngToContainerPoint(events[0].latlng);
    expect(at?.distanceTo([50, 40])).toBeCloseTo(0);
  });

  it("leaves clicks to the map without a hitTest, a hit or a listener", () => {
    const { map, ground, high } = setup();
    const added = vi.spyOn(interactionsOf(map), "add");
    listen(high);
    click(ground);
    expect(log).toEqual(["map"]);
    expect(added).not.toHaveBeenCalled();
    high.hitTest = () => undefined;
    click(ground);
    expect(log).toEqual(["map", "map"]);
  });

  it("can get and lose its hitTest without new tiles", async () => {
    const { ground, high } = setup();
    const { leaflet } = high;
    listen(high);
    high.hitTest = () => 1;
    high.hitTest = () => 2;
    high.giveUpAfter = 5;
    high.yieldAfter = 1;
    await wait(0);
    expect(high.leaflet).toBe(leaflet);
    click(ground);
    Object.assign(high, { hitTest: undefined });
    await wait(0);
    click(ground);
    expect(log).toEqual(["high 2", "map"]);
  });

  it("is a class to extend", () => {
    const { ground, high } = setup("", "town-layer");
    if (!(high instanceof TownLayer)) throw new Error("Expected a TownLayer");
    high.addEventListener("click", ({ hit }) => log.push(hit.name));
    click(ground);
    click(ground, { clientX: 150 });
    expect(log).toEqual(["here", "map"]);
  });

  it("is asked in the order of the panes, and of the z-index in them", () => {
    const { ground, low, high } = setup();
    for (const layer of [low, high]) {
      layer.hitTest = () => layer.id;
      listen(layer);
    }
    click(ground);
    expect(log).toEqual(["high high"]);
    high.parentElement?.append(low);
    low.zIndex = 2;
    high.zIndex = 1;
    click(ground);
    expect(log.slice(1)).toEqual(["low low"]);
  });

  it("can ask a server, for as long as it says", async () => {
    const { ground, low, high } = setup();
    for (const layer of [low, high]) listen(layer);
    low.hitTest = () => 1;
    high.hitTest = () =>
      new Promise((resolve) => {
        setTimeout(() => resolve(2), 100);
      });
    click(ground);
    await wait(200);
    expect(log).toEqual(["high 2"]);
    high.setAttribute("yield-after", "50");
    click(ground);
    await wait(200);
    expect(log.slice(1)).toEqual(["low 1"]);
  });

  it("lets each layer with a hit know with bubbling-pointer-events, without a wait", async () => {
    const { ground, low, high } = setup();
    for (const layer of [low, high]) {
      listen(layer);
      layer.setAttribute("bubbling-pointer-events", "");
    }
    low.hitTest = () => 1;
    high.hitTest = () =>
      new Promise((resolve) => {
        setTimeout(() => resolve(2), 100);
      });
    await wait(0);
    click(ground);
    expect(log).toEqual(["low 1", "map"]);
    await wait(200);
    expect(log.slice(2)).toEqual(["high 2"]);
  });

  it("is not asked after it is removed, and is asked when it is back", () => {
    const { ground, high } = setup();
    const pane = high.parentElement;
    high.hitTest = () => 1;
    listen(high);
    high.remove();
    click(ground);
    pane?.append(high);
    click(ground);
    expect(log).toEqual(["map", "high 1"]);
  });

  it("opens its popup where it is clicked, each time", async () => {
    const { map, ground, high } = setup("<leaflet-popup>Hi</leaflet-popup>");
    high.hitTest = () => 1;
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
    const { map, ground, high } = setup("<leaflet-tooltip>Hi</leaflet-tooltip>");
    high.hitTest = ({ x }) => x < 100;
    const tooltip = query(document, "leaflet-tooltip", TooltipElement);
    pointer(ground, "pointermove");
    await wait(0);
    expect(tooltip.open).toBe(true);
    const at = leafletOf(tooltip).getLatLng();
    expect(at && map.latLngToContainerPoint(at).x).toBeCloseTo(50, 0);
  });
});

describe("the types of InteractiveLayerElement", () => {
  it("is the base of the layers that say what is where", () => {
    expect(Object.getPrototypeOf(GridLayerElement)).toBe(InteractiveLayerElement);
    expect(Object.getPrototypeOf(CanvasLayerElement)).toBe(InteractiveLayerElement);
  });

  it("types the hit by the class", () => {
    expectTypeOf<LayerHitEventMap<Town>["click"]>().toEqualTypeOf<LayerHitEvent<Town>>();
    expectTypeOf<LayerHitEvent["hit"]>().toEqualTypeOf<unknown>();
    new TownLayer().addEventListener("click", ({ hit }) => {
      expectTypeOf(hit).toEqualTypeOf<Town>();
    });
    new WMSTileLayerElement<Town>().addEventListener("click", ({ hit }) => {
      expectTypeOf(hit).toEqualTypeOf<Town>();
    });
    new WMSWorkerLayerElement<Town>().addEventListener("click", ({ hit }) => {
      expectTypeOf(hit).toEqualTypeOf<Town>();
    });
    new TileLayerElement().addEventListener("click", ({ hit }) => {
      expectTypeOf(hit).toEqualTypeOf<unknown>();
    });
  });
});
