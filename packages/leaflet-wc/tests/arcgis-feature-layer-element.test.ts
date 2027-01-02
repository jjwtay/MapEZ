// @vitest-environment jsdom
import { AttributionControl, type CRS, EPSG4326 } from "leaflet";
import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  ArcGISFeatureLayerElement,
  ArcGISLayerElement,
  type FeatureStyle,
  logIn,
  logOut,
  MapElement,
  type ShapeFeature,
} from "../src/index.js";
import {
  answers,
  asked,
  asks,
  last,
  log,
  mountLayer,
  numbers,
  size,
  useArcGIS,
  wait,
} from "./arcgis-server.js";
import { query } from "./helpers.js";
import { polar } from "./polar.js";

const SERVER = "https://gis.example/arcgis";
const SERVICE = `${SERVER}/rest/services/Roads/FeatureServer/0`;

const symbol = (red: number): object => ({
  type: "esriSMS",
  style: "esriSMSCircle",
  color: [red, 0, 0, 255],
  size: 7.5,
});

const DESCRIPTION = {
  name: "Signs",
  geometryType: "esriGeometryPoint",
  objectIdField: "id",
  copyrightText: "X & <b>Co</b>",
  advancedQueryCapabilities: { supportsPagination: true },
  drawingInfo: { renderer: { type: "simple", symbol: symbol(1) } },
};

const sign = (id: number, x: number, y: number, kind = "a"): object => ({
  attributes: { id, kind },
  geometry: { x, y },
});

/** A pixel at zoom 3, in degrees. The map shows 200 by 100 of them around 0, 0. */
const PIXEL = 360 / 2048;

useArcGIS({
  0: () => DESCRIPTION,
  query: () => ({ features: [sign(1, 0, 0), sign(2, 50 * PIXEL, 0, "b")] }),
});

const nothing = (): void => {};

/** What was drawn since the last clear: the color, and the middle of the circle. */
let painted: string[] = [];

beforeEach(() => {
  painted = [];
  let place = "";
  const context = {
    fillStyle: "",
    save: nothing,
    restore: nothing,
    setTransform: nothing,
    clearRect() {
      painted = [];
    },
    translate(x: number, y: number) {
      place = `${Math.round(x)},${Math.round(y)}`;
    },
    rotate: nothing,
    beginPath: nothing,
    moveTo: nothing,
    lineTo: nothing,
    closePath: nothing,
    ellipse: nothing,
    setLineDash: nothing,
    stroke: nothing,
    fill() {
      painted.push(`${this.fillStyle} ${place}`);
    },
    drawImage({ src }: HTMLImageElement) {
      painted.push(`${src} ${place}`);
    },
  };
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(context as never);
});

const RED = "rgba(1, 0, 0, 1)";

const setup = (attributes = "", options = {}) =>
  mountLayer<ArcGISFeatureLayerElement>(
    ArcGISFeatureLayerElement,
    `url="${SERVICE}" ${attributes}`,
    options,
  );

/** Changes the map to one of another projection. */
async function project(crs: typeof CRS, center: readonly [number, number]): Promise<void> {
  const element = query(document, "leaflet-map", MapElement);
  asks.length = 0;
  element.crs = crs;
  element.center = [...center];
  await wait();
}

/** The boxes of all requests for features. */
const boxes = (): number[][] =>
  asked("query").map(({ parameters }) => numbers(parameters["geometry"]));

/** Whether the features at the north pole have been asked for. */
const isAskedFor = (lng: number): boolean =>
  boxes().some(([west = 0, , east = 0, north]) => north === 90 && west <= lng && east > lng);

const textOf = (element: HTMLElement | undefined): string => element?.textContent ?? "";

const pause = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

describe("<leaflet-arcgis-feature-layer>", () => {
  it("is a layer that needs a url", async () => {
    const { layer } = await setup();
    expect(customElements.get("leaflet-arcgis-feature-layer")).toBe(ArcGISFeatureLayerElement);
    expect(layer).toBeInstanceOf(ArcGISLayerElement);
    layer.url = undefined;
    await wait();
    expect(layer.leaflet).toBeUndefined();
  });

  it("loads what the map shows, and draws it as the service does", async () => {
    const { map, pane, errors } = await setup();
    expect(asks.map(({ path }) => path)).toEqual([
      "0",
      ...Array.from({ length: 4 }, () => "query"),
    ]);
    expect(asked("query").map(({ parameters }) => parameters["geometry"])).toEqual([
      "-90,-90,0,0",
      "0,-90,90,0",
      "-90,0,0,90",
      "0,0,90,90",
    ]);
    expect(painted).toEqual([`${RED} 100,50`, `${RED} 150,50`]);
    expect(pane.querySelectorAll("canvas")).toHaveLength(1);
    expect(map.attributionControl?.getContainer()?.textContent).toContain("X & Co");
    expect(errors).toEqual([]);
  });

  it("draws at the new place when the map moves, and loads only what is missing", async () => {
    const { map } = await setup();
    asks.length = 0;
    map.panBy([20, 10], { animate: false });
    await wait();
    expect(painted).toEqual([`${RED} 80,40`, `${RED} 130,40`]);
    expect(asks).toEqual([]);
    map.setView([0, 100], 3, { animate: false });
    await wait();
    expect(asked("query")).toHaveLength(2);
  });

  it("loads shapes with more details when the map zooms in", async () => {
    answers["0"] = () => ({ ...DESCRIPTION, geometryType: "esriGeometryPolygon" });
    const { map } = await setup();
    const far = Number(last("query")["maxAllowableOffset"]);
    map.setZoom(5, { animate: false });
    await wait();
    expect(far / Number(last("query")["maxAllowableOffset"])).toBeGreaterThan(2);
  });

  it("shows the features again where the map shows the world again", async () => {
    await setup("", { map: `center="0, 360" zoom="3"` });
    expect(numbers(last("query")["geometry"])).toEqual([0, 0, 90, 90]);
    expect(painted).toEqual([`${RED} 100,50`, `${RED} 150,50`]);
    const { layer } = await setup(`padding="0.5"`, { map: `center="0, 180" zoom="0"` });
    expect(layer.featuresAt([0, 0]).map(({ id }) => id)).toEqual([2, 1]);
    // Half of this map is another world.
    expect(painted).toEqual([`${RED} -28,50`, `${RED} -22,50`, `${RED} 228,50`, `${RED} 234,50`]);
  });

  it.each([
    [0, [[], [], [], [], []]],
    [180, [[2], [1], [2], [1], [1]]],
    [-180, [[2], [1], [2], [1], [1]]],
    [540, [[2], [1], [2], [1], [1]]],
  ] as const)("finds a place by any of its longitudes, around %i", async (center, ids) => {
    answers["query"] = () => ({ features: [sign(1, -179, 0), sign(2, 179, 0)] });
    const { layer } = await setup("", { map: `center="0, ${center}" zoom="3"` });
    const found = [-181, -179, 179, 181, 541].map((lng) => layer.featuresAt([0, lng]));
    expect(found.map((features) => features.map(({ id }) => id))).toEqual(ids);
  });

  it("loads what is around a pole, and not all of the world", async () => {
    answers["query"] = () => ({ features: [sign(1, 180, 86), sign(2, 10, -86)] });
    const { layer } = await setup("", { map: `center="0, 0" zoom="1"` });
    // A pixel has 16 km at this zoom.
    await project(polar(90), [90, 0]);
    expect(boxes().map(([, south]) => south)).toEqual([0, 0, 0, 0]);
    expect(boxes().map(([west]) => west)).toEqual([-180, -90, 0, 90]);
    expect(layer.featuresAt([86, -180]).map(({ id }) => id)).toEqual([1]);
    await project(polar(-90), [-90, 0]);
    expect(boxes().map(([, , , north]) => north)).toEqual([0, 0, 0, 0]);
    expect(boxes()).toHaveLength(4);
    expect(layer.featuresAt([-86, 10]).map(({ id }) => id)).toEqual([2]);
  });

  it("loads both sides of 180 degrees on a map around a pole", async () => {
    Object.assign(size, { x: 2000, y: 100 });
    await setup("", { map: `center="0, 0" zoom="1"` });
    await project(polar(90), [60, 140]);
    const wests = new Set(boxes().map(([west]) => west));
    expect(wests).toContain(90);
    expect(wests).toContain(-180);
  });

  it("loads all around a pole that is anywhere on a wide map", async () => {
    Object.assign(size, { x: 4000, y: 100 });
    await setup("", { map: `center="0, 0" zoom="1"` });
    await project(polar(90, [2400, 1200]), [83.6, 90]);
    expect([-180, -135, -90, -45, 0, 45, 90, 135, 179].filter((lng) => !isAskedFor(lng))).toEqual(
      [],
    );
  });

  it.each([60, 82])("has parts of the same width far in the north, at %i", async (lat) => {
    await setup("", { map: `center="${lat}, 10" zoom="3"` });
    expect(boxes().map(([west = 0, , east = 0]) => east - west)).toEqual([90, 90]);
  });

  it("has the features for a click, the topmost first", async () => {
    answers["query"] = () => ({ features: [sign(1, 0, 0), sign(2, 2 * PIXEL, 0), sign(3, 9, 0)] });
    const { layer, click } = await setup();
    const hits: (readonly ShapeFeature[])[] = [];
    layer.addEventListener("click", ({ hit }) => {
      hits.push(hit);
      log.push("layer");
    });
    await click(101, 50);
    expect(hits.map((hit) => hit.map(({ id }) => id))).toEqual([[2, 1]]);
    expect(hits[0]?.[0]).toMatchObject({
      layer: "Signs",
      properties: { id: 2, kind: "a" },
      geometry: { type: "Point", coordinates: [2 * PIXEL, 0] },
    });
    await click(20, 20);
    expect(log).toEqual(["layer", "map"]);
    expect(asked("query")).toHaveLength(4);
  });

  it("knows what is under the pointer, without the server", async () => {
    const { map, layer } = await setup(`tolerance="0"`);
    const moves: unknown[] = [];
    layer.addEventListener("pointermove", ({ hit }) => moves.push(hit.map(({ id }) => id)));
    const move = (clientX: number): boolean =>
      map
        .getContainer()
        .dispatchEvent(
          new PointerEvent("pointermove", { bubbles: true, clientX, clientY: 50, pointerId: 1 }),
        );
    move(104);
    await wait();
    move(107);
    await wait();
    expect(moves).toEqual([[1]]);
    layer.tolerance = 3;
    move(107);
    await wait();
    expect(moves).toEqual([[1], [1]]);
  });

  it("shows a hand over its features when it takes clicks", async () => {
    const { map, layer } = await setup();
    const { style } = map.getContainer();
    const move = async (clientX: number): Promise<string> => {
      map
        .getContainer()
        .dispatchEvent(
          new PointerEvent("pointermove", { bubbles: true, clientX, clientY: 50, pointerId: 1 }),
        );
      await wait();
      return style.cursor;
    };
    expect(await move(100)).toBe("");
    layer.addEventListener("click", () => {});
    expect(await move(101)).toBe("pointer");
    expect(await move(20)).toBe("");
    // Only the app knows what its own test finds.
    layer.hitTest = () => [];
    expect(await move(101)).toBe("");
  });

  it("has the features where they are drawn while the map has moved on", async () => {
    const { map, layer, click } = await setup();
    const hits: unknown[] = [];
    layer.addEventListener("click", ({ hit }) => hits.push(hit[0]?.id));
    map.panBy([-20, 0], { animate: false });
    // The feature 1 is at 120 now, which was 100 at the last drawing.
    await click(120, 50);
    expect(hits).toEqual([1]);
  });

  it("gives the event to others when its own test has nothing", async () => {
    const { layer, click } = await setup("", {
      map: `center="0, 0" zoom="3" double-click-zoom="false"`,
    });
    const hits: unknown[] = [];
    layer.addEventListener("click", ({ hit }) => hits.push(hit));
    const { hitTest } = ArcGISFeatureLayerElement.prototype;
    layer.hitTest = (point, context) => hitTest.call(layer, point, context);
    await click(20, 20);
    expect([hits, log]).toEqual([[], ["map"]]);
    await click(100, 50);
    expect(hits).toHaveLength(1);
  });

  it("says what is at a place, also after the map has moved", async () => {
    const { map, layer } = await setup();
    const idsAt = (lng: number): readonly unknown[] =>
      layer.featuresAt([0, lng]).map(({ id }) => id);
    expect(idsAt(0)).toEqual([1]);
    expect(idsAt(20 * PIXEL)).toEqual([]);
    map.panBy([-20, 0], { animate: false });
    expect(idsAt(0)).toEqual([1]);
    await wait();
    expect(idsAt(50 * PIXEL)).toEqual([2]);
    expect(idsAt(20 * PIXEL)).toEqual([]);
    layer.tolerance = 20;
    expect(idsAt(20 * PIXEL)).toEqual([1]);
    layer.remove();
    expect(idsAt(0)).toEqual([]);
  });

  it("has a hitTest of the app in place of its own", async () => {
    const { layer, click } = await setup();
    const hits: unknown[] = [];
    layer.addEventListener("click", ({ hit }) => hits.push(hit));
    layer.hitTest = ({ x }) => layer.featuresAt([0, 0]).filter(() => x < 50);
    await click(10, 10);
    expect(hits).toHaveLength(1);
  });

  it("has a filter, and shows the old features until there are new ones", async () => {
    const { layer } = await setup(`where="kind = 'a'" fields="kind, name" params='{"time": 1}'`);
    expect(last("query")).toMatchObject({
      where: "kind = 'a'",
      outFields: "id,kind,name",
      time: "1",
    });
    answers["query"] = async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 500);
      });
      return { features: [sign(3, 0, 0)] };
    };
    layer.where = "kind = 'b'";
    await wait(100);
    expect(last("query")["where"]).toBe("kind = 'b'");
    expect(painted).toHaveLength(2);
    await wait(600);
    expect(painted).toHaveLength(1);
    expect(asked("0")).toHaveLength(1);
  });

  it("loads again when it is told to", async () => {
    const { layer } = await setup();
    answers["query"] = () => ({ features: [sign(1, 10 * PIXEL, 0)] });
    layer.refresh();
    await wait();
    expect(painted).toEqual([`${RED} 110,50`]);
    expect(asked("0")).toHaveLength(1);
  });

  it("has a style of the app, which can start with that of the service", async () => {
    const { layer } = await setup();
    asks.length = 0;
    const styles: unknown[] = [];
    layer.styleOf = ({ properties }, style) => {
      styles.push(style);
      return properties["kind"] === "a" ? { ...style, fill: "green" } : undefined;
    };
    await wait();
    expect(painted).toEqual(["green 100,50"]);
    expect(styles[0]).toEqual({ shape: "circle", fill: RED, size: 10 });
    expect(layer.featuresAt([0, 50 * PIXEL])).toEqual([]);
    expect(asks).toEqual([]);
    layer.styleOf = undefined;
    await wait();
    expect(painted).toHaveLength(2);
  });

  it("is shown only at some zooms, as the service and the app say", async () => {
    // Zoom 3 is about 1:74 million.
    answers["0"] = () => ({ ...DESCRIPTION, minScale: 50_000_000 });
    const { map, layer } = await setup(`max-zoom="4"`);
    expect(asked("query")).toEqual([]);
    map.setZoom(4, { animate: false });
    await wait();
    expect(asked("query").length).toBeGreaterThan(0);
    expect(painted).toHaveLength(2);
    map.setZoom(5, { animate: false });
    await wait();
    expect(painted).toEqual([]);
    expect(layer.featuresAt([0, 0])).toEqual([]);
  });

  it("knows the scale of a map in degrees", async () => {
    // Zoom 3 is about 1:37 million there.
    answers["0"] = () => ({ ...DESCRIPTION, maxScale: 30_000_000 });
    await setup();
    await project(EPSG4326, [0, 0]);
    expect(painted).toHaveLength(2);
  });

  it("has a smallest zoom", async () => {
    const { map } = await setup(`min-zoom="4"`);
    expect(asked("query")).toEqual([]);
    map.setZoom(4, { animate: false });
    await wait();
    expect(painted).toHaveLength(2);
  });

  it("draws again when a picture is there", async () => {
    const images: EventTarget[] = [];
    class FakeImage extends EventTarget {
      src = "";
      constructor() {
        super();
        images.push(this);
      }
    }
    vi.stubGlobal("Image", FakeImage);
    const picture = { type: "esriPMS", url: "https://img.example/a.png", width: 9, height: 9 };
    const drawingInfo = { renderer: { type: "simple", symbol: picture } };
    answers["0"] = () => ({ ...DESCRIPTION, drawingInfo });
    await setup();
    expect(painted).toEqual([]);
    images[0]?.dispatchEvent(new Event("load"));
    await wait();
    expect(painted).toEqual([
      "https://img.example/a.png 100,50",
      "https://img.example/a.png 150,50",
    ]);
  });

  it("says where its data is from as long as it is there", async () => {
    answers["0"] = () => ({ ...DESCRIPTION, copyrightText: "&lt;i&gt;X&lt;/i&gt;" });
    const { map, layer } = await setup();
    const credit = map.attributionControl?.getContainer();
    expect(textOf(credit)).toContain("<i>X</i>");
    layer.remove();
    await wait();
    expect(textOf(credit)).not.toContain("X");
    const later = await setup();
    later.map.attributionControl?.remove();
    new AttributionControl({ prefix: false }).addTo(later.map);
    const other = () => textOf(later.map.attributionControl?.getContainer());
    expect(other()).toBe("<i>X</i>");
    later.layer.remove();
    expect(other()).toBe("");
    const own = await setup(`attribution="Mine"`);
    const text = textOf(own.map.attributionControl?.getContainer());
    expect(text).toContain("Mine");
    expect(text).not.toContain("X");
  });

  it("has an opacity, and the options of a canvas", async () => {
    const { layer, pane } = await setup(`opacity="0.5" padding="0.2"`);
    const canvas = pane.querySelector("canvas");
    expect(canvas?.style.opacity).toBe("0.5");
    expect(canvas?.width).toBe(280);
    layer.opacity = 0.7;
    await wait();
    expect(pane.querySelector("canvas")).toBe(canvas);
    expect(canvas?.style.opacity).toBe("0.7");
  });

  it("tells when it does not show all features", async () => {
    answers["query"] = ({ parameters }) => ({
      features: [sign(Number(parameters["resultOffset"]), 1, 1)],
      exceededTransferLimit: true,
    });
    const { map, errors } = await setup(`max-features="3"`);
    expect(asked("query")).toHaveLength(16);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("more than 3 features");
    map.panBy([10, 0], { animate: false });
    await wait();
    expect(errors).toHaveLength(1);
  });

  it("has events for what it loads", async () => {
    const { layer, map } = await setup();
    const events: string[] = [];
    layer.leaflet?.on("loading", () => events.push("loading"));
    layer.leaflet?.on("load", () => events.push("load"));
    map.setView([0, 150], 3, { animate: false });
    await wait();
    expect(events).toEqual(["loading", "load"]);
  });

  it("tells only of the last place of the map", async () => {
    let isBroken = false;
    answers["query"] = async () => {
      await pause(300);
      return isBroken ? { error: { code: 400, message: "Broken" } } : { features: [] };
    };
    const { layer, map, errors } = await setup();
    const events: string[] = [];
    layer.leaflet?.on("load", () => events.push("load"));
    map.panBy([10, 0], { animate: false });
    await wait(600);
    expect(events).toEqual(["load"]);
    isBroken = true;
    layer.refresh();
    await wait();
    map.panBy([10, 0], { animate: false });
    await wait(600);
    expect(errors).toHaveLength(1);
  });

  it("tells its errors, and tries again when the map moves", async () => {
    answers["query"] = () => ({ error: { code: 400, message: "No such field", details: [] } });
    const { map, errors } = await setup();
    expect(errors).toEqual(["Error: The ArcGIS server has an error: No such field (400)"]);
    answers["query"] = () => ({ features: [sign(1, 0, 0)] });
    map.panBy([10, 0], { animate: false });
    await wait();
    expect(painted).toHaveLength(1);
    answers["0"] = () => ({ layers: [] });
    expect((await setup()).errors[0]).toContain("Add the number of a layer");
  });

  it("waits for a login, and loads again with another one", async () => {
    const needed: unknown[] = [];
    answers["query"] = ({ parameters }) =>
      parameters["token"]
        ? { features: [sign(1, 0, 0)] }
        : { error: { code: 499, message: "Token Required", details: [] } };
    document.addEventListener(
      "leaflet-login-needed",
      (event) => {
        event.preventDefault();
        needed.push(event.detail);
      },
      { once: true },
    );
    const { layer, errors } = await setup();
    expect(needed).toEqual([{ server: SERVER, reason: "missing" }]);
    expect(layer.loginNeeded).toEqual({ server: SERVER, reason: "missing" });
    expect(errors).toEqual([]);
    await logIn(SERVER, { token: "t" });
    await wait();
    expect(painted).toHaveLength(1);
    expect(layer.loginNeeded).toBeUndefined();
    // Another user can see something else.
    answers["0"] = () => pause(300).then(() => DESCRIPTION);
    logOut(SERVER);
    await wait();
    expect(painted).toEqual([]);
    // The description is still on its way.
    asks.length = 0;
    await logIn(SERVER, { token: "u" });
    await wait(600);
    expect(painted).toHaveLength(1);
    expect(asked("query")).toHaveLength(4);
    layer.remove();
    asks.length = 0;
    logOut(SERVER);
    await wait(600);
    expect(asks).toEqual([]);
  });

  it("shows nothing any more when its service wants a login now", async () => {
    const { map, layer, errors } = await setup();
    answers["query"] = () => ({ error: { code: 499, message: "Token Required", details: [] } });
    map.setView([0, 100], 3, { animate: false });
    await wait();
    expect(layer.loginNeeded?.reason).toBe("missing");
    map.setView([0, 0], 3, { animate: false });
    await wait();
    expect(painted).toEqual([]);
    // It does not ask again and again.
    asks.length = 0;
    map.setView([0, -100], 3, { animate: false });
    await wait();
    expect(asks).toEqual([]);
    expect(errors).toHaveLength(1);
  });

  it("shows nothing any more when its login has ended", async () => {
    await logIn(SERVER, { token: "t" });
    const { map, layer } = await setup();
    expect(painted).toHaveLength(2);
    document.addEventListener("leaflet-login-needed", (event) => event.preventDefault(), {
      once: true,
    });
    answers["query"] = () => ({ error: { code: 498, message: "Invalid Token", details: [] } });
    map.setView([0, 100], 3, { animate: false });
    await wait();
    map.setView([0, 0], 3, { animate: false });
    await wait();
    expect(layer.loginNeeded?.reason).toBe("ended");
    expect(painted).toEqual([]);
    logOut(SERVER);
  });

  it("stops when it is removed", async () => {
    answers["query"] = () => new Promise(() => {});
    const { layer, errors } = await setup();
    layer.remove();
    await wait();
    expect(asked("query").every(({ signal }) => signal?.aborted)).toBe(true);
    expect(errors).toEqual([]);
  });

  it("has types", () => {
    const layer = new ArcGISFeatureLayerElement();
    expectTypeOf(layer.featuresAt).returns.toEqualTypeOf<readonly ShapeFeature[]>();
    expectTypeOf(layer.styleOf).toEqualTypeOf<
      | ((feature: ShapeFeature, style: FeatureStyle | undefined) => FeatureStyle | undefined)
      | undefined
    >();
    layer.addEventListener("click", ({ hit }) =>
      expectTypeOf(hit).toEqualTypeOf<readonly ShapeFeature[]>(),
    );
  });
});
