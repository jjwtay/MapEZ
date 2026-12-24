import { defineConfig } from "vite";

const page = (name: string): string => new URL(name, import.meta.url).pathname;

/** The pages of the demo. Without this, only `index.html` is built. */
export default defineConfig({
  build: { rollupOptions: { input: [page("index.html"), page("wms.html")] } },
});
