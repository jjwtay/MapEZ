import { type LoginNeeded, type LoginReason, serverOf } from "@mapez/arcgis-client";

/** An element for something that can want a login. */
type ServerElement = HTMLElement & { readonly url: string | undefined };

/** What an element knows of the login that its server wants. */
export class LoginNeeds {
  readonly #element: ServerElement;
  /** Why the element shows nothing, if that is because it needs a login. */
  reason: LoginReason | undefined;

  constructor(element: ServerElement) {
    this.#element = element;
  }

  #of(reason: LoginReason): LoginNeeded {
    return { server: serverOf(this.#element.url ?? ""), reason };
  }

  /** The login that the element waits for. */
  get current(): LoginNeeded | undefined {
    return this.reason && this.#of(this.reason);
  }

  /** Tells that the server wants a login. Says whether somebody takes care of it. */
  tell(reason: LoginReason): boolean {
    return !this.#element.dispatchEvent(
      new CustomEvent("cesium-login-needed", {
        detail: this.#of(reason),
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
  }
}
