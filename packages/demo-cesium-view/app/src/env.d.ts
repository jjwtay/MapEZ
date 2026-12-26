interface ImportMetaEnv {
  /** The URL of the module of the KML plugin, which the worker loads. */
  readonly VITE_KML_PLUGIN: string;
  /** The URL of the half of the view protocol that runs in the worker. */
  readonly VITE_VIEW_SERVER: string;
}
