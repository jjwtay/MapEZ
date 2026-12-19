import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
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
