# 04: Hosts and templates render on an XHTML page

**What to build:** on a page served as `application/xhtml+xml`, an
empty host, a host with caller content and a mounted `html` template
render the same DOM as on a plain HTML page. Render functions keep
returning HTML strings: `<br>`, a boolean attribute with no value, a
bare `&` and `&nbsp;` all work.

Two things break there today.

First, `innerHTML` in an XML document parses XML, so render output
that is fine as HTML throws a `SyntaxError` and the host stays
unrendered. The module from ticket 02 always uses the HTML parser
instead: it makes its `<template>` in an inert HTML document
(`document.implementation.createHTMLDocument`) and imports the parsed
nodes, so the result does not depend on the type of the page's
document.

Second, the browser templater compares `tagName` with upper-case
names, and an XML document does not upper-case `tagName`. The spec
says hydration is unaffected, but that is wrong for the templater: on
an XHTML page `mount` over server markup warns about a mismatch on
every element, a region re-run re-creates nodes instead of patching
them, and a bound `value` on a control is written as an attribute.
These comparisons move to `localName`.

**Blocked by:** 02 (run after 03: both edit `src/parse.ts` and the
same size comments)

**Touches:** `src/parse.ts`, `src/htm.browser.ts` (`_ctl`, `_tag`,
`_patch`, `_adopt`), `.size-limit.js`, `test/env/` (XHTML pages and
checks), `docs/adr/ADR-018-*.md`, `README.md`, `AGENTS.md`

**Status:** done

## Decisions already made

- The inert document is created once and reused.
- `_tag` returns a lower-case name, so a template written with
  upper-case tags still matches on an HTML page. The adoption warning
  keeps printing the lower-case tag.
- `n.tagName.includes('-')` in `_range` and the `tagName` in core's
  missing-refs message do not depend on case and stay as they are.
- Scope is XHTML pages. An XML document that is not XHTML is not
  tested. The ADR notes that the inert-document parse gives a real
  template element there too.
- The XHTML page serves the same body and the same classic script as
  the plain page (ticket 01 wrote both to be well-formed XML).
- Sizes measured with the untested prototype from ticket 02, with the
  inert document and the `localName` comparisons added, against the
  sizes before this feature:

| Entry | Before | Prototype |
|-------|--------|-----------|
| `microtags` | 4781 B | 4890 B |
| `microtags/generic` | 3339 B | 3454 B |
| `microtags/htm (browser)` | 5458 B | 5497 B |
| `microtags/bundle` | 9233 B | 9339 B |
| `microtags/bundle/preact` | 9298 B | 9323 B |

Raise a limit only if it is exceeded, and append the measured number
to its comment.

## Acceptance criteria

- [x] `test/env` has a page served as `application/xhtml+xml`, and
  `document.contentType` on it is `application/xhtml+xml` (otherwise
  the page passes without testing anything).
- [x] That page's three snapshots equal the plain page's, with render
  output that holds `<br>`, a boolean attribute, a bare `&` and
  `&nbsp;`.
- [x] No error is thrown on that page, and the caller's node in the
  host-content case is the same node object before and after the
  render.
- [x] On the XHTML page, a signal write that re-runs a region keeps a
  kept element as the same node object, as on the plain page.
- [x] On the XHTML page, `mount` over server-rendered markup (a static
  fixture in the page with `<!--[-->` and `<!--]-->` markers) logs no
  adoption mismatch warning and keeps the existing nodes.
- [x] On the XHTML page, a new bound `value` on an `<input />` wins
  over a value typed before the write, as on the plain page. The
  typed value must differ from the new bound value, or the check
  passes on the attribute path too.
- [x] A page served as XHTML with
  `require-trusted-types-for 'script'` gives the same snapshots with
  no violation.
- [x] The pages from tickets 01 to 03 still pass.
- [x] `npm run gate` passes (`npm test`, `test:generic` and
  `test:preact` cover the `localName` change on HTML pages), and
  `npm run size` passes.
- [x] ADR-018 records the inert-document parse and the `localName`
  comparisons. The README says components render on XHTML pages.
  `AGENTS.md` notes, in the browser templater section, that tag
  comparisons use `localName` and why.
