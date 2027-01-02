/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";

/** What they may use. Nothing of it knows a map library. */
const ALLOWED = /^(\.|@mapez\/(client-core|mapi)$|@(gml|wms|wmts)-ts\/|@xmlez\/)/;

/** All files of them. A library that is missing in `package.json` could still be found. */
const files: Readonly<Record<string, string>> = import.meta.glob(
  [
    "/packages/{client-core,*-client,feature-canvas,interactions,element-core}/src/**/*.ts",
    "/packages/{client-core,*-client,feature-canvas,interactions,element-core}/package.json",
  ],
  { query: "?raw", import: "default", eager: true },
);

const filesOf = (name: string, end: string): readonly string[] =>
  Object.entries(files).flatMap(([path, text]) =>
    path.startsWith(`/packages/${name}/`) && path.endsWith(end) ? [text] : [],
  );

const importsOf = (text: string): readonly string[] =>
  [...text.matchAll(/^[^*\n]*(?:\bfrom|\bimport|import\()\s*"([^"]+)"/gm)].map(
    ([, from = ""]) => from,
  );

describe("the packages for any map library", () => {
  it.each([
    "client-core",
    "arcgis-client",
    "wms-client",
    "wmts-client",
    "feature-canvas",
    "interactions",
    "element-core",
  ])("%s uses no map library", (name) => {
    const used = filesOf(name, ".ts").flatMap(importsOf);
    expect(used.length).toBeGreaterThan(2);
    expect(used.filter((from) => !ALLOWED.test(from))).toEqual([]);

    const [manifest = "{}"] = filesOf(name, "package.json");
    const { name: found, dependencies, peerDependencies = {} } = JSON.parse(manifest);
    expect(found).toBe(`@mapez/${name}`);
    const needed = Object.keys({ ...dependencies, ...peerDependencies });
    expect(needed.filter((from) => !ALLOWED.test(from))).toEqual([]);
  });

  it("would find one", () => {
    const text = `import { Point } from "leaflet";\nconst a = await import("cesium");\nimport "ol";`;
    expect(importsOf(text).filter((from) => !ALLOWED.test(from))).toEqual([
      "leaflet",
      "cesium",
      "ol",
    ]);
  });
});
