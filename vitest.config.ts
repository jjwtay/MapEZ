import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@mapez/demo-polygons-plugin": fileURLToPath(
        new URL("./packages/demo-polygons-plugin/src/index.ts", import.meta.url),
      ),
      "@mapez/leaflet-proj4": fileURLToPath(
        new URL("./packages/leaflet-proj4/src/index.ts", import.meta.url),
      ),
      "@mapez/mapi-proj4": fileURLToPath(
        new URL("./packages/mapi-proj4/src/index.ts", import.meta.url),
      ),
      "@mapez/mapi-cesium-worker": fileURLToPath(
        new URL("./packages/mapi-cesium-worker/src/index.ts", import.meta.url),
      ),
      "@mapez/mapi": fileURLToPath(new URL("./packages/mapi/src/index.ts", import.meta.url)),
    },
  },
  test: {
    include: ["packages/*/tests/**/*.test.ts"],
    setupFiles: ["packages/leaflet-wc/tests/setup.ts"],
    typecheck: {
      enabled: true,
      include: ["packages/*/tests/**/*.test.ts"],
      tsconfig: "./tsconfig.json",
    },
  },
});
