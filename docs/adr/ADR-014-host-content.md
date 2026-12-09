# ADR-014: Host content renders around caller content

**Date:** 2026-12-08

**Status:** Accepted

**Amends:** [ADR-011](./ADR-011-core-renders-empty-host.md)

**Related:** [ADR-004](./ADR-004-client-bundle-size-outranks-ergonomics.md)

## Context

ADR-011 treats a non-empty host as server markup. A component that
wraps the caller's content, such as
`<my-button>Save</my-button>`, therefore cannot be client-rendered: the
host is not rendered and its `r.one` refs throw the missing-refs error.

## Decision

When a host connects with content, its class kept its render link, and
at least one `r.one` ref does not resolve, core treats the child nodes
as caller content and renders.

- **Detection.** Unresolved `r.one` refs, not a marker. A host whose
  `r.one` refs all resolve is server markup and is left alone, which
  tells hydration from client render. A component with no `r.one` refs
  never takes this path.
- **Ordering.** Same point as the empty-host render: after required
  contexts are available, before refs resolve and setup runs, once per
  host.
- **Identity.** Core detaches the child nodes, calls `renderParts` with
  an empty `<template data-mt-children>` as `children`, writes the
  result as inner HTML, then replaces the placeholder with the detached
  nodes. A template parses almost anywhere and is found with one query.
- **Ignored children.** If the output has no placeholder, the content is
  dropped.
- **Input.** The current value of every declared prop, no extra attrs.
- **Stripped link, server.** No change: missing-refs error, and the
  server statics already take `children` as a string.

## Trade-offs

- Broken server markup on a class that kept its render link is rendered
  over rather than reported, since the refs resolve afterwards.
- Content must be present when the host connects. A host created by
  the main-document parser after its class is defined connects at the
  start tag, before its children are parsed, so it looks empty and the
  empty-host render runs without `children`; the parser then appends
  the content after the rendered markup. Define the class after the
  markup is parsed, or build the host with `innerHTML` or
  `importNode`.
- Core grows by about 0.13 kB brotli; the `microtags`,
  `microtags/generic` and both bundle limits are raised (ADR-004).

## Consequences

- Library components that wrap caller content can be client-rendered.
- Setup still has one code path, with refs resolved after the render.
