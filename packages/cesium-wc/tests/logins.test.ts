// @vitest-environment jsdom
import { logIn as logInOfClient } from "@mapez/arcgis-client";
import type * as Cesium from "cesium";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  ArcGISMapLayerElement,
  type Login,
  type LoginNeeded,
  logIn,
  logOut,
} from "../src/index.js";
import {
  answers,
  type Ask,
  asked,
  asks,
  last,
  MAP,
  png,
  refusal,
  SERVER,
  useArcGIS,
} from "./arcgis-server.js";
import { click } from "./events.js";
import { widgets } from "./fake-widget.js";
import { settle, show } from "./helpers.js";
import { load } from "./images.js";

vi.mock("cesium", async (original) => {
  const { FakeWidget: CesiumWidget } = await import("./fake-widget.js");
  return { ...(await original<typeof Cesium>()), CesiumWidget };
});

const TOKEN = "t0ken";
/** The tokens that the server accepts. */
const valid = new Set<string>();

/** Answers only with a valid token. */
const secured =
  (answer: () => unknown) =>
  ({ parameters: { token } }: Ask): unknown => {
    if (token === undefined) return refusal(499, "Token Required");
    return valid.has(token) ? answer() : refusal(498, "Invalid Token");
  };
const SECRET = { capabilities: "Map,Query", layers: [] };
const results = [{ layerId: 0, layerName: "Secrets", attributes: { objectid: 1 } }];

useArcGIS({
  MapServer: secured(() => SECRET),
  export: secured(png),
  identify: secured(() => ({ results })),
});

/** What the events said, in order. */
let needed: LoginNeeded[] = [];
let isHandled = true;
const onNeeded = (event: CustomEvent<LoginNeeded>): void => {
  needed.push(event.detail);
  if (isHandled) event.preventDefault();
};

const error = vi.fn<typeof console.error>();

beforeEach(() => {
  widgets.length = 0;
  needed = [];
  isHandled = true;
  valid.clear();
  valid.add(TOKEN);
  error.mockReset();
  vi.spyOn(console, "error").mockImplementation(error);
  document.addEventListener("cesium-login-needed", onNeeded);
});

afterEach(() => {
  document.removeEventListener("cesium-login-needed", onNeeded);
  logOut(SERVER);
});

function start(more = "") {
  const shown = show(
    `<cesium-map><cesium-arcgis-map-layer url="${MAP}" ${more}></cesium-arcgis-map-layer></cesium-map>`,
  );
  shown.widget.lookAt(46.8, 8.2);
  const element = document.querySelector("cesium-arcgis-map-layer");
  if (!(element instanceof ArcGISMapLayerElement)) throw new Error("Expected a layer");
  return { ...shown, element };
}

/** Waits until all requests have their answers. */
async function calm(): Promise<void> {
  const before = asks.length;
  await settle();
  await settle();
  if (asks.length !== before) {
    await calm();
  }
}

const PLACE = { lat: 46.8, lng: 8.2 };
const MISSING = { server: SERVER, reason: "missing" };

describe("a server that needs a login", () => {
  it("is told by an event that gets to the map, once", async () => {
    const { map, widget, element } = start();
    const onMap = vi.fn<(reason: string) => void>();
    map.addEventListener("cesium-login-needed", (event) => {
      expectTypeOf(event).toEqualTypeOf<CustomEvent<LoginNeeded>>();
      onMap(event.detail.reason);
    });
    const clicks = vi.fn<() => void>();
    map.addEventListener("click", clicks);
    element.addEventListener("click", () => {});
    await calm();
    expect(needed).toEqual([MISSING]);
    expect(onMap).toHaveBeenCalledWith("missing");
    expect(element.loginNeeded).toEqual(MISSING);
    // It shows nothing, and lets clicks through.
    expect(await load(element.cesium, [4, 2, 3])).toBe("empty");
    click(widget.canvas);
    expect(clicks).toHaveBeenCalled();
    expect(asks).toHaveLength(1);
    expect(needed).toHaveLength(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("is an error too when nobody cancels the event", async () => {
    isHandled = false;
    const { element } = start();
    await calm();
    expect(error.mock.calls).toEqual([
      [expect.objectContaining({ message: expect.stringContaining("Token Required (499)") })],
    ]);
    element.format = "jpg";
    // The new layer is there at once, and the answer is not.
    await Promise.resolve();
    const listener = vi.fn<(problem: unknown) => void>();
    element.cesium?.errorEvent.addEventListener(listener);
    await calm();
    expect(listener).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalledOnce();
  });

  it("is not told for an element that is gone", async () => {
    const { element } = start();
    element.remove();
    await calm();
    expect(needed).toEqual([]);
  });

  it("can want it only for its images", async () => {
    answers["MapServer"] = () => SECRET;
    const { element } = start();
    await calm();
    expect(needed).toEqual([]);
    expect(await load(element.cesium, [4, 2, 3])).toBe("empty");
    expect(await load(element.cesium, [5, 2, 3])).toBe("empty");
    expect(asked("export")).toHaveLength(1);
    expect(needed).toEqual([MISSING]);
    expect(element.loginNeeded).toEqual(MISSING);
  });
});

describe("a login", () => {
  it("loads the layer, and goes along with all requests", async () => {
    const { element } = start();
    await calm();
    const login: Login = { token: TOKEN };
    await logIn(SERVER, login);
    await calm();
    expect(element.loginNeeded).toBeUndefined();
    expect(await load(element.cesium, [4, 2, 3])).toBe("image");
    expect(last("export")).toMatchObject({ token: TOKEN });
    expect(await element.featuresAt(PLACE)).toHaveLength(1);
    expect(last("identify")).toMatchObject({ token: TOKEN });
    expect(needed).toHaveLength(1);
  });

  it("is that of the page, so a map of another library has it too", async () => {
    await logInOfClient(SERVER, { token: TOKEN });
    const { element } = start();
    await calm();
    expect(needed).toEqual([]);
    expect(await load(element.cesium, [4, 2, 3])).toBe("image");
  });

  it("ends with logOut, and all that the layer shows", async () => {
    await logIn(SERVER, { token: TOKEN });
    const { element, widget } = start();
    await calm();
    const before = element.cesium;
    logOut(SERVER);
    expect(before?.isDestroyed()).toBe(true);
    await calm();
    expect(widget.scene.imageryLayers.length).toBe(1);
    expect(await load(element.cesium, [4, 2, 3])).toBe("empty");
    expect(needed).toEqual([MISSING]);
  });

  it("can end on its server, while an image or a click is asked for", async () => {
    await logIn(SERVER, { token: TOKEN });
    const { element } = start();
    await calm();
    valid.clear();
    expect(await load(element.cesium, [4, 2, 3])).toBe("empty");
    await calm();
    expect(needed).toEqual([{ server: SERVER, reason: "ended" }]);
    valid.add(TOKEN);
    await logIn(SERVER, { token: TOKEN });
    await calm();
    expect(element.loginNeeded).toBeUndefined();
    valid.clear();
    expect(await element.featuresAt(PLACE)).toEqual([]);
    await calm();
    expect(needed).toHaveLength(2);
    expect(error).not.toHaveBeenCalled();
  });

  it("can be that of a user who may not ask what is there", async () => {
    await logIn(SERVER, { token: TOKEN });
    answers["identify"] = () => refusal(403, "Not yours");
    const { element } = start();
    await calm();
    expect(await element.featuresAt(PLACE)).toEqual([]);
    expect(needed).toEqual([{ server: SERVER, reason: "denied" }]);
    isHandled = false;
    await expect(element.featuresAt(PLACE)).rejects.toThrow("Not yours (403)");
  });

  it("is another one after the element was away", async () => {
    await logIn(SERVER, { token: TOKEN });
    const { map, element } = start();
    await calm();
    element.remove();
    logOut(SERVER);
    await calm();
    expect(needed).toEqual([]);
    map.append(element);
    await calm();
    expect(needed).toEqual([MISSING]);
  });
});
