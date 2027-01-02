// @vitest-environment jsdom
import type * as Cesium from "cesium";
import {
  Cartesian2,
  Cartographic,
  type Event as CesiumEvent,
  GeographicProjection,
  Math as CesiumMath,
  SceneMode,
  WebMercatorProjection,
} from "cesium";
import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  ArcGISFeatureLayerElement,
  type FeatureOverlay,
  type FeatureStyle,
  LayerElement,
  logIn,
  logOut,
  type ShapeFeature,
} from "../src/index.js";
import { answers, asked, asks, last, refusal, SERVER, useArcGIS } from "./arcgis-server.js";
import { painted, pass, scales, speed, symbols, useCanvas, wait } from "./canvas.js";
import { click, pointer } from "./events.js";
import { type FakeWidget, widgets } from "./fake-widget.js";
import { show } from "./helpers.js";

vi.mock("cesium", async (original) => {
  const { FakeWidget: CesiumWidget } = await import("./fake-widget.js");
  return { ...(await original<typeof Cesium>()), CesiumWidget };
});

type Corner = readonly [lng: number, lat: number];

const SERVICE = `${SERVER}/rest/services/Roads/FeatureServer/0`;
const RED = "rgba(1, 0, 0, 1)";

const DESCRIPTION = {
  name: "Signs",
  geometryType: "esriGeometryPoint",
  objectIdField: "id",
  copyrightText: "X & <b>Co</b>",
  advancedQueryCapabilities: { supportsPagination: true },
  drawingInfo: {
    renderer: {
      type: "simple",
      symbol: { type: "esriSMS", style: "esriSMSCircle", color: [1, 0, 0, 255], size: 7.5 },
    },
  },
};
/** Areas that are red, with a blue edge. */
const AREAS = {
  ...DESCRIPTION,
  name: "Areas",
  geometryType: "esriGeometryPolygon",
  drawingInfo: {
    renderer: {
      type: "simple",
      symbol: {
        type: "esriSFS",
        style: "esriSFSSolid",
        color: [1, 0, 0, 255],
        outline: { type: "esriSLS", style: "esriSLSSolid", color: [0, 0, 2, 255], width: 0.75 },
      },
    },
  },
};
const LINES = { ...DESCRIPTION, geometryType: "esriGeometryPolyline", drawingInfo: {} };

const sign = (id: number, lng: number, lat: number, kind = "a"): object => ({
  attributes: { id, kind },
  geometry: { x: lng, y: lat },
});
const area = (id: number, ...rings: readonly (readonly Corner[])[]): object => ({
  attributes: { id },
  geometry: { rings },
});
/** A box as a ring, to the right as ArcGIS has them. With the west in the east, it is a hole. */
const box = (west: number, south: number, east: number, north: number): readonly Corner[] => [
  [west, south],
  [west, north],
  [east, north],
  [east, south],
  [west, south],
];

useArcGIS({
  0: () => DESCRIPTION,
  query: () => ({ features: [sign(1, 0, 0), sign(2, 0.2, 0.1, "b")] }),
});
useCanvas();

const error = vi.fn<typeof console.error>();

beforeEach(() => {
  widgets.length = 0;
  error.mockReset();
  vi.spyOn(console, "error").mockImplementation(error);
});

interface Look {
  readonly lat?: number;
  readonly lng?: number;
  readonly height?: number;
  readonly pitch?: number;
  readonly heading?: number;
}

function look(widget: FakeWidget, { lat = 0, lng = 0, height, pitch, heading }: Look): void {
  widget.lookAt(lat, lng, height, pitch, heading);
  widget.render();
}

/** A globe that looks at a place, with a layer. */
async function setup(attributes = "", at: Look = {}, before = "") {
  const tag = ArcGISFeatureLayerElement.elementName;
  const shown = show(
    `<cesium-map>${before}<${tag} id="layer" url="${SERVICE}" ${attributes}></${tag}></cesium-map>`,
  );
  const layer = document.querySelector("#layer");
  if (!(layer instanceof ArcGISFeatureLayerElement)) throw new Error("Expected a layer");
  look(shown.widget, at);
  await wait();
  return { ...shown, layer, canvas: shown.widget.canvas };
}

const overlayOf = ({ cesium }: ArcGISFeatureLayerElement): FeatureOverlay => {
  if (!cesium) throw new Error("Expected an overlay");
  return cesium;
};
const isSeen = (layer: ArcGISFeatureLayerElement): boolean =>
  overlayOf(layer).canvas.style.visibility !== "hidden";

/** The place at a pixel, as CesiumJS has it. */
function placeAt(widget: FakeWidget, x: number, y: number): Corner | undefined {
  const at = widget.camera.pickEllipsoid(new Cartesian2(x, y));
  const place = at && Cartographic.fromCartesian(at);
  return place && [CesiumMath.toDegrees(place.longitude), CesiumMath.toDegrees(place.latitude)];
}

/** The boxes of all requests for features. */
const boxes = (): readonly (readonly number[])[] =>
  asked("query").map(({ parameters }) => (parameters["geometry"] ?? "").split(",").map(Number));
const sizes = (): readonly number[] => boxes().map(([west = 0, , east = 0]) => east - west);

const idsOf = (features: readonly ShapeFeature[]): readonly unknown[] =>
  features.map(({ id }) => id);
/** What a click on a pixel has. */
function hitsAt(
  { canvas, layer }: { canvas: HTMLElement; layer: ArcGISFeatureLayerElement },
  x: number,
  y: number,
): readonly unknown[] {
  const hits: unknown[] = [];
  const onClick = ({ hit }: { readonly hit: readonly ShapeFeature[] }): void => {
    hits.push(...idsOf(hit));
  };
  layer.addEventListener("click", onClick);
  click(canvas, { clientX: x, clientY: y });
  layer.removeEventListener("click", onClick);
  return hits;
}

/** Ground that is not flat, and how high it is. */
const raise = (widget: FakeWidget, height: number | undefined): void => {
  const { globe } = widget.scene;
  if (!globe) throw new Error("Expected a globe");
  // Any other than that of a globe without heights.
  globe.terrainProvider = Object.create(null) as Cesium.TerrainProvider;
  globe.getHeight.mockReturnValue(height);
};

/** How far down the first of some symbols is. */
const downOf = ([text = ""]: readonly string[]): number => Number(text.split(",").at(-1));

/** All corners of what was painted in a way. */
const cornersOf = (kind: "fill" | "stroke"): readonly (readonly [number, number])[] =>
  painted.filter((one) => one.kind === kind).flatMap(({ parts }) => parts.flat());

describe("<cesium-arcgis-feature-layer>", () => {
  it("is a layer that needs a url", async () => {
    const { layer, widget } = await setup();
    expect(customElements.get("cesium-arcgis-feature-layer")).toBe(ArcGISFeatureLayerElement);
    expect(layer).toBeInstanceOf(LayerElement);
    expect(widget.canvas.nextElementSibling).toBe(overlayOf(layer).canvas);
    layer.url = undefined;
    await wait();
    expect(layer.cesium).toBeUndefined();
    expect(widget.canvas.nextElementSibling).toBeNull();
  });

  it("loads what the camera sees, and draws it as the service does", async () => {
    const { layer } = await setup();
    expect(asks.map(({ path }) => path).slice(0, 2)).toEqual(["0", "query"]);
    // Parts of at least 256 pixels, of a bit more than the canvas.
    expect(asked("query").length).toBeLessThanOrEqual(20);
    expect(boxes().every(([west = 0, south = 0]) => Math.hypot(west, south) < 3)).toBe(true);
    expect(symbols()[0]).toBe(`${RED} 400,300`);
    expect(isSeen(layer)).toBe(true);
    expect(overlayOf(layer).canvas).toMatchObject({ width: 800, height: 600 });
    expect(overlayOf(layer).canvas.style.pointerEvents).toBe("none");
    expect(error).not.toHaveBeenCalled();
  });

  it.each([
    { lat: 46.8, lng: 8.2 },
    { lat: -33, lng: 151, height: 9_000_000 },
    { lat: 89, lng: 20, height: 400_000, heading: 50 },
    { lat: 46.8, lng: 179.99, height: 30_000, pitch: -35, heading: 200 },
  ])("draws places where the globe has them, from $lat, $lng", async (at) => {
    const pixels = [
      [400, 300],
      [150, 220],
      [560, 450],
    ] as const;
    const places: Corner[] = [];
    answers["query"] = () => ({
      features: places.map(([lng, lat], index) => sign(index, lng, lat)),
    });
    const { widget, layer } = await setup();
    look(widget, at);
    places.push(...pixels.flatMap(([x, y]) => [placeAt(widget, x, y) ?? []] as Corner[]));
    await wait();
    layer.refresh();
    await wait();
    expect(symbols()).toEqual(pixels.map(([x, y]) => `${RED} ${x},${y}`));
  });

  it("is as sharp as the screen", async () => {
    vi.stubGlobal("devicePixelRatio", 2);
    const { layer } = await setup();
    expect(overlayOf(layer).canvas).toMatchObject({ width: 1600, height: 1200 });
    expect(scales.at(-1)).toBe(2);
    expect(symbols()[0]).toBe(`${RED} 400,300`);
  });

  describe("when the camera moves", () => {
    it("draws in each frame, and loads once it is still", async () => {
      const { widget, layer } = await setup();
      const before = asks.length;
      look(widget, { lng: 0.1 });
      expect(isSeen(layer)).toBe(true);
      const [moved] = symbols();
      expect(moved).not.toBe(`${RED} 400,300`);
      look(widget, { lng: 9 });
      await wait(100);
      look(widget, { lng: 9.1 });
      await wait(100);
      expect(asks).toHaveLength(before);
      await wait(200);
      expect(asks.length).toBeGreaterThan(before);
      expect(boxes().at(-1)?.[0]).toBeGreaterThan(5);
    });

    it("hides what takes too long to draw, until the camera is still", async () => {
      speed.fill = 20;
      const { widget, layer, canvas } = await setup();
      expect(isSeen(layer)).toBe(true);
      const places = symbols();
      look(widget, { lng: 0.01 });
      expect(isSeen(layer)).toBe(false);
      expect(symbols()).toEqual(places);
      expect(hitsAt({ canvas, layer }, 400, 300)).toEqual([]);
      // What comes meanwhile does not show it either.
      layer.opacity = 0.5;
      await wait(100);
      expect(isSeen(layer)).toBe(false);
      await wait();
      expect(isSeen(layer)).toBe(true);
      expect(symbols()).not.toEqual(places);
    });

    it("always or never draws in each frame if the app says so", async () => {
      speed.fill = 20;
      const { widget, layer } = await setup("continuous");
      look(widget, { lng: 0.01 });
      expect(isSeen(layer)).toBe(true);
      layer.continuous = false;
      speed.fill = 0;
      await wait();
      look(widget, { lng: 0.02 });
      expect(isSeen(layer)).toBe(false);
      await wait();
      expect(isSeen(layer)).toBe(true);
    });

    it("does nothing in a frame that looks the same", async () => {
      const { widget } = await setup();
      const before = asks.length;
      painted.length = 0;
      widget.render();
      await wait();
      expect(painted).toEqual([]);
      expect(asks).toHaveLength(before);
    });
  });

  describe("on the far side of the globe", () => {
    it("draws no points, and has no hit there", async () => {
      answers["query"] = () => ({
        features: [sign(1, 0, 0), sign(2, 180, 0), sign(3, 100, 0), sign(4, 60, 0)],
      });
      const { layer } = await setup("", { height: 20_000_000 });
      expect(symbols()).toHaveLength(2);
      const idsAt = (lng: number): readonly unknown[] => idsOf(layer.featuresAt({ lat: 0, lng }));
      expect([0, 180, 100, 60].map(idsAt)).toEqual([[1], [], [], [4]]);
    });

    it("ends an area at the horizon, without an edge there", async () => {
      answers["0"] = () => AREAS;
      answers["query"] = () => ({ features: [area(1, box(20, -30, 150, 30))] });
      const { layer, widget, canvas } = await setup("", { height: 20_000_000 });
      const idsAt = (lng: number, lat = 0): readonly unknown[] =>
        idsOf(layer.featuresAt({ lat, lng }));
      expect([10, 30, 60, 70].map((lng) => idsAt(lng))).toEqual([[], [1], [1], [1]]);
      expect(idsAt(140)).toEqual([]);
      // The horizon is at about 76 degrees, and the area goes there.
      const right = Math.max(...cornersOf("fill").map(([x]) => x));
      const edge = Array.from({ length: 400 }, (_, index) => 800 - index).find((x) =>
        placeAt(widget, x, 300),
      );
      expect(right).toBeCloseTo(edge ?? 0, -0.5);
      const stroke = painted.find(({ kind }) => kind === "stroke");
      const onHorizon = stroke?.parts
        .flat()
        .filter(([x, y]) => x > right - 1 && Math.abs(y - 300) < 50);
      expect(onHorizon).toEqual([]);
      expect(hitsAt({ canvas, layer }, right - 3, 300)).toEqual([1]);
      expect(hitsAt({ canvas, layer }, right + 3, 300)).toEqual([]);
    });

    it.each<[string, readonly Corner[], boolean, (readonly Corner[])?]>([
      ["whose edges are all beyond the horizon", box(-20, -20, 20, 20), true],
      ["that is the whole world", box(-180, -90, 180, 90), true],
      ["that is somewhere else", box(40, 10, 60, 30), false],
      ["around the other end of the world", box(160, -20, 180, 20), false],
      [
        "with the other end of the world in its hole",
        box(-180, -90, 180, 90),
        true,
        box(180, -10, 170, 10),
      ],
      ["with the camera in its hole", box(-90, -60, 90, 60), false, box(20, -20, -20, 20)],
    ])("knows whether the camera is in an area %s", async (_, ring, isIn, hole) => {
      answers["0"] = () => AREAS;
      answers["query"] = () => ({
        features: [area(1, ring, ...(hole ? [hole] : []))],
      });
      const { layer, canvas } = await setup("", { lat: 1, lng: 2, height: 10_000 });
      const expected = isIn ? [1] : [];
      expect(idsOf(layer.featuresAt({ lat: 1, lng: 2 }))).toEqual(expected);
      expect(hitsAt({ canvas, layer }, 30, 570)).toEqual(expected);
      expect(cornersOf("stroke")).toEqual([]);
    });

    it("fills what is seen of an area that goes around the other end of the world", async () => {
      answers["0"] = () => AREAS;
      // All but a strip, which is in front of the camera.
      answers["query"] = () => ({
        features: [area(1, box(10, -90, 180, 90)), area(2, box(-180, -90, -10, 90))],
      });
      const { layer } = await setup("", { height: 20_000_000 });
      const idsAt = (lng: number): readonly unknown[] => idsOf(layer.featuresAt({ lat: 3, lng }));
      expect([-60, -20, 0, 20, 60].map(idsAt)).toEqual([[2], [2], [], [1], [1]]);
    });
  });

  describe("close to the ground", () => {
    it("has the area that the camera is in, up to the horizon", async () => {
      answers["0"] = () => AREAS;
      answers["query"] = () => ({ features: [area(1, box(-1, -1, 1, 1))] });
      const shown = await setup("", { height: 1000, pitch: -5 });
      // The sky is above, and half of the edges are behind the camera.
      const horizon = Array.from({ length: 600 }, (_, y) => y).find((y) =>
        placeAt(shown.widget, 400, y),
      );
      expect(horizon).toBeGreaterThan(100);
      expect(hitsAt(shown, 400, 590)).toEqual([1]);
      expect(hitsAt(shown, 10, 590)).toEqual([1]);
      expect(hitsAt(shown, 790, (horizon ?? 0) + 30)).toEqual([1]);
      expect(hitsAt(shown, 400, (horizon ?? 0) - 10)).toEqual([]);
    });

    it("has a line that comes from behind the camera", async () => {
      answers["0"] = () => LINES;
      answers["query"] = () => ({
        features: [
          {
            attributes: { id: 1 },
            geometry: {
              paths: [
                [
                  [0.001, -0.5],
                  [0.001, 0.5],
                ],
              ],
            },
          },
        ],
      });
      const shown = await setup("", { height: 1000, pitch: -30 });
      const found = Array.from({ length: 800 }, (_, x) => x).filter(
        (x) => hitsAt(shown, x, 590).length > 0,
      );
      expect(found.length).toBeGreaterThan(3);
      expect(found.length).toBeLessThan(12);
      const [lng] = placeAt(shown.widget, found[Math.floor(found.length / 2)] ?? 0, 590) ?? [];
      expect(lng).toBeCloseTo(0.001, 4);
    });
  });

  it("follows the ground with a long edge", async () => {
    answers["0"] = () => LINES;
    answers["query"] = () => ({
      features: [
        {
          attributes: { id: 1 },
          geometry: {
            paths: [
              [
                [-60, 49],
                [60, 49],
              ],
            ],
          },
        },
      ],
    });
    const { layer, widget } = await setup("", { lat: 49, height: 3_000_000 });
    const idsAt = (lng: number): readonly unknown[] => idsOf(layer.featuresAt({ lat: 49, lng }));
    expect([-15, -7, 0, 3, 12].map(idsAt)).toEqual([[1], [1], [1], [1], [1]]);
    for (const [x, y] of cornersOf("stroke")) {
      const [, lat = 49] = placeAt(widget, x, y) ?? [];
      expect(Math.abs(lat - 49)).toBeLessThan(0.05);
    }
    // Close by it needs more corners, but not everywhere.
    look(widget, { lat: 49, height: 200 });
    await wait();
    expect(idsAt(0.0003)).toEqual([1]);
    expect(cornersOf("stroke").length).toBeLessThan(300);
  });

  it("does not ask for a thousand small parts in a view to the horizon", async () => {
    await setup("", { height: 500, pitch: -3 });
    expect(asked("query").length).toBeLessThanOrEqual(64);
    expect(Math.max(...sizes()) / Math.min(...sizes())).toBeGreaterThan(8);
    expect(Math.min(...sizes())).toBeLessThan(0.02);
    // The camera looks to the north.
    expect(boxes().filter(([, , , north = 0]) => north < -0.02)).toEqual([]);
  });

  it("has the features for a click, the topmost first", async () => {
    answers["query"] = () => ({ features: [sign(1, 0, 0), sign(2, 0.001, 0), sign(3, 0.3, 0)] });
    const shown = await setup("", {}, `<cesium-tile-layer url="/{z}/{x}/{y}"></cesium-tile-layer>`);
    const onMap = vi.fn<() => void>();
    shown.map.addEventListener("click", onMap);
    const hits: (readonly ShapeFeature[])[] = [];
    shown.layer.addEventListener("click", ({ hit }) => hits.push(hit));
    click(shown.canvas, { clientX: 400, clientY: 300 });
    expect(hits.map(idsOf)).toEqual([[2, 1]]);
    expect(hits[0]?.[0]).toMatchObject({
      layer: "Signs",
      properties: { id: 2, kind: "a" },
      geometry: { type: "Point", coordinates: [0.001, 0] },
    });
    expect(onMap).not.toHaveBeenCalled();
    click(shown.canvas, { clientX: 200, clientY: 200 });
    expect(onMap).toHaveBeenCalledTimes(1);
  });

  it("knows what is under the pointer, and shows a hand when it takes clicks", async () => {
    const { layer, canvas, widget } = await setup();
    const moves: unknown[] = [];
    const onMove = ({ hit }: { readonly hit: readonly ShapeFeature[] }): void => {
      moves.push(idsOf(hit));
    };
    layer.addEventListener("pointermove", onMove);
    const move = async (clientX: number): Promise<string> => {
      pointer(canvas, "pointermove", { clientX });
      await wait(50);
      return widget.container.style.cursor + canvas.style.cursor;
    };
    expect(await move(400)).toBe("");
    await move(200);
    expect(moves).toEqual([[1]]);
    layer.addEventListener("click", () => {});
    expect(await move(401)).toBe("pointer");
    expect(await move(200)).toBe("");
    // Only the app knows what its own test finds.
    layer.hitTest = () => [];
    expect(await move(401)).toBe("");
  });

  it("is above all imagery, and in the order of the page", async () => {
    answers["1"] = () => ({ ...DESCRIPTION, name: "Others" });
    const { widget, layer, canvas, map } = await setup();
    const other = new ArcGISFeatureLayerElement();
    other.url = SERVICE.replace(/0$/, "1");
    const hits: string[] = [];
    layer.addEventListener("click", () => hits.push("first"));
    other.addEventListener("click", () => hits.push("other"));
    const canvasesIn = (): readonly Element[] => [...widget.element.children].slice(1);
    map.append(other);
    await wait();
    expect(canvasesIn()).toEqual([overlayOf(layer).canvas, overlayOf(other).canvas]);
    click(canvas);
    layer.before(other);
    await wait();
    expect(canvasesIn()).toEqual([overlayOf(other).canvas, overlayOf(layer).canvas]);
    click(canvas);
    expect(hits).toEqual(["other", "first"]);
  });

  it("says what is at a place, without the server", async () => {
    const { layer } = await setup(`tolerance="0"`);
    const idsAt = (lng: number, lat = 0): readonly unknown[] =>
      idsOf(layer.featuresAt({ lat, lng }));
    expect([idsAt(0), idsAt(0.2, 0.1), idsAt(0.01), idsAt(360)]).toEqual([[1], [2], [], [1]]);
    layer.tolerance = 20;
    expect(idsAt(0.01)).toEqual([1]);
    layer.remove();
    expect(idsAt(0)).toEqual([]);
    expect(asks.filter(({ path }) => path === "identify")).toEqual([]);
  });

  it("has a filter, and shows the old features until there are new ones", async () => {
    const { layer } = await setup(`where="kind = 'a'" fields="kind, name" params='{"time": 1}'`);
    expect(last("query")).toMatchObject({
      where: "kind = 'a'",
      outFields: "id,kind,name",
      time: "1",
    });
    answers["query"] = () =>
      new Promise((resolve) => setTimeout(() => resolve({ features: [sign(3, 0, 0)] }), 500));
    layer.where = "kind = 'b'";
    await wait(100);
    expect(last("query")["where"]).toBe("kind = 'b'");
    expect(symbols()).toHaveLength(2);
    await wait(600);
    expect(symbols()).toHaveLength(1);
    expect(asked("0")).toHaveLength(1);
    layer.fields = undefined;
    await wait(50);
    expect(last("query")["outFields"]).toBe("*");
    layer.params = { time: 2 };
    await wait(50);
    expect(last("query")["time"]).toBe("2");
  });

  it("loads again when it is told to", async () => {
    const { layer } = await setup();
    answers["query"] = () => ({ features: [sign(1, 0.1, 0)] });
    layer.refresh();
    await wait();
    expect(symbols()).toHaveLength(1);
    expect(idsOf(layer.featuresAt({ lat: 0, lng: 0.1 }))).toEqual([1]);
    expect(asked("0")).toHaveLength(1);
  });

  it("has a style of the app, which can start with that of the service", async () => {
    const { layer } = await setup();
    const before = asks.length;
    const styles: unknown[] = [];
    layer.styleOf = ({ properties }, style) => {
      styles.push(style);
      return properties["kind"] === "a" ? { ...style, fill: "green" } : undefined;
    };
    await wait();
    expect(symbols()).toEqual(["green 400,300"]);
    expect(styles[0]).toEqual({ shape: "circle", fill: RED, size: 10 });
    expect(idsOf(layer.featuresAt({ lat: 0.1, lng: 0.2 }))).toEqual([]);
    layer.styleOf = undefined;
    await wait();
    expect(symbols()).toHaveLength(2);
    expect(asks).toHaveLength(before);
  });

  it("is shown only at some zooms, as the service and the app say", async () => {
    // From 100 km, a pixel has 144 meters, which is zoom 10 and 1:545 000.
    answers["0"] = () => ({ ...DESCRIPTION, minScale: 300_000 });
    const { widget, layer } = await setup(`max-zoom="12"`);
    expect(asked("query")).toEqual([]);
    const at = async (height: number): Promise<number> => {
      look(widget, { height });
      await wait();
      return symbols().length;
    };
    expect(await at(40_000)).toBeGreaterThan(0);
    expect(await at(10_000)).toBe(0);
    expect(idsOf(layer.featuresAt({ lat: 0, lng: 0 }))).toEqual([]);
    layer.maxZoom = undefined;
    await wait();
    expect(symbols()).toHaveLength(1);
    layer.minZoom = 20;
    await wait();
    expect(symbols()).toEqual([]);
  });

  it("shows what is close enough in a view to the horizon", async () => {
    answers["0"] = () => ({ ...DESCRIPTION, minScale: 20_000 });
    await setup("", { height: 1000, pitch: -5 });
    expect(asked("query").length).toBeGreaterThan(0);
    // A pixel has 5 meters at this scale, which is some 4 km from the camera.
    expect(boxes().every(([, south = 0]) => south < 0.05)).toBe(true);
  });

  it("says where its data is from as long as it is there", async () => {
    const { widget, layer } = await setup();
    const credits = (): readonly string[] =>
      [...widget.creditDisplay.shown].map(({ html }) => html);
    expect(credits()).toEqual(["X &amp; Co"]);
    expect([...widget.creditDisplay.shown][0]?.showOnScreen).toBe(true);
    expect(widget.scene.requestRender).toHaveBeenCalled();
    layer.attribution = "<i>Mine</i>";
    await wait();
    expect(credits()).toEqual(["<i>Mine</i>"]);
    layer.remove();
    expect(credits()).toEqual([]);
  });

  it("has an opacity", async () => {
    const { layer } = await setup(`opacity="0.5"`);
    const { canvas } = overlayOf(layer);
    expect(canvas.style.opacity).toBe("0.5");
    layer.opacity = 0.7;
    expect(overlayOf(layer).canvas).toBe(canvas);
    expect(canvas.style.opacity).toBe("0.7");
    layer.opacity = undefined;
    expect(canvas.style.opacity).toBe("1");
  });

  it("tells its errors, and tries again when the camera moves", async () => {
    answers["query"] = () => refusal(400, "No such field");
    const { widget, layer } = await setup();
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0]?.[0])).toContain("No such field (400)");
    const listener = vi.fn<(reason: unknown) => void>();
    overlayOf(layer).errorEvent.addEventListener(listener);
    look(widget, { lng: 0.01 });
    await wait();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
    answers["query"] = () => ({ features: [sign(1, 0, 0)] });
    look(widget, { lng: 0.02 });
    await wait();
    expect(symbols()).toHaveLength(1);
  });

  it("tells when its address has no features, and when some are missing", async () => {
    answers["0"] = () => ({ layers: [] });
    await setup();
    expect(String(error.mock.calls[0]?.[0])).toContain("Add the number of a layer");
    answers["0"] = () => DESCRIPTION;
    answers["query"] = ({ parameters }) => ({
      features: [sign(Number(parameters["resultOffset"]), 0, 0)],
      exceededTransferLimit: true,
    });
    error.mockReset();
    await setup(`max-features="3"`);
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0]?.[0])).toContain("more than 3 features");
  });

  it("stops when it is removed, and when the globe is destroyed", async () => {
    answers["query"] = () => new Promise(() => {});
    const { layer, widget, map } = await setup();
    layer.remove();
    expect(asked("query").every(({ init }) => init.signal?.aborted)).toBe(true);
    expect(widget.scene.postRender.numberOfListeners).toBe(0);
    map.append(layer);
    look(widget, { lng: 0.01 });
    await wait();
    const before = asks.length;
    map.remove();
    await wait();
    expect(asks).toHaveLength(before);
    expect(asked("query").every(({ init }) => init.signal?.aborted)).toBe(true);
    expect(error).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  describe("in the other modes of a scene", () => {
    it.each([new GeographicProjection(), new WebMercatorProjection()])(
      "is there on a flat map, also beyond 180 degrees",
      async (projection) => {
        const shown = await setup("", { lng: 179 });
        const { widget, layer } = shown;
        answers["query"] = () => ({
          features: [sign(1, 179.8, 10), sign(2, -179.8, 10), sign(3, 0, 10)],
        });
        widget.flatten(projection, [179.8, 10], 200_000);
        widget.render();
        layer.refresh();
        await wait();
        expect(widget.camera.positionWC.y).toBeGreaterThan(19_000_000);
        expect(symbols()).toHaveLength(2);
        expect(symbols()[0]).toBe(`${RED} 400,300`);
        // 0.4 degrees are 44 km, and the map is 200 km wide.
        expect(Number(symbols()[1]?.split(/[ ,]/).at(-2))).toBeCloseTo(400 + 44.5 * 4, -0.5);
        expect(idsOf(layer.featuresAt({ lat: 10, lng: -179.8 }))).toEqual([2]);
        expect(hitsAt(shown, 578, 300)).toEqual([2]);
        expect(boxes().some(([west]) => west === -180)).toBe(true);
      },
    );

    it("is there on a flat map with a view to the horizon", async () => {
      const { widget, layer } = await setup();
      widget.tilt(new GeographicProjection(), [20, 10], 10_000);
      widget.render();
      answers["query"] = () => ({ features: [sign(1, 20, 10), sign(2, 20, 9), sign(3, 20, 10.1)] });
      layer.refresh();
      await wait();
      // It looks to the north, 45 degrees down. The first is below the canvas, and the second behind the camera.
      expect(symbols()).toHaveLength(1);
      const [, x, y] = /(\d+),(\d+)$/.exec(symbols()[0] ?? "") ?? [];
      expect([Number(x), Number(y) < 300]).toEqual([400, true]);
      expect(asked("query").length).toBeLessThanOrEqual(84);
    });

    it("shows nothing while the scene changes its mode", async () => {
      const { widget, layer } = await setup();
      widget.scene.mode = SceneMode.MORPHING;
      widget.render();
      expect(isSeen(layer)).toBe(false);
      await wait();
      expect(isSeen(layer)).toBe(false);
      widget.scene.mode = SceneMode.SCENE3D;
      widget.render();
      await wait();
      expect(isSeen(layer)).toBe(true);
    });
  });

  describe("on mountains", () => {
    it("draws on the ground, as soon as that is known", async () => {
      const { widget, layer } = await setup("", { lng: -0.2, height: 20_000, pitch: -50 });
      answers["query"] = () => ({ features: [sign(1, -0.2, 0.15)] });
      layer.refresh();
      await wait();
      const flat = symbols();
      raise(widget, 2000);
      widget.scene.globe?.tileLoadProgressEvent.raiseEvent(0);
      await wait();
      const high = symbols();
      expect(high).toHaveLength(1);
      // What is higher is further up in the view.
      expect(downOf(high)).toBeLessThan(downOf(flat) - 20);
      expect(idsOf(layer.featuresAt({ lat: 0.15, lng: -0.2 }))).toEqual([1]);
      // More exact heights come later.
      widget.scene.globe?.getHeight.mockReturnValue(2500);
      widget.scene.globe?.tileLoadProgressEvent.raiseEvent(3);
      await wait();
      expect(symbols()).toEqual(high);
      widget.scene.globe?.tileLoadProgressEvent.raiseEvent(0);
      await wait();
      expect(downOf(symbols())).toBeLessThan(downOf(high));
    });

    it("measures only for a short time in each frame, until it has all", async () => {
      const { widget, layer } = await setup("", { height: 20_000, pitch: -50 });
      const places = Array.from({ length: 12 }, (_, index) => [index / 100 - 0.05, 0.15] as const);
      answers["query"] = () => ({
        features: places.map(([lng, lat], index) => sign(index, lng, lat)),
      });
      raise(widget, undefined);
      const { getHeight } = widget.scene.globe ?? {};
      getHeight?.mockImplementation(({ latitude }) => {
        pass(4);
        // It is flat below the camera.
        return latitude > 0.001 ? 2000 : 0;
      });
      layer.refresh();
      await wait();
      expect(symbols()).toHaveLength(12);
      // All are equally far up.
      expect(new Set(symbols().map((text) => text.split(",").at(-1))).size).toBe(1);
      // It measures this place by itself, also when the time for the last drawing is over.
      const idsAt = ([lng, lat]: Corner): readonly unknown[] =>
        idsOf(layer.featuresAt({ lat, lng }));
      expect(places.every((place, index) => idsAt(place).includes(index))).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    });

    it("asks for the height of each place once, and not for those that are not seen", async () => {
      const { widget, layer } = await setup("", { height: 20_000 });
      raise(widget, 100);
      answers["query"] = () => ({ features: [sign(1, 0, 0), sign(2, 3, 0)] });
      layer.refresh();
      await wait();
      widget.scene.globe?.tileLoadProgressEvent.raiseEvent(0);
      await wait();
      const { getHeight } = widget.scene.globe ?? {};
      getHeight?.mockClear();
      look(widget, { lng: 0.001, height: 20_000 });
      await wait();
      const measured = getHeight?.mock.calls.map(([{ longitude }]) =>
        CesiumMath.toDegrees(longitude),
      );
      expect(measured?.filter((lng) => lng > 1)).toEqual([]);
      expect(measured?.filter((lng) => lng === 0)).toEqual([]);
    });
  });

  describe("with a login", () => {
    beforeEach(() => logOut(SERVER));

    it("waits for it, and loads again with another one", async () => {
      const needed: unknown[] = [];
      const onNeeded = (event: HTMLElementEventMap["cesium-login-needed"]): void => {
        event.preventDefault();
        needed.push(event.detail);
      };
      document.addEventListener("cesium-login-needed", onNeeded);
      answers["query"] = ({ parameters }) =>
        parameters["token"] ? { features: [sign(1, 0, 0)] } : refusal(499, "Token Required");
      const { layer } = await setup();
      const expected = { server: SERVER, reason: "missing" };
      expect(needed).toEqual([expected]);
      expect(layer.loginNeeded).toEqual(expected);
      expect(error).not.toHaveBeenCalled();
      await logIn(SERVER, { token: "t" });
      await wait();
      expect(symbols()).toHaveLength(1);
      expect(layer.loginNeeded).toBeUndefined();
      logOut(SERVER);
      await wait();
      expect(layer.loginNeeded).toEqual(expected);
      expect(symbols()).toEqual([]);
      document.removeEventListener("cesium-login-needed", onNeeded);
      layer.remove();
      const before = asks.length;
      await logIn(SERVER, { token: "t" });
      await wait();
      expect(asks).toHaveLength(before);
    });

    it("shows nothing any more when its service wants one now", async () => {
      const { widget, layer } = await setup();
      answers["query"] = () => refusal(499, "Token Required");
      look(widget, { lng: 50 });
      await wait();
      expect(layer.loginNeeded?.reason).toBe("missing");
      expect(error).toHaveBeenCalledTimes(1);
      const before = asks.length;
      look(widget, {});
      await wait();
      look(widget, { lng: -50 });
      await wait();
      expect(symbols()).toEqual([]);
      expect(asks).toHaveLength(before);
    });

    it("can be wanted for the description", async () => {
      answers["0"] = ({ parameters }) =>
        parameters["token"] ? DESCRIPTION : refusal(499, "Token Required");
      const { layer } = await setup();
      expect(layer.loginNeeded?.reason).toBe("missing");
      expect(asked("query")).toEqual([]);
      await logIn(SERVER, { token: "t" });
      await wait();
      expect(symbols().length).toBeGreaterThan(0);
    });
  });

  it("has types", () => {
    const layer = new ArcGISFeatureLayerElement();
    expectTypeOf(layer.featuresAt).returns.toEqualTypeOf<readonly ShapeFeature[]>();
    expectTypeOf(layer.cesium).toEqualTypeOf<FeatureOverlay | undefined>();
    expectTypeOf<FeatureOverlay["errorEvent"]>().toExtend<CesiumEvent>();
    expectTypeOf(layer.styleOf).toEqualTypeOf<
      | ((feature: ShapeFeature, style: FeatureStyle | undefined) => FeatureStyle | undefined)
      | undefined
    >();
    layer.addEventListener("click", ({ hit }) =>
      expectTypeOf(hit).toEqualTypeOf<readonly ShapeFeature[]>(),
    );
  });
});
