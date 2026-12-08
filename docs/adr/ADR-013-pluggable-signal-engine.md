# ADR-013: Pluggable signal engine (supersedes ADR-001)

**Date:** 2026-11-30

**Status:** Accepted

**Related:** [ADR-001][adr-001] (superseded), [ADR-004][adr-004]
(client size), [ADR-007][adr-007] (client templater),
[ADR-010][adr-010] (Preact adapter)

## Context

ADR-001 made alien-signals the only reactive primitive. A signal is a
callable (`s()` reads, `s(v)` writes), and that shape is load-bearing
across the code: the `Signal<T>` type, `Serialized<T>`, prop accessors
(any function assigned is taken to be a signal), and both templaters
(a function in a hole is a reactive region).

An app that keeps its state in `@preact/signals` (the audience of the
Preact adapter, ADR-010) cannot drive microtags with it. An
alien-signals effect never tracks a Preact signal, so binding one to a
prop or putting it in a hole renders once and never updates. The two
libraries are separate reactive graphs. Shipping both also costs about
4 kB of signal code.

Facts about `@preact/signals-core` 1.14.5 that shape the design:

- Signals are objects read and written through `.value`, with
  `peek()`. Each carries `brand === Symbol.for('preact-signals')` on
  its prototype, so detection survives duplicate package copies.
- An effect created inside another effect is not owned by it: it
  survives the outer effect's re-run and dispose. There is no
  `effectScope`. The browser templater depends on alien-signals'
  child-effect disposal for regions and attribute bindings.
- `@preact/signals` depends on `@preact/signals-core`, so an app using
  the former and a library using the latter share one graph when the
  package is deduplicated.

## Decision

A page runs on one **signal engine**: alien-signals or Preact signals.

- **Signal shape.** Signals are read and written through `.value`
  everywhere. The public `Signal<T>` is the structural
  `{ value:T; peek():T }`, with `ReadonlySignal<T>` for computed
  values. A Preact signal satisfies it as-is; alien-signals signals
  are wrapped in a `.value` object branded
  `Symbol.for('microtags.signal')`.

- **Detection.** A value is a signal when it carries either brand,
  `Symbol.for('microtags.signal')` or `Symbol.for('preact-signals')`.
  Both templaters and the prop accessors use this check; the server
  templater needs no engine to make it. A plain function in a
  child-position hole stays reactive (so the keyed-list pattern keeps
  working). A prop accessor binds only a detected signal; a function
  assigned to it is an ordinary value.

- **Default entries.** `microtags`, `microtags/context` and
  `microtags/htm` have alien-signals built in at build time, with no
  runtime lookup. alien-signals stays a regular dependency.

- **Generic entries.** `microtags/generic`,
  `microtags/generic/context` and `microtags/generic/htm` (browser
  condition only) read the engine registered at runtime under a
  `Symbol.for` key. They share source with the default entries; the
  build swaps the reactivity module. Using a generic entry before an
  engine is registered throws an error naming `microtags/signals/*`.

- **Engine registration.** `microtags/signals/alien` and
  `microtags/signals/preact` each export `signals(lib)`, which takes
  the library module and returns the `.value` API (`signal`,
  `computed`, `effect`, `batch`, `untracked`) and registers the
  library as the page's engine. Registering a second, different
  engine throws. The default entries record that alien-signals is
  built in, so a Preact engine alongside them throws. Both
  `@preact/signals` and `@preact/signals-core` are accepted;
  `@preact/signals-core` is an optional peer dependency.

- **Nested effects.** On the Preact engine, microtags tracks effect
  ownership itself: an effect created while another runs is disposed
  when that one re-runs or is disposed. This covers effects users
  create through `signals(lib).effect` as well as microtags' own. The
  alien-signals engine keeps the library's own child disposal.

- **Bound props.** Writing `.value` on a bound prop inside setup
  throws, as calling the prop signal with a value did before.

- **Minified builds.** `microtags/bundle` (alien-signals) and
  `microtags/bundle/preact` are one minified file each, holding the
  library, core, `context`, `render`, the browser `htm`, and the signal
  API. Their entry modules are `src/bundle/index.ts` and
  `src/bundle/preact.ts`. `microtags/min/alien` and
  `microtags/min/preact` are minified builds of the `signals()` modules
  alone. The per-entry min files, `microtags/min` included, are
  removed. One bundle per engine means one copy of the engine; the old
  layout inlined alien-signals into each min file, so a page loading
  two of them had two graphs.

This is a breaking change, released as 0.2.0.

## Consequences

Easier: an app on `@preact/signals` binds its own signals to props and
holes, and microtags effects track them. A Preact app ships one signal
library. Component code reads the same on either engine, so a
published component works on both. A function-valued prop can now be
set through its accessor.

Harder: every component changes from `s()` / `s(v)` to `s.value`.
Authors on the default path import `signal` from microtags rather
than alien-signals, since raw alien-signals signals are callables. The
`.value` wrapper costs bytes in core, so the core size limit rises
(measured when implemented). The browser suite runs under both
engines. Mixing default and generic entries on one page is a mistake
caught at runtime by the engine check, not at build time. No-build
users who also load `@preact/signals` from a CDN get two Preact
signal copies; they must use the signal API exported by
`microtags/bundle/preact`.

Measured sizes (min + brotli, size-limit), before at the last commit
without this change and after with it, both from the split ESM build:

| Entry | Before | After |
|-------|--------|-------|
| `microtags` | 4.35 kB | 4.48 kB |
| `microtags/htm` (browser) | 5.29 kB | 5.46 kB |
| `microtags/preact` (browser) | 592 B | 757 B |
| `microtags/generic` | (new) | 3.04 kB |
| `microtags/bundle` | (new) | 8.91 kB |
| `microtags/bundle/preact` | (new) | 9.00 kB |
| `microtags/min/alien` | (new) | 426 B |
| `microtags/min/preact` | (new) | 483 B |

The size entries used to measure a minified file per entry, which no
longer exists. The core limit moved from 4.25 kB to 4.5 kB, and only
part of that is this change: the same code before it measured 4.23 kB
as a min file and 4.35 kB from the split build.

Future changes to the engine contract need care: it is a contract
between microtags and two external libraries, and the detection brands
are a contract between package copies.

[adr-001]: ADR-001-alien-signals-for-reactivity.md
[adr-004]: ADR-004-client-bundle-size-outranks-ergonomics.md
[adr-007]: ADR-007-client-templater.md
[adr-010]: ADR-010-preact-adapter-ownership-split.md
