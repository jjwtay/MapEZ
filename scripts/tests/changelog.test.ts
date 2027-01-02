/// <reference types="vite/client" />
import { describe, expect, expectTypeOf, it } from "vitest";
import { addVersion, type PackageChangelog } from "../changelog.js";

const FIX = "- 1111111: Fix the middle of the map.";
const LAYER = `- 2222222: The new layer \`<a-layer>\`:

  - **\`url\`** is its address.
  - **\`opacity\`** is how much is seen.

  It works with any map.`;
const CLIENT = "- 2222222: The new client `Client`.";

const DEPENDENCIES = `- Updated dependencies [2222222]
  - @mapez/client@0.2.0`;
const ONLY_DEPENDENCIES = `- @mapez/mapi@0.2.0
  - @mapez/client@0.2.0`;

const changelog = (name: string, ...sections: readonly string[]): PackageChangelog => ({
  name,
  text: `${[`# @mapez/${name}`, ...sections].join("\n\n")}\n`,
});

const START = "# Changelog\n\nAll packages have the same version.\n";
const add = (packages: readonly PackageChangelog[], text = START): string =>
  addVersion(text, { version: "0.2.0", date: "2027-01-02", packages });

/** A change as we show it: its commit is in the footer. */
const shown = (change: string): string => change.replace(/^- \w+: /, "- ");

/** The footer of a change: its packages and its commit. */
const from = (commit: string, ...names: readonly string[]): string =>
  `  _${names.map((name) => `\`@mapez/${name}\``).join(", ")} ([${commit}](https://github.com/jjwtay/MapEZ/commit/${commit}))_`;

describe("addVersion", () => {
  it("lists a change of several packages once, with their names", () => {
    const text = add([
      changelog("client", "## 0.2.0", "### Minor Changes", LAYER),
      changelog("layers", "## 0.2.0", "### Minor Changes", LAYER),
    ]);
    expectTypeOf(text).toEqualTypeOf<string>();
    expect(text).toBe(
      `${START}\n## 0.2.0\n\nReleased on 2027-01-02.\n\n### New and changed\n\n${shown(LAYER)}\n\n${from("2222222", "client", "layers")}\n`,
    );
  });

  it("has fixes of their own, and a change that is new in one package is new", () => {
    const text = add([
      changelog("client", "## 0.2.0", "### Patch Changes", LAYER, FIX),
      changelog("layers", "## 0.2.0", "### Minor Changes", LAYER),
    ]);
    expect(text.match(/^(###|-) .{0,20}/gm)).toEqual([
      "### New and changed",
      "- The new layer `<a-la",
      "### Fixed",
      "- Fix the middle of th",
    ]);
  });

  it("keeps changes of the same commit apart", () => {
    const text = add([changelog("a", "## 0.2.0", "### Minor Changes", `${CLIENT}\n${LAYER}`)]);
    expect(text).toContain(`${shown(CLIENT)}\n\n${from("2222222", "a")}\n\n${shown(LAYER)}\n\n`);
  });

  it("begins with the package that has the most changes, for the order of its changelog", () => {
    const text = add([
      changelog("client", "## 0.2.0", "### Minor Changes", CLIENT),
      changelog("layers", "## 0.2.0", "### Minor Changes", LAYER, CLIENT),
    ]);
    expect(text.indexOf("<a-layer>")).toBeLessThan(text.indexOf("`Client`"));
    expect(text).toContain(from("2222222", "client", "layers"));
  });

  it("leaves out updated dependencies, packages without changes and other versions", () => {
    const text = add([
      changelog("a", "## 0.2.0", "### Patch Changes", FIX, DEPENDENCIES),
      changelog("b", "## 0.2.0", "### Patch Changes", ONLY_DEPENDENCIES),
      changelog("c", "## 0.2.0", "No changes in this release."),
      changelog("d", "## 0.2.0", "## 0.1.0", "### Minor Changes", LAYER),
      changelog("e", "## 0.2.0-beta", "### Minor Changes", LAYER),
    ]);
    expect(text).toBe(
      `${START}\n## 0.2.0\n\nReleased on 2027-01-02.\n\n### Fixed\n\n${shown(FIX)}\n\n${from("1111111", "a")}\n`,
    );
  });

  it("says so when no package has a change", () => {
    expect(add([changelog("c", "## 0.2.0", "No changes in this release.")])).toBe(
      `${START}\n## 0.2.0\n\nReleased on 2027-01-02.\n\nNo changes in this release.\n`,
    );
  });

  it("puts a version above the older ones, and keeps what was written by hand", () => {
    const old = "## 0.1.0\n\nReleased on 2026-12-29.\n\nThe **first** release.\n";
    const text = add([changelog("a", "## 0.2.0", "### Patch Changes", FIX)], `${START}\n${old}`);
    expect(text.startsWith(`${START}\n## 0.2.0\n`)).toBe(true);
    expect(text.endsWith(`${from("1111111", "a")}\n\n${old}`)).toBe(true);
  });

  it("does not add a version again", () => {
    const packages = [changelog("a", "## 0.2.0", "### Patch Changes", FIX)];
    const once = add(packages).replace("2027-01-02.", "2027-01-02.\n\nWritten by hand.");
    expect(add(packages, once)).toBe(once);
  });
});

const found = (text: string, pattern: RegExp): string[] =>
  Array.from(text.matchAll(pattern), ([, one = ""]) => one);

describe("CHANGELOG.md", () => {
  const ours = Object.values(
    import.meta.glob<string>("../../CHANGELOG.md", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  ).join("\n");
  const packages = Object.values(
    import.meta.glob<string>("../../packages/*/CHANGELOG.md", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  ).join("\n");
  it("has all versions of the packages, the newest first", () => {
    const versions = found(ours, /^## (.+)$/gm);
    expect(versions).toEqual(expect.arrayContaining(found(packages, /^## (.+)$/gm)));
    for (const [index, older] of versions.slice(1).entries()) {
      expect(versions[index]?.localeCompare(older, "en", { numeric: true })).toBe(1);
    }
  });

  it("has each change of the packages once", () => {
    const changes = new Set(found(packages, /^- [0-9a-f]{7,}: (.+)$/gm));
    expect(changes.size).toBeGreaterThan(0);
    const lines = ours.split("\n");
    const wrong = [...changes].filter(
      (change) => lines.filter((line) => line === `- ${change}`).length !== 1,
    );
    expect(wrong).toEqual([]);
  });
});
