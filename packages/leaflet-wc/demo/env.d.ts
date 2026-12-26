/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The URL of the plugin that the polygons demo loads into its worker. See `vite.config.ts`. */
  readonly VITE_POLYGONS_PLUGIN: string;
}
