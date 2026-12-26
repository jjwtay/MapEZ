/** Shared public types of @mapez/demo-reports-plugin. */

/** Something reported at a place. */
export interface Report {
  readonly lat: number;
  readonly lng: number;
  /** A color of CSS, such as `#ff0000`. */
  readonly color: string;
  /** When it was, in milliseconds since 1970. */
  readonly timestamp: number;
}

/** What the plugin and the main thread say to each other. */
export interface ReportsContract {
  readonly options: {
    /** The `Name` of the layer. */
    readonly name: string;
  };
  readonly messages:
    | { readonly type: "reports:add"; readonly report: Report }
    /** Adds them with one `outdated` event, instead of one for each. */
    | { readonly type: "reports:add-many"; readonly reports: readonly Report[] }
    | { readonly type: "reports:clear" };
  readonly requests: Readonly<Record<never, never>>;
  readonly events: never;
  /** The newest report whose square is at the pixel. */
  readonly info: { readonly "application/json": Report };
}
