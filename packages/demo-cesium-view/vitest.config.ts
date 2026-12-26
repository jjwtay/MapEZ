import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const file = (name: string): string => fileURLToPath(new URL(name, import.meta.url));

// The tests are `*.spec.ts`, so that the run of the whole repository does not need this demo.
export default defineConfig({
  root: file("."),
  resolve: {
    alias: {
      "@mapez/mapi-cesium-worker": file("../mapi-cesium-worker/src/index.ts"),
      "@mapez/mapi": file("../mapi/src/index.ts"),
    },
  },
  test: { include: ["app/tests/*.spec.ts"] },
});
