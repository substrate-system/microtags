# 04: The supported-page boundary is written down

**What to build:** a component author can read which hostile pages
microtags runs on and which it does not, and a maintainer can judge a
later report of this kind against a written rule. The README states the
boundary, and a new ADR records why it sits where it does.

This ticket is documentation only. It changes nothing under `src/` or
`test/`, and no tests are written for it: the criteria below are
checked by reading.

**Blocked by:** 02, 03

**Touches:** `README.md`, `docs/adr/ADR-019-*.md` (new),
`docs/adr/INDEX.md`

**Status:** done

## Decisions already made

**The rule**

- Supported, and tested (tickets 02 and 03): a named element anywhere
  on the page; any inherited enumerable key on `Object.prototype`, with
  any value, `null` included, other than the names below.
- Not supported: a page whose `Object.prototype` has an enumerable
  `value`, `writable`, `get` or `set`. Every property descriptor
  written as an object literal inherits them. A probe showed that
  microtags' own descriptors throw there (statics, prop accessors,
  signal brands), on the minified bundle that carries no helper from
  esbuild. The unminified build also carries esbuild's `__name` helper,
  and `@preact/signals-core` fails the same way. Guarding every
  descriptor would cost client bytes on every page to serve a page that
  most other libraries cannot run on either.
- Not supported: an inherited key whose name microtags reads from a
  plain object. Seen in the probe: `key` (every element of a region
  reads it, so `mount` throws "duplicate key"), `reflect` and `inner`
  (the `withProps` options), and `preact` and `ops` (the signal engine
  record, which throws "two signal engines").

**README**

- A short section beside "Content Security Policy" and "XHTML Pages".
  It states: named elements have no effect; inherited keys are never
  props; the two unsupported cases.
- It names the public option names (`key`, `reflect`, `inner`) and says
  that the rule covers any option name. The full list is in the ADR.
- It says that a namespace import passed to `signals()`, which the
  README's own examples use, makes esbuild emit a helper that walks the
  namespace with a loop over inherited keys, so an app bundled that way
  fails on a polluted page before microtags runs, and that named
  imports avoid it. The existing examples stay as they are.
- It links to the ADR.
- No em dashes and no arrow characters. Run `npm run toc` afterwards.

**ADR**

- Number 019 unless it has been taken, with a row in
  `docs/adr/INDEX.md`. Follow the format of the existing ADRs:
  context, decision, trade-offs, consequences.
- It records the rule above, with all nine names (`value`, `writable`,
  `get`, `set`, `key`, `reflect`, `inner`, `preact`, `ops`) and the
  reason for each group.
- It records how the supported cases are met: methods taken from
  `Document.prototype` and `implementation` reached through an
  element-free document (ticket 02); own keys only in render support
  (ticket 03); and why core's two loops and the Preact adapter's loops
  were left alone.
- It records the sizes measured after tickets 02 and 03, read from the
  comments in `.size-limit.js` or measured again, and any limit that
  was raised.
- It names the rejected alternative: guarding every descriptor.
- It relates to ADR-004 (size) and ADR-018 (the parse module). It is
  not a change to either, so neither is marked superseded or amended.
- It lists what was left out of scope: named controls inside a
  `<form>`, a named element that becomes a global the browser lacks
  (such as `trustedTypes`), and form state after a Back navigation.

## Where the reports came from

Both faults were found on 2026-12-24 by the chaos suite in
`~/code/markdown-input`, against microtags 0.1.13, in
`test/chaos/wild-dom-fresh.test.ts`:

- `wild-dom-named-element-clobbering`, for the name `importNode`
- `wild-dom-polluted-prototype`, for a `null` value; it also fails for
  the four descriptor keys, which this ticket documents as unsupported

Those properties run against a published microtags, so the owner checks
them after a release. They are not criteria for the agent, and nothing
in `~/code/markdown-input` is changed here.

The Back navigation note is in
`~/code/markdown-input/.scratch/md-input-rewrite/learnings.md` (the
entry for ticket 16): `importNode` upgrades an editor before it is
connected, and neither Chromium nor WebKit restores form state to such
an element. It needs its own ticket and probably its own ADR.

## Acceptance criteria

- [x] `README.md` has the section, placed beside "Content Security
  Policy" and "XHTML Pages", stating that named elements have no
  effect, that inherited keys are never props, and the two unsupported
  cases with `value`, `writable`, `get`, `set`, `key`, `reflect` and
  `inner` named.
- [x] The section carries the note on namespace imports passed to
  `signals()` and links to the ADR.
- [x] The README's table of contents lists the new section.
- [x] `docs/adr/` has the new ADR with a row in `INDEX.md`. It covers
  the rule, all nine names, the reasons, the measured sizes, the
  rejected alternative and its relation to ADR-004 and ADR-018.
- [x] Neither document contains an em dash or an arrow character.
- [x] `npm run lint` passes.
