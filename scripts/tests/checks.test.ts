/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";
import root from "../../package.json" with { type: "json" };

const [workflow = ""] = Object.values(
  import.meta.glob<string>("../../.github/workflows/checks.yml", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
);

describe("the checks on GitHub", () => {
  it.each(root.scripts.check.split(" && "))("have `%s` of `npm run check`", (command) => {
    const commands = Array.from(workflow.matchAll(/^ +run: (.+)$/gm), ([, run = ""]) => run);
    expect(commands.flatMap((run) => run.split(" && "))).toContain(command);
  });

  it("run for each pull request", () => {
    expect(workflow).toMatch(/^ {2}pull_request:$/m);
  });
});
