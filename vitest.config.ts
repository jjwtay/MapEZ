import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const source = (path: string): string =>
  fileURLToPath(new URL(`./packages/${path}`, import.meta.url));

export default defineConfig({
  resolve: {
    // One that begins with the name of another is before it.
    alias: {
      "@mapez/arcgis-client": source("arcgis-client/src/index.ts"),
      "@mapez/client-core": source("client-core/src/index.ts"),
      "@mapez/element-core": source("element-core/src/index.ts"),
      "@mapez/feature-canvas": source("feature-canvas/src/index.ts"),
      "@mapez/geometry": source("geometry/src/index.ts"),
      "@mapez/interactions": source("interactions/src/index.ts"),
      "@mapez/mapi-cesium-worker": source("mapi-cesium-worker/src/index.ts"),
      "@mapez/mapi": source("mapi/src/index.ts"),
      "@mapez/wms-client/gml": source("wms-client/src/gml.ts"),
      "@mapez/wms-client": source("wms-client/src/index.ts"),
      "@mapez/wmts-client": source("wmts-client/src/index.ts"),
    },
  },
  test: {
    include: ["packages/*/tests/**/*.test.ts", "scripts/tests/**/*.test.ts"],
    setupFiles: ["packages/leaflet-wc/tests/setup.ts"],
    typecheck: {
      enabled: true,
      include: ["packages/*/tests/**/*.test.ts", "scripts/tests/**/*.test.ts"],
      tsconfig: "./tsconfig.json",
    },
  },
});
