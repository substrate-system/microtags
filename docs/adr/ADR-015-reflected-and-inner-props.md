# ADR-015: Reflected and inner props

**Date:** 2026-12-08

**Status:** Accepted

**Related:** [ADR-004](ADR-004-client-bundle-size-outranks-ergonomics.md)
(client size), [ADR-009](ADR-009-server-render-support-through-render-link.md)
(render support)

## Context

A component library built on microtags needs two things the prop DSL
lacks. Styles and selectors that read host attributes (`[disabled]`)
need the attribute to follow the prop. And a value such as `id` or
`aria-label` that belongs on an inner form control is serialized onto
the host tag too, which duplicates ids and adds a tab stop.

## Decision

`withProps` takes an optional second argument, `{ reflect, inner }`,
two lists of declared prop names, typed against the definitions. A name
must be an attribute-backed prop and may not be in both lists. Both are
type errors; the runtime does not check.

Reflect: while a host is set up, an effect keeps the attribute of each
reflected prop in step with its value, torn down with the host. The
prop's absent value (the coercer's result for `null`, compared with
`Object.is`) removes the attribute, `true` writes `''`, anything else
writes `String(value)`. Nothing is written when the current attribute
already coerces to the value. Core never writes from the constructor.

Inner: the prop is recorded with the existing `prop-only` serializer
kind, so the statics leave it off the host tag while the render function
still receives it. The render record and render support do not change.
In the browser, `attributeChangedCallback` coerces the attribute into
the prop and removes it; the removal (a `null` attribute) does not reset
the prop. The attribute is removed under whichever name the host holds,
the declared one or its lower-case form (ADR-018). The prop is cleared
by writing its absent value through the accessor.

## Trade-offs

- Serialization in core is small and differs from the server's: JSON
  and schema props reflect through `String(value)`.
- An inner prop named like a native property (`id`) replaces the native
  accessor.
- On a hydrated host the attribute is absent, so an inner prop starts at
  its absent value; the component must not clear the inner element on
  it at first run.
- Core grew about 0.1 kB (ADR-004 accepts this for opt-in features).

## Consequences

Existing components are unaffected. Size limits for `microtags`,
`microtags/generic` and both bundles were raised.
