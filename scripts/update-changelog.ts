// Adds the version that the packages have now to CHANGELOG.md. `npm run version` runs it, after
// changesets has written the changelogs of the packages.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { addVersion } from "./changelog.ts";

const root = new URL("../", import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, root), "utf8");

const { version }: { version: string } = JSON.parse(read("packages/mapi/package.json"));
const packages = readdirSync(new URL("packages/", root)).map((name) => ({
  name,
  text: read(`packages/${name}/CHANGELOG.md`),
}));
const today = new Date();
const date = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
  .map((part) => String(part).padStart(2, "0"))
  .join("-");

writeFileSync(
  new URL("CHANGELOG.md", root),
  addVersion(read("CHANGELOG.md"), { version, date, packages }),
);
