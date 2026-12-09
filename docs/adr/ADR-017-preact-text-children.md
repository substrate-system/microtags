# ADR-017: Text children in the Preact adapter

**Date:** 2026-12-08

**Status:** Accepted

**Related:** [ADR-010][adr-010] (amended), [ADR-011][adr-011] (empty-host
render)

## Context

Light-DOM components such as a button take their label as content:
`<Button>Save</Button>`. ADR-010 rejects every child in `toPreact`,
because the element owns the host's children and Preact must stay out
of them. A Preact app had to pass the label as a prop, which the
component's other modes do not need.

Vnode children would make Preact manage nodes inside the element's
markup, which is what deletes that markup during `hydrate`. Text is
different: it can be serialized once and handed to the render function
as the `children` string it already takes.

## Decision

`toPreact` accepts text children: a string, a number, or an array of
them nested to any depth. `null`, `undefined` and booleans render
nothing. The parts are joined, escaped for an HTML text context (`&`,
`<`, `>`) in the shared adapter module, and passed to `renderParts` as
`children`.

- Server: the text is in the host's inner HTML.
- Hydration: unchanged. The text is in the server markup, and Preact
  does not touch the host's children.
- Client-only mount: the `__html` getter passes the text, so the host
  connects filled and core skips its own render (ADR-011).
- The browser build records the joined text of the render that
  committed the host. A later render with different joined text throws,
  naming the tag. Comparison is on the unescaped joined string, so
  `['Save ', 1]` equals `'Save 1'`.
- Any other child (a vnode or object) throws, naming the tag.

The element still owns the host's children. No region or component
children markers are added; those belong to the templater.

## Alternatives rejected

- Vnode children. Preact would manage nodes inside element-owned
  markup, and the server would need a nested `renderToString`, which
  loses Preact context.
- Text that follows later renders. It would need Preact or the adapter
  to write into element-owned nodes.

## Trade-offs

Text is fixed at commit. A changing label must be a declared prop.
Changed text throws rather than being ignored or warned about, so a
label that silently fails to update is caught in development. The
browser build grows by about 160 B.

## Consequences

- `PreactProps['children']` is the text children type, in both builds.
- ADR-010's "No Preact children" consequence is amended: vnode children
  are still rejected.
- The render record shape and registry symbols do not change.

[adr-010]: ADR-010-preact-adapter-ownership-split.md
[adr-011]: ADR-011-core-renders-empty-host.md
