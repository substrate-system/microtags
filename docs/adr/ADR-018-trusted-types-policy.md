# ADR-018: One pass-through Trusted Types policy for parsed HTML

**Date:** 2026-12-23

**Status:** Accepted

**Related:** [ADR-004](./ADR-004-client-bundle-size-outranks-ergonomics.md)
(client size), [ADR-007](./ADR-007-client-templater.md) (client
templater), [ADR-011](./ADR-011-core-renders-empty-host.md) and
[ADR-014](./ADR-014-host-content.md) (host fill)

## Context

A page can enforce Trusted Types with
`Content-Security-Policy: require-trusted-types-for 'script'`. The
browser then refuses a plain string assigned to `innerHTML`. Core's
host fill and the browser templater each made such an assignment, so
an empty host, a host with caller content and a mounted template all
stayed unrendered. Hydration writes no HTML into the page and was not
affected, except for a template with a `raw()` value, which `mount`
parses to find the nodes it covers.

## Decision

`src/parse.ts` is the one module that turns an HTML string into nodes.
Core and the browser templater both call its `parse`, and nothing else
in the package assigns an HTML string.

- **Policy name.** Where `trustedTypes` exists, `parse` creates a
  policy named `microtags` and passes every string through it. A page
  that lists allowed names adds that one. Where `trustedTypes` does not
  exist, the string is used as it is.
- **Pass-through.** The policy's `createHTML` returns its input. The
  markup is the component's own render output, and escaping stays the
  job of the templater and of render functions. A sanitizer here would
  cost bytes and could change output that is correct.
- **Created on first use.** A page that only hydrates server markup
  never creates the policy, so it needs no change to its directive. The
  exception is a template with a `raw()` value: the server marks no end
  for one, so adoption parses it to count its nodes. Counting them
  without the browser's parser would need an HTML tokenizer in the
  client bundle, which works against ADR-004.
- **A refusal is rethrown with the directive's name.** When a page's
  `trusted-types` directive leaves out `microtags`, `createPolicy`
  throws. Chromium's message names the policy but not the directive, so
  `parse` throws an error that starts with `trusted-types microtags:`
  and ends with the browser's message, which also tells a missing name
  from a second copy without `'allow-duplicates'`. Both names are in our
  own prefix because the browser's wording is not standard. The error is
  not swallowed and there is no fallback to a plain string, which the
  page would block anyway.
- **Not shared between package copies.** A policy stored under a global
  symbol would hand every script on the page a way to turn any string
  into trusted HTML. Each copy of microtags creates its own instead, so
  a page that loads two copies and lists allowed names also needs
  `'allow-duplicates'`.

### XHTML pages

On a page served as `application/xhtml+xml`, `innerHTML` parses XML, so
render output such as `<br>`, a boolean attribute with no value, a bare
`&` or `&nbsp;` threw a `SyntaxError`. An XML document also does not
upper-case `tagName`, which the browser templater relied on.

- **Inert-document parse.** `parse` makes its `<template>` in a document
  from `document.implementation.createHTMLDocument`, created once and
  reused, and imports the parsed nodes into the page's document. The
  HTML parser runs whatever the type of the page, so render functions
  keep returning HTML strings. In an XML document that is not XHTML,
  `document.createElement('template')` gives no template element, and
  this parse does. Such pages are not tested.
- **`localName` comparisons.** The templater compares `localName` with a
  lower-case tag. With `tagName`, `mount` over server markup on an XHTML
  page warned about every element, a region re-run created its nodes
  again, and a bound `value` was written as an attribute.
- **Mixed-case names.** The HTML parser lower-cases attribute names, and
  so do `getAttribute` and `setAttribute` in an HTML document, but in an
  XML document those two keep the case. Core therefore looks for a
  prop's attribute under its declared name, which is how XML markup of
  the page holds it, and then in lower case, which is how `parse`
  leaves it. The browser reports a later change only for a name that
  `observedAttributes` lists exactly, so core observes both names of
  every attribute-backed prop and resolves a change to the declared
  prop, without regard to case. The templater lower-cases the names it
  writes to HTML elements, and leaves those of adopted SVG elements,
  such as `viewBox`, as they are.

## Alternatives considered

Building nodes with no HTML sink needs no policy at all. It means a
client templater that never parses strings, and render functions that
do not return them. That is a larger change and more client code, which
works against ADR-004.

## Trade-offs

- Trusted Types does not protect a page from a render function that
  fails to escape its input. Allowing the `microtags` policy means
  trusting the page's components.
- Cost, minified and brotlied:

  | Entry | Before | After |
  |-------|--------|-------|
  | `microtags` | 4.81 kB | 4.87 kB |
  | `microtags/generic` | 3.38 kB | 3.44 kB |
  | `microtags/htm (browser)` | 5.46 kB | 5.49 kB |
  | `microtags/bundle` | 9.27 kB | 9.29 kB |
  | `microtags/bundle/preact` | 9.32 kB | 9.32 kB |

  The limits of `microtags` and `microtags/generic` are raised to
  4.9 kB and 3.45 kB.
- Cost of XHTML support alone, measured from the "After" column:

  | Entry | Before | After |
  |-------|--------|-------|
  | `microtags` | 4873 B | 4911 B |
  | `microtags/generic` | 3440 B | 3463 B |
  | `microtags/htm (browser)` | 5487 B | 5490 B |
  | `microtags/bundle` | 9287 B | 9287 B |
  | `microtags/bundle/preact` | 9321 B | 9334 B |

  The limits of `microtags` and `microtags/generic` are raised to
  4.95 kB and 3.5 kB.
- Cost of rethrowing a refusal alone, measured from the same column:

  | Entry | Before | After |
  |-------|--------|-------|
  | `microtags` | 4873 B | 4892 B |
  | `microtags/generic` | 3440 B | 3461 B |
  | `microtags/htm (browser)` | 5487 B | 5513 B |
  | `microtags/bundle` | 9287 B | 9361 B |
  | `microtags/bundle/preact` | 9321 B | 9344 B |

  The limits of `microtags/generic`, `microtags/htm (browser)` and
  `microtags/bundle` are raised to 3.5 kB, 5.55 kB and 9.4 kB.
- Cost of both together, measured from the same column:

  | Entry | Before | After |
  |-------|--------|-------|
  | `microtags` | 4873 B | 4924 B |
  | `microtags/generic` | 3440 B | 3482 B |
  | `microtags/htm (browser)` | 5487 B | 5529 B |
  | `microtags/bundle` | 9287 B | 9335 B |
  | `microtags/bundle/preact` | 9321 B | 9388 B |

  The limit of `microtags/bundle/preact` is raised to 9.4 kB.
- Cost of matching mixed-case names, measured from the last column:

  | Entry | Before | After |
  |-------|--------|-------|
  | `microtags` | 4924 B | 4978 B |
  | `microtags/generic` | 3482 B | 3516 B |
  | `microtags/htm (browser)` | 5529 B | 5524 B |
  | `microtags/bundle` | 9335 B | 9395 B |
  | `microtags/bundle/preact` | 9388 B | 9410 B |

  The limits of `microtags`, `microtags/generic` and
  `microtags/bundle/preact` are raised to 5 kB, 3.55 kB and 9.45 kB.
- Cost of observing both names (2026-12-30), measured from the commit
  before it:

  | Entry | Before | After |
  |-------|--------|-------|
  | `microtags` | 5040 B | 5033 B |
  | `microtags/generic` | 3593 B | 3593 B |
  | `microtags/htm (browser)` | 5571 B | 5571 B |
  | `microtags/bundle` | 9632 B | 9639 B |
  | `microtags/bundle/preact` | 9700 B | 9671 B |

  The builder's separate list of prop names was dropped in the same
  change, which pays for it. No limit is raised.

## Consequences

- All three kinds of render give the same DOM under Trusted Types as on
  a plain page, and on an XHTML page with or without Trusted Types.
  `npm run test:env` checks this.
- On an XHTML page, `document.createElement` keeps the case of a tag
  name, so a template there must write its tags in lower case. A
  built-in attribute in the page's own markup, server-rendered markup
  included, must be lower case too: adoption does not rewrite static
  attributes.
- On a page that refuses the policy, a host that needs a client render
  throws from `connectedCallback`, which the browser reports as an
  uncaught error, and keeps the nodes it had. `mount` throws to its
  caller, also over server markup when the template has a `raw()`
  value; the server's nodes stay, but the value's siblings and
  everything after them are left without bindings. Hosts that need no client render are not affected.
- Host output is parsed in a `<template>`, which accepts content that
  the host as parsing context would drop, such as a bare `<tr>`. The
  amendment to ADR-014 introduced this, and `parse` keeps it.
- `parse` copies the nodes with `document.importNode`, which upgrades a
  nested component before it is inserted: its constructor runs while it
  is still detached. With `innerHTML` on a connected host it was
  upgraded on insertion. It still connects when the finished output is
  attached, with the caller's nodes in place.
- The Preact adapter is not covered. It hands its HTML to Preact, which
  makes its own `innerHTML` assignment.
