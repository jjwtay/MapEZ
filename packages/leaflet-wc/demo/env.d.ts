/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The URL of the plugin that the reports demo loads into its worker. See `vite.config.ts`. */
  readonly VITE_REPORTS_PLUGIN: string;
}
