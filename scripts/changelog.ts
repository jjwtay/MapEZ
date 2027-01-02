/** The changelog of one package, as changesets writes it. */
export interface PackageChangelog {
  /** The name of the package without `@mapez/`. */
  readonly name: string;
  readonly text: string;
}

/** A version that goes into the changelog of all packages. */
export interface Release {
  readonly version: string;
  /** The day of the release, such as `2027-01-02`. */
  readonly date: string;
  readonly packages: readonly PackageChangelog[];
}

interface Change {
  readonly text: string;
  readonly isFix: boolean;
  readonly packages: readonly string[];
}

const COMMITS = "https://github.com/jjwtay/MapEZ/commit/";

/** The part of a text from a heading up to the next one of the same level, without the heading. */
const sectionOf = (text: string, heading: string): string => {
  const level = heading.slice(0, heading.indexOf(" ") + 1);
  const [, rest = ""] = `\n${text}`.split(`\n${heading}\n`);
  return rest.split(`\n${level}`)[0] ?? "";
};

/** The changes of a list. Those without a commit are only new versions of our other packages. */
const changesIn = (list: string): string[] =>
  `\n${list}`
    .split(/\n(?=- )/)
    .map((entry) => entry.trim())
    .filter((entry) => /^- [0-9a-f]{7,}: /.test(entry));

const changesOf = ({ version, packages }: Release): Change[] => {
  const all = packages.map(({ name, text }) => {
    const section = sectionOf(text, `## ${version}`);
    const fixes = changesIn(sectionOf(section, "### Patch Changes"));
    const others = ["### Major Changes", "### Minor Changes"].flatMap((heading) =>
      changesIn(sectionOf(section, heading)),
    );
    return { name, others, entries: [...others, ...fixes] };
  });
  // The longest list goes first: it has most of the changes in the order that they belong in.
  const most = Math.max(...all.map(({ entries }) => entries.length));
  const longest = all.filter(({ entries }) => entries.length === most);

  // By the text, since one commit can have several changes.
  const texts = new Set([...longest, ...all].flatMap(({ entries }) => entries));
  return Array.from(texts, (text) => ({
    text,
    isFix: !all.some(({ others }) => others.includes(text)),
    packages: all.filter(({ entries }) => entries.includes(text)).map(({ name }) => name),
  }));
};

const write = ({ text, packages }: Change): string => {
  const [, commit = "", change = ""] = /^- (\w+): (.*)$/s.exec(text) ?? [];
  const names = packages.map((name) => `\`@mapez/${name}\``).join(", ");
  return `- ${change}\n\n  _${names} ([${commit}](${COMMITS}${commit}))_`;
};

/**
 * Adds a version to the changelog of all packages, above the older ones. Each change is there once,
 * with the packages that it is for. A version that is there already stays as it is, with all that
 * was written by hand.
 *
 * @param changelog - The changelog until now.
 * @param release - The version, and the changelogs of the packages that have its changes.
 * @returns The new changelog.
 */
export const addVersion = (changelog: string, release: Release): string => {
  const heading = `## ${release.version}`;
  if (changelog.split("\n").includes(heading)) {
    return changelog;
  }
  const changes = changesOf(release);
  const list = (title: string, isFix: boolean): string[] => {
    const some = changes.filter((change) => change.isFix === isFix);
    return some.length > 0 ? [title, ...some.map(write)] : [];
  };
  const lists = [...list("### New and changed", false), ...list("### Fixed", true)];
  const section = [
    heading,
    `Released on ${release.date}.`,
    ...(lists.length > 0 ? lists : ["No changes in this release."]),
  ].join("\n\n");

  const [start = "", ...older] = changelog.split(/\n(?=## )/);
  return [`${start.trimEnd()}\n`, `${section}\n`, ...older].join("\n");
};
