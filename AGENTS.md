# AGENTS.md

## Project Overview

This repository houses a monolithic TypeScript library organized within `packages/*`. Rather than splitting functionality into dozens of micro-packages, core functionality lives in a primary monolithic library package under `packages/`, with any companion packages colocated alongside it under `packages/*`.

## Tech Stack & Tooling

- **Language:** TypeScript (strict mode enabled)
- **Linter:** `oxlint`
- **Formatter:** `oxfmt`
- **Test Runner:** Vitest (with type-level tests via `expectTypeOf`)
- **Bundler / Compiler:** `tsc` (per-package `tsconfig.build.json`)
- **Releases:** Changesets (`.changeset/`). All packages have the same version

## Repository Structure

```text
├── packages/
│   └── <library-name>/       # Primary monolithic library package
│       ├── src/
│       │   ├── index.ts      # Public API entry point (re-exports only)
│       │   ├── internal/     # Internal modules, helpers, and core logic
│       │   └── types.ts      # Shared public TypeScript types and interfaces
│       ├── tests/            # Unit and integration tests mirroring src/
│       ├── package.json
│       └── tsconfig.json
├── docs/                     # Documentation site (VitePress), deployed to GitHub Pages
├── scripts/                  # Scripts for releases, with their tests
├── CHANGELOG.md              # Changes of all packages, also on the documentation site
├── package.json              # Root workspace configuration & shared devDependencies
├── tsconfig.base.json        # Shared TypeScript compiler settings
└── AGENTS.md
```

- **All Packages in `packages/*`:** Every workspace package must reside inside `packages/*`. Do not place source packages at the repository root.
- **Monolithic Architecture:** Keep cohesive modules together inside the primary library package under `packages/` rather than fragmenting features across separate packages unless explicitly requested.
- **Clients of Map Servers:** `client-core`, `wms-client`, `wmts-client` and `arcgis-client` are separate on purpose, so that each map library can use them. They must not import a map library (a test checks this), and they take and give plain numbers, names of reference systems and the types of `@mapez/mapi`. Code that talks to a server belongs in them, and code that draws belongs in the packages for a map library. What draws features through a `Mapi` is in `feature-canvas`, and what decides which layer gets an event is in `interactions`. What the web components for any map library share is in `element-core`. All three have the same rules.
- **Public Entry Points:** Re-export all public APIs explicitly from each package's `src/index.ts` and avoid deep relative imports across package boundaries.
- **No Circular Dependencies:** Prevent circular imports both within a package's `src/` and between packages in `packages/*`.

## Strict Test-Driven Development (TDD) Workflow

Every feature, bug fix, or refactor **must** follow the **Red-Green-Refactor** cycle:

1. **Red:** Write a failing test in `packages/<pkg>/tests/` that defines the expected behavior, edge cases, and public type contracts _before_ writing implementation code. Run the test suite to confirm it fails for the right reason.
2. **Green:** Write the minimum TypeScript implementation in `packages/<pkg>/src/` required to make the failing test pass.
3. **Refactor:** Clean up the implementation and tests while keeping all tests passing.

**Rules:**

- Never write production code in `packages/*/src/` without a corresponding failing test first.
- Test behavior through the package's public API surface (`src/index.ts`) whenever possible rather than testing private implementation details.
- Include type-level assertions (`expectTypeOf` or compile-time type tests) for generic or complex public TypeScript types.

## Coding Conventions

- **Strict TypeScript:** Never use `any`, `@ts-ignore`, or `@ts-expect-error` without an explicit, documented justification. Prefer `unknown` and type guards over unsafe type assertions (`as`).
- **Explicit Exports:** Explicitly type all exported functions, classes, and constants so public API contracts remain stable and self-documenting.
- **Immutability:** Prefer `readonly` properties, `as const`, and pure functions where practical.
- **Dependency Hygiene:** Keep shared tooling (`oxlint`, `oxfmt`, TypeScript, test runner) in the root `package.json`, and do not add runtime dependencies to `packages/*/package.json` unless explicitly requested. Packages may depend on each other, and the clients of map servers on `@wms-ts/*`, `@wmts-ts/*`, `@gml-ts/*` and `@xmlez/*`.

## Documentation

The documentation site in `docs/` (VitePress) is published to GitHub Pages by `.github/workflows/docs.yml`. Its API reference is generated from the source, so keep the documentation in the code:

- **Doc Comments on Every Export:** Every export of a package's `src/index.ts` must have a TSDoc comment. `npm run docs:api` (run by `docs:build`) fails when one has none.
- **Document Where Helpful:** Describe options and their defaults (`@defaultValue`), parameters (`@param name - text`), return values (`@returns`), errors (`@throws`) and usage (`@example` with a fenced code block). Refer to other exports with `{@link Name}`; the site turns these into links.
- **Package Pages Are READMEs:** `docs/packages/*.md` include each package's `README.md`, so README changes appear on the site. Guides live in `docs/guide/`; update them when behavior or examples change.
- **Changelog:** `docs/changelog.md` shows the root `CHANGELOG.md`. `npm run version` adds each new version to it from the changesets, so write changesets for the people who use the packages. For a big release, add a short introduction below its date by hand.
- **Generated Pages:** Never edit `docs/api/`; it is rebuilt from the source.

## Code Quality: `oxlint` and `oxfmt`

Code formatting and linting are mandatory quality gates across the entire workspace, enforced by **Oxc** tooling:

- **Formatting (`oxfmt`):** All files across the root and `packages/*` must be formatted with `oxfmt`. Never manually format code in ways that conflict with `oxfmt` output.
- **Linting (`oxlint`):** All code across `packages/*` must pass `oxlint` with zero warnings and zero errors.
- **No Inline Suppressions:** Do not add `// oxlint-disable` or `// eslint-disable` comments to bypass rules. Fix the underlying code issue instead.

## Commands

Run these commands from the repository root:

```bash
# Run all tests across packages/*
npm test

# Run tests in watch mode during TDD
npm run test:watch

# Lint entire workspace with oxlint
npx oxlint

# Format entire workspace with oxfmt
npx oxfmt

# Check formatting without modifying files
npx oxfmt --check

# Type-check all packages without emitting files
npm run typecheck

# Build all packages in packages/*
npm run build

# Preview the documentation site while editing
npm run docs:dev

# Rebuild the documentation site (API reference, then VitePress)
npm run docs:build

# Run all of the checks above at once
npm run check

# Describe a change that should be released
npm run changeset
```

## Definition of Done (Completion Gate)

Before considering any task complete, verify that all of the following pass cleanly across `packages/*`. `.github/workflows/checks.yml` runs the parts of `npm run check` for each pull request, and has to have them all:

1. `npx oxfmt --check` passes with no unformatted files.
2. `npx oxlint` passes with 0 errors and 0 warnings.
3. Type-checking (`tsc --noEmit` / `npm run typecheck`) passes with 0 type errors across all packages.
4. `npm test` passes with 100% of new and existing tests green.
5. `npm run build` succeeds cleanly for every package under `packages/*`.
6. All `README.md` files (the root `README.md` and each `packages/*/README.md`) are updated to reflect any changes to packages, public APIs, CLI options, behavior, or examples.
7. The documentation is rebuilt: `npm run docs:build` succeeds (every public export has a doc comment, and there are no dead links), and the guides in `docs/guide/` reflect any changes.
8. A change that affects a published package has a changeset: `npm run changeset`, and commit the file.
