---
scope: .
ref: null
base: 768ad0f3d84f006b4aabe5200a2d1884b8e76014
mode: full
input: manifest
budget: 5
iterations: 1
outcome: converged
verdict: BLOCK
degraded: false
counts:
  confirmed: 24
  refuted: 0
  unproven: 0
  withdrawn: 0
  unresolved: 0
  unruled: 0
roles:
  reviewer:
    harness: codex
    model: gpt-6.2-sol
    effort: high
  verifier:
    harness: claude
    model: claude-opus-5-6
    effort: high
  reporter:
    harness: claude
    model: claude-opus-5-6
    effort: high
---

# BLOCK

BLOCK -- converged in 1/5 iterations -- confirmed: 5 critical, 13 warning, 6
info

## Overview

This was a full review of the repository, not of a single diff. It covers the
custom element builder, the server and browser `html` templaters, the build
transform that strips `.render()` calls, and the CLI, tests and CI. All 24
findings were confirmed, and none are unresolved.

### Themes

- **Unsafe or altered output:** RED-01 and AUD-06 are the same defect: strings
  inside arrays skip escaping on the server. RED-02, RED-03, RED-04 and RED-05
  are related gaps in how untrusted values, keys and tag names are handled.
- **Bindings that go stale or never attach:** AUD-03, AUD-04, AUD-05 and
  AUD-10.
- **Build transform errors:** AUD-02, AUD-07 and AUD-08 remove code that is
  still needed. AUD-01 stops the ESM build entries from loading at all.
- **Checks that miss failures:** PRA-01, PRA-02 and PRA-03. PRA-02 is the gap
  that let AUD-01 through.
- **Unlocked dependencies:** RED-07 and PRA-04 share a cause, the disabled
  lockfile.

### Suggested fix order

1. RED-01 with AUD-06, using one recursive escaping fix.
2. AUD-01, with the PRA-02 smoke test.
3. AUD-04 and AUD-03.
4. PRA-01, so later test results can be trusted, then PRA-03.
5. RED-04, RED-03 and RED-02.
6. AUD-02, AUD-07 and AUD-08.
7. AUD-05 and AUD-10.
8. RED-07 with PRA-04.
9. The info-level items: AUD-09, RED-05, RED-06, PRA-05, PRA-06 and PRA-07.

### Decisions for you

- **Lockfile (RED-07, PRA-04):** Committing one gives reproducible builds, but
  dependency updates become explicit work.
- **Inline handlers (RED-03):** Rejecting string `on*` attributes closes the
  hole, but breaks any consumer who writes them on purpose.
- **Client size (AUD-04, RED-02):** Both fixes probably add code to the browser
  build.
- **Null JSON props (AUD-09):** Skipping null is documented behavior. Either
  change that contract for `p.json`, or document the limitation.
- **Cascade cost (PRA-05):** The repeated parsing is by design, and no cost was
  shown at realistic depth, so leaving it alone is reasonable.

## Confirmed

### AUD-01: The Node ESM build entry fails during import

critical, `src/build.ts:7`, from auditor

#### Finding

The ESM export for `microtags/build` loads TypeScript through `require` at
module evaluation. In native Node ESM, esbuild’s generated `__require` throws
because `require` is unavailable. With TypeScript installed, I reproduced the
import failure for `microtags/build`, `microtags/esbuild`, and
`microtags/vite`.

**Fix:** Load TypeScript through an ESM-compatible loader in the ESM build,
such as `createRequire(import.meta.url)`.

#### Evidence

`src/build.ts:7` calls `require('typescript')` at module evaluation.
`package.json:148` builds the entry with `--format=esm`, and
`package.json:82-96` maps the `import` condition to those files.

In the built output, `dist/build.js:3-8` defines `__require`, which throws
`Dynamic require of "typescript" is not supported` when `typeof require` is
`undefined`. That is always the case in a native Node ES module.
`dist/build.js:13` calls it on load, and the catch block rethrows.
`dist/esbuild.js:16` and `dist/vite.js:13` contain the same call.

The trigger is the documented usage at `README.md:2381`, `README.md:2440` and
`README.md:2462`. `AGENTS.md:564-565` acknowledges the limitation, but the
README does not.

Rulings: iteration 1 confirmed

Reports: [reviewer_01/auditor.md](reviewer_01/auditor.md),
[verifier_01.md](verifier_01.md)

### AUD-03: Mixed-case props miss attribute updates in HTML

critical, `src/builders.ts:570`, from auditor

#### Finding

Declaring `maxLen: p.number()` registers `maxLen` in `observedAttributes`. On
an HTML element, `setAttribute('maxLen', '8')` writes `maxlen`, which does not
match the registered name. The connection-time read can pick up the initial
value, but a later attribute write leaves `host.maxLen` and
`ctx.props.maxLen.value` stale.

**Fix:** Observe the lowercase alias and map callback names back to their
declared props, while retaining the authored-case alias for XHTML.

#### Evidence

`src/builders.ts:570` pushes the authored name into the observed list, and
`src/factory.ts:135` returns it unchanged. On an HTML element,
`setAttribute('maxLen', ...)` changes `maxlen`, which is not in that list, so
`attributeChangedCallback` never runs.

The lower-case fallback in `attrName` (`src/factory.ts:80-81`) is used by the
connect-time read (`src/factory.ts:191`) and the reflect effect, not by the
change callback. `src/factory.ts:305` also looks up the coercer by the reported
name.

The README says mixed-case prop names work (`README.md:1710-1712`). The
project's own spec, `.scratch/mixed-case-observed-attributes/spec.md`, records
the same failure in Chromium.

Rulings: iteration 1 confirmed

Reports: [reviewer_01/auditor.md](reviewer_01/auditor.md),
[verifier_01.md](verifier_01.md)

### AUD-04: Client-created hosts leave caller children inert

critical, `src/htm.browser.ts:397`, from auditor

#### Finding

Mount `<${Wrap}><button onclick=${increment}>${count}</button></${Wrap}>` into
an empty container, where `Wrap` inserts its `children` into its render output.
`_createHost` stringifies the button, which omits its listener and reads
`count` only for the initial text. After parsing, it binds the host itself and
returns without visiting the marked children range. The button never calls
`increment`, and its text stays at the initial count.

**Fix:** Create and bind caller nodes inside the marked range during host
creation, including the markers for reactive children.

#### Evidence

`_createHost` serializes the children with `_str(kids)`
(`src/htm.browser.ts:386`). `_str` drops event props (`src/htm.browser.ts:155`)
and reads signals once (`src/htm.browser.ts:139`).

After parsing, only `_bindHost` runs (`src/htm.browser.ts:397`), and it handles
the host's own props and listeners. Nothing visits the `<!--[c-->` range that
was just written.

The other two paths do bind that range: `_patch` at
`src/htm.browser.ts:481-482` and `_adopt` at `src/htm.browser.ts:662-664`. The
same markup is therefore live when adopted and inert when created. A static
mount never binds these children. Inside a region, they are bound only if the
region runs again.

Rulings: iteration 1 confirmed

Reports: [reviewer_01/auditor.md](reviewer_01/auditor.md),
[verifier_01.md](verifier_01.md)

### AUD-06: Server templates change literal text inside arrays

critical, `src/htm.ts:244`, from auditor

#### Finding

`html` escapes string holes only when the hole itself is a string. An array
reaches `_flatten`, which writes its string items directly into the output. I
reproduced `html` rendering a `<p>` with `['Fish &amp; Chips']` as its child.
The browser displays `Fish & Chips` instead of the literal `Fish &amp; Chips`.

**Fix:** Escape strings recursively in interpolated arrays and in arrays
returned by reactive holes. Preserve the existing treatment of static template
text and `Markup`.

#### Evidence

`src/htm.ts:244-249` wraps a hole in `_Escaped` only when the hole itself is a
string, so an array passes through unchanged. `_flatten` recurses into it
(`src/htm.ts:115-116`) and appends each string with `String(c)`
(`src/htm.ts:120`). `['Fish &amp; Chips']` is therefore emitted verbatim.

For reactive holes, `_region` escapes only the first array level
(`src/htm.ts:99-100`), so nested arrays have the same problem.
`README.md:2090-2094` promises that every interpolated string is escaped and
that arrays are flattened. The browser build inserts the same strings as text
(`src/htm.browser.ts:310`), so the two builds disagree.

Rulings: iteration 1 confirmed

Reports: [reviewer_01/auditor.md](reviewer_01/auditor.md),
[verifier_01.md](verifier_01.md)

### RED-01: Server child arrays bypass HTML escaping

critical, `src/htm.ts:120`, from red-team, filed as warning

#### Finding

An attacker who controls a label in an array rendered by an SSR consumer can
inject HTML into another visitor’s page. `html` escapes top-level string
arguments, while `_flatten` descends into arrays and appends each leaf with
`String(c)`. A direct interpolation of `['<em>test</em>']` emitted an actual
`<em>` element in a read-only check. A thunk or signal returning a nested array
reaches the same sink because `_region` only escapes the first array level.
Active markup can execute in the site’s origin when the page’s CSP permits it.

Escape strings at every leaf in `_flatten` and preserve the explicit trust path
for branded `Markup`.

#### Evidence

The path is `src/htm.ts:244-249` (arrays are not escaped), then
`src/htm.ts:115-120` (each leaf is appended with `String(c)`). An array
containing `<img src=x onerror=...>` reaches the response as markup. A nested
array returned from a thunk or signal does too, because `_region` applies
`_trust` to one level only (`src/htm.ts:99-100`).

I raised the severity to critical. Interpolating an array of user-supplied
strings, such as tags or labels, is ordinary use of the templater.
`README.md:2090-2094` tells consumers it is safe. The result is stored or
reflected script injection by a low-privilege user, with no unusual
precondition on the consumer.

Rulings: iteration 1 confirmed (critical)

Reports: [reviewer_01/red-team.md](reviewer_01/red-team.md),
[verifier_01.md](verifier_01.md)

### AUD-02: Cascade removes a live default import

warning, `src/build.ts:391`, from auditor, filed as critical

#### Finding

Given `import format, { serverOnly } from './format.js'`, use `serverOnly` only
in `.render()` and `format` in `.setup()`. After stripping the render link,
`live.length` is zero because it counts only named specifiers. Cascade deletes
the entire import, and the setup callback throws `ReferenceError` when it calls
`format`. I reproduced the transformed output with the `format()` call still
present.

**Fix:** Account for the default binding before deleting the import. If it is
live, remove only the dead named bindings.

#### Evidence

For `import format, { serverOnly } from './format.js'`, `src/build.ts:381-389`
sorts only `nb.elements` into `dead` and `live`. When every named specifier is
dead, `src/build.ts:391-395` removes the whole declaration without checking
`node.importClause.name`. `collectReferences` does not track default bindings
either (`src/build.ts:488-501`), so nothing protects `format`.

I lowered the severity to warning. The failure needs the opt-in `cascade`
option (default `false`, `src/build.ts:50-54`) and an import that mixes a live
default with named bindings that are all dead. That input is legitimate but
unusual.

Rulings: iteration 1 confirmed (warning)

Reports: [reviewer_01/auditor.md](reviewer_01/auditor.md),
[verifier_01.md](verifier_01.md)

### AUD-05: Mount disposal leaves component props bound

warning, `src/htm.browser.ts:369`, from auditor, filed as critical

#### Finding

`_bindHost` assigns the signal directly to the host’s prop accessor without
registering a cleanup. `dispose()` stops the mount’s effects and listeners, but
the host accessor keeps reading the signal. I verified that mounting an adopted
host with `label=${label}`, disposing, and then writing to `label.value` still
changes `host.label` and notifies an effect reading it.

**Fix:** When disposing a mount-owned prop binding, detach it and preserve its
last value. Check that the mount still owns the binding before clearing it.

#### Evidence

`src/htm.browser.ts:369-372` assigns the signal or thunk to the host's accessor
and pushes nothing to `offs`. The accessor stores it in `_bound`
(`src/factory.ts:410-412`), and reads keep going through it
(`src/factory.ts:162-164`). `mount`'s dispose function only stops the effect
scope and runs `offs` (`src/htm.browser.ts:690-694`), so the prop stays bound.

This contradicts the documented contract that dispose "stops the bindings"
(`src/htm.browser.ts:677`). The dispose test at `test/index.ts:2728` covers a
plain element only.

I lowered the severity to warning. The wrong behavior is visible only when the
host is kept and the signal is written after disposal.

Rulings: iteration 1 confirmed (warning)

Reports: [reviewer_01/auditor.md](reviewer_01/auditor.md),
[verifier_01.md](verifier_01.md)

### AUD-07: Cascade can remove the support import a kept render link needs

warning, `src/build.ts:198`, from auditor

#### Finding

When a module has a kept render link and an unused named import from
`microtags/render-support`, cascade deletes the import. The later
`importsSupport(sf)` check examines the original source, sees the deleted
import, and suppresses the replacement. I reproduced output containing the kept
link and no support import. Calling the render static then throws if no other
module registered render support.

**Fix:** Check the post-cascade output for a runtime support import before
deciding whether to append one.

#### Evidence

`src/build.ts:198` calls `importsSupport(sf)`, where `sf` is parsed from the
original source (`src/build.ts:88-93`). Cascade has already run at
`src/build.ts:179-181`. It removes an import whose named specifiers are all
unreferenced (`src/build.ts:391-395`), including one from
`microtags/render-support`.

The trigger is a module with a kept link, `cascade: true`, and a named support
import that is unused or used only in a stripped render. The output then has no
support import.

Rulings: iteration 1 confirmed

Reports: [reviewer_01/auditor.md](reviewer_01/auditor.md),
[verifier_01.md](verifier_01.md)

### AUD-08: The transform strips render calls on shadowed imports

warning, `src/build.ts:272`, from auditor

#### Finding

Given a top-level `import { define } from 'microtags'`, the transform also
strips `.render()` from `define().render().setup()` inside a function that
takes its own `define` parameter. `isDefineCall` checks the spelling against a
module-wide set, so it mistakes the local parameter for the import. I
reproduced the rewritten chain with the local factory’s `.render()` call
removed.

**Fix:** Resolve the receiver identifier to its lexical binding and strip only
when that binding is the supported import.

#### Evidence

`findDefineAliases` collects names from top-level imports
(`src/build.ts:220-247`). `isDefineCall` compares only the identifier text with
that set (`src/build.ts:267-273`), and no scope is resolved.

A function with its own `define` parameter that calls
`define().render().setup()` therefore has its `.render()` link removed at
`src/build.ts:114-148`. This contradicts `README.md:2397`: "Nothing else named
`render` is touched."

Rulings: iteration 1 confirmed

Reports: [reviewer_01/auditor.md](reviewer_01/auditor.md),
[verifier_01.md](verifier_01.md)

### AUD-10: A new row skips its first update when its item is undefined

warning, `src/render.ts:56`, from auditor

#### Finding

`elementData.get(el)` returns `undefined` for a newly cloned row. If its item
is also `undefined`, the identity check skips `update`, so the row retains the
template’s placeholder content. I reproduced this with `renderList` using
`data: [undefined]` and with `render` using `{ data: undefined }`.

**Fix:** Run `update` when `elementData.has(el)` is false, then use the
identity check on subsequent renders.

#### Evidence

For a new clone, `elementData.get(el)` is `undefined`. When the item is also
`undefined`, the check at `src/render.ts:56` is false, so neither `update` nor
`elementData.set` runs.

`render` reaches this path with `{ data: undefined }`, because
`'data' in options` is true (`src/render.ts:96-97`). The element keeps the
template's placeholder content on this and later renders with the same item.

Rulings: iteration 1 confirmed

Reports: [reviewer_01/auditor.md](reviewer_01/auditor.md),
[verifier_01.md](verifier_01.md)

### PRA-01: A failed bundle can make a test suite pass without running

warning, `package.json:141`, from pragmatist

#### Finding

`test:env` pipes esbuild into `node -`. If esbuild fails before emitting
JavaScript, Node reads an empty program and exits successfully. I verified
that an unresolved esbuild entry prints an error and the pipeline exits
with status `0`. The same pattern in `test:ssr` and `test:bundles` lets
the gate advance after a suite failed to bundle.

**Fix:** Check the bundler's exit status before running its output. The
child-process runner in `test/registry.ts:8` already does this for its
fixtures.

#### Evidence

`package.json:141` pipes esbuild into `node -` with no `pipefail` or status
check. If esbuild emits nothing, Node runs an empty program and exits 0, and a
pipeline reports the status of its last command. `test:ssr`
(`package.json:136`) and `test:bundles` (`package.json:174`) use the same
pattern and are part of `gate` (`package.json:172`).

The repository records the problem itself at `AGENTS.md:375-376` and
`AGENTS.md:632-633`. `test/registry.ts:12-14` shows the checked alternative.

Rulings: iteration 1 confirmed

Reports: [reviewer_01/pragmatist.md](reviewer_01/pragmatist.md),
[verifier_01.md](verifier_01.md)

### PRA-02: The Node build-tool exports lack a package-level smoke test

warning, `test/plugins.ts:8`, from pragmatist

#### Finding

`test/plugins.ts:8` loads the plugin source through the test bundle.
`test/build.ts:618` bundles source again and checks expected load errors.
Neither path tests a successful load of the documented subpaths through
Node's package resolver. A direct import of the local built entries for
`microtags/build`, `microtags/esbuild`, and `microtags/vite` reproduced
the `require` diagnostic while the CommonJS entries loaded. The source
tests leave maintainers without a release check for the loader contract
users rely on.

**Fix:** Add a smoke test that runs plain Node against the built package,
loads each subpath through its declared `import` and `require` conditions,
and calls the exported function.

#### Evidence

`test/plugins.ts:8-9` imports the plugins from `src/`. `loadEntry` in
`test/build.ts:618-630` bundles `src/build.ts` and asserts only error messages.

The one test that loads the built CommonJS entries explicitly excludes these
three (`test/bundles.ts:197` and `test/bundles.ts:216`). The hydration example
imports `dist/vite.js` by relative path through Vite's config loader
(`example-hydration/vite.config.ts:7`), so it does not exercise the package
subpath in plain Node. AUD-01 is the defect this gap let through.

Rulings: iteration 1 confirmed

Reports: [reviewer_01/pragmatist.md](reviewer_01/pragmatist.md),
[verifier_01.md](verifier_01.md)

### PRA-03: CI skips the XHTML compatibility suite

warning, `.github/workflows/nodejs.yml:29`, from pragmatist

#### Finding

The workflow runs `npm test` and `test:importmap`. The separate
`test:env` suite serves an actual `application/xhtml+xml` document and
checks mixed-case props and attributes there.
`example-hydration/README.md:55` describes the local gate as running every
check, but that gate also omits `test:env`. A contributor can pass both
checks while changing code whose behavior depends on the document type.

**Fix:** Add the environment suite to CI after Chromium installation and
update the local gate description to state which suites it runs.

#### Evidence

`.github/workflows/nodejs.yml:29-34` runs only `npm test` and `test:importmap`.
`test:env` is absent there and from `gate` (`package.json:172`).
`AGENTS.md:514-517` says `npm test` cannot catch the XHTML case-sensitivity
failures and `test:env` does.

`example-hydration/README.md:55-59` says `gate` runs "every check in the repo"
and names only the Playwright e2e suite as an exception.

Rulings: iteration 1 confirmed

Reports: [reviewer_01/pragmatist.md](reviewer_01/pragmatist.md),
[verifier_01.md](verifier_01.md)

### PRA-04: Clean installs can change the build and test inputs

warning, `.npmrc:1`, from pragmatist

#### Finding

`.npmrc:1` disables the lockfile, and CI resolves dependency ranges
through `npm install`. The repo already documents clean installs selecting
a Playwright version that needs a different Chromium binary
(`AGENTS.md:416`). A fresh worktree can therefore fail to reproduce a CI
run for the same commit, and a release rebuild can use different inputs
from the build reviewed in CI.

**Fix:** Commit a lockfile and use `npm ci` for CI and clean worktree
installs. Update the dependency graph through explicit changes.

#### Evidence

`.npmrc:1` disables the lockfile, and `.github/workflows/nodejs.yml:23` runs
`npm install`. `AGENTS.md:416-420` documents a fresh install picking up a
Playwright that needs a different browser. `AGENTS.md:738-742` and
`AGENTS.md:879-882` describe renderer behavior and bundle sizes that vary with
the installed versions.

Rulings: iteration 1 confirmed

Reports: [reviewer_01/pragmatist.md](reviewer_01/pragmatist.md),
[verifier_01.md](verifier_01.md)

### RED-02: Browser child data can impersonate a virtual node

warning, `src/htm.browser.ts:309`, from red-team

#### Finding

An attacker who controls a JSON value interpolated into a browser template can
turn that value into a DOM element. A plain object with a `t` field reaches
`_create`, which casts it to `VNode`, passes `t` to `createElement`, and mounts
its children. The serializer makes the same shape check in `_str`. A read-only
check confirmed that `{"t":"em","p":null,"c":["test"]}` serializes as an `<em>`
element. The same path can create an active element and insert it into the page
through `mount`.

Brand internal node descriptions when `h` creates them and require that brand
before serializing, creating, patching, or adopting a node.

#### Evidence

`_items` passes a plain object with a string `t` through to `out`
(`src/htm.browser.ts:291-298`). `_create` accepts any object that has a `t` key
and calls `createElement` with it (`src/htm.browser.ts:309-317`). `_str` makes
the same shape check (`src/htm.browser.ts:140-143`). `Markup` is branded, but
the inner node description is not.

A JSON value such as `{"t":"img","p":{"src":"x","onerror":"..."},"c":[]}`
becomes a live element, because a string `onerror` passes `_isEvent` and
`_ATTR`. Warning is right: the consumer must interpolate attacker-controlled
JSON without checking its type.

Rulings: iteration 1 confirmed

Reports: [reviewer_01/red-team.md](reviewer_01/red-team.md),
[verifier_01.md](verifier_01.md)

### RED-03: Attribute spreads accept inline event handlers

warning, `src/htm.ts:201`, from red-team

#### Finding

A consumer following the documented pattern of spreading user-data attributes
into a fixed `<img>` lets an attacker supply an `onerror` string. `_isListener`
only recognizes functions and `_ATTR` accepts the handler name. SSR emits the
string as an inline handler. The browser path also accepts it and passes it to
`setAttribute` in `src/htm.browser.ts:269`. An image load failure can then run
attacker-controlled JavaScript in the page’s origin when CSP permits inline
handlers.

Reject case-insensitive `on*` attribute names in both templaters while
preserving function-valued listener bindings.

#### Evidence

`_isListener` matches function values only (`src/htm.ts:135-137`), and `_ATTR`
accepts `onerror` (`src/htm.ts:141`). A string `onerror` from a spread is
therefore written as an inline handler at `src/htm.ts:201-209`. In the browser,
the same key passes `src/htm.browser.ts:332-344` and reaches `setAttribute` at
line 269.

`README.md:2165-2170` discusses spreads of user data and says valid keys are
still written. The section on what escaping does not cover never mentions `on*`
names. Warning is right, since the consumer must spread attacker-controlled
keys.

Rulings: iteration 1 confirmed

Reports: [reviewer_01/red-team.md](reviewer_01/red-team.md),
[verifier_01.md](verifier_01.md)

### RED-04: toAttributes lets values break out of quotes

warning, `src/util.ts:85`, from red-team

#### Finding

An attacker who supplies the value of a fixed attribute such as `title` can
close its quotes and add an attribute when the consumer inserts `toAttributes`
output into an HTML tag. With the harmless input value `a" b="x`, the helper
emitted `title="a" b="x"`. Array members reach the same sink after `join`, and
keys are inserted verbatim. This can inject an inline handler even when the
application fixes the original attribute name.

Validate attribute names and HTML-escape each serialized value, including
joined arrays, before interpolating it into the output.

#### Evidence

`src/util.ts:82` and `src/util.ts:85` insert values between double quotes with
no escaping, and keys are inserted verbatim. The value `a" b="x` closes the
attribute and adds another.

The helper is public (`package.json:77-81`) and documented as returning "a
string suitable for use as HTML attributes" (`README.md:2059`). The README
gives no warning that values must already be escaped.

Rulings: iteration 1 confirmed

Reports: [reviewer_01/red-team.md](reviewer_01/red-team.md),
[verifier_01.md](verifier_01.md)

### RED-07: Pages deploys output built from unlocked npm dependencies

warning, `.github/workflows/gh-pages.yml:34`, from red-team

#### Finding

`.npmrc:1` disables the lockfile, and the Pages workflow runs `npm install`
against dependency ranges on each deploy. An attacker who gains publish access
to a dependency can release a version inside an accepted range. A later deploy
can run the altered build tool or bundle the altered runtime dependency, then
upload the resulting public site. This path does not require a dependency
lifecycle script.

Commit a lockfile and use `npm ci` for the deploy build. Scope `pages: write`
and `id-token: write` to the deployment job.

#### Evidence

`.npmrc:1` sets `package-lock=false`, and the repository has no
`package-lock.json`. `.github/workflows/gh-pages.yml:33-36` runs `npm install`
against caret ranges (`package.json:192-230`), then builds the site that is
deployed. `pages: write` and `id-token: write` are set for the whole workflow
at lines 13-16, so the build job holds them too.

Warning is right, because the attack needs a compromised dependency.

Rulings: iteration 1 confirmed

Reports: [reviewer_01/red-team.md](reviewer_01/red-team.md),
[verifier_01.md](verifier_01.md)

### AUD-09: JSON props lose explicit null values during server rendering

info, `src/render-support.ts:30`, from auditor, filed as warning

#### Finding

A prop declared with `p.json<{ id: number } | null>()` accepts `null`.
Rendering with `{ config: null }` omits the attribute because `_serialize`
returns before reaching the JSON branch. On upgrade, the missing attribute
coerces to `undefined`. I reproduced identical markup for `config: null` and
`config: undefined`, even though an authored `config="null"` decodes to `null`.

**Fix:** Serialize explicit `null` as `"null"` for JSON props and omit
`undefined`.

#### Evidence

`_serialize` returns `null` for any `v == null` (`src/render-support.ts:30`)
before it reaches the JSON branch at line 32. On the client, `coerceJson(null)`
gives `undefined` (`src/util.ts:30`), while an authored `config="null"` parses
to `null`. The value does not round-trip.

I lowered the severity to info because the omission is documented and tested.
`README.md:1202` says null values are skipped, and `test/ssr.ts:288-292`
asserts it for a number prop. What remains is a gap in the contract for a
`p.json` type that includes `null`.

Rulings: iteration 1 confirmed (info)

Reports: [reviewer_01/auditor.md](reviewer_01/auditor.md),
[verifier_01.md](verifier_01.md)

### PRA-05: Cascade reparses the entire module for each dependency layer

info, `src/build.ts:346`, from pragmatist, filed as warning

#### Finding

Each pass reparses the module, walks its references, and removes the
declarations that became unused on the previous pass. For a chain of
top-level constants referenced only by a stripped render, each pass
removes one constant. An instrumented run against `src/build.ts` counted
304 parses for a chain with 300 links. This cost grows with dependency
depth and runs synchronously inside the Vite transform hook on rebuilds
with `cascade` enabled.

**Fix:** Compute references once, then process declarations as their
reference counts drop to zero. Apply the resulting source edits together
and keep the existing line-preservation contract.

#### Evidence

`cascadeRemove` calls `ts.createSourceFile` and `collectReferences` on every
pass (`src/build.ts:346-355`) and loops until nothing is removed. In a chain
where each constant is referenced only by the next, only the last is dead on
each pass, so the parse count grows with the chain's depth.

I lowered the severity to info. `AGENTS.md:566-568` describes this as the
intended design, the option is off by default, and the evidence is a synthetic
chain of 300 links. Nothing in the report shows a noticeable cost at the depth
real modules have.

Rulings: iteration 1 confirmed (info)

Reports: [reviewer_01/pragmatist.md](reviewer_01/pragmatist.md),
[verifier_01.md](verifier_01.md)

### PRA-06: Contributor guidance describes an obsolete generic build rule

info, `AGENTS.md:557`, from pragmatist

#### Finding

`AGENTS.md:557` tells contributors that the transform only recognizes
`define` from `microtags` and that kept generic components need a manual
render-support import. `src/build.ts:210` recognizes `microtags/generic`
as well, and `test/build.ts:105` explicitly checks that a kept generic
component gets the import. The stale guidance sends contributors to add
and maintain an import the transform already supplies.

**Fix:** Update the paragraph to describe both recognized entry points
and the automatic import for kept render links.

#### Evidence

`AGENTS.md:557-559` says the transform sees `define` only from bare `microtags`
and that a `microtags/generic` component needs the support import by hand.
`src/build.ts:210` lists both `microtags` and `microtags/generic`, and
`test/build.ts:105` tests that a kept generic link gets the import.
`README.md:2395-2397` is already correct, so only the contributor guidance is
stale.

Rulings: iteration 1 confirmed

Reports: [reviewer_01/pragmatist.md](reviewer_01/pragmatist.md),
[verifier_01.md](verifier_01.md)

### PRA-07: An unused module duplicates the public attribute formatter

info, `src/attributes.ts:14`, from pragmatist

#### Finding

`src/attributes.ts` duplicates `Attrs` and `toAttributes` from
`src/util.ts:62`. The public subpath points to `util`, and no repository
code imports `attributes.ts`. The declaration build still includes the
unused copy. A contributor searching for the formatter can edit the
wrong file and see no change in the published API.

**Fix:** Remove `src/attributes.ts` and keep the implementation in
`src/util.ts`.

#### Evidence

`src/attributes.ts:5-30` repeats `Attrs` and `toAttributes` from
`src/util.ts:62-87`. The `./util` export points to `dist/util.*`
(`package.json:77-81`), no build script lists `attributes.ts`, and a search
found no import of it. Declarations are still emitted for it
(`dist/attributes.d.ts`), because `tsconfig.build.json` does not exclude the
file.

Rulings: iteration 1 confirmed

Reports: [reviewer_01/pragmatist.md](reviewer_01/pragmatist.md),
[verifier_01.md](verifier_01.md)

### RED-05: Server hyperscript inserts tag names verbatim

info, `src/htm.ts:218`, from red-team, filed as warning

#### Finding

When a server consumer passes a data-driven element name to the public `h` API,
the attacker controls the opening tag syntax. The serializer appends `type`
directly after `<`. Supplying the harmless value `p data-added="yes"` produced
an opening `<p>` with that attribute. An attacker can use the same position to
add an event handler to the response.

Require a valid tag name before serialization. Document that applications
accepting element names from users should allowlist the elements they support.

#### Evidence

`src/htm.ts:218` (and line 215 for void tags) writes `type` directly after `<`.
No check is made on the tag name, although attribute names are checked by
`_ATTR`. A direct call to `h` with `p data-added="yes"` emits that attribute.

I lowered the severity to info. The path needs a consumer that passes an
attacker-controlled element name to `h`. Such an attacker can already choose
`script` or `iframe`, so a syntax check adds little without the application's
own allowlist. The `html` tag does not reach this code with a string hole,
because the hole is wrapped in `_Escaped` first (`src/htm.ts:245-246`).

Rulings: iteration 1 confirmed (info)

Reports: [reviewer_01/red-team.md](reviewer_01/red-team.md),
[verifier_01.md](verifier_01.md)

### RED-06: CLI copies source symlink targets into build output

info, `src/cli.ts:140`, from red-team, filed as warning

#### Finding

A contributor who can add files to a checkout processed with the documented
`src/**/*.ts` glob can add a matching symlink to a file readable by the build
worker. `globSync` matches file symlinks, `readFileSync` follows them, and
`writeFileSync` copies the transformed contents to the output path. A private
configuration file with no matching render call can pass through verbatim and
become readable to anyone with access to the resulting artifact.

Resolve and check input paths against the real source root before reading.
Reject symlinks that leave that root.

#### Evidence

`src/cli.ts:134-135` collects paths from `globSync` and `src/cli.ts:140` reads
them with `readFileSync`, which follows symlinks. The output is written at
`src/cli.ts:168`. There is no `lstat`, `realpath` or root check. Glob mode also
does not reject non-TypeScript content, since `hasSyntaxErrors` is used only
for stdin (`src/cli.ts:107`).

I lowered the severity to info. The attacker must already be able to commit
source that the victim builds and publishes, and must know the path of a
readable secret. Someone in that position already controls the code in the
artifact.

Rulings: iteration 1 confirmed (info)

Reports: [reviewer_01/red-team.md](reviewer_01/red-team.md),
[verifier_01.md](verifier_01.md)

## Unresolved

None.

## Not confirmed

None.

## Personas

| Persona | Verdict by iteration | Filed | Confirmed | Failed |
| --- | --- | --- | --- | --- |
| auditor | 1: reject | 10 | 10 | none |
| red-team | 1: conditional | 7 | 7 | none |
| pragmatist | 1: conditional | 7 | 7 | none |

## Iterations

- Iteration 1: [reviewer_01/README.md](reviewer_01/README.md),
  [verifier_01.md](verifier_01.md)
