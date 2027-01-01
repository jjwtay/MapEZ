// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  hasLogin,
  loadImage,
  loadService,
  type Login,
  type LoginReason,
  logIn,
  logOut,
  RefusedError,
  watchLogin,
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
  useServer,
} from "./server.js";

const TOKEN = "t0ken/+=";
const ME = { username: "jo", password: "pa ss&wörd" };
const INFO = { authInfo: { isTokenBasedSecurity: true, tokenServicesUrl: `${SERVER}/tokens/` } };

/** The tokens that the server accepts. */
const valid = new Set<string>();

const secured =
  (answer: () => unknown) =>
  ({ parameters: { token } }: Ask): unknown => {
    if (token === undefined) return refusal(499, "Token Required");
    return valid.has(token) ? answer() : refusal(498, `Invalid Token ${token}`);
  };

useServer({
  MapServer: secured(() => ({ capabilities: "Map" })),
  export: secured(png),
  info: () => INFO,
  generateToken: () => ({ token: TOKEN }),
});

beforeEach(() => {
  valid.clear();
  valid.add(TOKEN);
});
afterEach(() => {
  for (const server of [SERVER, MAP]) logOut(server);
});

/** Why a request is refused, or the message of another error. */
const refused = async (asking: Promise<unknown> = loadService(MAP)): Promise<unknown> => {
  try {
    await asking;
    return "no error";
  } catch (error) {
    return error instanceof RefusedError ? error.reason : String(error);
  }
};
const headerOf = ({ init }: Ask): string | null => new Headers(init.headers).get("authorization");

describe("a server that needs a login", () => {
  it("is known by its errors and its HTTP status", async () => {
    expectTypeOf<RefusedError["reason"]>().toEqualTypeOf<LoginReason>();
    expect(await refused()).toBe("missing");
    expect(await refused(loadImage(`${MAP}/export`))).toBe("missing");
    answers["MapServer"] = () => new Response("", { status: 401 });
    expect(await refused()).toBe("missing");
    answers["MapServer"] = () => new Response("", { status: 403 });
    expect(await refused()).toContain("403");
    answers["MapServer"] = () => Response.json(refusal(403), { status: 403 });
    expect(await refused()).toBe("missing");
  });
});

describe("logIn", () => {
  it("goes along with each request to the server", async () => {
    await logIn(SERVER, { token: TOKEN });
    await loadService(`${MAP}?key=k`);
    await loadImage(`${MAP}/export`);
    expect(last("MapServer")).toEqual({ key: "k", f: "json", token: TOKEN });
    expect(last("export")["token"]).toBe(TOKEN);
    expect(asks[0]?.init.referrerPolicy).toBe("strict-origin-when-cross-origin");
    await refused(loadService("https://other.example/arcgis/rest/services/A/MapServer"));
    expect(last("MapServer")).not.toHaveProperty("token");
  });

  it("is told to those who watch an address, until they stop", async () => {
    const listener = vi.fn<() => void>();
    const other = vi.fn<() => void>();
    const stop = watchLogin(MAP, listener);
    const stopOther = watchLogin("https://gis.example/arcgis2/rest", other);
    await logIn(`${SERVER.toUpperCase().replace("HTTPS", "https")}/`, { token: TOKEN });
    expect(listener).toHaveBeenCalledOnce();
    logOut(SERVER);
    expect(listener).toHaveBeenCalledTimes(2);
    logOut(SERVER);
    stop();
    await logIn(SERVER, { token: TOKEN });
    expect(listener).toHaveBeenCalledTimes(2);
    expect(other).not.toHaveBeenCalled();
    stopOther();
  });

  it("takes the login that is nearest to the service, as long as it is accepted", async () => {
    valid.add("mine");
    await logIn(MAP, { token: "mine" });
    await logIn(SERVER, { token: TOKEN });
    await loadService(MAP);
    expect(last("MapServer")["token"]).toBe("mine");
    valid.delete("mine");
    expect(await refused()).toBe("ended");
    await loadService(MAP);
    expect(last("MapServer")["token"]).toBe(TOKEN);
  });

  it("says whether there is one for an address, which an image cannot send", async () => {
    const tile = `${MAP}/tile/0/0/0`;
    expect(hasLogin(tile)).toBe(false);
    await logIn(SERVER, { token: "bad" });
    expect(hasLogin(tile)).toBe(true);
    expect(hasLogin("https://other.example/tile/0/0/0")).toBe(false);
    expect(await refused()).toBe("ended");
    expect(hasLogin(tile)).toBe(false);
  });

  it("is for all copies of this library on the page", async () => {
    vi.resetModules();
    const copy = await import("../src/index.js");
    expect(copy.logIn).not.toBe(logIn);
    await copy.logIn(SERVER, { token: TOKEN });
    expect(await refused()).toBe("no error");
  });

  it("asks a function for a token, and once more when it is not accepted", async () => {
    const tokens = [TOKEN, "second", "third"];
    const token = vi.fn<() => Promise<string | undefined>>(async () => tokens.shift());
    await logIn(SERVER, { token });
    await Promise.all([loadService(MAP), loadService(MAP)]);
    expect(token).toHaveBeenCalledOnce();
    valid.clear();
    valid.add("second");
    await Promise.all([loadService(MAP), loadService(MAP)]);
    expect(token).toHaveBeenCalledTimes(2);
    valid.clear();
    expect(await refused()).toBe("ended");
    expect(token).toHaveBeenCalledTimes(3);
    expect(await refused()).toBe("ended");
    expect(token).toHaveBeenCalledTimes(3);
  });

  it("can have no token for now", async () => {
    const token = vi.fn<() => string | undefined>(() => undefined);
    await logIn(SERVER, { token });
    expect(await refused()).toBe("missing");
    token.mockReturnValue(TOKEN);
    expect(await refused()).toBe("no error");
  });

  it("says when the user may not see something", async () => {
    answers["MapServer"] = () => refusal(403, "Not for you");
    await logIn(SERVER, { token: TOKEN });
    expect(await refused()).toBe("denied");
    expect(await refused()).toBe("denied");
  });

  it("does not have the login in a message, even if the server repeats it", async () => {
    await logIn(SERVER, { token: TOKEN });
    answers["MapServer"] = () => refusal(500, `Bad ${TOKEN} ${encodeURIComponent(TOKEN)}`);
    const message = await refused();
    expect(message).toContain("Bad … …");
    expect(message).not.toContain(TOKEN);
  });

  it("can be that of the browser", async () => {
    answers["MapServer"] = () => ({});
    await logIn(SERVER, { credentials: "include" });
    await loadService(MAP);
    expect(asks[0]?.init.credentials).toBe("include");
  });

  it("has three ways", () => {
    expectTypeOf({ token: "t" }).toExtend<Login>();
    expectTypeOf({ token: async () => undefined }).toExtend<Login>();
    expectTypeOf({ username: "a", password: "b", minutes: 5 }).toExtend<Login>();
    expectTypeOf({ credentials: "include" as const }).toExtend<Login>();
    expectTypeOf({ username: "a" }).not.toExtend<Login>();
  });
});

describe("a username and a password", () => {
  it("are exchanged for a token, never without encryption", async () => {
    const tokenServicesUrl = "http://gis.example/arcgis/tokens";
    answers["info"] = () => ({ authInfo: { isTokenBasedSecurity: true, tokenServicesUrl } });
    await logIn(SERVER, { ...ME, minutes: 30 });
    const [ask] = asked("generateToken");
    expect(ask?.url.href).toBe(`${SERVER}/tokens/generateToken`);
    expect(ask?.init.method).toBe("POST");
    expect(Object.fromEntries(new URLSearchParams(String(ask?.init.body)))).toEqual({
      ...ME,
      client: "referer",
      referer: location.origin,
      expiration: "30",
      f: "json",
    });
    await loadService(MAP);
    expect(last("MapServer")["token"]).toBe(TOKEN);
  });

  it("go along with each request when the server has no tokens", async () => {
    answers["info"] = (ask) => (headerOf(ask) ? INFO : new Response("", { status: 401 }));
    answers["MapServer"] = () => ({});
    await logIn(SERVER, ME);
    await loadService(MAP);
    const bytes = new TextEncoder().encode(`${ME.username}:${ME.password}`);
    const header = `Basic ${btoa(String.fromCodePoint(...bytes))}`;
    expect(asks.map(headerOf)).toEqual([null, header, header]);
  });

  it("are rejected when the server does not accept them", async () => {
    answers["generateToken"] = () => refusal(400, "Unable to generate token.");
    expect(await refused(logIn(SERVER, ME))).toContain("Unable to generate token.");
    answers["generateToken"] = () => ({});
    expect(await refused(logIn(SERVER, ME))).toContain("no token");
    answers["info"] = () => new Response("", { status: 401 });
    expect(await refused(logIn(SERVER, ME))).toContain("401");
    answers["info"] = () => new Response("<html></html>");
    expect(await refused(logIn(SERVER, ME))).toContain(`no ArcGIS server at ${SERVER}`);
    expect(await refused()).toBe("missing");
  });

  it("do not log in any more after a logOut", async () => {
    const finish: ((answer: unknown) => void)[] = [];
    const asking = new Promise<void>((resolve) => {
      answers["generateToken"] = () =>
        new Promise((answer) => {
          finish.push(answer);
          resolve();
        });
    });
    const login = refused(logIn(SERVER, ME));
    await asking;
    logOut(SERVER);
    finish[0]?.({ token: TOKEN });
    expect(await login).toContain("AbortError");
    expect(await refused()).toBe("missing");
  });
});
