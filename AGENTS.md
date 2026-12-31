<!-- nightralph:start -->
## Agent skills

When starting a major architectural change or new feature, create an
Architecture Decision Record (ADR) or Feature Decision Record (FDR)
under docs/adr/ or docs/fdr/.
Name them sequentially (e.g., ADR-001-description.md) and add a row to
`docs/adr/INDEX.md`. See `docs/adr/INDEX.md` for the current list.
The document should cover context, decision, trade-offs, and consequences.
If an existing decision is being changed, mark the previous ADR as superseded.

### Issue tracker

Issues are tracked as local markdown files under `.scratch/`.
See `docs/agents/issue-tracker.md`.

Prototypes may live under `.scratch/`, but `npm run lint` lints
`.scratch/**/*.ts` too, so keep them lint-clean. To measure a core
change without touching `src/`, copy the repo to a temp dir (symlink
`node_modules`), overlay the changed files, build with the
`build-esm` flags and run `npx size-limit` there with its own
`.size-limit.js`.

### Triage labels

Default label vocabulary. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout. See `docs/agents/domain.md`.

### Dependencies

`package-lock.json` is committed, and CI and the Pages build run
`npm ci`. Install a fresh worktree with
`npm ci --prefer-offline --no-audit --no-fund`: `npm install` may
rewrite the lockfile. Update a dependency on purpose only: update it,
commit the lockfile with that change, and expect bundle sizes and
renderer behaviour to move with it.

### Builder and serialization

`ComponentBuilder` in `src/builders.ts` records prop metadata (kind
and coercer) and the render function. It does not serialize. The
host-tag builder, the serializers and attribute escaping live in the
server render support module, `src/render-support.ts`
(`microtags/render-support`, ADR-009). Importing it stores its
`renderHost` under `Symbol.for('microtags.render')` on `globalThis`.
The `render` static that `setup` installs packs a record
(`RenderRecord`: tag, metas, ref names, render fn) and delegates to
that symbol, throwing an error naming the subpath when it is unset.
Core must never import `render-support.ts`, or a bundle with every
render link stripped ships it again. The record shape is a contract
between package copies; changing it needs a new symbol key.

Both the `render` and `renderParts` statics come from one core helper
keyed by registry symbol (`microtags.render`, `microtags.renderParts`);
`renderHost` builds its string from `renderParts`, so a serialization
change lands in the parts. Parts `attrs` are unescaped and live on a
null-prototype object. The browser templater bundles render support
(it calls `register`), so a render-support change also moves the
`microtags/htm (browser)` size entry. To test a class whose render link
the transform stripped, run `transform` on a fixture and execute the
output in a child process with `--alias:microtags=src/index.ts` (lint
bans `new Function`).

Core decides the serializer kind (`boolean`, `json` and so on) by
coercer identity, so the support module never compares coercers. When
adding a coercer type to the prop DSL, add its kind in `withProps` and
a matching branch in `_serialize` in `src/render-support.ts`, and
verify the round-trip in `test/ssr.ts`.
`_serialize` returns `null` for "no attribute". `null` is a value only
for the `json` kind, so that branch must stay before the null check. The
order of the branches moves the no-build bundles by up to 60 B: measure
them all before reordering.

`renderHost` skips extra (non-prop) attrs whose names fail `_attrName`
(the HTML attribute name grammar, less names that start with `on`), since
they may come from data.
Declared prop names are not checked. `renderParts` walks own keys only
when it serializes declared props: a `for...in` there would read an
enumerable key on `Object.prototype` as a prop, and throw or write it on
the host tag. The inherited key cases in `test/ssr.ts` and the
`/inherited-keys` page of `npm run test:env` cover it.
The server templater imports the support module at load; the browser templater calls its `register` in
`_createHost`. `test/index.ts` and `test/ssr.ts` import the server
templater, so a test that needs "nothing registered" must clear the
symbol (browser) or run a fixture in its own process (SSR, see
`test/fixtures/render-unregistered.ts`). Core is within about 10 B of
its size limit, so prefer the shortest equivalent code there.
README's size table is filled by `scripts/inject-size.ts` (run by the
`version` script): each `MARKERS` row is keyed on a `.size-limit.js`
`name` and needs its `<!-- size:x -->` markers in README, or it throws.
It measures whatever is in `dist/`, so the `version` script builds
first; run by hand, it needs a fresh `npm run build`.

The `MicrotagElementClass` type is parameterized by `Props`, `RefDefs`,
`Api` and `Events`. Changing its signature requires updating all call
sites in `setup()` and any type tests in `test/types.ts`. `Events` is
also the last parameter of `MicrotagHost`, `ComponentBuilder` and
`SetupContext`, and defaults to no events. It maps each key to its
`EventName<Detail>`, so it is the type of the `events` object itself.
A new link must pass every parameter on, or the types declared before
it are lost. `EventsDSL` is two signatures on purpose: with one
defaulted parameter, TypeScript infers `Detail` from the callback's
return type and `e()` declares `unknown`, not `null`.

`on` and `off` are typed by two interfaces, `HostOn` and `HostOff`, whose
polymorphic `this` makes a handler's `target` the whole host, Host API
included. `HostListeners` extends both. Do not name
`MicrotagHost<Props, Api, Events>` in them: builder chains then fail with
TS2590. Never put `Omit` on them, since it fixes `this`: for a Host API
that shadows one method, `MicrotagHost` intersects the other's interface.
All three must stay exported from `src/index.ts`, or a project that emits
declarations gets TS4023.
A public type that takes a component class must not require its instance
to be an `HTMLElement`: a Host API may shadow a member with another type
(ADR-016). Constrain the class with `new ():object`, as `EventOf` does.
`event.target` and `event.currentTarget` read as `EventTarget & Host`, so
test them by assignability, not `Equal`. The `_noApiHost` assertion in
`test/types.ts` writes out the handler's event, so a change to `HostEvent`
changes it too. A fixture must not declare a prop named `on`, `off` or
`events`: `withProps` refuses them.

`ctx.host` is `MicrotagHost` with no Host API (`ContextHost` in
`src/types.ts`). Never put `Api` in the type of `setup`'s argument: it is
inferred from what `setup` returns, and inference then fails for every
component. The default `Props` of `SetupContext` has an index signature,
so a type that maps over `Props` there must treat `string` keys as no
props. `types.ts` and `builders.ts` import each other, as types only.

After any change to a public type, re-emit `dist/*.d.ts` before reading
type errors. `test/types.ts` and `example-hydration/` resolve `microtags`
to `dist/`, so a stale copy reports errors that the source no longer has.
`ctx.emit` has one signature for both kinds of name, with its arguments
conditional on the name's type (`EmitArgs` in `src/types.ts`). Do not
split it into overloads: a declared name with a wrong detail is also a
string, so it would match the plain one. To take a string but refuse a
declared name, use `PlainName`; literals and `string` both fit it.
The condition does not distribute over a union of names: distributed, a
call would compile when its detail fits any one name. `Meet` intersects
the details of the declared names instead. When nothing fits them all
that is `never`, which also passes the `[Detail] extends [null]` test, so
the `never` branch comes first or the detail becomes optional again.

A listener reads `Heard<Detail>` (`src/types.ts`), with `null` for a
declared `undefined`; `ctx.emit` takes `Detail` itself. Docs that tell an
author how to annotate a handler must give the listener's form.

`host.on` accepts another component's name when the detail types match,
since a name's type holds only its detail type. Do not write in docs that
only the host's own names compile. The `on<key>` rule of the browser
templater is stated in the README (`withEvents` and `microtags/htm`), the
doc comment on `withEvents` and ADR-020: change them together.

The factory puts the one frozen `events` object (ADR-020) on the class
and on the element prototype by assignment, before it defines the prop
accessors, since assigning after them would call a prop's setter.

`test/types.ts` holds compile-time `Expect<Equal<...>>` assertions only;
it runs as part of `npm run typecheck`. To check that a type is a public
export, import it from `'microtags'` there: that resolves to `dist/`
through the package self-reference, so rebuild before typechecking.
Type-only exports from `src/index.ts` add no bytes to the core bundle.
A type-only change can still move the two no-build bundles by tens of
bytes: esbuild picks minified names by letter frequency in the source,
type text included. To confirm, build the bundle before and after with
`--minify-whitespace --minify-syntax` only: the output is identical.
If a limit is then exceeded, try an equivalent spelling of the types.

SSR tests (`npm run test:ssr`) run under Node with no DOM. Browser
tests (`npm test`) require `npm run typecheck` to pass first. Both
suites must stay green: `npm run gate` runs them with the other checks,
in cost order. It leaves out `test:e2e`, `test:importmap` and
`test:env-faults`, so run those by hand after a change they cover; CI
runs the last two. `example-hydration/README.md` lists the gate's steps:
change it with the `gate` script. Build runs before typecheck there
because `test/types.ts` resolves `microtags` to `dist/`. tapout serves
on a fixed port (8123) shared with other worktrees and with other repos
that use tapout, so two browser runs at once fail with `EADDRINUSE`;
wait for the port to free and retry rather than killing the other run. A
fuzz run elsewhere can hold the port for hours. To iterate meanwhile,
copy tapout's `dist` and `package.json` into an ignored directory of the
checkout, change `PORT` in the copy's `dist/index.js` and pipe the test
bundle to its `cli.js`. One copy per port lets several browser runs go
at once. ESLint does not skip `.bundles/`, so delete a copy there before
`npm run lint`. To check a mutant, read the `# tests` count as well as the
exit code: a run can stop part way and exit 1 before it reaches the case
you mean to check. To run the gate's steps in parallel, build
first, keep the three tapout suites in one sequence, and keep
`test:hydration` and `test:hydration-dev` in another, since both rewrite
`dist/build.js`.
tapzero's `t.throws` returns a Promise, so a sync test asserting a
throw should use `try`/`catch` and `t.ok`.

Suites and fixtures get signals from `test/engine.ts`, never from
`alien-signals`, and read and write them through `.value`, so that the
same bodies can run on another signal engine. That module passes named
imports to `signals()`: for a namespace import esbuild adds a helper that
walks inherited keys and throws on a polluted page, `/inherited-keys`
included, before microtags runs. Keep effect callbacks
braced: alien-signals calls a truthy return value as a cleanup.

### Scripts that run a bundle (`test/scripts.ts`)

A package.json script that bundles a program and runs it with `node` has
one form: `esbuild <entry> ... --outfile=.bundles/<script>.cjs && node
.bundles/<script>.cjs`, with `.mjs` for an ESM bundle. Never pipe esbuild
into `node`: when the bundle fails, `node` runs an empty program and the
script exits 0. `set -o pipefail` is no fix, since npm runs scripts with
`sh`. Keep `node <file>` last, because npm appends the arguments after
`--` there. Give each bundle its own file, so that two scripts can run at
once. `.bundles/` is ignored by git and is inside the checkout so that
external packages resolve; do not write these bundles to `dist/`, which
`build` empties. A pipe into `tapout` is fine: it exits 1 on no code.

`npm run test:scripts` enforces this, and runs in the gate directly after
lint. It finds each esbuild command whose output `node` runs, in the pipe
form or the file form, runs that step alone with an entry that does not
exist, and expects a non-zero exit. It needs no `dist/`. It runs each step
in an empty directory under `.bundles/`, beside a stale bundle that exits
0, so a form that runs `node` after a failed build fails too. It
recognises commands that start with `esbuild`, `npx esbuild` or `node`:
teach `findSteps` any other spelling before using it.

### Signal shape (`src/brand.ts`, `src/reactivity.ts`, ADR-013)

`src/brand.ts` is engine-free: `isSignal` (either the
`microtags.signal` or `preact-signals` brand), `read` (signal or
function) and `brandSignal`. The server templater and
`src/signals/*` import it directly and must not import
`reactivity.ts`, which imports alien-signals. Core, context and the
browser templater go through `reactivity.ts`. `signals(lib)` in
`src/signals/alien.ts` uses only the `lib` it is given (type-only
import of alien-signals).

Signals are `.value` objects only (`Signal<T>`, `ReadonlySignal<T>`);
nothing microtags hands out is callable. The alien-signals callables
are internal: core wraps them with `asSignal` (`Callable<T>` in
`reactivity.ts`) before user code sees them. The shapes are structural,
so a Preact signal fits without casts, and `Serialized<T>` unwraps any
property of that shape while leaving functions alone. The core entry
exports no `peek` or `untracked`; they come from `signals(lib)`.
A plain function is only ever a thunk (templater holes, `ctx.bind`
source), never a signal. A thunk in a component's declared-prop hole is
bound like a signal, through `thunkSignal` (`brand` and `value` only,
which is all a host reads); `asSignal` there costs the templater bundle
about 50 B more. Code that accepts either uses `read`; writes go
to `.value`. In the browser templater a signal in a child hole becomes a
thunk in `_items`, so `_create`, `_patch` and `_adopt` only see
functions; `_str` and `_bindEl` need their own check (`_live`).

### Signal engine registry (`src/engine.ts`, ADR-013)

`microtags/generic`, `/generic/context` and `/generic/htm` are the same
sources as the default entries with `reactivity.js` swapped for
`src/reactivity.generic.ts` by `scripts/generic.ts` (`npm run generic --
cjs|esm|bundle|test`, called by the build scripts; `bundle` builds only
`microtags/bundle/preact`). The two
reactivity modules must export everything core, context and the browser
templater import. A new default entry that uses reactivity needs a
generic twin in `entries`, `exports` and `test/bundles.ts` `GENERIC`,
and a `PACKAGE` row if the browser suite imports it by package name.
The server side of `generic/htm` is plain `dist/htm.js`.

The engine lives in a record under `Symbol.for('microtags.engine')`,
a contract between package copies. A default entry writes `{}` (it costs
bytes, so keep it that small) and `signals(lib)` fills `ops`. Generic
entries throw until `ops` is set, and components upgrade as soon as
they are defined, so an app must call `signals(lib)` in a module
imported before its component modules (ESM hoists imports).

`npm run test:generic` runs the browser suite on the generic reactivity,
from source; `test/engine.ts` is what registers the engine there.
`npm run test:registry` (needs `dist/`) runs each registry case as a
fixture in its own process, since the registry is page-wide.

A Preact record is marked with `preact: lib.effect` (the graph's
identity; `@preact/signals` and `-core` share it). An unmarked record is
alien-signals, and each `signals()` throws on the other kind. A default
entry throws at load when the record is already marked Preact, so both
orders are caught; a registry fixture for the load-after order must use
a dynamic `import()`, since static imports are hoisted. `signals(alien)`
also compares `lib.effect` with the registered one and throws for a
second copy. A default entry records no identity for its own copy, so
that pairing is not checked. `src/signals/preact.ts` adds the effect
ownership Preact lacks.
The owner lives in the registered `ops`, so `signals()` must return
`effect` and `untracked` from the record, never new ones. `untracked`
also clears the owner, which keeps a host's setup effects out of the
region that inserted it. Preact holds writes made inside an effect until
that run ends; alien-signals does not.

`npm run test:preact` is the browser suite on `@preact/signals`: the
`preact` mode of `scripts/generic.ts` swaps `test/engine.ts` and
`example-hydration/signals.ts` for `test/engine.preact.ts`, and fails if
alien-signals is in the bundle. A new module that calls
`signals(alien)` and is imported by the suite needs the same swap.

### Supported pages (ADR-019)

ADR-019 and the README section "Named Elements and Inherited Keys" say
which hostile pages are supported. Judge a report of that kind against
them, and change both together. Run `npm run toc` after adding or
renaming a README heading.

### HTML templater (`src/htm.ts`)

`html`, `h`, and `raw` are exported from `microtags/htm`. The `html`
tagged template escapes interpolated strings before `htm` sees them,
using the exported `Markup` class, which stringifies cleanly. `html`,
`raw()` and `h()` all return `Markup`, so nested results are never
double-escaped. `Markup` is not a string: callers that need HTML (e.g.
`innerHTML`, `c.html()`) convert with `String(m)`. `RenderFn` may return
`string | Markup`; the static `render` still returns a string.
`builders.ts` imports `Markup` as a type only, so core stays htm-free.

On the server, `_flatten` escapes each child that is not markup, at every
depth of array nesting (ADR-021). `htm` hands static template text to its
`h` as plain strings, so `html` binds `htm` to an internal function that
wraps top-level strings as markup (`_static`) and then calls `h`. Do not
export that function, and never apply `_static` to a nested value: the
public `h` escapes every string. A template with no enclosing element
gets its values back from `htm` with no call to `h`: one hole returns the
value itself, and more parts return a new array that may hold static text.
`html` tells the two arrays apart by identity with the hole values.

On the server, a signal or function in a hole is read once; in child
position its output is wrapped in `<!--[-->`/`<!--]-->`. Non-empty
component children
are wrapped in `<!--[c-->`/`<!--]-->` (a distinct opener, so a region
in the component's own render is not taken for them) before `render`
sees them; the browser's `_createHost` wraps them the same way, and
`_close` counts both openers for depth. Function-valued
`on*` props are dropped. Static pages must stay byte-identical, which
`test/ssr.ts` asserts with exact strings.

In the browser, an object in child position is a node description only
when `h` made it (ADR-021). `h` sets `[_M]: 1` on it, under the same
registry symbol that brands markup with `true`, so `_isMarkup` must keep
comparing with `=== true`. `_str`, `_items`, `_create`, `_key`, `_patch`
and `_adopt` ask `_isVNode` before they read `t`, `p` or `c`, and treat
any other object as text. A new place that reads a node description must
ask it too; never test for a key such as `'t' in c`, since data can hold
one. `_isVNode` throws for `null` and `undefined`, which `_items` and
`_str` drop first.

Attribute names are checked against `_ATTR` (letter, `_` or `:`, then
letters, digits, `-`, `_`, `:`, `.`, and no `on` at the start, in any
letter case); invalid ones are skipped silently,
never thrown, since they come from spreads of user data. The regex
has four copies, which must stay identical: `_ATTR` in `src/htm.ts`,
`src/htm.browser.ts` and `src/util.ts`, and `_attrName` in
`src/render-support.ts`. `toAttributes` in `src/util.ts` also has its own
copy of the escape, since that entry must import nothing; its tests are
in `test/ssr.ts`. Any new path that writes an attribute in
either templater needs the same guard; in the browser, guard before an
effect is created, not inside `_setAttr`.
The `on` part of the rule (ADR-021) means such a name only ever binds a
listener, for a function value. In the browser, `_bindEl` and `_bindHost`
bind those; a path that only writes attributes needs `_ATTR` alone. Check the
name before reading the value, or a listener is called as a thunk.
Declared props skip the rule: test `declared.has(k)` first. On a host a
declared name counts as a listener only with a lower-case `on`, so a thunk
still binds a prop named `OnAir`.
The server `h` throws for a string tag name that fails `_TAG` (an ASCII
letter, then no whitespace, `/` or `>`). `html` calls `h` for static tags
too, so the check must keep passing every valid tag. The browser has no
copy of the rule: `createElement` throws there, by a slightly looser rule
(it accepts a leading `_`, `:` or non-ASCII character).
Both templaters' `h` throw when a tag in `VOID` has any child
(including whitespace text), since `htm` would otherwise nest the rest
of the template inside it. The two `VOID` sets must stay identical.
tapzero's `t.throws` returns a promise: make the test `async` and
`await` it, or the assertion lands after the test ends.
`test/parity.ts` is the server/browser contract for attributes and
children: a table of
`(input, expected HTML)` cases run against the server `html` by
`test/ssr.ts` and against the browser `html` by `test/index.ts`, which
also compares the two (server markers removed with `stripMarkers`).
Attribute holes are unwrapped from `_Escaped` (in `_val`) and escaped
once; non-prop host attributes follow the browser's boolean rules.
Add a case there when changing how either templater writes attributes or
children. Keep static text in a case free of entities, which the browser
shows literally.

`build-cjs` ends with `scripts/own-keys.ts`, which rewrites esbuild's
`__export` helper in `dist/**/*.cjs` to walk own keys (ADR-019). If an
esbuild upgrade changes the helper, the build stops there: update the
strings in that script. `test:bundles` loads each public CommonJS entry
beside an inherited key.

A new browser entry goes in `build-cjs` and `build-esm` in package.json,
and `.size-limit.js` measures its `dist/*.js`.

### No-build bundles (`src/bundle/`, ADR-013)

`microtags/bundle` and `microtags/bundle/preact` are one minified file
per engine, so a page has one copy of it. Their entries,
`src/bundle/index.ts` and `src/bundle/preact.ts`, re-export core,
context, render and the browser templater, and call `signals()` with
named imports of the library (a namespace import would keep unused
library code). They also import `src/wildcard.ts` for its side effect,
which inlines `mitt`. That import comes last because its position changes
the brotli size: measure with a real `build:bundle` and `size-limit`
before moving it. A new public browser export from one of those modules
reaches both automatically; a new module must be added to both
entries. `build:bundle` builds the alien one with the esbuild CLI and
the Preact one with `scripts/generic.ts bundle`, which applies the
reactivity swap. tsc writes their `.d.ts` with the other declarations.
Never inline entry source in package.json scripts.

`microtags/min/alien` and `microtags/min/preact` (`build:min`) are
minified builds of `src/signals/*.ts` alone; their types are
`dist/signals/*.d.ts`. Neither may inline a signals library. `npm run
test:importmap` (needs `dist/` and Playwright's chromium; in CI, not in
the gate) loads each bundle on its own page and runs `checks.js` on both.
Only those checks exercise an entry's own `signals()` wiring (the
suites build from `src/index.ts`), so they cover the whole returned API,
`batch`, `untracked` and effect ownership included. `npm run generic
-- bundle` rebuilds just the Preact bundle, for a quick mutant check.
`test/bundles.ts` fails on any other `*.min.js` in `dist/`.

### Wildcard (`src/wildcard.ts`, ADR-020)

`microtags/wildcard` stores `mitt` under `Symbol.for('microtags.wildcard')`
as a factory. Core calls it on a host's first `on('*')` and keeps the
result on the host as `_w`, through teardown. It uses `on`, `off` and
`emit` of that emitter; this shape is a contract between package copies,
so changing it needs a new key. Core must never import `mitt` or the
wildcard module (`test/bundles.ts` checks). The entry uses no reactivity,
so it has no generic twin. Do not wrap the `_w.emit` call in a
`try`/`catch`: a throwing handler comes out of `ctx.emit` by decision.

A `test/bundles.ts` marker is matched as a substring of unminified code,
comments included, so use the quoted specifier for a dependency
(`"mitt"`, since `mitt` alone matches "submitted"). A quoted specifier
finds an external import only; code inlined in a minified bundle needs a
marker of its own, such as a string the library compares with.

A class field typed but never initialised still emits code and an own
property. In `src/factory.ts` write it with `declare`, which costs
nothing.

### Page environments (`test/env/`)

`npm run test:env` serves one body (`page.html`) with the content type
and headers of each entry in `pages.ts`, runs `checks.ts` on it in
chromium, and compares the resulting nodes with those of the first
entry, the plain page. An entry with a `fixture` gets `<fixture>.html`
and `<fixture>.ts` instead, and its nodes are not compared; use one when
a page must behave differently from the plain page. Each fixture script
records its cases with `check` from `cases.ts` and calls `finish()`
last. An error from a host's `connectedCallback` reaches no caller, so
read it from a window `error` listener. It needs `dist/` and Playwright's
chromium. The gate runs it after the build, directly before `npm test`,
and CI runs it too. Run by hand, it needs a fresh `npm run build`.
`npm run test:env -- <path without the slash>` runs the baseline and
the named pages only.

In a case about attribute names, a host in the page's own markup keeps
its declared case on an XHTML page only, so make that host the case's
root: a root's own attributes are not in the snapshot. A rendered host is
in the snapshot and holds the name in lower case on every page, so change
its attribute under that name. To check mutants of core at once, give
each a copy of the checkout under `.bundles/` with `node_modules`
symlinked, build and run `test:env` there (it takes a free port), and
delete the copies before `npm run lint`.

To add a page, add an entry to `PAGES`. An uncaught error,
`console.error` or `securitypolicyviolation` event fails the page unless
a regex in the entry's `expected` matches it, and an `expected` regex
that matches nothing fails it too. The runner also fails a page whose
`document.contentType` is not the entry's `type`. The browser logs a CSP violation as a
`console.error` besides firing the event, so declare both.
`console.warn` is printed only. Keep `page.html` well-formed XML and
`checks.ts` a classic script with no Node globals: chromium runs no
module scripts in XML documents. The components in `checks.ts` skip the
build transform, so it imports `microtags/render-support` itself.

For a page that is hostile from before the first script, set `prelude`
and `holds`. `prelude` is markup the server puts directly after `<body>`,
outside every case's root, so it is in no snapshot. Write it as
well-formed XML (`<img name="x" />`), since the body is also served as
XML. `holds` is a JavaScript expression evaluated once the page has
finished; it must be exactly `true`, and an error counts as a failure.
It is reported as `<path> condition`, so a page whose setup did not take
effect fails. In chromium a named element shadows `document` members on
an HTML page only, not on an XHTML one.

An object used as a lookup table with `in` or by a computed key must
have no prototype (`Object.create(null)`), or an inherited key reads as
an entry.

A key set on `Object.prototype`, by `init` or in `test/ssr.ts`, must not
be a name microtags or a property descriptor reads from a plain object
(`value`, `writable`, `get`, `set`, `key`, `reflect`, `inner`, `preact`,
`ops`). Never set one in the browser suite, where it would reach every
later test; in `test/ssr.ts` remove it in a `finally`.

`npm run test:env-faults` checks the runner: each `fault-*` entry in
`FAULTS` breaks one thing and must make the runner exit 1 for that
reason, while `/expected` and `/condition` must pass. The condition line
is covered by `/fault-condition` (false) and `/condition` (true). Run it
after changing `run.ts`, and add a fault for each new way a page can
fail. CI runs it, but the gate does not.

Every browser suite, `npm test` included, needs the chromium build of
the installed Playwright. The lockfile fixes that version, so the build
changes only with a lockfile change that moves Playwright. A run then
fails with "Executable doesn't exist": run
`npx playwright install chromium` in the checkout that fails, since
another one may hold a Playwright that wants an older build. To keep the
browser inside a worktree instead, set `PLAYWRIGHT_BROWSERS_PATH=0` for
that command and for every test run. Reinstalling `node_modules` removes
that copy, and a plain `npm test`, such as redeye's gate, does not find
it.

### Browser templater (`src/htm.browser.ts`)

A child value is an element only with the mark that `h` sets: see
`_isVNode` under "HTML templater". The tests of markup from another copy
load `dist/`, so rebuild after changing the mark or they fail.

Selected for `microtags/htm` by the `browser` export condition (listed
first in `exports["./htm"]`). It is built by the same scripts as
`src/htm.ts` and has its own `.size-limit.js` entry. Its
`html` returns a `Markup` holding a node description (or `raw` HTML);
`String(m)` still serializes to static HTML, so kept components'
render functions work in the browser. `mount` creates nodes inside an
`effectScope`; creating a host calls its static `render` and parses the
result with `document.importNode`, which upgrades it synchronously.
`_bindHost` then binds the host's props and its children range, for a
created, patched or adopted host alike: `_morph` on the range, or `_adopt`
when adopting. The range's bindings go in the `offs` list the host was
created with, which is the creating mount's or region's. The host is
still in the detached fragment then, and its setup has not run.
`_str` takes a `mark` argument that only host creation sets: it marks the
children of nested hosts, which have no range to bind otherwise, and the
regions, so that a render function gets the server's `children` string. A
new branch in `_str` must pass `mark` on and write what `_flatten` in
`src/htm.ts` writes. `String(m)` never sets it. The morph
patches nodes the HTML parser made, so a mixed-case svg tag (`clipPath`)
is compared in lower case, or it is replaced by an HTML element.
`RenderFn` accepts both `Markup` types. The example's Vite config
splits the import with a `resolveId` plugin keyed on `ssr`, and aliases
`microtags` with an exact-match regex so it does not swallow
`microtags/htm`. Browser tests import `../src/htm.browser.js` directly;
the resolution test lives in `test/plugins.ts` and needs `dist/`.

Regions (`_region`) and `mount` share one `_morph`: the range between
two `<!--[-->`/`<!--]-->` comments is morphed toward the new value.
Nested effects (attribute bindings, inner regions) are children of the
region effect and are re-created on each run, so a kept node is
re-bound by `_patch`. DOM inserts run in `untracked` so a host's
setup effects never become region children. Kept nodes move with
`moveBefore` where available; the factory's empty
`connectedMoveCallback` stops that from re-running setup.
`moveBefore` is called only for kept nodes under a connected parent,
inside a try that falls back to `insertBefore`. Tests shadow it on the
parent instance with `Object.defineProperty`. A repeated `key` among a
region's new items throws naming the key, so `mount` or the signal
write that triggered the morph throws.

A cleanup in an `offs` list (`Off`) has two steps: it runs, and may return
a function to run later. `_off` runs the first steps and returns the
second ones as one function. A region runs the first steps of its previous
run before it morphs and the second steps after, also when the morph
throws; dispose runs both. A listener is removed in the first step. A
bound host prop is released in the second, because a region's re-run must
not unbind the props of a host it keeps: an unbind before the morph would
re-run the host's effects. An outer region passes the second steps of its
inner regions on, so a new list of cleanups must go through `_off` too.

The record of bound props is `_rec(host)`: a fresh token per prop for each
binding, never the signal itself, since a kept host is often given the
same signal again. A release unbinds only if its token is still there. A
new path that binds a host's prop must go through that code in
`_bindHost`. The release reads and writes through the accessor on the
host's prototype, since a Host API may shadow the prop with a getter only.
It runs untracked, or the region would subscribe to the signal, and it
catches a throwing read: a thunk may read data that is gone, which is
often why the host was dropped. The host's effects run once more as it is
released, so a test must count effect runs from after the dispose. An
effect may throw there: `_off` runs every second step and then throws the
first error. Keep that a loop, since a recursive form overflows on a long
list. Do not import `batch` in the templater: it writes no signal, so its
size entry holds none of alien-signals' flush code, and a batch adds 150 B.
Test releases with an inner or `p.prop()` prop as well: one backed by an
attribute hides a wrong intermediate value.

`mount` over a non-empty container calls `_adopt` instead of `_morph`:
it walks markup items against existing nodes, skipping whitespace text
and non-marker comments, and creates nothing. A `raw()` value is
adopted one DOM node per parsed node with no skipping inside the span;
skipping before it stops at a node of the span's first node type
(`_items` leaves raw nodes in their parsed fragment, so
`previousSibling === null` marks a span start). A region found this way
is passed its existing markers, so its first run adopts and later runs
morph. The browser parser merges adjacent text, so a raw span's
leading text may already have been consumed by the text item before
it: a parsed text node advances the cursor only over a text node. A
tag mismatch always `console.warn`s, then looks ahead through later
siblings in the range for the expected tag, stepping over regions
(only comments that are exactly `[` or `[c`, never stopping past
`end`); if none, the next item is tried against the same node.
Adoption tests build fixtures as static HTML with `<!--[-->`/`<!--]-->`
markers (`<!--[c-->` for component children) via `innerHTML`, since
browser `String(markup)` emits no markers. Adoption alone cannot
observe a children range that closes too early (the walker steps past
`end`); re-run a region around the host so `_patch` morphs the range.
Adoption must stay passive: `_bindEl`/`_bindHost` take an `adopt`
flag that skips static attribute values, and a bound attribute's first
run calls `_setAttr(..., keep)` so it writes only on a mismatch. Assert
this with a `MutationObserver` (`attributes`, `subtree`) attached
before `mount` and read with `takeRecords()`.

In `_bindHost`, `on<key>` listens for `type.events[key]`. The key may
come from data and `events` has a normal prototype, so look it up with
`Object.hasOwn` only, or `onconstructor` reads an inherited member. The
check is here because a prototype-less `events` object costs core bytes.
A class may come from an older copy of microtags, since `_isMicrotag`
asks for `TAG` and `props` only: treat any newer static, `events`
included, as possibly missing. Equivalent forms of that lookup move the
two bundles by up to 70 B, so measure both before reshaping it.

`value`, `checked` and `selected` on `input`, `textarea`, `select` and
`option` go through `_setAttr` as DOM properties, never attributes, and
are written only when the bound value changed since the last write (a
`WeakMap` record per element). `_create` and `_patch` morph children
before `_bindEl` so a `select`'s value finds its options. Tests that
prove "bound value wins" must leave the DOM in a state the new bound
value differs from, or they pass on the old attribute path too.
On adopt, a control's first comparison is against the server value
(`defaultValue`/`defaultChecked`/`defaultSelected`, else the live
property, as for a `select`), so a value typed before hydration stays
when the bound value matches the server. A static control value is
still passed to `_setAttr` on adopt (to seed the record), or a
region's next run would overwrite the visitor's edit; test that case
with an adopted region, not only a top-level `mount`.

Attribute names have the same trap: `parse` lower-cases them, but
`getAttribute` and `setAttribute` keep case in an XML document. In core
go through `attrName` (`src/factory.ts`) to reach a prop's attribute.
`observedAttributes` lists the declared and the lower-case name of each
attribute-backed prop, since the browser compares names exactly.
`attributeChangedCallback` gets either one: resolve it to the declared
name before any lookup, and remove an inner prop's attribute under the
name it was given. In the templater `_setAttr` lower-cases names for HTML
elements only, since an adopted SVG element's names (`viewBox`) are
case-sensitive. Adoption parses `raw()` values, so it needs the Trusted
Types policy; nothing else in hydration may call `parse`.

Compare tags by `localName` with a lower-case name (`_tag`, `_ctl`),
never by `tagName`: an XML document does not upper-case `tagName`, so on
an XHTML page an upper-case comparison never matches. `npm test` runs on
an HTML page and cannot catch this; `npm run test:env` does.

### Build entry (`src/build.ts`)

Node-only entry. Uses `require('typescript')` at runtime with a
`declare const require` to avoid needing `@types/node` in the browser
tsconfig. Type annotations use `import type TypeScript from 'typescript'`
and reference the `TypeScript` namespace, while runtime calls use the
`ts` variable.

The build script for this entry is `build:node` in package.json, which
targets `--platform=node` separately from the browser entries. It must
stay in the `build` script's chain.

The ESM half of `build:node` passes a banner that defines `require` with
`createRequire(import.meta.url)`, in all three Node entries (`build`,
`esbuild`, `vite`). A Node ES module has no `require`, and esbuild's
stand-in for it throws "Dynamic require" on load. The source must keep
its `require('typescript')` call: the banner serves that call, and the
"peer dependency" message depends on the `MODULE_NOT_FOUND` error it
throws.

Tests run via `npm run test:build`, in the form every such script has
(see "Scripts that run a bundle").

### Plugin entries (`src/esbuild.ts`, `src/vite.ts`)

Node-only entries exporting plugin factories. Both call `transform`
from `src/build.ts` on matching files. The esbuild plugin uses
`onLoad` to read and transform files; the vite plugin uses the
`transform` hook. Both forward transform warnings to the bundler.

Adding a new plugin entry requires updating `build:node` in
package.json (add the source file to both ESM and CJS esbuild
commands), adding an `exports` entry in package.json, and adding it to
the smoke test in `test/bundles.ts`.

Tests run via `npm run test:plugins`. Test fixtures live in
`test/fixtures/`. The vite plugin skips modules whose
`this.environment.config.consumer` is `server` (falling back to the
`options.ssr` hook arg), so server builds keep render links. Vite SSR
builds name output after the entry, ignoring `lib.fileName`.
`npm test` typechecks against `dist/`, so run `npm run build` first in
a fresh worktree. Vite lib builds output `.js` (not `.mjs`) with
`formats: ['es']`.
A chain is a define chain only when its root identifier resolves to the
top-level import. `isLocal` walks the enclosing scopes, innermost first,
with no type checker, and a local binding of the same name (the alias,
when there is one) wins: parameters, `var`, `let` and `const`, function
and class declarations, the own name of a function or class expression,
and catch bindings, destructured ones included. A binding counts for its
whole scope, also above its declaration. A `var` belongs to the enclosing
function, everything else to its block; a function declaration too, since
modules are strict code. A new path that asks "is this a define chain"
must go through `isDefineCall`, which does this check. In `test/build.ts`,
add a scope case to `LOCAL_DEFINES` or `IMPORTED_DEFINES`.

When `transform` keeps any define-chain render link it appends
`import 'microtags/render-support'`, so line numbers never shift. It
decides from its own output, after cascade: a kept link must still be
there, and any import of that module left there is enough, unless it is
type-only, since bundlers erase that. Any config
that aliases `microtags` to source must alias that subpath too (the
example's Vite config does). The transform recognises `define` from both
`microtags` and `microtags/generic`, and a kept link from either gets the
import. The browser suite cannot catch a missing one, since
`test/index.ts` imports the server templater, which registers render
support. To check what a bundle contains, use
esbuild's `metafile.inputs` with an `onResolve` plugin mapping the
package to `src/` (see `test/plugins.ts`), not minified names.
The `cascade` option in `transform` iterates to a fixed point --
`cascadeRemove` re-parses the output on each pass and removes
declarations/imports whose identifiers have zero references.
`collectReferences` distinguishes declaration sites from usage sites
by checking `parent` node kind. Side-effect imports (no `importClause`)
and exported declarations are always preserved. An import declaration is
removed only when every binding it declares is dead: default, named and
namespace. A live default beside dead named or namespace bindings loses
only those, along with the comma after the default, so that what is left
parses. An import with only a default or only a namespace binding is
left, used or not. The spans one cascade pass removes must not
overlap, since each is cut by its offset in the same text. Dead names at
the end of a named import are therefore one span. Test the compact form
(`{live, a, b}`) as well: a space before `}` can hide an overlap. Add
such a case to `TRIMMED_IMPORTS` in `test/build.ts`.
### Example hydration folder (`example-hydration/`)

Components import from `microtags` and `microtags/htm` (not relative
`../src/` paths) so the Vite stripping plugin's `findDefineAliases`
recognises the `define` binding. `example-hydration/vite.config.ts`
(its own config; the root config serves only `example/`) aliases resolve
these to `src/` for development. The SSR entry (`ssr.ts`) runs under
plain esbuild `--bundle`, which resolves `microtags` via package.json
exports without the alias. That command passes `--loader:.css=empty`
so component-level `import './x.css'` side-effect imports are no-ops
under Node; without it esbuild also writes a stylesheet nothing reads.

That config imports the plugin from `../dist/vite.js` (the pre-built
Node entry with `--packages=external`) instead of `./src/vite.js`,
because Vite's config bundler rewrites `require('typescript')` in
`src/build.ts` to a `file://` URL, which `require` cannot load. The
dist must be built (`npm run build:node`) before running Vite with it.
`src/build.ts` gives the "peer dependency" error only when the bare
name `'typescript'` fails to resolve; any other load failure says to
use the built form. `test/build.ts` checks both by spawning esbuild,
node and vite (esbuild cannot be bundled into the test itself).

In dev, `@hono/vite-dev-server` runs the app via its `loadModule`
option: the config `ssrLoadModule`s `server/app.ts`, calls `createApp`
with `devLoader` (source scaffold through `transformIndexHtml`), and
wraps `app.fetch`. Its `exclude` list replaces the plugin defaults, so
it must keep excluding `.ts`/`.css`/`/@` paths plus anything outside
the prefix. `injectClientScript` stays off -- the HTML transform
already inserts the Vite client. `npm run test:hydration-dev` starts
the dev server on port 0 and fetches over HTTP.

Modules are split by the side they run on: `client/` (browser only),
`components/` (both sides), `server/` (Node only). The root typecheck
excludes `server/` (`tsconfig.typecheck.json`); `npm run
typecheck:hydration` checks it with Node types via
`server/tsconfig.json`. The stripping `filter` in
`example-hydration/vite.config.ts` matches only `client/` and `components/`. Tests in
`test/index.ts` and `test/ssr.ts` import from these paths, so moves
must update them too.

`example-hydration/index.html` is the checked-in scaffold. `<div
id="root">` holds the `<!--microtags:main-->` page marker; the
`<!--microtags:state-->` marker sits after it, before the module script.
`server/scaffold.ts` `assemble` throws unless each marker appears
exactly once and replaces via a callback so `$&` stays literal. `server/app.ts` exports `createApp`
with an injectable `loadScaffold` and must stay free of Node imports.
Nothing may write to `index.html` (the old ssr-to-file scripts are
gone). `npm run test:hydration` drives the app via `app.request()`.
Routes live in `server/app.ts`; each renders `Layout(state, page)` from
`pages/`, where `pages/routes.ts` maps a route to its page (the
not-found page for unknown routes). The scaffold has no nav: the layout
renders it inside `<div id="root">`. Unknown paths go through Hono's
`notFound` handler, which also assembles the scaffold. Pages read
only `AppState`, so `createApp` takes no page content; new page inputs
go in `state.ts` and `serialize`. `test/hydration.ts` checks that each
response equals a source render of its own payload. Paths outside the
prefix get `NOT_FOUND_ROUTE`; `/index.html` maps to route `/`. `test/hydration.ts`
imports `pages/` from source, so its esbuild command needs
`--loader:.css=empty`, or it also writes the components' CSS as a file
beside the bundle. `client/index.ts` runs on every route, so it must null-check
any element that only one route renders. `ssr:hydration` ends
with `node <file>`, so a trailing route arg (`-- /list`) reaches the
program.

The `html` templater hands components the original string for declared
props (`_Escaped._raw`), so a prop value is escaped once, by the
component, not by both the templater and the attribute serializer.

Lists in pages are a child-position function returning items with a
`key` attribute (`${() => list().map(x => html`<li key=${x}>...`)}`),
so the browser morph keeps existing hosts. To count server-rendered
hosts in Playwright, load once with `.js` requests aborted.

Ref selectors in components must use `r.one<T>()` (data-ref) rather
than `r.one('button')` (tag query) when the host contains multiple
elements of the same tag.

Production: `npm run build:hydration` runs two builds of the example
config -- `vite build` (client, scaffold as input) and `vite build
--ssr` (inputs `server/listen.ts` and `server/app.ts`) -- into
`example-hydration/build/{client,server}` (gitignored). The config is a
function keyed on `isSsrBuild`. `server/listen.ts` reads the built
scaffold relative to its own built location (`../client/...`), exits
non-zero if missing, and registers `serveStatic` on the app *after*
`createApp`, so page routes win and misses reach the 404 scaffold.
`test/hydration.ts` imports the built `app.js` at runtime; the tests
run as ESM (`--format=esm`, written to a `.mjs` file) because CJS
interop breaks the externalized deps. `test/hydration-listen.ts` spawns
the built listener with `PORT=0` and reads the URL from stdout. ESLint
lints `example-hydration/build/` if it exists; delete it before
`npm run lint`.

Both examples create signals from their own `signals.ts`, the only
module there that imports `alien-signals` (to pass it to
`signals(lib)`), and read and write them through `.value`.
`example-hydration` imports `microtags/signals/alien`, which its Vite
config aliases to source. `example/` imports `../src/signals/alien.js`:
the root Vite config's `microtags` alias would swallow the subpath.
`example/` has no automated tests, so check a change there in a browser
(`npm start`).

`example-hydration/state.ts` is shared by both sides and imports types
from `microtags`. Every response carries the serialized state as a JSON
script (`STATE_ID` in `server/scaffold.ts`) at `STATE_MARKER`, which
sits before the module script in `index.html`. `assemble(scaffold,
body, state)` requires exactly one of each marker. Build the payload
with `stateScript`, which escapes `<`. `test/hydration.ts` imports
`state.ts` and `scaffold.ts` from source alongside the built app.
It also scans every JS asset under `build/client` for
`ISOLATION_MARKERS`: fixed strings that must not ship, each first
proven present in a control file (`build/server/app.js`, or
`dist/build.js` for the transform, which the example's server build
does not contain). Take markers from stripped code only, never from
Badge/Notice markup; when Counter's markup changes, update its marker
in the same commit.

`client/index.ts` reads the state script (`STATE_ID`, defined in
`state.ts` and re-exported by `server/scaffold.ts`; client code must not
import `server/`) and mounts `Layout` into `#root`. Components pass
data up by emitting events declared with `withEvents`, and pages wire
`on<key>` props to `State` functions. A test that listens on a host reads
the name from the class (`Counter.events.increment`), since the bare key
is not emitted; a component drives a nested host by assigning a signal to
its prop accessor. The root `tsconfig.json` sets `customConditions:
["browser"]` so `microtags/htm` types resolve to the browser build
(with `mount`), in the editor as in the root typecheck;
`server/tsconfig.json` clears it. `test/index.ts` imports example components, so `npm
test`'s esbuild passes `--loader:.css=empty`.
Pages import `microtags/htm`, which in `test/index.ts` resolves to
`dist/htm.browser.js`, a different copy from `src/htm.browser.js`.
Both templaters recognise `Markup` by a registry-symbol brand
(`Symbol.for('microtags.markup')`, set on the prototype so it stays
out of the declared type), not `instanceof`, so either `mount` accepts
either copy's markup. Never reintroduce `instanceof Markup` checks.
Tests may still mount pages with `mount` from `'microtags/htm'`.

`Badge` and `Notice` keep their render (`client: true`) because pages
create them in the browser; `Counter` is stripped and the client entry
asserts that. `Counter` takes one `count` prop, owns no signal, and
emits its declared `increment`/`decrement` with no detail. After a signal
is assigned to a prop accessor, the host's HTML attribute is no longer
updated, so neither tests nor docs may read the attribute as the
current value.

`example-hydration/README.md` lists every hydration npm script and
the three directories; renaming a script or moving a module means
updating it, then running `npm run toc:hydration`. ADR-006 records the
scaffold/route design.

### Preact adapter (`src/preact.ts`, `src/preact-shared.ts`)

`microtags/preact` exports `toPreact(El, { events })` (ADR-010).
`src/preact.ts` is the default (Node/SSR) build: it imports
`./render-support.js` and builds the host vnode from `El.renderParts`,
mapping a `''` attr to `true`. Passthrough props (`class`, `id`,
`aria-*`, `data-*`) go into `renderParts` as extra `attrs`, so they get
the same name filter and reach the render fn's `ctx.attrs`. Types and
`splitProps` (declared / events by DOM name / passthrough, and the
children throw) live in `src/preact-shared.ts`, which must never import
render support since the browser build shares it. `preact` is an
optional peer; only `dist/preact.*` may import it. `npm run
test:preact-ssr` compares parsed host tags, not bytes, and
`preact-render-to-string` already prints a `''` attribute bare, so the
`'' -> true` mapping is not observable there. The `preact` dev
dependency is pinned exactly; bump it deliberately.
`preact-render-to-string` 6.8.3 and later drop every vnode prop whose
name starts with `on`, whatever its value, so a declared prop named
`on*` is missing from `toPreact` SSR output. Fixtures must not name
props `on*`. The lockfile fixes the renderer's version, so such a change
arrives only with a lockfile change: run `npm run test:preact-ssr` on it.

`src/preact.browser.ts` is selected by the `browser` condition (listed
first in `exports["./preact"]`). It passes declared props and
passthrough attrs as vnode props, `on<event-name>` per mapped event,
and a per-instance (`useRef`) `dangerouslySetInnerHTML` whose
`__html` getter calls `renderParts` only until the host's ref first
fires. Preact never reads `__html` while hydrating, so it is read
before commit only on a client-only mount, so the host is already
filled when it connects and core's empty-host render (ADR-011) skips it.
Its size
entry uses `ignore: ['preact']`. Because the root
typecheck sets the `browser` condition, `'microtags/preact'` in
`test/types.ts` is the browser build; compare it with
`'../dist/preact.js'` (dist and src declarations are distinct types,
so never compare a dist type with a src one). Browser tests live in
`test/preact-browser.ts` (imported by `test/index.ts`); its fixture
must not render markup in setup, so client-only tests prove the
adapter supplies it (refs are collected before setup).
A declared prop takes a value or a signal of it. Both builds pass
`propValues(own)` to `renderParts`, so a render function never sees a
signal. The browser build never puts a signal itself in the host's vnode
props: `@preact/signals` hooks Preact's diff and replaces its own
signals on DOM elements with plain values, which unbinds the prop. It
passes a cached stand-in (`hide`) instead. `npm run test:preact` is
where that hook is active (its bootstrap imports `@preact/signals`).
htm needs void tags self-closed
(`<input />`) or the render static emits `input[object Object]`.
Preact assigns a function-valued prop itself even while hydrating, but
takes an `on*` name for an event listener, so a test of the adapter's
own assignment of a function needs such a name.
Text children (ADR-017): `splitProps` joins them (`text`, unescaped)
and throws on anything else; `escapeText` in `preact-shared.ts` escapes
for `renderParts`. The browser build compares the joined text with the
committing render's, so a render-time throw is the "fixed at commit"
rule. A fixture reads them from the render fn's `children` with
`raw(children)`.
Size entries measure the split ESM build, whose chunk layout depends on
the whole entry list: compare two commits by running each one's own
`build-esm` command, not a subset of it.

`npm run test:bundles` (`test/bundles.ts`, needs `dist/`) holds the
`MARKERS` table: fixed strings that must not appear in listed built
files, each first found in a control (else "stale"). Entries are read
with their split chunks (render support's code lives in a chunk, not
`dist/render-support.js`); a new `dist` entry belongs in its lists.
It also smoke-tests the Node entries: a child process loads each one by
its package name, through `import` and through `require`, and calls its
export. Add a new Node entry to `BUILD_TOOLS` and `TOOL_USES` there. The
`BUILD_TOOLS` entries are left out of the inherited-key check, since
TypeScript's own CommonJS file throws beside an inherited key.

### CLI entry (`src/cli.ts`)

Node-only entry. Built with `build-cli` in package.json as CJS with a
shebang banner and `.cjs` extension (because `"type": "module"` in
package.json). Excluded from `tsconfig.build.json` so declaration emit
skips it. Uses the same `declare const require` pattern as `build.ts`
for the typescript import.

The `bin` field in package.json points at `dist/cli.cjs`. Tests run via
`npm run test:cli` using `spawnSync` to invoke the built CLI as a
subprocess. The CLI must be rebuilt (`npm run build-cli`) before running
tests.
<!-- nightralph:end -->

### Playwright e2e (`test/e2e/`, `playwright.config.ts`)

`npm run test:e2e` runs Playwright (chromium only) against the
production listener: `webServer` runs `build:hydration` then
`serve:hydration` with `PORT=8899`. It is not part of `npm test`, the
gate or CI.
Browsers are a one-time install: `npx playwright install chromium`.
`test/` is in the root typecheck, so specs must not use Node globals
(the config file sits outside `include` and may). Output dirs
(`test-results`, `playwright-report`) are gitignored.
Outside CI the config reuses any server already on port 8899, which
may be a sibling worktree's older build; if only new tests fail, check
`lsof -i :8899` and re-run. To watch hydration, start a
`MutationObserver` from `addInitScript` at `readystatechange` ->
`interactive` (before the module script runs) and push records in the
callback: delivered records are gone, so `takeRecords()` alone reads
nothing.

### Prop accessors (`src/factory.ts`)

Each declared prop gets an accessor on the element prototype. Setup's
`ctx.props.<name>` is a wrapper that reads a bound external signal when
one is assigned, else the host's own signal. Only a branded signal
(`isSignal`) assigned to the accessor is bound; anything else,
functions included, is stored as the value. The accessor writes the prop's
own signal (`_own`) before it clears the binding: effects follow the own
signal only while nothing is bound, so in the other order they run with its
older value first. While bound, attribute
changes are ignored and writing `.value` on the setup prop signal throws
(the component must emit an event instead); unbound props stay
writable. Properties set before upgrade are own properties that shadow
the accessor; the constructor deletes and re-assigns them. Type side:
`MicrotagHost<Props>` in `builders.ts` is the instance type of
`MicrotagElementClass`, and the accessors are typed as the prop value
only (mapped types cannot split read and write types). To bind a
signal with its type checked, use the exported `bindProp(host, name,
source)` (in `factory.ts`) rather than a cast. Its prop key is
`Exclude<keyof H, keyof HTMLElement>`, so its `@ts-expect-error` cases
in `test/types.ts` import it from `'microtags'` and need a rebuilt
`dist/`. Do not confuse it with `ctx.bind` (DOM property binding).
Small core exports minify shorter as `export const f = () => {}` than
as `function f () {}`. In a module that core shares with another entry,
such as `src/util.ts`, write a function that core does not use in that
form too. With `--keep-names`, esbuild follows a declaration with a
`__name(f, "f")` call, which it cannot see is pure once the module is a
split chunk, so the unused function ships in `microtags`. For an arrow
function it marks the call pure.

### Reflected and inner props (`src/builders.ts`, `src/factory.ts`, ADR-015)

`withProps(fn, { reflect, inner })` stores both lists on `BuilderConfig`
and passes them to `factory`. An inner prop gets the `prop-only`
serializer kind (with its real coercer), so render support is
unchanged; `attributeChangedCallback` removes its attribute after
coercing and ignores the `null` that removal causes. Reflect is one
effect per listed prop, started in `connectedCallback` and pushed on
`cleanups`. Both lists are type-checked only (`AttrProps`); tests for
the errors live in `test/types.ts` and need a rebuilt `dist/` first.

### Empty-host render (`src/factory.ts`, ADR-011)

`tryRunSetup` fills an empty host (whitespace-only `innerHTML`, so a
host holding only region marker comments is not empty) from `this.constructor.renderParts` after the context check and
before `collectRefs`. The statics are read at connect time because
`setup` in the builder adds them after `factory` returns. Props are
passed as a plain object built from the host's accessors; passing the
host itself is 12 B smaller but hands the render fn an element. Tests
for it live in `test/index.ts` (`empty host:`); a test that a host is
not rendered over should also be checked against a mutant that always
renders, since it passes on the pre-ADR-011 factory too.

### Host content (`src/factory.ts`, ADR-014)

`tryRunSetup` renders a non-empty host only when the class kept its
render link and an `r.one` ref does not resolve. A
`<template data-mt-children>` is passed as `children`, `parse` turns the
output into a detached fragment, and the caller's nodes replace the
placeholder there, so identity is kept. The output is attached last,
with the caller's nodes already in place: attaching first connects a
nested custom element on the placeholder. The fragment must belong to
the page's document (`parse` uses `importNode`): in a template's own
`content`, which is another document, custom elements among the nodes
get `adoptedCallback` twice. An empty host takes the same path. Tests are the
`host content:` cases in `test/index.ts`. A fresh worktree needs
`npm run build` before `npm test` typechecks. Each core addition moves
four size entries (`microtags`, `generic`, both bundles). Brotli sizes
of the bundles swing by tens of bytes when equivalent statements are
reordered, and when a lockfile change moves the signals version, so
measure the base commit in the same install and try equivalent orders
before raising a limit. To tell a real saving from such a swing, also
compare the changed module's own minified brotli size. Look for longer
forms in existing core code as well: they can pay for an addition. To compare many forms quickly, use
esbuild's JavaScript API with `write: false`, and check first that the
script reproduces size-limit's number for the current code. For a no-build
bundle, build it minified, then bundle that output again as below. For
core: the `build-esm` options,
then a second, minified bundle of `index.js`. Prefix that with
`"use strict";`, take its brotli size at quality 11 and subtract 16: it
equals size-limit's number. Leave out the `tsc` step, which does not
affect sizes. In a real build that step ends `build-esm` on a type
error, which leaves the generic entries and bundles stale, so check the
exit code before reading sizes.

### HTML strings to nodes (`src/parse.ts`, ADR-018)

`parse` is the only place an HTML string becomes nodes. It parses in a
`<template>` of an inert HTML document, because a template of the page's
own document parses XML on an XHTML page. Core's host fill
and the browser templater both call it; never assign `innerHTML`
elsewhere in `src/`, or that code fails on a page that enforces Trusted
Types. The module must import nothing: core must stay free of render
support, and a module without `reactivity.js` needs no generic twin. Its
policy is per package copy on purpose, so do not put it under a global
symbol. `npm test` does not enforce Trusted Types: after changing
`parse` or a caller, run `npm run build && npm run test:env`.

In `src/parse.ts` and `src/htm.browser.ts`, never read a member of
`document` by name: an `<img name="importNode">` on the page shadows it.
Take the method from `Document.prototype` and call it on `document`. An
accessor such as `implementation` is read from a `new Document()`, which
holds no elements. Do not store `Document.prototype` at module level:
Node, which has no `Document`, may load these modules. `npm test` cannot
catch a lapse; the `/named-elements` page of `npm run test:env` does. If
the code uses another member, add its name to `MEMBERS` in
`test/env/pages.ts`.

### Host teardown (`src/factory.ts`)

`disconnectedCallback` only queues a microtask; teardown (running the
cleanups) happens there if the host is still disconnected. A `_live`
flag makes `connectedCallback` return early for a host that came back
before teardown, so same-tick moves keep setup state. Tests that check
cleanup after a removal must `await Promise.resolve()` first. A
throwing cleanup now surfaces as an uncaught error, which fails the
tapout run, so tests for it capture the queued task with the
`catchTeardown` helper in `test/index.ts`. To force the morph's
`insertBefore` fallback in Chromium, set `moveBefore` to `undefined` on
the parent instance.

### Form-associated components (`src/builders.ts`, `src/factory.ts`, ADR-012)

`.formAssociated()` in the builder chain sets a `formAssociated` flag
on `BuilderConfig`. The factory reads it, defines `static
formAssociated = true` on the class (before `customElements.define`),
and calls `attachInternals()` once in the constructor. The
`ElementInternals` is stored on `_internals` and reused across
reconnect cycles. `makeSetupContext` receives it as an optional
parameter and attaches it to the context object only when present.

The `ComponentBuilder` carries a `FormAssoc` type parameter
(default `false`). The setup callback's context type is intersected
with `FormAssociatedContext` when `FormAssoc` is `true`, so
`ctx.internals` is a type error without the opt-in.

`ctx.form(handlers)` registers handlers for `formResetCallback`,
`formDisabledCallback`, `formStateRestoreCallback` and
`formAssociatedCallback`. Handlers are stored on instance properties
`_fh` (the handlers object) and `_fp` (a pending restore tuple).
The prototype callbacks are defined with `function` (not arrow) so
`this` refers to the host. Handlers are cleared in teardown by
setting `_fh = undefined`. A `restore` callback received before
`ctx.form()` is stored in `_fp` and replayed when the handler
registers; `reset`, `disabled` and `associated` are not replayed.
`FormLifecycleHandlers` is a public type export from `microtags`.

<!-- redeye:start -->
## Agent skills

### Issue tracker

Issues are tracked as local markdown files under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default label vocabulary. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout. See `docs/agents/domain.md`.
<!-- redeye:end -->

### Host API (`src/factory.ts`, `src/builders.ts`, ADR-016)

`setup`'s return object has its own descriptors copied onto the host
instance after `setup` returns, and a cleanup deletes them, so teardown
restores the prototype accessor. `MicrotagHost<Props, Api>` omits the
API's keys before intersecting (a plain intersection makes a shadowed
member `never`) and is the plain prop host when `keyof Api` is empty.
In type tests, annotate a method's return (`():boolean =>`) or the
inferred API keeps the literal type. Use `new El()` to get the typed
host; `document.createElement(El.TAG)` is a bare `HTMLElement`.

### Library-shaped fixture (`test/library-button.ts`)

`libraryButton(tag)` uses host content, a reflected prop, inner props
and a Host API together; `test/ssr.ts` and `test/index.ts` both import
it, so it must stay free of DOM globals at module load. Its inner
`id`/`aria-label` effects skip clearing on the first run (a hydrated
host has no inner attributes). A hydrated `disabled` button cannot take
focus, so tests of `focus()` enable it first.
