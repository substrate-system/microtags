# 01: Page-environment test runner

**What to build:** a test runner that loads microtags on pages served
with chosen response headers and a chosen content type, so that later
tickets can check rendering under Trusted Types and on an XHTML page.
tapout serves one fixed page and can do neither. This ticket adds the
runner and one plain HTML page, and changes no source under `src/`.

`npm run test:env` starts a Node HTTP server and Playwright's chromium,
in the way `test/importmap/run.ts` does. It serves each page in a table
of `{ path, content type, headers }`, runs the same page-side checks on
every page, prints TAP and exits non-zero on any failure.

The page-side checks cover three cases:

1. An empty host whose class kept its render link is rendered by core.
2. A host with caller content and an unresolved `r.one` ref is rendered
   around that content (ADR-014).
3. An `html` template is mounted with `mount`. The template holds a
   component and a `raw()` value, because those are the two paths that
   reach `_parse` in `src/htm.browser.ts`. A template of plain elements
   never parses a string.

For each case the page returns a snapshot of the resulting child nodes:
node type, `localName`, `namespaceURI`, sorted attributes and text. The
plain page's snapshots are the baseline. Every later page is compared
with that baseline, never with literal markup.

**Blocked by:** None

**Touches:** `test/env/run.ts` (new), `test/env/checks.ts` (new),
page fixtures under `test/env/` (new), `package.json` (`test:env`
script), `AGENTS.md`

**Status:** done

## Decisions already made

- The runner is not part of `npm run gate`, like `test:importmap`. It
  needs `dist/` and Playwright's chromium. Run it by hand after
  `npm run build`.
- Every page loads the checks as one classic script. Chromium does not
  run module scripts in XML documents (it logs crbug.com/717643), and
  ticket 04 adds an XHTML page. The runner builds that script with
  esbuild from `test/env/checks.ts`, resolving `microtags` and its
  subpaths to `dist/` with the `browser` condition, and serves it at a
  fixed path. Bundle the runner itself with `--packages=external`, as
  `test:importmap` does, so it can import `esbuild` and `playwright`.
- The script tag sits at the end of `<body>`, so a host is upgraded
  with its children already in place.
- The fixture's render output holds a void element (`<br>`), a boolean
  attribute with no value, a bare `&` and `&nbsp;`. Ticket 04 needs
  them, and adding them later would change the baseline.
- The fixture components keep their render link. Write page markup
  that is also well-formed XML (closed tags, quoted attributes), so
  ticket 04 can serve the same body as XHTML.
- The runner collects, per page: uncaught errors (`pageerror`),
  `console.warn` and `console.error` text, and
  `securitypolicyviolation` events. Register the violation listener
  before the checks run. Violation events are queued as tasks, so wait
  a task before reading them.
- A page entry may declare expected errors. Ticket 03 needs that. An
  error or violation that is not expected fails the page.
- `test/` is in the root typecheck and `npm run lint` covers it. The
  runner uses Node globals the way `test/importmap/run.ts` does
  (`/// <reference types="node" />`). The page-side checks must not.

## Acceptance criteria

- [x] After `npm run build`, `npm run test:env` exits 0 and prints TAP
  with one passing result per case for the plain HTML page.
- [x] On the plain page the empty host has child nodes after it
  connects.
- [x] On the plain page the caller's node in the host-content case is
  the same node object before and after the render.
- [x] On the plain page the mounted template's container holds the
  component's host and the `raw()` nodes.
- [x] The response for each page carries the content type and headers
  from its table entry, checked on the Playwright response.
- [x] The runner exits non-zero when a check fails, when a page throws
  an uncaught error that its entry does not expect, when an unexpected
  `securitypolicyviolation` event fires, and when a page does not
  finish in time.
- [x] `npm run lint` and `npm run typecheck` pass.
- [x] `AGENTS.md` has a short section on the runner: what it needs,
  that it is outside the gate, and how to add a page.
