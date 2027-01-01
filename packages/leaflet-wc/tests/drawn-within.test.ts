// @vitest-environment jsdom
import { type Coords, GridLayer, type LeafletMap } from "leaflet";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  ArcGISMapLayerElement,
  CanvasLayerElement,
  GridLayerElement,
  TileLayerElement,
  type WMSTileLayerElement,
  type WMSWorkerLayerClient,
  WMSWorkerLayerElement,
} from "../src/index.js";
import { interactionsOf } from "../src/interactions.js";
import { leafletOf, mount, query, settle } from "./helpers.js";
import { finish, screen, useScreen } from "./screen.js";

useScreen();

/** Draws its tiles in elements that have no pixels to read. */
class TextTilesElement extends GridLayerElement<GridLayer, string> {
  protected override createLayer(): GridLayer {
    const layer = new GridLayer();
    layer.createTile = ({ x, y }: Coords) => {
      const tile = document.createElement("div");
      tile.textContent = `${x}, ${y}`;
      return tile;
    };
    return layer;
  }
}
customElements.define("text-tiles", TextTilesElement);

let log: string[] = [];

beforeEach(() => {
  log = [];
  // jsdom gives a map no size.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

const URL_OF_TILES = `url="https://tiles.example/{z}/{x}/{y}.png"`;

/**
 * A map with a layer that takes clicks. The middle of the map, where four tiles meet, is at 100, 50.
 * What is at 50, 40 is in the tile 3, 3, at its pixel 206, 246.
 */
function setup(
  attributes = `drawn-within="4"`,
  { tag = "leaflet-tile-layer", inside = URL_OF_TILES } = {},
) {
  const root = mount(
    `<leaflet-map center="0, 0" zoom="3" fade-animation="false"><leaflet-pane name="p">
      <${tag} id="layer" ${inside} ${attributes}></${tag}>
    </leaflet-pane></leaflet-map>`,
  );
  const element = root.querySelector("leaflet-map");
  if (!element || !("leaflet" in element)) throw new Error("Expected a map");
  const map = element.leaflet as LeafletMap;
  const ground = map.getContainer();
  const layer = query(root, "#layer", GridLayerElement<GridLayer, unknown>);
  layer.hitTest = () => {
    log.push("asked");
    return "hit";
  };
  layer.addEventListener("click", () => log.push("layer"));
  map.on("click", () => log.push("map"));
  const images = () => [...ground.querySelectorAll("img")];
  return {
    map,
    ground,
    layer,
    images,
    image: (path: string) => {
      const found = images().find(({ src }) => src.includes(path));
      if (!found) throw new Error(`Expected the tile ${path}`);
      return found;
    },
    load: () => {
      for (const image of images()) finish(image);
    },
    /** Does something at a place, and says what came of it. */
    at(clientX: number, clientY: number, type = "click") {
      log = [];
      const init = { bubbles: true, cancelable: true, composed: true, clientX, clientY };
      ground.dispatchEvent(
        type.startsWith("pointer")
          ? new PointerEvent(type, { ...init, pointerId: 1, pointerType: "mouse" })
          : new MouseEvent(type, { ...init, detail: 1 }),
      );
      return log;
    },
  };
}

/** Draws one pixel of a tile. */
const dot = (path: string, x: number, y: number): void => {
  screen.ink = (picture, u, v) =>
    picture instanceof HTMLImageElement && picture.src.includes(path) && u === x && v === y;
};

const ASKED = ["asked", "layer"];

describe("drawn-within", () => {
  it("asks only where something is drawn around the event", () => {
    const { at, load } = setup();
    dot("/3/3/3", 206, 246);
    load();
    expect(at(50, 40)).toEqual(ASKED);
    expect(at(54, 40)).toEqual(ASKED);
    expect(at(50, 36)).toEqual(ASKED);
    expect(at(55, 40)).toEqual(["map"]);
    expect(at(50, 45)).toEqual(["map"]);
    // The distance is that of a circle.
    expect(at(52, 43)).toEqual(ASKED);
    expect(at(53, 43)).toEqual(["map"]);
  });

  it("can be only the pixel of the event", () => {
    const { at, load } = setup(`drawn-within="0"`);
    dot("/3/3/3", 206, 246);
    load();
    expect(at(50, 40)).toEqual(ASKED);
    expect(at(50.7, 40.7)).toEqual(ASKED);
    expect(at(51, 40)).toEqual(["map"]);
  });

  it("sees what is drawn on the next tile", () => {
    const { at, load } = setup();
    dot("/3/4/4", 1, 1);
    load();
    expect(at(99, 50)).toEqual(ASKED);
    expect(at(97, 51)).toEqual(ASKED);
    expect(at(96, 51)).toEqual(["map"]);
  });

  it("reads only the tiles that are there", () => {
    const { at, load, image } = setup();
    load();
    at(50, 40);
    expect(screen.copied).toEqual([image("/3/3/3")]);
    screen.copied.length = 0;
    at(97, 47);
    expect(new Set(screen.copied).size).toBe(4);
    screen.copied.length = 0;
    at(103, 53);
    expect(new Set(screen.copied).size).toBe(4);
    for (const [x, y] of [
      [95, 45],
      [95, 55],
      [105, 45],
      [105, 55],
    ] as const) {
      screen.copied.length = 0;
      at(x, y);
      expect(screen.copied).toHaveLength(1);
    }
  });

  it("sees a tile at the size that it is shown at", () => {
    const { at, load } = setup(`drawn-within="0" tile-size="128" zoom-offset="1"`);
    // The middle of the map is the corner of four tiles again, now of 128 pixels.
    dot("/4/8/8", 20, 40);
    load();
    screen.ink = (picture, x, y) =>
      picture instanceof HTMLImageElement &&
      picture.src.includes("/4/8/8") &&
      Math.abs(x - 20) < 2 &&
      Math.abs(y - 40) < 2;
    expect(at(110, 70)).toEqual(ASKED);
    expect(at(120, 90)).toEqual(["map"]);
  });

  it("is not needed: without it, the layer is asked everywhere", () => {
    const { at, load } = setup("");
    load();
    expect(at(50, 40)).toEqual(ASKED);
  });

  it("takes a tile that is not loaded for empty", () => {
    const { at, load } = setup();
    screen.ink = () => true;
    expect(at(50, 40)).toEqual(["map"]);
    load();
    expect(at(50, 40)).toEqual(ASKED);
  });

  it("is for all events", () => {
    const { at, load, layer } = setup();
    for (const type of ["pointermove", "contextmenu", "pointerdown"] as const) {
      layer.addEventListener(type, () => log.push(type));
    }
    dot("/3/3/3", 206, 246);
    load();
    expect(at(20, 20, "contextmenu")).toEqual([]);
    expect(at(20, 20, "pointermove")).toEqual([]);
    expect(at(20, 20, "pointerdown")).toEqual([]);
    expect(at(50, 40, "contextmenu")).toEqual(["asked", "contextmenu"]);
    expect(at(50, 40, "pointermove")).toEqual(["asked", "pointermove"]);
    expect(at(50, 40, "pointerdown")).toEqual(["asked", "pointerdown"]);
  });

  it("can change, which loads the layer again", async () => {
    const { at, load, layer, images } = setup("");
    layer.drawnWithin = 4;
    await settle();
    expect(images().every(({ crossOrigin }) => crossOrigin === "")).toBe(true);
    load();
    expect(at(50, 40)).toEqual(["map"]);
    layer.removeAttribute("drawn-within");
    layer.drawnWithin = undefined;
    await settle();
    expect(at(50, 40)).toEqual(ASKED);
  });

  it("sends a WMS no request for what is empty", async () => {
    const ask = vi.fn<() => Promise<Response>>(async () =>
      Response.json({ type: "FeatureCollection", features: [] }),
    );
    vi.stubGlobal("fetch", ask);
    const { at, load, layer } = setup(`drawn-within="4" layers="roads"`, {
      tag: "leaflet-wms-tile-layer",
      inside: `url="https://tiles.example/ows"`,
    });
    layer.hitTest = undefined as never;
    load();
    expect(at(50, 40)).toEqual(["map"]);
    expect(ask).not.toHaveBeenCalled();
    screen.ink = () => true;
    at(50, 40);
    expect(ask).toHaveBeenCalledOnce();
  });

  it("is for the tiles of a worker", async () => {
    const client = {
      getMap: async () => ({ image: {}, failed: [] }),
      on: () => () => {},
    } as unknown as WMSWorkerLayerClient;
    const { at, layer } = setup(`drawn-within="4" layers="a"`, {
      tag: "leaflet-wms-worker-layer",
      inside: "",
    });
    if (layer instanceof WMSWorkerLayerElement) layer.client = client;
    await settle();
    expect(at(50, 40)).toEqual(["map"]);
    screen.ink = (picture) => picture instanceof HTMLCanvasElement;
    expect(at(50, 40)).toEqual(ASKED);
  });

  it("asks where it cannot tell, such as for tiles of text", () => {
    const { at } = setup(`drawn-within="4"`, { tag: "text-tiles", inside: "" });
    expect(at(50, 40)).toEqual(ASKED);
    expect(at(50, 40, "pointermove")).toEqual([]);
  });

  it("cannot tell when the browser has no canvas", async () => {
    const { ground, load } = setup();
    load();
    vi.resetModules();
    const { isDrawnNear } = await import("../src/internal/drawn-pixels.js");
    const getContext = vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    const event = new MouseEvent("click", { clientX: 50, clientY: 40 });
    expect(isDrawnNear(ground, event, 4)).toBeUndefined();
    expect(getContext).toHaveBeenCalledWith("2d", { willReadFrequently: true });
  });
});

describe("the images of a layer with drawn-within", () => {
  it("are loaded so that they can be read", () => {
    expect(
      setup("")
        .images()
        .map(({ crossOrigin }) => crossOrigin),
    ).toEqual([null, null, null, null]);
    expect(
      setup()
        .images()
        .map(({ crossOrigin }) => crossOrigin),
    ).toEqual(["", "", "", ""]);
  });

  it("are loaded as the element says, if it does", () => {
    const withLogin = setup(`drawn-within="4" cross-origin="use-credentials"`);
    expect(withLogin.images()[0]?.crossOrigin).toBe("use-credentials");
    expect(setup(`drawn-within="4" cross-origin="false"`).images()[0]?.crossOrigin).toBeNull();
  });

  it("are loaded as before when the server does not let them be read, and the layer is asked", () => {
    const { at, images, layer, map } = setup();
    const errors = vi.fn<() => void>();
    leafletOf(layer).on("tileerror", errors);
    const first = images();
    const urls = first.map(({ src }) => src);
    const again = vi.spyOn(HTMLImageElement.prototype, "src", "set");
    for (const image of first) finish(image, "error");
    expect(again.mock.calls.flat()).toEqual(urls);
    expect(first.map(({ crossOrigin }) => crossOrigin)).toEqual([null, null, null, null]);
    expect(first.map(({ src }) => src)).toEqual(urls);
    for (const image of first) finish(image);
    expect(errors).not.toHaveBeenCalled();
    expect(first.every(({ classList }) => classList.contains("leaflet-tile-loaded"))).toBe(true);
    expect(at(50, 40)).toEqual(ASKED);
    expect(at(50, 40)).toEqual(ASKED);
    map.panBy([400, 0], { animate: false });
    const later = images().filter((image) => !first.includes(image));
    expect(later.length).toBeGreaterThan(0);
    expect(later.every(({ crossOrigin }) => crossOrigin === null)).toBe(true);
  });

  it("can be missing, which is an error as before", () => {
    const { images, layer } = setup();
    const errors = vi.fn<() => void>();
    leafletOf(layer).on("tileerror", errors);
    const [one, two, three, four] = images();
    if (!one || !two || !three || !four) throw new Error("Expected four tiles");
    // It is not known yet whether the server lets them be read.
    finish(one, "error");
    expect(errors).not.toHaveBeenCalled();
    finish(one, "error");
    expect(errors).toHaveBeenCalledOnce();
    finish(two);
    // Now it is.
    finish(three, "error");
    expect(errors).toHaveBeenCalledTimes(2);
    expect(three.crossOrigin).toBe("");
    finish(four, "error");
    expect(errors).toHaveBeenCalledTimes(3);
  });

  it("are not asked for again when the tile is gone", () => {
    const { images, map } = setup();
    const first = images();
    map.setZoom(5, { animate: false });
    const gone = first.filter((image) => image.getAttribute("src") === "");
    expect(gone.length).toBeGreaterThan(0);
    for (const image of gone) finish(image, "error");
    expect(gone.every((image) => image.getAttribute("src") === "")).toBe(true);
    for (const image of gone) finish(image);
    // That says nothing about the server.
    const next = images().find((image) => !first.includes(image));
    if (!next) throw new Error("Expected a tile");
    finish(next, "error");
    expect(next.crossOrigin).toBeNull();
  });

  it("do not keep those of other layers from being read", () => {
    const closed = setup(`drawn-within="4" cross-origin="false"`);
    closed.load();
    expect(closed.at(50, 40)).toEqual(ASKED);
    const open = setup();
    open.load();
    expect(open.at(50, 40)).toEqual(["map"]);
    // What cannot be read is not tried each time.
    const before = screen.contexts.length;
    closed.at(50, 40);
    closed.at(50, 40);
    expect(screen.contexts.length).toBe(before);
  });
});

const cursorOf = ({ ground }: { readonly ground: HTMLElement }) => ground.style.cursor;

describe("the pointer over a layer with drawn-within", () => {
  it("is a hand over what can be clicked, without asking", () => {
    const map = setup();
    dot("/3/3/3", 206, 246);
    map.load();
    map.at(20, 20, "pointermove");
    expect(cursorOf(map)).toBe("");
    expect(map.at(52, 40, "pointermove")).toEqual([]);
    expect(cursorOf(map)).toBe("pointer");
    map.at(20, 20, "pointermove");
    expect(cursorOf(map)).toBe("");
  });

  it("is as before when nobody listens to clicks, or the layer cannot tell", () => {
    const text = setup(`drawn-within="4"`, { tag: "text-tiles", inside: "" });
    text.at(50, 40, "pointermove");
    expect(cursorOf(text)).toBe("");
    const without = setup("");
    without.load();
    screen.ink = () => true;
    without.at(50, 40, "pointermove");
    expect(cursorOf(without)).toBe("");
    const root = mount(
      `<leaflet-map center="0, 0" zoom="3" fade-animation="false"><leaflet-tile-layer drawn-within="4" ${URL_OF_TILES}></leaflet-tile-layer></leaflet-map>`,
    );
    const quiet = query(root, "leaflet-tile-layer", TileLayerElement);
    quiet.hitTest = () => "hit";
    for (const image of root.querySelectorAll("img")) finish(image);
    const ground = root.querySelector<HTMLElement>(".leaflet-container");
    ground?.dispatchEvent(
      new PointerEvent("pointermove", { bubbles: true, clientX: 50, clientY: 40 }),
    );
    expect(ground?.style.cursor).toBe("");
  });
});

describe("drawn-within of ArcGIS layers and types", () => {
  it("is an option of the elements that have images", () => {
    expect(ArcGISMapLayerElement.observedAttributes).toContain("drawn-within");
    expect(TileLayerElement.observedAttributes).toContain("drawn-within");
    expect(CanvasLayerElement.observedAttributes).not.toContain("drawn-within");
    expectTypeOf<ArcGISMapLayerElement["drawnWithin"]>().toEqualTypeOf<number | undefined>();
    expectTypeOf<WMSTileLayerElement["drawnWithin"]>().toEqualTypeOf<number | undefined>();
    expectTypeOf<CanvasLayerElement>().not.toHaveProperty("drawnWithin");
  });

  it("does not need a registry of its own", () => {
    const { map } = setup();
    expect(interactionsOf(map).waiting).toBe(false);
  });
});
