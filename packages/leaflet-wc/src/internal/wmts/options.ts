// The types for React have this file too, so it does not import the packages that only WMTS needs.

/** Values by name, such as of parameters. */
export type Values = Readonly<Record<string, string | number | boolean>>;

/** What to show of a server. Without the rest, it is what the server has first. */
export interface WMTSOptions {
  readonly layer: string;
  readonly layerStyle?: string | undefined;
  readonly format?: string | undefined;
  readonly matrixSet?: string | undefined;
  readonly dimensions?: Values | undefined;
  /** Other parameters of all requests. */
  readonly params?: Values | undefined;
}
