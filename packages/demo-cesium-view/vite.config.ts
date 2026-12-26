import { cpSync, createReadStream, existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const file = (name: string): string => fileURLToPath(new URL(name, import.meta.url));
/** The worker loads these by their URL, so no page imports them. */
const inWorker = {
  "kml-plugin": file("app/src/kml-plugin.ts"),
  "view-server": file("app/src/view-server.ts"),
};
const cesium = path.join(
  path.dirname(createRequire(import.meta.url).resolve("cesium/package.json")),
  "Build/Cesium",
);
const TYPES: Readonly<Record<string, string>> = {
  ".js": "text/javascript",
  ".json": "application/json",
  ".css": "text/css",
  ".wasm": "application/wasm",
};

/** Cesium loads its workers and pictures by their URL, from `cesium/`. */
const cesiumFiles: Plugin = {
  name: "cesium-files",
  configureServer(server) {
    server.middlewares.use("/cesium", (request, response, next) => {
      const name = path.join(cesium, new URL(request.url ?? "", "http://localhost").pathname);
      if (!name.startsWith(cesium) || !existsSync(name)) {
        next();
        return;
      }
      response.setHeader("content-type", TYPES[path.extname(name)] ?? "application/octet-stream");
      createReadStream(name).pipe(response);
    });
  },
  writeBundle({ dir }) {
    for (const part of ["Assets", "ThirdParty", "Workers"]) {
      cpSync(path.join(cesium, part), path.join(dir ?? "dist", "cesium", part), {
        recursive: true,
      });
    }
  },
};

export default defineConfig(({ command }) => {
  const urlOf = (name: keyof typeof inWorker): string =>
    JSON.stringify(command === "serve" ? `/@fs${inWorker[name]}` : `./${name}.js`);
  return {
    base: "./",
    plugins: [cesiumFiles],
    define: {
      CESIUM_BASE_URL: JSON.stringify("./cesium/"),
      "import.meta.env.VITE_KML_PLUGIN": urlOf("kml-plugin"),
      "import.meta.env.VITE_VIEW_SERVER": urlOf("view-server"),
    },
    // The packages of this repository are read from their sources, so they need no build.
    resolve: {
      alias: [
        {
          find: "@mapez/mapi-cesium-worker",
          replacement: file("../mapi-cesium-worker/src/index.ts"),
        },
        { find: "@mapez/mapi", replacement: file("../mapi/src/index.ts") },
        // `cesium` also has the widgets, which cannot be loaded in a worker. This is its mathematics.
        { find: /^cesium$/, replacement: "@cesium/core" },
      ],
    },
    // The worker of the core is a file beside it. The rest is only found late, in the plugin.
    optimizeDeps: {
      exclude: ["@map-worker/core"],
      include: [
        "@cesium/core",
        "@cesium/engine",
        "@cesium/widgets",
        "@kml-ts/parser",
        "@xmlez/adapter-sax",
      ],
    },
    worker: { format: "es" },
    build: {
      target: "es2022",
      chunkSizeWarningLimit: 6000,
      rolldownOptions: {
        input: { index: file("index.html"), ...inWorker },
        // The worker needs the default export of the plugin.
        preserveEntrySignatures: "strict",
        output: {
          entryFileNames: ({ name }) =>
            name in inWorker ? "[name].js" : "assets/[name]-[hash].js",
        },
      },
    },
  };
});
