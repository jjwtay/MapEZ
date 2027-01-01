import { errorIn, parse, serverOf, serviceUrl } from "../arcgis/service.js";
import { isRecord } from "../is-record.js";
import { type Access, loginsOfPage } from "./logins.js";

/** A token, or a function that gives one. */
export interface TokenLogin {
  /**
   * The token, or a function that gives one, such as of a login with OAuth. The function is called
   * when the first layer needs a token, and again when the server does not accept it any more. It can
   * give `undefined` as long as there is none.
   */
  readonly token: string | (() => string | undefined | Promise<string | undefined>);
}

/** A username and a password. */
export interface PasswordLogin {
  /** The name of the user. */
  readonly username: string;
  /** The password. It is not kept when the server gives a token for it. */
  readonly password: string;
  /**
   * How long the login should last, in minutes, for a server with tokens. The server has the last
   * word, and decides alone without it. An hour is usual.
   */
  readonly minutes?: number;
}

/** What the browser has for the server, such as a cookie or the login of Windows. */
export interface BrowserLogin {
  /** As for `fetch`. */
  readonly credentials: "include";
}

/** How to log in to a server. */
export type Login = TokenLogin | PasswordLogin | BrowserLogin;

// What goes along with requests -------------------------------------------

function tokenAccess(given: TokenLogin["token"]): Access {
  /** The question for a token, which all requests share. */
  let asked: Promise<string | undefined> | undefined;
  /** The answer to it. */
  let current: string | undefined;
  const give = async (): Promise<string | undefined> =>
    typeof given === "string" ? given : given();
  const ask = async (): Promise<string | undefined> => {
    current = undefined;
    try {
      current = await give();
    } finally {
      if (!current) {
        asked = undefined;
      }
    }
    return current;
  };
  return {
    async sign(url) {
      asked ??= ask();
      const token = await asked;
      return token
        ? {
            url: serviceUrl(url, "", { token }),
            // A token can be bound to the page that it is used by, which a page can hide.
            init: { referrerPolicy: "strict-origin-when-cross-origin" },
            secret: token,
          }
        : undefined;
    },
    renew({ secret }) {
      if (typeof given === "string") {
        return false;
      }
      // Another request can have asked for a new one already.
      if (secret === current) {
        asked = undefined;
      }
      return true;
    },
  };
}

const fixedAccess = (init: RequestInit, secret?: string): Access => ({
  sign: async (url) => ({ url, init, secret }),
  renew: () => false,
});

// Logging in with a password ------------------------------------------------

/**
 * Asks an ArcGIS server where it gives tokens.
 *
 * @returns The address, or `undefined` when it wants the password with each request.
 */
async function tokenServiceOf(server: string): Promise<URL | undefined> {
  let response: Response;
  try {
    response = await fetch(serviceUrl(server, "/rest/info", { f: "json" }));
  } catch {
    // A server that wants a login for everything can forget to let other origins read that.
    return undefined;
  }
  if (response.status === 401) {
    return undefined;
  }
  const info = response.ok ? parse(await response.text()) : undefined;
  if (!isRecord(info) || errorIn(info)) {
    throw new Error(`There is no ArcGIS server at ${server}`);
  }
  const { authInfo } = info;
  if (!isRecord(authInfo) || authInfo["isTokenBasedSecurity"] !== true) {
    return undefined;
  }
  const { tokenServicesUrl } = authInfo;
  const url = new URL(
    typeof tokenServicesUrl === "string" ? tokenServicesUrl : "tokens",
    `${server}/`,
  );
  // Old servers name the address without encryption, which a password must not go to.
  if (new URL(server).protocol === "https:") {
    url.protocol = "https:";
  }
  if (!/\/generatetoken$/i.test(url.pathname)) {
    url.pathname = `${url.pathname.replace(/\/+$/, "")}/generateToken`;
  }
  return url;
}

async function tokenFor(service: URL, login: PasswordLogin): Promise<string> {
  const { username, password, minutes } = login;
  const response = await fetch(service.href, {
    method: "POST",
    body: new URLSearchParams({
      username,
      password,
      // Binds the token to this page, so that it is of no use elsewhere.
      client: "referer",
      referer: location.origin,
      ...(minutes !== undefined && { expiration: String(minutes) }),
      f: "json",
    }),
  });
  const answer = parse(await response.text());
  const error = errorIn(answer);
  if (error) {
    throw error;
  }
  const token = isRecord(answer) ? answer["token"] : undefined;
  if (typeof token !== "string") {
    throw new Error(`The server gives no token (HTTP status ${response.status})`);
  }
  return token;
}

async function passwordAccess(address: string, login: PasswordLogin): Promise<Access> {
  const server = serverOf(address);
  const service = await tokenServiceOf(server);
  if (service) {
    return tokenAccess(await tokenFor(service, login));
  }
  const bytes = new TextEncoder().encode(`${login.username}:${login.password}`);
  const secret = btoa(String.fromCodePoint(...bytes));
  const init = { headers: { Authorization: `Basic ${secret}` } };
  const response = await fetch(serviceUrl(server, "/rest/info", { f: "json" }), init);
  if (!response.ok) {
    throw new Error(`The server does not accept the login (HTTP status ${response.status})`);
  }
  return fixedAccess(init, secret);
}

const accessFor = async (server: string, login: Login): Promise<Access> => {
  if ("token" in login) {
    return tokenAccess(login.token);
  }
  return "credentials" in login
    ? fixedAccess({ credentials: login.credentials })
    : passwordAccess(server, login);
};

/**
 * Logs in to a server. All layers of the page that are on this server then load again with the
 * login, and those that are added later have it from the start.
 *
 * Works for the layers of ArcGIS. Call it when the user wants to, such as from a form. The event
 * `leaflet-login-needed` tells that a layer needs it.
 *
 * The login is only in the memory of the page, and ends when that is closed. A password is exchanged
 * for a token if the server has those, and then forgotten. Otherwise it goes along with each request
 * to the server, which has to allow the header `Authorization` from other origins.
 *
 * @param server - The address of the server, as in the event, or of a service for a login of its own.
 * @param login - A token, a username and a password, or what the browser has.
 * @throws When the server does not accept the username and the password, or cannot be asked. The promise is rejected, and nothing has changed. A token is only tried by the layers.
 *
 * @example
 * ```ts
 * map.addEventListener("leaflet-login-needed", (event) => {
 *   event.preventDefault();
 *   showLoginForm(async (username, password) => {
 *     await logIn(event.detail.server, { username, password });
 *   });
 * });
 * ```
 */
export async function logIn(server: string, login: Login): Promise<void> {
  const logins = loginsOfPage();
  const attempt = logins.begin(server);
  const access = await accessFor(server, login);
  if (!logins.complete(server, attempt, access)) {
    throw new DOMException("Another login or logOut came first", "AbortError");
  }
}

/**
 * Logs out of a server. Its layers forget what they show, and load again without a login.
 *
 * @param server - The address that was given to {@link logIn}.
 *
 * @example
 * ```ts
 * logOut("https://gis.example/arcgis");
 * ```
 */
export function logOut(server: string): void {
  loginsOfPage().delete(server);
}
