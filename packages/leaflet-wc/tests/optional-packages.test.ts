/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";
import manifest from "../package.json" with { type: "json" };

const files: Readonly<Record<string, string>> = import.meta.glob("../src/**/*.ts", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** The packages that a text imports, also only for types. Those in comments do not count. */
const packagesOf = (text: string): readonly string[] =>
  [...text.matchAll(/^(?! *\/?\*)[^\n]*(?:\bfrom|\bimport|\bimport\()\s*"([^".][^"]*)"/gm)].map(
    ([, from = ""]) =>
      from
        .split("/")
        .slice(0, from.startsWith("@") ? 2 : 1)
        .join("/"),
  );

const { dependencies, peerDependencies, peerDependenciesMeta } = manifest;
const installed = new Set(
  [...Object.keys(dependencies), ...Object.keys(peerDependencies)].filter(
    (name) => !Object.hasOwn(peerDependenciesMeta, name),
  ),
);

describe("the packages that apps may not have", () => {
  // Types that an app loads and cannot find are errors in the app, without `skipLibCheck`.
  it("are not imported, also not for types", () => {
    const missing = Object.entries(files).flatMap(([path, text]) =>
      packagesOf(text)
        .filter((name) => !installed.has(name))
        .map((name) => `${path}: ${name}`),
    );
    // Only apps with React import this file.
    expect(missing).toEqual(["../src/react.ts: react"]);
  });

  it("would be found", () => {
    const text = `
import type { A } from "@map-worker/wms/server";
import {
  b,
} from "leaflet";
export type C = import("@map-worker/core").C;
import "./d.js";
/**
 * import { e } from "e";
 */
`;
    expect(packagesOf(text)).toEqual(["@map-worker/wms", "leaflet", "@map-worker/core"]);
  });
});
