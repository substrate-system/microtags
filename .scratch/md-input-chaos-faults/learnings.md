<!-- redeye:entry ticket=md-input-chaos-faults:1 attempt=1 outcome=done -->
## 2026-12-24 19:05 -- md-input-chaos-faults/01 attempt 1 -- done

Effort: medium. Agent exit: 0. Subagents: 0. Cost: $1.01. Checked items: "`npm run test:env-faults` runs `/condition` and it exits 0: the condition line passes, and every "nodes match the baseline" line passes, which shows the prelude is on the page and in no snapshot.", "`npm run test:env-faults` runs `/fault-condition` and it exits 1. The `condition` line is among the failed lines and no other line fails.", "The rest of `npm run test:env-faults` passes as before.", "`npm run test:env` passes, and no page in `PAGES` prints a `condition` line.", "`npm run gate` passes. If `npm run size` fails for `microtags/bundle/preact` on the base commit in the same install, that failure is not counted against this ticket (see the spec's Further Notes).", "The "Page environments" section of `AGENTS.md` says what `prelude` and `holds` do, that a prelude must be well-formed XML, and that the fault suite covers the condition line.".

### Agent notes
# Ticket 01: env runner prelude and condition

Status: all acceptance criteria done and committed.

## Implemented
- `test/env/pages.ts`: `prelude` and `holds` on `EnvPage`;
  `/fault-condition` and `/condition` in `FAULTS`.
- `test/env/run.ts`: `startServer` inserts the prelude after `<body>`;
  `checkCondition` reports `<path> condition` after `finishes`.
- `test/env/faults.ts`: a `fault-condition` row, a `/condition` test.
- `AGENTS.md`: "Page environments" (docs, no test).

## Readings
- `holds` must be exactly `true`; truthy values fail. A promise is
  awaited.
- No page in the suite covers a throwing condition, since the ticket
  names two pages. Checked by hand with a temporary page: a failed
  condition line with the ReferenceError, and the run went on.

## For tickets 02 and 03
- In chromium a named `img` does not shadow `document` on an XHTML page
  (checked: prelude present, `importNode` still a function).
- `holds` also works under require-trusted-types-for 'script', and
  `prelude` works on a fixture's own body.

## Verification
- `test:env` 142/142, its ok/not ok lines identical to the base commit.
- `test:env-faults` 34/34.
- Every step of `npm run gate` passed, run as separate commands (parallel
  where independent), not as the single `gate` script.
- `size` passed on the base commit too, `bundle/preact` included.

---
<!-- redeye:entry ticket=md-input-chaos-faults:2 attempt=1 outcome=done -->
## 2026-12-24 19:12 -- md-input-chaos-faults/02 attempt 1 -- done

Effort: medium. Agent exit: 0. Subagents: 0. Cost: $1.38. Checked items: "`PAGES` has `/named-elements`, whose body starts with an `img` named for each of the seven members. On that page every case passes and every "nodes match the baseline" line passes.", "Its `condition` line passes: each of the seven members of `document` is an image on that page.", "The page reports no error and no violation.", "With one direct `document.<member>` read put back in `src/` (a mutant, tried once and reverted), the page fails. The member tried and the failing line are noted under `## Comments` in this file.", "`npm run build`, then `npm run test:env` and `npm run test:env-faults`, all pass.", "`npm run gate` passes, apart from a `microtags/bundle/preact` size failure that the base commit already has in this install.", "`npm run size` holds for every other entry, and a raised limit carries its measured number in its comment.", "`AGENTS.md` records the rule for `src/parse.ts` and `src/htm.browser.ts`: never read a member of `document` by name, take the method from `Document.prototype`; and that `/named-elements` is the page that catches a lapse, since `npm test` cannot.".

### Agent notes
# Ticket 02: a named element cannot stop a render

Status: all acceptance criteria met and committed.

## Implemented
- `test/env/pages.ts`: `MEMBERS` and the `/named-elements` page. Seen to
  fail first (17 lines, TypeErrors naming `document` members, condition ok).
- `src/parse.ts`, `src/htm.browser.ts`: the seven members come from
  `Document.prototype`, or `new Document()` for `implementation`.
- `AGENTS.md` (docs, no test), and `## Comments` in the ticket.

## Sizes
- No limit raised, so `.size-limit.js` is unchanged. The inline form was over
  three limits (5562 / 9429 / 9452 B). About 40 forms were measured; one
  `map` call for the two region markers fits (5546 / 9389 / 9442 B).
- Little room is left for ticket 03: 4 B in `htm (browser)`, 11 B in
  `bundle`, 8 B in `bundle/preact`. Try statement orders in `_region` again.

## Verification
- `test:env` 169/169, `test:env-faults` 34/34. All seven mutants fail.
- Every step of `npm run gate` passed, run as separate commands (parallel
  where independent), not as the single `gate` script.
- `npm test`, `test:generic` and `test:preact` first failed with EADDRINUSE:
  another project's tapout held port 8123. They passed on retry, 726 each.

---
<!-- redeye:entry ticket=md-input-chaos-faults:3 attempt=1 outcome=done -->
## 2026-12-24 19:16 -- md-input-chaos-faults/03 attempt 1 -- done

Effort: medium. Agent exit: 0. Subagents: 0. Cost: $1.30. Checked items: "`PAGES` has `/inherited-keys`, which sets one `null` key and one key with another value on `Object.prototype` before any script. On that page every case passes and every "nodes match the baseline" line passes, so no host carries an inherited key as an attribute.", "Its `condition` line passes: a new object has both keys on that page.", "The page reports no error and no violation.", "In `npm run test:ssr`, with an inherited key whose value is `null`, the `render` static returns what it returned before the key was set, and so do the render parts' attributes.", "The same holds for an inherited key with another value.", "After each of those tests `Object.prototype` has no such key, whether the test passed or threw.", "`npm run build`, then `npm run test:env` and `npm run test:env-faults`, all pass.", "`npm run gate` passes, apart from a `microtags/bundle/preact` size failure that the starting commit already has in this install.", "`npm run size` holds for every other entry, and a raised limit carries its measured number in its comment.", "`AGENTS.md` records that render support walks own keys only when it serializes declared props, that `test/engine.ts` passes named imports because the namespace helper throws on a polluted page, and that `/inherited-keys` and the `test:ssr` cases cover it.".

### Agent notes
# Ticket 03: an inherited key is never a declared prop

Status: all acceptance criteria met and committed.

## Implemented
- `test/engine.ts`: named imports to `signals()` (done first).
- `test/env/pages.ts`: `/inherited-keys` (`envNull = null`, `envOne = 1`).
  Seen to fail first: 9 lines, "reading 'kind'", condition line ok.
- `src/render-support.ts`: `renderParts` walks `Object.entries(rec.m)`.
- `test/ssr.ts`: two cases (null, 1). Both failed before the fix. With only
  the null guarded, the value case and two page node comparisons still fail.
- `.size-limit.js` comments, `AGENTS.md` (docs, no test).
- The runner needed no change: inherited keys do not reach its results.

## Sizes (base -> now, B)
- htm (browser) 5546 -> 5548, bundle 9389 -> 9386, bundle/preact 9442 -> 9412.
  No limit raised. The spec's `Object.keys` form was over three limits
  (5570 / 9410 / 9462), so about 50 equivalent forms were measured.
- The form that fits drops `k in props` (`_serialize` already gives null for
  a missing value) and returns `{ attrs, html, tag }` in that order. The key
  order is only for size. `!= null` was also small but changes what happens
  when JSON.stringify gives undefined, so it was not used.

## Not covered (outside the ticket)
- A component that declares a prop `x` on a page with `Object.prototype.x`,
  rendered from a caller's object without `x`, still reads the inherited
  value (`props[k]`), as before. Ticket 04 may want to mention it.

## Verification
- `test:env` 196/196, `test:env-faults` 34/34.
- Every step of `npm run gate` passed, run as separate commands in parallel
  lanes, not as the single `gate` script.
- `npm test`, `test:generic`, `test:preact` first failed because another
  process held port 8123; each passed on retry, 726/726.

---
<!-- redeye:entry ticket=md-input-chaos-faults:4 attempt=1 outcome=done -->
## 2026-12-24 19:18 -- md-input-chaos-faults/04 attempt 1 -- done

Effort: medium. Agent exit: 0. Subagents: 0. Cost: $1.12. Checked items: "`README.md` has the section, placed beside "Content Security Policy" and "XHTML Pages", stating that named elements have no effect, that inherited keys are never props, and the two unsupported cases with `value`, `writable`, `get`, `set`, `key`, `reflect` and `inner` named.", "The section carries the note on namespace imports passed to `signals()` and links to the ADR.", "The README's table of contents lists the new section.", "`docs/adr/` has the new ADR with a row in `INDEX.md`. It covers the rule, all nine names, the reasons, the measured sizes, the rejected alternative and its relation to ADR-004 and ADR-018.", "Neither document contains an em dash or an arrow character.", "`npm run lint` passes.".

### Agent notes
# Ticket 04: the supported-page boundary is written down

Status: all criteria met and committed. Docs only, so no tests (the
ticket says so); criteria checked by reading.

- README: "Named Elements and Inherited Keys", after "XHTML Pages"; toc run.
- ADR-019 plus INDEX row. AGENTS.md points at both.
- Sizes in ADR-019 were measured again in this install, at the commits
  before ticket 02, after 02, and after 03. No limit raised.
- Probed again in node: get, set, preact and ops throw on the min bundle; a
  namespace import (either library) throws "Getter must be a function" and
  named imports do not. value/writable break node itself; key/reflect/inner
  need a browser. For those five the ADR relies on the spec's probe and on
  reading the source.
- Two limits found by reading the source and added to the docs:
  microtags/preact still passes inherited keys through, and an inherited key
  can supply the value of a declared prop the caller left out.

---
