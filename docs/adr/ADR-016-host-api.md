# ADR-016: Host API from the setup return value

Status: accepted

## Context

A host had no JavaScript API beyond its prop accessors. A component
that wraps an inner control cannot offer `copy()`, `stepUp()`, a
`focus()` that targets the inner element, or a `value` that reads the
live value of an inner input.

## Decision

`setup`'s callback may return an object. Core copies its own property
descriptors onto the host instance after `setup` returns, so methods,
getters and setters all work, and deletes them in a teardown cleanup.
Returning nothing behaves as before.

Members exist only while the host is set up. Before connect and after
teardown, the name falls back to the prototype: a prop accessor, a
native member, or nothing. A member shadows a same-named prop accessor
or native member while set up; `ctx.props` still reaches the prop inside
`setup`. The empty-host render reads props before `setup`, so it reads
accessors, never members. The Preact adapter and the templater assign
props as properties, so a shadowing member's setter receives the write.
That is intended.

`MicrotagElementClass` gains a third type parameter, `Api`, inferred
from the callback's return type and defaulting to an empty object.
The host type replaces the API's keys (`Omit` then intersect) rather
than intersecting, so a shadowed member has the API's type and does not
collapse to `never`. With no API the type is the same as before.

## Trade-offs

- Descriptors are copied once, after `setup` returns, so members
  added later are not seen. Members are not available during `setup`
  itself.
- Instance own properties are used rather than a prototype, so
  shadowing needs no per-class work, at the cost of one define call
  per connect.
- Core grows by about 20 B; the `microtags`, `microtags/generic` and
  bundle limits were raised (ADR-004).

## Consequences

Components can expose imperative APIs with inferred types. A member
that shadows a prop changes what assignment means for that name; the
component decides.
