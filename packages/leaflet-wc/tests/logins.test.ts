// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  ArcGISImageLayerElement,
  ArcGISMapLayerElement,
  type Login,
  type LoginNeeded,
  logIn,
  logOut,
} from "../src/index.js";
import {
  type Ask,
  TILE_INFO,
  answers,
  asked,
  asks,
  drawImage,
  last,
  log,
  mountLayer,
  png,
  tilesIn,
  useArcGIS,
  wait,
} from "./arcgis-server.js";
import { mount, query } from "./helpers.js";

const SERVER = "https://gis.example/arcgis";
const SERVICE = `${SERVER}/rest/services/Secret/MapServer`;
const TOKEN = "t0ken/+=";

const MAP = { capabilities: "Map,Query,Data", layers: [] };
const IMAGE = { capabilities: "Image", bandNames: [] };
const refusal = (code: number, message = "No", details: unknown = []) => ({
  error: { code, message, details },
});
const INFO = {
  currentVersion: 11.3,
  authInfo: { isTokenBasedSecurity: true, tokenServicesUrl: `${SERVER}/tokens/` },
};

/** The tokens that the server accepts. */
const valid = new Set<string>();

/** Answers only with a valid token. */
const secured =
  (answer: (ask: Ask) => unknown) =>
  (ask: Ask): unknown => {
    const { token } = ask.parameters;
    if (token === undefined) return refusal(499, "Token Required");
    return valid.has(token) ? answer(ask) : refusal(498, "Invalid Token");
  };

const results = [{ layerId: 0, layerName: "Secrets", attributes: { objectid: 1 } }];

useArcGIS({
  MapServer: secured(() => MAP),
  ImageServer: secured(() => IMAGE),
  export: secured(png),
  exportImage: secured(png),
  identify: secured(() => ({ results })),
  info: () => INFO,
  generateToken: () => ({ token: TOKEN, expires: 1 }),
});

/** What the events on the document said, in order. */
let needed: (LoginNeeded & { readonly by: string })[] = [];
let isHandled = true;
const onNeeded = (event: Event): void => {
  if (!(event instanceof CustomEvent) || !(event.target instanceof Element)) return;
  needed.push({ ...event.detail, by: event.target.localName });
  if (isHandled) event.preventDefault();
};

beforeEach(() => {
  needed = [];
  isHandled = true;
  valid.clear();
  valid.add(TOKEN);
  document.addEventListener("leaflet-login-needed", onNeeded);
});

afterEach(() => {
  document.removeEventListener("leaflet-login-needed", onNeeded);
  for (const server of [SERVER, SERVICE]) logOut(server);
});

const setup = (attributes = `url="${SERVICE}"`, options = {}) =>
  mountLayer<ArcGISMapLayerElement>(ArcGISMapLayerElement, attributes, options);

const MISSING = { server: SERVER, reason: "missing", by: "leaflet-arcgis-map-layer" };
const headerOf = ({ init }: Ask) => new Headers(init.headers).get("authorization");
const bodyOf = ({ init }: Ask) => Object.fromEntries(new URLSearchParams(String(init.body)));
/** Answers only with the header of a login. */
const withHeader = (answer: () => unknown) => (ask: Ask) =>
  headerOf(ask) ? answer() : new Response("", { status: 401 });
/** A map that shows its tiles at once, since jsdom has no animations. */
const TILED = { map: `center="0, 0" zoom="3" fade-animation="false"` };
/** Fails a promise that is expected to fail, as its message. */
const failure = async (promise: Promise<unknown>): Promise<string> => {
  const outcome = promise.then(
    () => "no error",
    (error: unknown) => String(error),
  );
  await wait();
  return outcome;
};

describe("a server that needs a login", () => {
  it("is told by an event that gets to the document, once", async () => {
    const { layer, map, click, errors } = await setup();
    const hits = vi.fn<() => void>();
    layer.addEventListener("click", hits);
    expect(needed).toEqual([MISSING]);
    expect(layer.loginNeeded).toEqual({ server: SERVER, reason: "missing" });
    map.panBy([30, 0], { animate: false });
    await wait();
    await click();
    expect(asks).toHaveLength(1);
    expect(hits).not.toHaveBeenCalled();
    expect(log).toEqual(["map"]);
    expect(needed).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  it("is an error too when nobody cancels the event", async () => {
    isHandled = false;
    const { errors } = await setup();
    expect(needed).toHaveLength(1);
    expect(errors).toEqual([expect.stringContaining("Token Required (499)")]);
  });

  it("is told outside of a shadow root too", async () => {
    const host = mount("<div></div>").querySelector("div");
    const inside = host?.attachShadow({ mode: "open" });
    if (inside) {
      inside.innerHTML = `<leaflet-map center="0, 0" zoom="3"><leaflet-arcgis-map-layer url="${SERVICE}"></leaflet-arcgis-map-layer></leaflet-map>`;
    }
    await wait();
    expect(needed).toEqual([{ ...MISSING, by: "div" }]);
  });

  it("does not have the query of the url in the event", async () => {
    await setup(`url="${SERVICE}?token=old"`);
    expect(needed.map(({ server }) => server)).toEqual([SERVER]);
  });

  it("can say so with the HTTP status", async () => {
    answers["MapServer"] = () => new Response("", { status: 401 });
    await setup();
    expect(needed).toEqual([MISSING]);
  });

  it("can say so with the HTTP status and an error without a code", async () => {
    answers["MapServer"] = () => Response.json({ error: { message: "Who?" } }, { status: 401 });
    isHandled = false;
    const { errors } = await setup();
    expect(needed).toEqual([MISSING]);
    expect(errors).toEqual([expect.stringContaining("Who? (401)")]);
  });

  it("is not meant by a status that can have other reasons", async () => {
    answers["MapServer"] = () => new Response("", { status: 403 });
    const { errors } = await setup();
    expect(needed).toEqual([]);
    expect(errors).toEqual([expect.stringContaining("403")]);
  });

  it("does not change what is public", async () => {
    answers["MapServer"] = () => MAP;
    answers["export"] = png;
    const { layer } = await setup();
    expect(needed).toEqual([]);
    expect(layer.loginNeeded).toBeUndefined();
    expect(asks.every(({ parameters }) => !("token" in parameters))).toBe(true);
  });
});

describe("logIn", () => {
  it("loads the layers of the server, and those that are added later", async () => {
    const { layer, click } = await setup();
    const hits: unknown[] = [];
    layer.addEventListener("click", ({ hit }) => hits.push(hit.length));
    await logIn(SERVER, { token: TOKEN });
    await wait();
    expect(layer.loginNeeded).toBeUndefined();
    expect(drawImage).toHaveBeenCalled();
    await click();
    expect(hits).toEqual([1]);
    for (const path of ["MapServer", "export", "identify"]) {
      expect(last(path)["token"]).toBe(TOKEN);
    }
    await mountLayer<ArcGISImageLayerElement>(
      ArcGISImageLayerElement,
      `url="${SERVER}/rest/services/Height/ImageServer"`,
    );
    expect(last("exportImage")["token"]).toBe(TOKEN);
    expect(needed).toEqual([MISSING]);
  });

  it("does not show the token in the page", async () => {
    answers["MapServer"] = secured(() => ({
      ...MAP,
      singleFusedMapCache: true,
      tileInfo: TILE_INFO,
    }));
    vi.stubGlobal(
      "URL",
      Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL() {} }),
    );
    await logIn(SERVER, { token: TOKEN });
    const { layer } = await setup(undefined, TILED);
    expect(layer.url).toBe(SERVICE);
    expect(document.documentElement.outerHTML).not.toContain("t0ken");
  });

  it.each([
    ["https://gis.example", true],
    [`${SERVER}/`, true],
    ["https://GIS.example/ArcGIS", true],
    [`${SERVICE}?f=html`, true],
    ["http://gis.example/arcgis", false],
    ["https://gis.example/arc", false],
    ["https://gis.example.com/arcgis", false],
    [`${SERVER}/rest/services/Other`, false],
  ])("sends the token of %s: %s", async (server, isSent) => {
    await logIn(server, { token: TOKEN });
    await setup();
    expect("token" in last("MapServer")).toBe(isSent);
    logOut(server);
  });

  it("takes the login that is nearest to the service", async () => {
    valid.add("other");
    await logIn(SERVICE, { token: "other" });
    await logIn(SERVER, { token: TOKEN });
    await setup();
    expect(last("MapServer")["token"]).toBe("other");
  });

  it("is for the address in the event, also when a login for only the service has ended", async () => {
    await logIn(SERVICE, { token: "bad" });
    const { layer } = await setup();
    expect(needed).toEqual([{ ...MISSING, reason: "ended" }]);
    await logIn(needed[0]?.server ?? "", { token: TOKEN });
    await wait();
    expect(layer.loginNeeded).toBeUndefined();
    expect(last("export")["token"]).toBe(TOKEN);
  });

  it("has that of the server take over when that of the service ends", async () => {
    await logIn(SERVER, { token: TOKEN });
    await logIn(SERVICE, { token: "bad" });
    await setup();
    expect(asked("MapServer").map(({ parameters }) => parameters["token"])).toEqual(["bad", TOKEN]);
    expect(last("export")["token"]).toBe(TOKEN);
    expect(needed).toEqual([]);
  });

  it("does nothing for layers of other servers", async () => {
    await setup();
    await logIn("https://other.example/arcgis", { token: TOKEN });
    await wait();
    expect(asks).toHaveLength(1);
    logOut("https://other.example/arcgis");
  });

  it("makes sure that the server sees where the token is used, which it can be bound to", async () => {
    await logIn(SERVER, { token: TOKEN });
    await setup();
    expect(asks[0]?.init.referrerPolicy).toBe("strict-origin-when-cross-origin");
  });

  it("does nothing for a layer that is not on a map any more", async () => {
    const { layer } = await setup();
    layer.remove();
    await logIn(SERVER, { token: TOKEN });
    await wait();
    expect(asks).toHaveLength(1);
  });

  it("is for all copies of this library on the page", async () => {
    vi.resetModules();
    const copy = await import("../src/internal/logins/log-in.js");
    expect(copy.logIn).not.toBe(logIn);
    await copy.logIn(SERVER, { token: TOKEN });
    await setup();
    expect(last("MapServer")["token"]).toBe(TOKEN);
  });
});

describe("a function that gives a token", () => {
  it("is called once for all requests, and again when the server does not accept the token", async () => {
    const tokens = [TOKEN, "second"];
    const token = vi.fn<() => Promise<string | undefined>>(async () => tokens.shift());
    await logIn(SERVER, { token });
    const { map } = await setup();
    await setup();
    expect(token).toHaveBeenCalledOnce();
    valid.clear();
    valid.add("second");
    drawImage.mockReset();
    map.panBy([30, 0], { animate: false });
    await wait();
    expect(token).toHaveBeenCalledTimes(2);
    expect(last("export")["token"]).toBe("second");
    expect(drawImage).toHaveBeenCalled();
    expect(needed).toEqual([]);
  });

  it("ends the login when the next token is not accepted either", async () => {
    valid.clear();
    const token = vi.fn<() => string>(() => "bad");
    await logIn(SERVER, { token });
    const { layer } = await setup();
    expect(token).toHaveBeenCalledTimes(2);
    expect(needed).toEqual([{ ...MISSING, reason: "ended" }]);
    expect(layer.loginNeeded?.reason).toBe("ended");
  });

  it("can have none for now", async () => {
    let token: string | undefined;
    await logIn(SERVER, { token: () => token });
    await setup();
    expect(needed).toEqual([MISSING]);
    token = TOKEN;
    await setup();
    expect(needed).toHaveLength(1);
  });

  it("is an error of the layer when it fails, and is asked again by the next", async () => {
    const token = vi.fn<() => string>(() => TOKEN);
    token.mockImplementationOnce(() => {
      throw new Error("Offline");
    });
    await logIn(SERVER, { token });
    const { errors } = await setup();
    expect(errors).toEqual(["Error: Offline"]);
    await setup();
    expect(last("MapServer")["token"]).toBe(TOKEN);
  });
});

describe("a username and a password", () => {
  const ME = { username: "jo", password: "pa ss&wörd" };

  it("are exchanged for a token", async () => {
    const { layer } = await setup();
    await logIn(`${SERVICE}`, ME);
    await wait();
    const [, info, exchange] = asks;
    expect(info?.url.href).toBe(`${SERVER}/rest/info?f=json`);
    expect(exchange?.url.href).toBe(`${SERVER}/tokens/generateToken`);
    expect(exchange?.init.method).toBe("POST");
    expect(exchange && bodyOf(exchange)).toEqual({
      ...ME,
      client: "referer",
      referer: location.origin,
      f: "json",
    });
    expect(layer.loginNeeded).toBeUndefined();
    expect(last("export")["token"]).toBe(TOKEN);
    const others = asks.filter((ask) => ask !== exchange);
    expect(JSON.stringify(others.map((ask) => [ask.url.href, ask.init]))).not.toMatch(/pa.{1,3}ss/);
  });

  it("can ask for a login that lasts longer", async () => {
    await logIn(SERVER, { ...ME, minutes: 480 });
    expect(asked("generateToken").map((ask) => bodyOf(ask)["expiration"])).toEqual(["480"]);
  });

  it("go to the token service that the server names, but never without encryption", async () => {
    const tokenServicesUrl = "http://portal.example/sharing/rest/generateToken";
    answers["info"] = () => ({ authInfo: { isTokenBasedSecurity: true, tokenServicesUrl } });
    await logIn(SERVER, ME);
    expect(asked("generateToken").map(({ url }) => url.href)).toEqual([
      "https://portal.example/sharing/rest/generateToken",
    ]);
  });

  it("go to the usual address when the server does not name its token service", async () => {
    answers["info"] = () => ({ authInfo: { isTokenBasedSecurity: true } });
    await logIn(SERVER, ME);
    expect(asked("generateToken").map(({ url }) => url.href)).toEqual([
      `${SERVER}/tokens/generateToken`,
    ]);
  });

  it("are rejected when the server does not know them, which changes nothing", async () => {
    await setup();
    answers["generateToken"] = () => refusal(401, "Not authorized.", "Invalid credentials");
    const message = await failure(logIn(SERVER, ME));
    expect(message).toContain("Not authorized. Invalid credentials (401)");
    expect(message).not.toContain("pa ss");
    answers["generateToken"] = () => ({});
    expect(await failure(logIn(SERVER, ME))).toContain("no token");
    expect(asked("MapServer")).toHaveLength(1);
    expect(needed).toHaveLength(1);
  });

  it.each([
    ["says so", () => ({ authInfo: { isTokenBasedSecurity: false } })],
    [
      "has nothing for everybody",
      ({ init }: Ask) => (init.headers ? INFO : new Response("", { status: 401 })),
    ],
    [
      "hides it from other origins",
      ({ init }: Ask) => (init.headers ? INFO : Promise.reject(new TypeError("Failed"))),
    ],
  ])("go along with each request when a server without tokens %s", async (_, info) => {
    answers["info"] = info;
    answers["MapServer"] = withHeader(() => MAP);
    answers["export"] = withHeader(png);
    await setup();
    await logIn(SERVER, ME);
    await wait();
    expect(asked("generateToken")).toEqual([]);
    const sent = [asked("info").at(-1), asked("MapServer").at(-1), asked("export").at(-1)];
    const bytes = new TextEncoder().encode(`${ME.username}:${ME.password}`);
    const header = `Basic ${btoa(String.fromCodePoint(...bytes))}`;
    expect(sent.map((ask) => ask && headerOf(ask))).toEqual([header, header, header]);
  });

  it("are rejected by a server without tokens too", async () => {
    answers["info"] = () => new Response("", { status: 401 });
    expect(await failure(logIn(SERVER, ME))).toContain("401");
    await setup();
    expect(asked("MapServer").map(headerOf)).toEqual([null]);
  });

  it.each([
    ["nothing", () => new Response("", { status: 404 })],
    ["another page", () => new Response("<html></html>")],
    ["an error of something else", () => Response.json({ message: "Who?" }, { status: 404 })],
  ])("are not sent to an address with %s", async (_, info) => {
    answers["info"] = info;
    expect(await failure(logIn(SERVER, ME))).toContain(`no ArcGIS server at ${SERVER}`);
    expect(asks).toHaveLength(1);
  });

  it("do not log in any more after a logOut or another logIn", async () => {
    const finish: ((answer: unknown) => void)[] = [];
    answers["generateToken"] = () =>
      new Promise((resolve) => {
        finish.push(resolve);
      });
    const first = logIn(SERVER, ME);
    await wait();
    logOut(SERVER);
    for (const answer of finish) answer({ token: TOKEN });
    expect(await failure(first)).toContain("AbortError");
    await setup();
    expect(last("MapServer")).not.toHaveProperty("token");
    const second = logIn(SERVER, ME);
    await wait();
    valid.add("newer");
    await logIn(SERVER, { token: "newer" });
    for (const answer of finish) answer({ token: TOKEN });
    expect(await failure(second)).toContain("AbortError");
    await setup();
    expect(last("MapServer")["token"]).toBe("newer");
  });
});

describe("a login that the browser does", () => {
  it("has the browser send what it has", async () => {
    await logIn(SERVER, { credentials: "include" });
    answers["MapServer"] = () => MAP;
    answers["export"] = png;
    await setup();
    expect(asks.map(({ init }) => init.credentials)).toEqual(["include", "include"]);
  });
});

describe("the end of a login", () => {
  it("takes away what the layers show", async () => {
    await logIn(SERVER, { token: TOKEN });
    const { layer, pane, click } = await setup();
    const hits = vi.fn<() => void>();
    layer.addEventListener("click", hits);
    expect(pane.querySelector("canvas")).not.toBeNull();
    logOut(SERVER);
    expect(pane.querySelector("canvas")).toBeNull();
    await wait();
    expect(needed).toEqual([MISSING]);
    await click();
    expect(hits).not.toHaveBeenCalled();
    expect(last("MapServer")).not.toHaveProperty("token");
  });

  it("is told by each layer once when the server does not accept the token any more", async () => {
    await logIn(SERVER, { token: TOKEN });
    const { map, errors } = await setup();
    const { pane } = await setup();
    valid.clear();
    map.panBy([30, 0], { animate: false });
    await wait();
    expect(needed).toEqual([
      { ...MISSING, reason: "ended" },
      { ...MISSING, reason: "ended" },
    ]);
    expect(pane.querySelector("canvas")).toBeNull();
    expect(errors).toEqual([]);
    valid.add("new");
    await logIn(SERVER, { token: "new" });
    await wait();
    expect(pane.querySelector("canvas")).not.toBeNull();
  });

  it("does not end those of other servers", async () => {
    await logIn("https://other.example/arcgis", { token: TOKEN });
    await logIn(SERVER, { token: "bad" });
    await setup();
    expect(needed).toEqual([{ ...MISSING, reason: "ended" }]);
    await setup(`url="https://other.example/arcgis/rest/services/Secret/MapServer"`);
    expect(last("MapServer")["token"]).toBe(TOKEN);
    expect(needed).toHaveLength(1);
    logOut("https://other.example/arcgis");
  });

  it("comes at once for a token that cannot get better", async () => {
    await logIn(SERVER, { token: "bad" });
    await setup();
    expect(asks.map(({ parameters }) => parameters["token"])).toEqual(["bad", undefined]);
  });

  it("is told once when a click finds it", async () => {
    await logIn(SERVER, { token: TOKEN });
    const { layer, click, errors } = await setup();
    layer.addEventListener("click", () => {});
    valid.clear();
    await click();
    expect(needed).toEqual([{ ...MISSING, reason: "ended" }]);
    expect(errors).toEqual([]);
    expect(log).toEqual(["map"]);
  });

  it("is no value of an image", async () => {
    await logIn(SERVER, { token: TOKEN });
    const { layer, errors } = await mountLayer<ArcGISImageLayerElement>(
      ArcGISImageLayerElement,
      `url="${SERVER}/rest/services/Height/ImageServer"`,
    );
    valid.clear();
    const value = layer.valueAt([0, 0]);
    await wait();
    expect(await value).toBeUndefined();
    expect(needed).toEqual([{ ...MISSING, reason: "ended", by: "leaflet-arcgis-image-layer" }]);
    expect(errors).toEqual([]);
  });

  it("does not matter to a public service", async () => {
    answers["MapServer"] = ({ parameters }) => ("token" in parameters ? refusal(498) : MAP);
    answers["export"] = png;
    await logIn(SERVER, { token: TOKEN });
    const { pane } = await setup();
    expect(pane.querySelector("canvas")).not.toBeNull();
    expect(needed).toEqual([]);
  });
});

describe("a user who may not see a service", () => {
  it.each([
    ["an error", () => refusal(403, "No access")],
    ["the HTTP status", () => new Response("", { status: 403 })],
  ])("is told so by %s, and stays logged in", async (_, answer) => {
    await logIn(SERVER, { token: TOKEN });
    answers["MapServer"] = answer;
    const { layer } = await setup();
    expect(needed).toEqual([{ ...MISSING, reason: "denied" }]);
    expect(layer.loginNeeded?.reason).toBe("denied");
    answers["MapServer"] = secured(() => MAP);
    await setup();
    expect(last("export")["token"]).toBe(TOKEN);
  });

  it("keeps the image when only clicks are not allowed", async () => {
    await logIn(SERVER, { token: TOKEN });
    answers["identify"] = () => refusal(403);
    const { layer, pane, click, errors } = await setup();
    layer.addEventListener("click", () => {});
    await click();
    expect(needed).toEqual([{ ...MISSING, reason: "denied" }]);
    expect(pane.querySelector("canvas")).not.toBeNull();
    expect(log).toEqual(["map"]);
    isHandled = false;
    await click();
    expect(errors).toEqual([expect.stringContaining("(403)")]);
  });
});

describe("the tiles of a server with a login", () => {
  const blobs: unknown[] = [];
  const revoke = vi.fn<(url: string) => void>();

  beforeEach(() => {
    blobs.length = 0;
    revoke.mockReset();
    vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
      return `blob:${blobs.push(blob)}`;
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(revoke);
    const tile = secured(png);
    for (const column of ["3", "4"]) answers[column] = tile;
    answers["MapServer"] = secured(() => ({
      ...MAP,
      singleFusedMapCache: true,
      tileInfo: TILE_INFO,
    }));
  });

  it("are fetched, which can have a login", async () => {
    await logIn(SERVER, { token: TOKEN });
    const { layer, pane } = await setup(undefined, TILED);
    const images = [...pane.querySelectorAll("img")];
    expect(asked("3")).toHaveLength(2);
    expect(last("4")["token"]).toBe(TOKEN);
    expect(images.map(({ src }) => src.slice(0, 5))).toEqual(["blob:", "blob:", "blob:", "blob:"]);
    const loaded = vi.fn<() => void>();
    layer.leaflet?.on("load", loaded);
    for (const image of images.slice(1)) image.dispatchEvent(new Event("load"));
    await wait();
    expect(revoke).toHaveBeenCalledTimes(3);
    expect(loaded).not.toHaveBeenCalled();
    images[0]?.dispatchEvent(new Event("error"));
    await wait();
    expect(revoke).toHaveBeenCalledTimes(4);
    expect(loaded).toHaveBeenCalledOnce();
  });

  it("free their files once, and are not ready when they are gone", async () => {
    await logIn(SERVER, { token: TOKEN });
    const { layer, pane } = await setup(undefined, TILED);
    const images = [...pane.querySelectorAll("img")];
    const loaded = vi.fn<() => void>();
    layer.leaflet?.on("load", loaded);
    layer.maxZoom = 2; // takes the tiles away
    // Leaflet gives a tile another image when it removes it.
    for (const image of [...images, ...images]) image.dispatchEvent(new Event("load"));
    await wait();
    expect(revoke).toHaveBeenCalledTimes(4);
    expect(loaded).not.toHaveBeenCalled();
  });

  it("are images as ever without a login", async () => {
    answers["MapServer"] = () => ({ ...MAP, singleFusedMapCache: true, tileInfo: TILE_INFO });
    const { pane } = await setup(undefined, TILED);
    expect(tilesIn(pane)).toHaveLength(4);
    expect(asks).toHaveLength(1);
  });

  it("are images as ever when the login has ended and they are public", async () => {
    const tiled = { ...MAP, singleFusedMapCache: true, tileInfo: TILE_INFO };
    answers["MapServer"] = ({ parameters }) => ("token" in parameters ? refusal(498) : tiled);
    await logIn(SERVER, { token: TOKEN });
    const { pane } = await setup(undefined, TILED);
    expect(tilesIn(pane).every((tile) => tile.startsWith("/tile/"))).toBe(true);
    expect(asks).toHaveLength(2);
  });

  it("are not waited for when they are gone", async () => {
    for (const column of ["3", "4"]) answers[column] = () => new Promise(() => {});
    await logIn(SERVER, { token: TOKEN });
    const { layer } = await setup(undefined, TILED);
    layer.remove();
    expect([...asked("3"), ...asked("4")].map(({ signal }) => signal?.aborted)).toEqual([
      true,
      true,
      true,
      true,
    ]);
  });

  it("tell once that the login has ended", async () => {
    await logIn(SERVER, { token: TOKEN });
    for (const column of ["3", "4"]) answers[column] = () => refusal(498);
    answers["MapServer"] = ({ parameters }) =>
      "token" in parameters
        ? { ...MAP, singleFusedMapCache: true, tileInfo: TILE_INFO }
        : refusal(499);
    const { errors } = await setup(undefined, TILED);
    expect(needed).toEqual([{ ...MISSING, reason: "ended" }]);
    expect(errors).toEqual([]);
  });

  it("tell once that the user may not see them", async () => {
    await logIn(SERVER, { token: TOKEN });
    for (const column of ["3", "4"]) answers[column] = () => refusal(403);
    const { pane } = await setup(undefined, TILED);
    expect(needed).toEqual([{ ...MISSING, reason: "denied" }]);
    expect(pane.querySelectorAll("img")).toHaveLength(0);
  });

  it("ask for one new token together", async () => {
    const tokens = [TOKEN, "second"];
    const token = vi.fn<() => string | undefined>(() => tokens.shift());
    for (const column of ["3", "4"]) {
      answers[column] = ({ parameters }) =>
        parameters["token"] === "second" ? png() : refusal(498);
    }
    await logIn(SERVER, { token });
    await setup(undefined, TILED);
    expect(token).toHaveBeenCalledTimes(2);
    expect(blobs).toHaveLength(4);
    expect(needed).toEqual([]);
  });

  it("can be missing", async () => {
    await logIn(SERVER, { token: TOKEN });
    answers["3"] = () => new Response("", { status: 404 });
    const { layer, pane, errors } = await setup(undefined, TILED);
    expect(layer.loginNeeded).toBeUndefined();
    expect(blobs).toHaveLength(2);
    expect(errors).toEqual([]);
    const images = [...pane.querySelectorAll("img")];
    for (const image of images) if (image.src) image.dispatchEvent(new Event("load"));
    await wait();
    expect(
      images.map(
        ({ src, classList }) => classList.contains("leaflet-tile-loaded") === (src !== ""),
      ),
    ).toEqual([true, true, true, true]);
    expect(pane.querySelectorAll(".leaflet-tile-loaded")).toHaveLength(2);
  });
});

describe("what a login leaves behind", () => {
  it("is not in the message of an error, even if the server repeats it", async () => {
    await logIn(SERVER, { token: TOKEN });
    answers["MapServer"] = () =>
      refusal(500, `Cannot open /x?token=${TOKEN}`, [encodeURIComponent(TOKEN)]);
    const { errors } = await setup();
    expect(errors).toHaveLength(1);
    expect(errors[0]).not.toContain("t0ken");
    expect(errors[0]).toContain("Cannot open");
  });
});

describe("the types of logins", () => {
  it("has the event on elements and the document", () => {
    const root = mount(`<leaflet-map></leaflet-map>`);
    document.addEventListener("leaflet-login-needed", ({ detail }) => {
      expectTypeOf(detail).toEqualTypeOf<LoginNeeded>();
    });
    new ArcGISMapLayerElement().addEventListener("leaflet-login-needed", ({ detail }) => {
      expectTypeOf(detail.reason).toEqualTypeOf<"missing" | "ended" | "denied">();
    });
    expect(query(root, "leaflet-map", HTMLElement)).toBeDefined();
  });

  it("has three ways to log in", () => {
    expectTypeOf<{ token: string }>().toExtend<Login>();
    expectTypeOf<{ token: () => Promise<string> }>().toExtend<Login>();
    expectTypeOf<{ username: string; password: string }>().toExtend<Login>();
    expectTypeOf<{ credentials: "include" }>().toExtend<Login>();
    expectTypeOf<{ username: string }>().not.toExtend<Login>();
  });
});
