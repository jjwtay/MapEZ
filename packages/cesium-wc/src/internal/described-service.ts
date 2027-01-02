import { watchLogin } from "@mapez/arcgis-client";

/**
 * What a service of ArcGIS says about itself, for as long as the login for it is the same.
 *
 * @typeParam T - What it says.
 */
export class DescribedService<T> {
  readonly url: string;
  readonly #stopWatching: () => void;
  readonly #ask: (url: string) => Promise<T>;
  #loading: Promise<T> | undefined;

  /**
   * @param url - The address of the service.
   * @param ask - Asks it.
   * @param onLogin - Is told when there is another login. Another user can see something else.
   */
  constructor(url: string, ask: (url: string) => Promise<T>, onLogin: () => void) {
    this.url = url;
    this.#ask = ask;
    this.#stopWatching = watchLogin(url, () => {
      this.#loading = undefined;
      onLogin();
    });
  }

  /** Asks the service, unless it has answered already. */
  async load(): Promise<T> {
    const loading = (this.#loading ??= this.#ask(this.url));
    try {
      return await loading;
    } catch (error) {
      if (this.#loading === loading) {
        this.#loading = undefined;
      }
      throw error;
    }
  }

  /** Stops to care about logins. */
  close(): void {
    this.#stopWatching();
  }
}
