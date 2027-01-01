/** Why a layer needs a login: see {@link LoginNeeded}. */
export type LoginReason = "missing" | "ended" | "denied";

/** What a layer says when its server wants a login, in the event `leaflet-login-needed`. */
export interface LoginNeeded {
  /** The address of the server, to give to {@link logIn}. */
  readonly server: string;
  /**
   * Why: there is no login yet (`missing`), the server does not accept it or not any more (`ended`),
   * or the user who is logged in may not see the layer (`denied`).
   */
  readonly reason: LoginReason;
}

declare global {
  interface GlobalEventHandlersEventMap {
    "leaflet-login-needed": CustomEvent<LoginNeeded>;
  }
}

/** A request with a login. */
export interface SignedRequest {
  readonly url: string;
  readonly init: RequestInit;
  /** What must not be in any message. */
  readonly secret: string | undefined;
}

/** What goes along with the requests to a server. */
export interface Access {
  /** Adds the login to a request, or gives `undefined` when there is none for now. */
  sign(url: string): Promise<SignedRequest | undefined>;
  /** Is told that the server did not accept a request. Says whether another try can be different. */
  renew(refused: SignedRequest): boolean;
}

interface Login {
  /** `undefined` when the server does not accept it any more. */
  readonly access: Access | undefined;
}

/** An address without its query, in a form to compare. ArcGIS does not care about the case. */
function keyOf(address: string): string {
  const { origin, pathname } = new URL(address, document.baseURI);
  return (origin + pathname).replace(/\/+$/, "").toLowerCase();
}

const isIn = (key: string, server: string): boolean =>
  key === server || key.startsWith(`${server}/`);

/** The logins of a page, by the address of their servers. They are only in memory. */
class Logins {
  readonly #logins = new Map<string, Login>();
  readonly #attempts = new Map<string, symbol>();
  readonly #listeners = new Set<(server: string) => void>();

  /**
   * The login for an address: that of the server, or of a part of it if there is one. One that has
   * ended only counts when there is no other.
   */
  find(address: string): Login | undefined {
    const key = keyOf(address);
    let nearest = "";
    let found: Login | undefined;
    for (const [server, login] of this.#logins) {
      const isBetter = found?.access
        ? login.access && server.length > nearest.length
        : login.access || !found;
      if (isIn(key, server) && isBetter) {
        nearest = server;
        found = login;
      }
    }
    return found;
  }

  /** Begins to log in, which takes the place of all that has begun before. */
  begin(server: string): symbol {
    const attempt = Symbol("login");
    this.#attempts.set(keyOf(server), attempt);
    return attempt;
  }

  /** Logs in, unless something else has happened since it began. */
  complete(server: string, attempt: symbol, access: Access): boolean {
    const key = keyOf(server);
    if (this.#attempts.get(key) !== attempt) {
      return false;
    }
    this.#set(key, { access });
    return true;
  }

  /** Ends a login that the server does not accept, if it is still that of its server. */
  end(login: Login): void {
    for (const [key, current] of this.#logins) {
      if (current === login) {
        this.#set(key, { access: undefined });
      }
    }
  }

  delete(server: string): void {
    const key = keyOf(server);
    this.#attempts.delete(key);
    if (this.#logins.delete(key)) {
      this.#tell(key);
    }
  }

  /**
   * Listens to each change of the login for an address.
   *
   * @returns Stops it.
   */
  watch(address: string, listener: () => void): () => void {
    const key = keyOf(address);
    const onChange = (server: string): void => {
      if (isIn(key, server)) {
        listener();
      }
    };
    this.#listeners.add(onChange);
    return () => this.#listeners.delete(onChange);
  }

  #set(key: string, login: Login): void {
    this.#logins.set(key, login);
    this.#tell(key);
  }

  #tell(key: string): void {
    for (const listener of this.#listeners) {
      listener(key);
    }
  }
}

/** Where the page has its logins. All copies of this library on a page have the same symbol. */
const KEY: unique symbol = Symbol.for("@mapez/leaflet-wc/logins");

const isLogins = (value: unknown): value is Logins =>
  typeof value === "object" && value !== null && "find" in value && "watch" in value;

/** The logins of the page. */
export function loginsOfPage(): Logins {
  const existing: unknown = Reflect.get(globalThis, KEY);
  if (isLogins(existing)) {
    return existing;
  }
  const logins = new Logins();
  Object.defineProperty(globalThis, KEY, { value: logins });
  return logins;
}
