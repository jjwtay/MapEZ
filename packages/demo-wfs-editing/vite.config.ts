import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultClientConditions, defineConfig, type Plugin } from "vite";

const file = (name: string): string => fileURLToPath(new URL(name, import.meta.url));
/** The worker loads this by its URL, so no page imports it. */
const featuresPlugin = file("app/src/features-plugin.ts");

/**
 * `@map-worker/features` and `@map-worker/wfs` are not on npm yet, so all of `@map-worker` comes from
 * a checkout beside this repository. Once they are, this and its plugin can go.
 */
const mapWorker = path.resolve(process.env["MAP_WORKER"] ?? file("../../../map-worker"));
if (!existsSync(path.join(mapWorker, "packages/wfs"))) {
  throw new Error(
    `There is no map-worker with packages/wfs in ${mapWorker}. Set MAP_WORKER to its folder.`,
  );
}
/** Vite only looks beside an importer that exists. Otherwise it takes an older one from this repository. */
const importer = path.join(mapWorker, "package.json");
const fromCheckout: Plugin = {
  name: "map-worker-checkout",
  enforce: "pre",
  resolveId(source, _importer, options) {
    return source.startsWith("@map-worker/")
      ? this.resolve(source, importer, { ...options, skipSelf: true })
      : undefined;
  },
};

export default defineConfig(({ command }) => ({
  base: "./",
  plugins: [fromCheckout],
  define: {
    "import.meta.env.VITE_FEATURES_PLUGIN": JSON.stringify(
      command === "serve" ? `/@fs${featuresPlugin}` : "./features-plugin.js",
    ),
  },
  resolve: {
    // Its sources need no build. A built page copies files of it as they are, so it has to have one.
    conditions:
      command === "serve"
        ? ["@map-worker/source", ...defaultClientConditions]
        : [...defaultClientConditions],
    alias: { "@mapez/leaflet-wc": file("../leaflet-wc/src/index.ts") },
  },
  server: { fs: { allow: [file("../.."), mapWorker] } },
  // Vite would bundle these from this repository, and would not find their workers.
  optimizeDeps: {
    include: ["leaflet"],
    exclude: ["core", "features", "wfs", "wms"].map((name) => `@map-worker/${name}`),
  },
  worker: { format: "es" },
  build: {
    target: "es2022",
    rolldownOptions: {
      input: { index: file("index.html"), "features-plugin": featuresPlugin },
      // The worker needs the default export of the plugin.
      preserveEntrySignatures: "strict",
      output: {
        entryFileNames: ({ name }) =>
          name === "features-plugin" ? "[name].js" : "assets/[name]-[hash].js",
      },
    },
  },
}));
