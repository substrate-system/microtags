---
persona: pragmatist
iteration: 1
budget: 5
re: null
scope: .
mode: full
verdict: conditional
findings:
  - id: PRA-01
    severity: warning
    title: A failed bundle can make a test suite pass without running
    file: package.json
    line: 141
  - id: PRA-02
    severity: warning
    title: The Node build-tool exports lack a package-level smoke test
    file: test/plugins.ts
    line: 8
  - id: PRA-03
    severity: warning
    title: CI skips the XHTML compatibility suite
    file: .github/workflows/nodejs.yml
    line: 29
  - id: PRA-04
    severity: warning
    title: Clean installs can change the build and test inputs
    file: .npmrc
    line: 1
  - id: PRA-05
    severity: warning
    title: Cascade reparses the entire module for each dependency layer
    file: src/build.ts
    line: 346
  - id: PRA-06
    severity: info
    title: Contributor guidance describes an obsolete generic build rule
    file: AGENTS.md
    line: 557
  - id: PRA-07
    severity: info
    title: An unused module duplicates the public attribute formatter
    file: src/attributes.ts
    line: 14
defended: []
withdrawn: []
---

## PRA-01: A failed bundle can make a test suite pass without running

`test:env` pipes esbuild into `node -`. If esbuild fails before emitting
JavaScript, Node reads an empty program and exits successfully. I verified
that an unresolved esbuild entry prints an error and the pipeline exits
with status `0`. The same pattern in `test:ssr` and `test:bundles` lets
the gate advance after a suite failed to bundle.

**Fix:** Check the bundler's exit status before running its output. The
child-process runner in `test/registry.ts:8` already does this for its
fixtures.

## PRA-02: The Node build-tool exports lack a package-level smoke test

`test/plugins.ts:8` loads the plugin source through the test bundle.
`test/build.ts:618` bundles source again and checks expected load errors.
Neither path tests a successful load of the documented subpaths through
Node's package resolver. A direct import of the local built entries for
`microtags/build`, `microtags/esbuild`, and `microtags/vite` reproduced
the `require` diagnostic while the CommonJS entries loaded. The source
tests leave maintainers without a release check for the loader contract
users rely on.

**Fix:** Add a smoke test that runs plain Node against the built package,
loads each subpath through its declared `import` and `require` conditions,
and calls the exported function.

## PRA-03: CI skips the XHTML compatibility suite

The workflow runs `npm test` and `test:importmap`. The separate
`test:env` suite serves an actual `application/xhtml+xml` document and
checks mixed-case props and attributes there.
`example-hydration/README.md:55` describes the local gate as running every
check, but that gate also omits `test:env`. A contributor can pass both
checks while changing code whose behavior depends on the document type.

**Fix:** Add the environment suite to CI after Chromium installation and
update the local gate description to state which suites it runs.

## PRA-04: Clean installs can change the build and test inputs

`.npmrc:1` disables the lockfile, and CI resolves dependency ranges
through `npm install`. The repo already documents clean installs selecting
a Playwright version that needs a different Chromium binary
(`AGENTS.md:416`). A fresh worktree can therefore fail to reproduce a CI
run for the same commit, and a release rebuild can use different inputs
from the build reviewed in CI.

**Fix:** Commit a lockfile and use `npm ci` for CI and clean worktree
installs. Update the dependency graph through explicit changes.

## PRA-05: Cascade reparses the entire module for each dependency layer

Each pass reparses the module, walks its references, and removes the
declarations that became unused on the previous pass. For a chain of
top-level constants referenced only by a stripped render, each pass
removes one constant. An instrumented run against `src/build.ts` counted
304 parses for a chain with 300 links. This cost grows with dependency
depth and runs synchronously inside the Vite transform hook on rebuilds
with `cascade` enabled.

**Fix:** Compute references once, then process declarations as their
reference counts drop to zero. Apply the resulting source edits together
and keep the existing line-preservation contract.

## PRA-06: Contributor guidance describes an obsolete generic build rule

`AGENTS.md:557` tells contributors that the transform only recognizes
`define` from `microtags` and that kept generic components need a manual
render-support import. `src/build.ts:210` recognizes `microtags/generic`
as well, and `test/build.ts:105` explicitly checks that a kept generic
component gets the import. The stale guidance sends contributors to add
and maintain an import the transform already supplies.

**Fix:** Update the paragraph to describe both recognized entry points
and the automatic import for kept render links.

## PRA-07: An unused module duplicates the public attribute formatter

`src/attributes.ts` duplicates `Attrs` and `toAttributes` from
`src/util.ts:62`. The public subpath points to `util`, and no repository
code imports `attributes.ts`. The declaration build still includes the
unused copy. A contributor searching for the formatter can edit the
wrong file and see no change in the published API.

**Fix:** Remove `src/attributes.ts` and keep the implementation in
`src/util.ts`.
