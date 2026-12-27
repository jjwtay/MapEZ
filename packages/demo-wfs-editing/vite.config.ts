import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const file = (name: string): string => fileURLToPath(new URL(name, import.meta.url));
/** The worker loads these by their URL, so no page imports them. */
const inWorker = {
  "features-plugin": file("app/src/features-plugin.ts"),
  "polygons-plugin": file("../demo-polygons-plugin/src/index.ts"),
};

export default defineConfig(({ command }) => {
  const urlOf = (name: keyof typeof inWorker): string =>
    JSON.stringify(command === "serve" ? `/@fs${inWorker[name]}` : `./${name}.js`);
  return {
    base: "./",
    define: {
      "import.meta.env.VITE_FEATURES_PLUGIN": urlOf("features-plugin"),
      "import.meta.env.VITE_POLYGONS_PLUGIN": urlOf("polygons-plugin"),
    },
    // The packages of this repository are read from their sources, so they need no build.
    resolve: {
      alias: {
        "@mapez/leaflet-wc": file("../leaflet-wc/src/index.ts"),
        "@mapez/mapi-proj4": file("../mapi-proj4/src/index.ts"),
        "@mapez/mapi": file("../mapi/src/index.ts"),
      },
    },
    // The workers of `@map-worker` are files beside its modules, which Vite would not find in its
    // bundle of dependencies. It finds `proj4` late, in the plugin, and would load the page again.
    optimizeDeps: {
      include: ["leaflet", "proj4"],
      exclude: ["core", "features", "wfs", "wms"].map((name) => `@map-worker/${name}`),
    },
    worker: { format: "es" },
    build: {
      target: "es2022",
      rolldownOptions: {
        input: { index: file("index.html"), ...inWorker },
        // The worker needs the default exports of the plugins.
        preserveEntrySignatures: "strict",
        output: {
          entryFileNames: ({ name }) =>
            name in inWorker ? "[name].js" : "assets/[name]-[hash].js",
        },
      },
    },
  };
});
