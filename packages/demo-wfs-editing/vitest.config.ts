import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The tests are `*.spec.ts`, so that the run of the whole repository does not need this demo.
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  test: { include: ["app/tests/*.spec.ts"] },
});
