# ADR-020: Declared events, host `on`/`off` and an opt-in wildcard

Status: accepted

## Context

A component's events share one flat namespace with every other event on
the page. `ctx.emit('change')` dispatches a bubbling `change`, which an
ancestor cannot tell apart from a native one or from another
component's. Authors typed a prefix by hand in every emit and every
listener. Those strings were untyped: a typo failed silently, and the
type of `detail` was declared elsewhere, by augmenting
`HTMLElementEventMap`.

A page also had no short way to listen on a host, and no way to hear
everything one host emits.

## Decision

### Declared events

- A new link, `withEvents`, declares a component's events. Its callback
  returns a record, and each key is an event named `<tag name>:<key>`,
  with the key exactly as written. A second call replaces the first.
- Nobody writes the name out. Code reads it from one frozen `events`
  object per component, which is a static on the class, a plain data
  property on the element prototype, and `ctx.events`. A component that
  declares nothing has an empty one. Core builds it.
- `EventName<Detail>`, the type of a name, is a string branded with the
  detail type. The brand is type-only. `TAG` stays typed `string`.
- `ctx.emit` adds no prefix. It dispatches the string it is given, so a
  declared name also works with `addEventListener`, `ctx.on`, a
  delegated listener and the `events` option of `toPreact`. The types
  check the detail of a declared name; any other string still compiles.
- Emitted events are cancelable by default.
- In the browser templater, `on<key>` on a host whose component declared
  `key` listens for the declared event.

### Host `on` and `off`

- Every host has `on(name, handler, options?)` and `off`, which call
  `addEventListener` and `removeEventListener` with the name as given.
  The handler receives the event. The types refuse a plain string and a
  name whose detail type the host does not declare.
- A listener added this way belongs to the caller and is not removed
  when the host disconnects.

### Wildcard

- `host.on('*', (type, event) => {})` hears every event the host emits
  by name through `ctx.emit`, declared or not. It does not hear native
  events, events from descendants, or an `Event` object given to
  `ctx.emit`. `ctx.emit('*')` throws.
- It is opt-in, by importing `microtags/wildcard`. That module registers
  a `mitt` factory under a `Symbol.for` key on `globalThis`, as render
  support does (ADR-009). Core never imports `mitt`, and `on('*')`
  throws an error naming the subpath when nothing is registered. The
  no-build bundles include it.

## Rejected alternative

An earlier design had `ctx.emit` and `host.on` add the tag name prefix
themselves. It renamed every event that existing components emit, and it
left the names untyped: they were still strings written by hand, only
shorter.

## Trade-offs

- Core grows for every component, including those that declare no events
  (ADR-004). The object and the link cost about 55 B, `on` and `off`
  about 20 B, and the wildcard hook about 95 B. Shorter equivalent forms
  elsewhere in core paid for the hook, so it raised no limit. The `mitt`
  code is paid for only by pages that import the wildcard.
- An undeclared name in `ctx.emit` is not refused, so a hand-written
  string can still hold a typo.
- `on` does not refuse another component's name when its detail type
  matches one of the host's events, because a name's type holds only its
  detail type. The listener then waits for that other component's event.
- A host listener for a declared event also hears a same-tag
  descendant's event, since it is a DOM listener. The wildcard does not.
- Other code can dispatch a declared name from any descendant, and a host
  listener hears that too. `ev.target` is then not a host of the
  component, although its type says so. `ev.currentTarget` is always the
  listening host while the handler runs, so the docs point to it.
- A component that declares `click` takes `onclick` in the templater away
  from the native click on its hosts.
- A throwing wildcard handler stops the remaining ones and the error
  comes out of `ctx.emit`.
- The `events` static is assigned, not defined read-only like `TAG` and
  `refs`, because that is smaller. The object itself is frozen.

## Consequences

Three things change for existing code:

- Emitted events are cancelable by default.
- A declared prop named `on`, `off` or `events` no longer compiles. There
  is no runtime check.
- `ctx.host` has a narrower type than `HTMLElement`: it gains the
  declared prop accessors, `on`, `off` and `events`.

Nothing else changes for a component that does not call `withEvents`.
What the wildcard module registers is a contract between package copies,
so changing its shape needs a new key.
