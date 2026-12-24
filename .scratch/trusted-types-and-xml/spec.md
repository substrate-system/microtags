# Spec: render under Trusted Types and in XML documents

**Status:** needs-triage

Written from the `md-input` repo on 2026-12-23, as a prerequisite of
`~/code/markdown-input/.scratch/md-input-rewrite/spec.md`. The
mechanism below is a recommendation. It was not discussed with the
maintainer, which is why this is not marked ready.

## Problem Statement

A microtags component cannot render in the browser on two kinds of
page.

On a page that enforces Trusted Types
(`Content-Security-Policy: require-trusted-types-for 'script'`), an
empty host and a host with caller content both stay unrendered. Core
fills them by assigning a string to `innerHTML`, which the policy
blocks with a `TypeError` and a violation report. The `microtags/htm`
templater parses its markup the same way and fails the same way.

On a page served as `application/xhtml+xml`, the same assignment is
parsed as XML. Render output that is fine as HTML (`<br>`, a boolean
attribute with no value, `&nbsp;`, a bare `&`) throws a `SyntaxError`
and the host stays unrendered. In an XML document that is not XHTML,
`document.createElement('template')` does not give a template element
at all.

Hydration of server markup is not affected in either case, because it
writes no HTML.

Sinks found by reading `src/` on `main`: the host fill in
`src/factory.ts` (`this.innerHTML = ...`), and `_parse` in
`src/htm.browser.ts` (`tpl.innerHTML = s`).

## Solution

A component author and a page author do nothing new. An empty host, a
host with content and an `html` template all render on a page that
enforces Trusted Types and on an XHTML page, with the same resulting
DOM as on an ordinary HTML page.

A page whose policy also restricts policy names
(`trusted-types <names>`) adds one documented name, `microtags`.

## User Stories

1. As a page author with `require-trusted-types-for 'script'`, I want
   an empty microtags host to render, so that I do not have to add a
   default policy for a component library.
2. As a page author who lists allowed policy names, I want one
   documented name to allow, so that I know what microtags needs.
3. As a page author on an XHTML page, I want a host to render the same
   DOM as on an HTML page, so that the document type does not matter.
4. As a component author, I want to keep writing render functions
   that return HTML strings, so that server and client share them.
5. As a page author, I want a clear error when my policy forbids the
   `microtags` policy, so that I can find the directive to change.

## Implementation Decisions

- One module owns "HTML string to nodes". Both sinks go through it,
  and nothing else in the package assigns an HTML string.
- Trusted Types: where `trustedTypes` exists, that module creates a
  policy named `microtags` once, on first use, whose `createHTML`
  returns its input, and passes every string through it. Where
  `trustedTypes` does not exist, strings are used as they are. The
  policy is a pass-through on purpose: the markup is the component's
  own render output, and escaping stays the job of the templater and
  of render functions, as today.
- If creating the policy throws because the page does not allow the
  name, the error that reaches the console names the policy and the
  `trusted-types` directive.
- XML: the module always parses with the HTML parser. It makes its
  `<template>` in an inert HTML document
  (`document.implementation.createHTMLDocument`) and moves the parsed
  nodes into the host's document, so the result does not depend on
  the type of the page's document. The host fill replaces the host's
  children with those nodes and no longer assigns `innerHTML` on the
  host.
- The caller-content path keeps its behavior: the caller's original
  nodes replace the children placeholder, and identity is kept.
- Tag-name comparisons that assume upper case (`tagName` against
  `'INPUT'` and the like in `src/htm.browser.ts`) compare `localName`
  instead, because an XML document does not upper-case `tagName`.
- Bundle size is a stated priority (ADR-004). The shared module
  should cost less than the two sinks it replaces plus the policy;
  measure it with the existing size check.
- A new ADR records the policy name, why it is a pass-through, and
  the inert-document parse. The README gets a short "Content Security
  Policy" section with the policy name.

## Testing Decisions

- Tests check what a page can observe: the host's resulting child
  nodes compared with the same host on a plain HTML page, that no
  `securitypolicyviolation` event fires, and that no error is thrown.
  No test checks markup strings.
- Browser seam, the existing browser suite: a page served with
  `require-trusted-types-for 'script'` (the header has to come from
  the test server or a `<meta>` in the fixture), with and without a
  `trusted-types microtags` directive, covering an empty host, a host
  with content and an `html` template.
- The same three cases in a fixture served as
  `application/xhtml+xml`, including render output that holds `<br>`,
  a boolean attribute and an `&`.
- A case where the page forbids the policy name, checking that the
  error names it.
- Prior art for both environments, with repro scripts that serve the
  headers: `~/code/markdown-input/.scratch/faults/renders-under-trusted-types.md`,
  `wild-dom-xhtml-page.md` and `wild-dom-xml-adoption.md` in the same
  directory, and the server in
  `~/code/markdown-input/test/chaos/harness/server.ts`.

## Out of Scope

- Sanitizing render output.
- The Preact adapter, which hands its HTML to Preact.
- Server rendering, which runs no browser sink.
- Removing string render functions in favour of DOM construction.

## Further Notes

- The alternative to a named policy is to build nodes without any
  HTML sink. That needs no policy at all, but it means a client
  templater that never parses strings, which is a larger change and
  works against ADR-004.
- A second finding from the same work, not part of this spec: a host
  that connects before the parser has delivered its children is
  rendered as empty, and the parser then adds the authored nodes
  beside the rendered output. `md-input` handles that in its own
  setup. It may belong here instead, for every component that takes
  host content.
