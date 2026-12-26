import { defineConfig } from "vite";

const page = (name: string): string => new URL(name, import.meta.url).pathname;

/** The worker loads this module by its URL, so no page imports it. */
const polygonsPlugin = page("../../demo-polygons-plugin/src/index.ts");

/** The pages of the demo. Without this, only `index.html` is built. */
export default defineConfig(({ command }) => ({
  define: {
    "import.meta.env.VITE_POLYGONS_PLUGIN": JSON.stringify(
      command === "serve" ? `/@fs${polygonsPlugin}` : "./polygons-plugin.js",
    ),
  },
  // The packages of this repository are read from their sources, so they need no build.
  resolve: {
    alias: {
      "@mapez/leaflet-proj4": page("../../leaflet-proj4/src/index.ts"),
      "@mapez/mapi-proj4": page("../../mapi-proj4/src/index.ts"),
      "@mapez/mapi": page("../../mapi/src/index.ts"),
    },
  },
  // The worker of `@map-worker/core`, and those of its protocols, are files beside them, which Vite would not find in its bundle
  // of dependencies. It finds `proj4` late, in the plugin, and would load the page again.
  optimizeDeps: {
    exclude: ["@map-worker/core", "@map-worker/wms", "@map-worker/xyz"],
    include: ["proj4"],
  },
  worker: { format: "es" },
  build: {
    target: "es2022",
    rollupOptions: {
      input: {
        index: page("index.html"),
        wms: page("wms.html"),
        polygons: page("polygons.html"),
        "polygons-plugin": polygonsPlugin,
      },
      // The worker needs the default export of the plugin.
      preserveEntrySignatures: "strict",
      output: {
        entryFileNames: ({ name }) =>
          name === "polygons-plugin" ? "[name].js" : "assets/[name]-[hash].js",
      },
    },
  },
}));
