# 01: Page environment runner: prelude markup and a must-hold condition

**What to build:** two additions to the page environment runner, so
that tickets 02 and 03 can each add a page that is hostile from before
the first script, and prove that it was. Nothing under `src/` changes.

An entry in the pages table can name markup to place at the start of
the body, and a condition that must be true on the page once it has
finished. The runner reports the condition as a line of its own, like
the document type line, so a page whose hostile setup did not take
effect fails instead of passing without testing anything.

**Blocked by:** None

**Touches:** `test/env/pages.ts` (`EnvPage`, `FAULTS`),
`test/env/run.ts` (`startServer`, `runPage`), `test/env/faults.ts`
(`FAULTS`), `AGENTS.md`

**Status:** done

## Decisions already made

- `EnvPage` gains two optional fields. Tickets 02 and 03 use these
  names, so keep them:
  - `prelude?:string` is markup.
  - `holds?:string` is a JavaScript expression, evaluated in the page.
- The server puts `prelude` directly after the opening `<body>` tag of
  whichever body the entry is served (`page.html` or a fixture's own).
  `page.html` itself is not edited. The markup sits outside every
  case's root, so it is in no snapshot.
- The shared body is also served as XML, so a prelude is written as
  well-formed XML: `<img name="importNode" />`, not `<img name=...>`.
- `holds` is evaluated once the page has finished (its results have
  arrived) and is reported as `<path> condition`. An entry without
  `holds` gets no such line, so the output for today's pages does not
  change.
- A condition that throws is a failed condition with the error in its
  details, not a crashed run.
- The fault suite gets two pages, both in `FAULTS` in `pages.ts` (run
  only when named), and matching rows or tests in `faults.ts`:
  - `/fault-condition`: `prelude` is `<img id="importNode" />` and
    `holds` is `typeof document.importNode !== 'function'`. An `id` on
    an `img` shadows nothing, so the setup does not take effect and the
    condition is false. Everything else on the page passes.
  - `/condition`: no fault, like `/expected`. `prelude` is
    `<img name="envProbe" />` and `holds` is
    `document.envProbe instanceof HTMLImageElement`.
- The runner is not in the gate. Run `npm run build`, then
  `npm run test:env` and `npm run test:env-faults` by hand. Both need
  Playwright's chromium. If esbuild fails in the pipe, `node` runs
  nothing and exits 0, so look for the TAP output.

## Acceptance criteria

- [x] `npm run test:env-faults` runs `/condition` and it exits 0: the
  condition line passes, and every "nodes match the baseline" line
  passes, which shows the prelude is on the page and in no snapshot.
- [x] `npm run test:env-faults` runs `/fault-condition` and it exits 1.
  The `condition` line is among the failed lines and no other line
  fails.
- [x] The rest of `npm run test:env-faults` passes as before.
- [x] `npm run test:env` passes, and no page in `PAGES` prints a
  `condition` line.
- [x] `npm run gate` passes. If `npm run size` fails for
  `microtags/bundle/preact` on the base commit in the same install,
  that failure is not counted against this ticket (see the spec's
  Further Notes).
- [x] The "Page environments" section of `AGENTS.md` says what
  `prelude` and `holds` do, that a prelude must be well-formed XML, and
  that the fault suite covers the condition line.
