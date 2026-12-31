# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).


## Unreleased

### Added

- `withEvents` declares a component's events in the builder chain. Each
  is named `<tag name>:<key>`, and the names are on an `events` object on
  the class, on every host and on the setup context. See
  [ADR-020](docs/adr/ADR-020-declared-events.md).
- The `EventName<Detail>` type: a declared event's name, branded with
  the type of its `detail`.
- Every host has `on` and `off`, which add and remove a listener for one
  of its declared events. The types refuse a plain string and a name whose
  `detail` type the host does not declare. The handler's event has the
  declared `detail`, with `null` in place of a declared `undefined`, and
  the host as `currentTarget` and `target`.
- The `EventOf<typeof El, 'change'>` type: the event a handler gets, for
  handlers declared out of line. The `HostListeners` type describes `on`
  and `off`, and the `HostOn` and `HostOff` types describe one each.
- `ctx.on` takes a declared name and types the handler's event with its
  `detail`.
- `microtags/wildcard`, an opt-in entry. With it imported,
  `host.on('*', (type, event) => {})` hears every event that host emits
  by name with `ctx.emit`, and `host.off('*', handler)` removes the
  handler. Without the import, `on('*')` throws.
- `microtags/bundle` and `microtags/bundle/preact` have wildcard support
  built in, so a page that loads one needs no extra import for
  `host.on('*', handler)`.

### Changed

- A declared prop named `on`, `off` or `events` no longer compiles. Those
  names are taken on every host.
- `ctx.host` has a narrower type than `HTMLElement`: it also has the
  declared props, `on`, `off` and `events`. It does not have the members
  of the Host API that `setup` returns.
- Events emitted by name with `ctx.emit` are cancelable by default, so it
  returns `false` when a listener calls `preventDefault()`. Pass
  `{ cancelable: false }` as the third argument for the old behavior.
- `ctx.emit` checks the `detail` of a declared event's name against its
  declared type, and a union of names takes a `detail` that fits each of
  them. Any other string still takes any `detail`.
- `ctx.emit('*')` throws. That name is taken by wildcard listeners.
- In the browser templater, a function-valued `on<key>` prop on a host
  whose component declared `key` with `withEvents` listens for the
  declared event, `<tag name>:<key>`. The match is case-sensitive. Other
  `on*` props are unchanged.
- **Breaking:** on the server, `h` from `microtags/htm` escapes string
  children, as the browser build does. Wrap an HTML string in `raw()` to
  write it as markup. See
  [ADR-021](docs/adr/ADR-021-what-a-template-hole-may-hold.md).
- **Breaking:** on the server, `h` from `microtags/htm` throws for a tag
  name that does not start with an ASCII letter, or that holds
  whitespace, `/` or `>`. This includes `<!doctype html>` and the empty
  tag `<>` in an `html` template, which gave invalid HTML before.
- **Breaking:** `toAttributes` from `microtags/util` escapes values. A
  caller that escaped them first must stop, or they are escaped twice.
- **Breaking:** `toAttributes` skips invalid attribute names.
- **Breaking:** an attribute whose name starts with `on`, in any letter
  case, is no longer written by `html`, `h`, a component's host tag or
  `toAttributes`. In a template, a function under such a name is still a
  listener. This leaves out a typed `onclick="go()"` and a non-prop name
  such as `only`. See
  [ADR-021](docs/adr/ADR-021-what-a-template-hole-may-hold.md).
- **Breaking:** in the browser, an object in child position is shown as
  text unless `h` made it, as on the server. Before, an object with a `t`
  key, which data from JSON can hold, became an element. Markup from an
  older copy of microtags also mounts as text, so load the same version
  everywhere on a page. See
  [ADR-021](docs/adr/ADR-021-what-a-template-hole-may-hold.md).
- A JSON prop whose value is `null` is rendered as the attribute value
  `null`, so the browser reads it as `null`. It was left out before.
- The dispose function of `mount` unbinds the component props that the
  mount bound. Each keeps its last value. A component that a region drops
  is unbound too.

### Fixed

- A plain value assigned to a bound component prop is the only value that
  effects see. They ran first with the value from before the binding.
- On the server, `html` escapes strings inside arrays, at any depth, and
  in arrays that a signal or function returns. Any other child that is not
  markup, such as an object, is turned into a string and escaped too.
- On the server, a template that is only one hole writes nothing for
  `false`, and reads a function once as a region, as it does inside an
  element.
- `microtags/build`, `microtags/esbuild` and `microtags/vite` load
  through `import` in Node.
- The transform's `cascade` option no longer removes an import whose
  default binding is still used. The same holds for a namespace binding
  beside a default one.
- A kept render link gets its `microtags/render-support` import when the
  transform's `cascade` option removed an unused import of that module.
  It gets one beside a type-only import of that module too, and none when
  `cascade` removed the component that had the link.
- The transform's `cascade` option no longer writes invalid syntax when
  the last two or more names of a named import are unused.
- The transform no longer strips `.render()` from a chain that starts at
  a local binding named like the imported `define`.
- `renderList` and `render` run `update` for a new element whose item is
  `undefined`.
- The children passed to a component are bound when the browser templater
  creates the host: listeners are called, and signals update the page.
  Before, they were bound only when the host was adopted from server HTML
  or a region ran again.

## v0.2.0

**Breaking release.** See
[ADR-013](docs/adr/ADR-013-pluggable-signal-engine.md) and "Upgrading
from 0.1" in the README.

### Changed

- Signals are read and written through `.value`. Callable signals are no
  longer recognised: `ctx.props.x()` becomes `ctx.props.x.value`.
- A function assigned to a prop accessor is stored as the value. Only a
  signal is bound.
- Create signals with `signals(lib)` from `microtags/signals/alien` or
  `microtags/signals/preact`, not directly from `alien-signals`.

### Added

- `microtags/generic`, `microtags/generic/context` and
  `microtags/generic/htm`, which run on a registered signal engine,
  including Preact signals.
- `microtags/signals/alien` and `microtags/signals/preact`.
- `microtags/bundle` and `microtags/bundle/preact`: one minified file
  per signal engine for pages with no build step.
- `microtags/min/alien` and `microtags/min/preact`: minified builds of
  `microtags/signals/alien` and `microtags/signals/preact`.
- `toPreact` components take a signal for a declared prop.

### Removed

- The `peek` and `untracked` exports of `microtags`. Get them from
  `signals(lib)`.
- `microtags/min` and the per-entry minified files.

## [0.1.6](https://github.com/nichoth/microtags/compare/v0.1.5...v0.1.6)

Add a bunch of comments, fix some types.

## [v0.1.5](https://github.com/nichoth/microtags/compare/v0.1.4...v0.1.5)

### Commits

- Squash commit of form-controls [`f2a37da`](https://github.com/nichoth/microtags/commit/f2a37daa84418c00fafe1a0a97cb9c62cd9f7db8)
- create tickets for forms [`2f282a9`](https://github.com/nichoth/microtags/commit/2f282a9c00349e125d97d7c0c8e6f56f1cfede1a)

## [v0.1.4](https://github.com/nichoth/microtags/compare/v0.1.3...v0.1.4) - 2026-11-23

### Commits

- fix double define error [`5d558f9`](https://github.com/nichoth/microtags/commit/5d558f98e0627e049aa408b5fc21311d27a58c75)

## [v0.1.3](https://github.com/nichoth/microtags/compare/v0.1.2...v0.1.3) - 2026-11-12

## [v0.1.2](https://github.com/nichoth/microtags/compare/v0.1.1...v0.1.2) - 2026-11-12

### Commits

- Squash commit of wip: [`4386e16`](https://github.com/nichoth/microtags/commit/4386e1653bd1cdf37e6694647c26cfaadea5a469)

## [v0.1.1](https://github.com/nichoth/microtags/compare/v0.1.0...v0.1.1) - 2026-11-08

## [v0.1.0](https://github.com/nichoth/microtags/compare/v0.0.14...v0.1.0) - 2026-11-08

### Commits

- **Breaking change:** Squash merge of branch wip-adding-hono-to-hydration-example [`4d5b66d`](https://github.com/nichoth/microtags/commit/4d5b66d09f485c3f91eb97de274ebe96a3da6898)
- fix lint [`eabc1a3`](https://github.com/nichoth/microtags/commit/eabc1a384416aff590a15fb03f2716d99ff33514)

## [v0.0.14](https://github.com/nichoth/microtags/compare/v0.0.13...v0.0.14) - 2026-09-22

### Commits

- better docs [`1d13372`](https://github.com/nichoth/microtags/commit/1d1337220b521bd184cccae18da5ba4cf70ebb05)

## [v0.0.13](https://github.com/nichoth/microtags/compare/v0.0.12...v0.0.13) - 2026-09-22

### Commits

- fix package.json [`65281d6`](https://github.com/nichoth/microtags/commit/65281d65624e231185983714fa5d5895ec500777)
- fix lint [`97142aa`](https://github.com/nichoth/microtags/commit/97142aa40c404e2e1452e4c1153686cf0d515210)

## [v0.0.12](https://github.com/nichoth/microtags/compare/v0.0.11...v0.0.12) - 2026-07-01

### Commits

- better docs [`348444f`](https://github.com/nichoth/microtags/commit/348444f34d1496b6670337174b90e2abfe74ac04)

## [v0.0.11](https://github.com/nichoth/microtags/compare/v0.0.10...v0.0.11) - 2026-07-01

## [v0.0.10](https://github.com/nichoth/microtags/compare/v0.0.9...v0.0.10) - 2026-07-01

### Commits

- better docs [`b49288d`](https://github.com/nichoth/microtags/commit/b49288d985988dd659acc79f7aa6d7b38b5a9919)
- better docs [`9fa07f5`](https://github.com/nichoth/microtags/commit/9fa07f580978b86cf4d0df8bdaa15909a1aff6d5)
- docs [`7bc8c2c`](https://github.com/nichoth/microtags/commit/7bc8c2ca517e4005fd6b33d8af5a58dbdb2b3d29)

## [v0.0.9](https://github.com/nichoth/microtags/compare/v0.0.8...v0.0.9) - 2026-06-29

### Commits

- add typed event [`3d83a88`](https://github.com/nichoth/microtags/commit/3d83a880e985292bb9f0ef198e049438c6978a1e)
- add dynamic size to README [`90250bc`](https://github.com/nichoth/microtags/commit/90250bcae0b7916b2cf41ad82c2b5095ec78aaa3)

## [v0.0.8](https://github.com/nichoth/microtags/compare/v0.0.7...v0.0.8) - 2026-06-29

### Commits

- fix types [`6755976`](https://github.com/nichoth/microtags/commit/675597609c34b918a4dc1665eacc084f67db3d25)

## [v0.0.7](https://github.com/nichoth/microtags/compare/v0.0.6...v0.0.7) - 2026-06-29

## [v0.0.6](https://github.com/nichoth/microtags/compare/v0.0.5...v0.0.6) - 2026-06-29

### Commits

- better docs, util [`b23ce15`](https://github.com/nichoth/microtags/commit/b23ce15e4bf49a88908a349bd32da3d712db8223)
- docs [`aa398d4`](https://github.com/nichoth/microtags/commit/aa398d415320f881b77b587113aa1fe9c21581ec)
- wip [`4cd8e7a`](https://github.com/nichoth/microtags/commit/4cd8e7a98763c30ed62ffaa6fd4d4f4e8320824b)

## [v0.0.5](https://github.com/nichoth/microtags/compare/v0.0.4...v0.0.5) - 2026-06-29

## [v0.0.4](https://github.com/nichoth/microtags/compare/v0.0.3...v0.0.4) - 2026-06-29

### Commits

- add examples of render/renderList [`6a27c8a`](https://github.com/nichoth/microtags/commit/6a27c8a809b5af3fff3496af15bcf1c9101ac9f6)
- better docs [`9af8c27`](https://github.com/nichoth/microtags/commit/9af8c275799d0c01039fc84c06ce8078cb2eba40)
- better variable name [`30469ed`](https://github.com/nichoth/microtags/commit/30469ed6bf2adfa4b9ae09a345a7a97cbcde6ce9)

## [v0.0.3](https://github.com/nichoth/microtags/compare/v0.0.2...v0.0.3) - 2026-06-28

## v0.0.2 - 2026-06-28

### Commits

- init [`1dede52`](https://github.com/nichoth/microtags/commit/1dede52d5ceedd9728b7a079fb5badd0b1710b2d)
