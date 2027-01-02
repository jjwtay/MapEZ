import { type ArcGISService, loadService, watchLogin } from "@mapez/arcgis-client";

/** What a service of ArcGIS says about itself, for as long as the login for it is the same. */
export class DescribedService {
  readonly url: string;
  readonly #stopWatching: () => void;
  #loading: Promise<ArcGISService> | undefined;

  /**
   * @param url - The address of the service.
   * @param onLogin - Is told when there is another login. Another user can see something else.
   */
  constructor(url: string, onLogin: () => void) {
    this.url = url;
    this.#stopWatching = watchLogin(url, () => {
      this.#loading = undefined;
      onLogin();
    });
  }

  /** Asks the service, unless it has answered already. */
  async load(): Promise<ArcGISService> {
    const loading = (this.#loading ??= loadService(this.url));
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
