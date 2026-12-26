import { defineConfig } from "vite";

const page = (name: string): string => new URL(name, import.meta.url).pathname;

/** The worker loads this module by its URL, so no page imports it. */
const reportsPlugin = page("../../demo-reports-plugin/src/index.ts");

/** The pages of the demo. Without this, only `index.html` is built. */
export default defineConfig(({ command }) => ({
  define: {
    "import.meta.env.VITE_REPORTS_PLUGIN": JSON.stringify(
      command === "serve" ? `/@fs${reportsPlugin}` : "./reports-plugin.js",
    ),
  },
  // Its worker is a file beside it, which Vite would not find in its bundle of dependencies.
  optimizeDeps: { exclude: ["@wms-ts/worker"] },
  worker: { format: "es" },
  build: {
    target: "es2022",
    rollupOptions: {
      input: {
        index: page("index.html"),
        wms: page("wms.html"),
        reports: page("reports.html"),
        "reports-plugin": reportsPlugin,
      },
      // The worker needs the default export of the plugin.
      preserveEntrySignatures: "strict",
      output: {
        entryFileNames: ({ name }) =>
          name === "reports-plugin" ? "[name].js" : "assets/[name]-[hash].js",
      },
    },
  },
}));
