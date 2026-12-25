# ADR-019: What a page may hold and still be supported

**Date:** 2026-12-24

**Status:** Accepted

**Related:** [ADR-004](./ADR-004-client-bundle-size-outranks-ergonomics.md)
(client size), [ADR-018](./ADR-018-trusted-types-policy.md) (the parse
module). This record changes neither.

## Context

A component runs on pages its author never sees, next to markup from a
CMS or from visitors and scripts from other vendors. Two ordinary things
on such a page stopped microtags 0.1.13 from rendering:

- **A named element.** HTML lets a named `img`, `form`, `embed`, `object`
  or `iframe` shadow a member of `document`. With
  `<img name="importNode">` on the page, `document.importNode` is that
  image. microtags read seven members this way: `implementation`,
  `importNode`, `createElement`, `createTextNode`, `createComment`,
  `createDocumentFragment` and `createTreeWalker`. A host that needed a
  client render threw from `connectedCallback` and stayed empty, and
  `mount` threw to its caller.
- **An inherited key.** Old libraries and prototype pollution bugs leave
  enumerable keys on `Object.prototype`. Render support read such a key
  as a declared prop. A `null` value threw, on the server and in the
  browser, and any other value was written on the host tag as an
  attribute.

Both came from a chaos suite that tests a consumer of microtags against
hostile pages. A few other inherited keys break microtags in ways it
cannot reasonably prevent. Nothing said so, so a report could not be
judged as a bug or a limit.

## Decision

### Supported, and tested

- A named element that shadows a member of `document`, anywhere on the
  page. Two other kinds of named element are not covered; they are listed
  at the end of this record.
- Any inherited enumerable key on `Object.prototype`, with any value,
  `null` included, other than the names below.

A failure on such a page is a bug.

### Not supported

- **`value`, `writable`, `get`, `set`.** Every property descriptor
  written as an object literal inherits these. microtags' own descriptors
  (statics, prop accessors, signal brands) throw there, on the minified
  bundle too, which carries no helper from esbuild. The unminified build
  also carries esbuild's `__name` helper, which fails the same way, and
  so does `@preact/signals-core`.
- **A name that microtags reads from a plain object.** An absent option
  then reads as the inherited value. The names seen to fail are:

  | Name | Read from | Effect |
  |------|-----------|--------|
  | `key` | the props of each element in a region | `mount` throws "duplicate key" |
  | `reflect`, `inner` | the `withProps` options | the inherited value is used as the list of prop names |
  | `preact`, `ops` | the signal engine record (ADR-013) | throws "two signal engines" |

  The rule covers any name read this way, including an option added
  later. It is not limited to these five.

### How the supported cases are met

- **Methods come from `Document.prototype`** and are called on the page's
  `document`, which a named element cannot shadow. `implementation` is an
  accessor, so `src/parse.ts` reads it from a `new Document()`, which
  holds no elements. The inert document is still made once, and
  `importNode` still copies nodes into the page's document, so ADR-018's
  consequences hold as written.
- **Render support walks own keys only** when it serializes declared
  props. The change is in `src/render-support.ts`, so core pays nothing
  for it, and the render record keeps its shape.
- **The record of bound control values has no prototype.** The browser
  templater writes `value`, `checked` and `selected` on form controls
  only when the bound value changed. The record was an object literal, so
  an inherited `checked` read as the last bound value and the write was
  skipped, with no error.
- **CommonJS files get an own-key export helper.** esbuild defines the
  exports of a CommonJS file with a helper that loops over inherited
  keys, so each file threw at load when a key was already set. No esbuild
  option changes the helper, so `scripts/own-keys.ts` rewrites its loop
  after `build-cjs`, and stops the build if the helper is not the one it
  knows. The ES modules never had it.
- **Core's two loops over inherited keys stay.** One copies prop values
  for the host fill, where render support now ignores an extra key. The
  other removes Host API members at teardown, where an inherited key can
  only delete a property of the same name that the page itself set on the
  host. Neither has a reported effect, and core is near its size limit.
- **The Preact adapter's loops stay.** Preact walks vnode props with the
  same kind of loop, so an inherited key is in every vnode on such a page
  whatever the adapter does. The rule for inherited keys therefore does
  not cover `microtags/preact`.

## Alternatives considered

Guarding every descriptor, for example by giving each one a `null`
prototype, would support the first group. It costs client bytes on every
page, which works against ADR-004, to serve a page that most other
libraries cannot run on either.

## Trade-offs

Cost, minified and brotlied. All three columns were measured in one
install, with alien-signals 3.2.1 and `@preact/signals` 2.12.0:

| Entry | Before | Named elements | Both fixes | Limit |
|-------|--------|----------------|------------|-------|
| `microtags` | 4978 B | 4961 B | 4961 B | 5 kB |
| `microtags/generic` | 3516 B | 3521 B | 3521 B | 3.55 kB |
| `microtags/htm` | 2051 B | 2051 B | 2050 B | 5 kB |
| `microtags/htm (browser)` | 5524 B | 5546 B | 5548 B | 5.55 kB |
| `microtags/bundle` | 9395 B | 9389 B | 9386 B | 9.4 kB |
| `microtags/bundle/preact` | 9410 B | 9442 B | 9412 B | 9.45 kB |

No limit was raised. The most direct form of each fix was over the limit
of `microtags/htm (browser)` and both bundles, so equivalent forms were
measured until one fit.

The control record fix came later, measured in the same way:
`microtags/htm (browser)` went from 5548 B to 5543 B, `microtags/bundle`
from 9386 B to 9385 B and `microtags/bundle/preact` from 9412 B to
9442 B. The direct form was over a limit here too, so its statement order
was chosen by size.

## Consequences

- The `/named-elements` and `/inherited-keys` pages of `npm run test:env`
  compare a render on each kind of page with the plain page.
  `npm run test:ssr` covers inherited keys on the server, and
  `npm run test:bundles` loads each CommonJS entry beside one.
- `src/parse.ts` and `src/htm.browser.ts` must not read a member of
  `document` by name.
- A new option name joins the unsupported names without a change to this
  record.
- An inherited key is never a declared prop, but it can still supply the
  value of one. If a component declares a prop `x` and the caller leaves
  `x` out of the props object, a render on a page with
  `Object.prototype.x` reads the inherited value.
- A namespace import passed to `signals()` makes esbuild emit a helper
  that walks the namespace with a loop over inherited keys. An app
  bundled that way throws on a polluted page before microtags runs.
  Named imports avoid it, as the README says.
- `microtags/build`, `microtags/esbuild` and `microtags/vite` are not
  covered. They load `typescript`, whose CommonJS file has the same
  helper and throws. They run in a build tool, not on a page or in a
  server.

Left out of scope, and not covered by the rule above:

- Named controls inside a `<form>`, which shadow members of that form in
  the same way. A `mount` container or a form in a template can be one.
  In chromium, `mount` throws for a template with
  `<input name="setAttribute">` inside a form that has an attribute.
- A named element that becomes a global the browser lacks. In a browser
  without Trusted Types, an element with the `name` or `id`
  `trustedTypes` is read as the policy factory, so every client render
  throws. Seen in chromium with `trustedTypes` deleted from the page.
- Form state after a Back navigation. `importNode` upgrades a component
  before it is connected, and neither Chromium nor WebKit restores form
  state to such an element. A fix would change when a parsed host is
  upgraded, which ADR-014, ADR-018 and the browser templater depend on,
  so it needs its own decision.
