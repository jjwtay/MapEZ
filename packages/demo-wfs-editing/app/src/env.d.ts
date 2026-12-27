interface ImportMetaEnv {
  /** The URL of the module of the features plugin, which the worker loads. */
  readonly VITE_FEATURES_PLUGIN: string;
  /** The URL of the module of the polygons plugin, which draws the districts. */
  readonly VITE_POLYGONS_PLUGIN: string;
}
