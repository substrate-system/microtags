---
iteration: 1
budget: 5
re: reviewer_01/README.md
scope: .
mode: full
rulings:
  AUD-01:
    ruling: confirmed
  AUD-02:
    ruling: confirmed
    severity: warning
  AUD-03:
    ruling: confirmed
  AUD-04:
    ruling: confirmed
  AUD-05:
    ruling: confirmed
    severity: warning
  AUD-06:
    ruling: confirmed
  AUD-07:
    ruling: confirmed
  AUD-08:
    ruling: confirmed
  AUD-09:
    ruling: confirmed
    severity: info
  AUD-10:
    ruling: confirmed
  RED-01:
    ruling: confirmed
    severity: critical
  RED-02:
    ruling: confirmed
  RED-03:
    ruling: confirmed
  RED-04:
    ruling: confirmed
  RED-05:
    ruling: confirmed
    severity: info
  RED-06:
    ruling: confirmed
    severity: info
  RED-07:
    ruling: confirmed
  PRA-01:
    ruling: confirmed
  PRA-02:
    ruling: confirmed
  PRA-03:
    ruling: confirmed
  PRA-04:
    ruling: confirmed
  PRA-05:
    ruling: confirmed
    severity: info
  PRA-06:
    ruling: confirmed
  PRA-07:
    ruling: confirmed
disputed: 0
---

## AUD-01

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

## AUD-02

For `import format, { serverOnly } from './format.js'`, `src/build.ts:381-389`
sorts only `nb.elements` into `dead` and `live`. When every named specifier is
dead, `src/build.ts:391-395` removes the whole declaration without checking
`node.importClause.name`. `collectReferences` does not track default bindings
either (`src/build.ts:488-501`), so nothing protects `format`.

I lowered the severity to warning. The failure needs the opt-in `cascade`
option (default `false`, `src/build.ts:50-54`) and an import that mixes a live
default with named bindings that are all dead. That input is legitimate but
unusual.

## AUD-03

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

## AUD-04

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

## AUD-05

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

## AUD-06

`src/htm.ts:244-249` wraps a hole in `_Escaped` only when the hole itself is a
string, so an array passes through unchanged. `_flatten` recurses into it
(`src/htm.ts:115-116`) and appends each string with `String(c)`
(`src/htm.ts:120`). `['Fish &amp; Chips']` is therefore emitted verbatim.

For reactive holes, `_region` escapes only the first array level
(`src/htm.ts:99-100`), so nested arrays have the same problem.
`README.md:2090-2094` promises that every interpolated string is escaped and
that arrays are flattened. The browser build inserts the same strings as text
(`src/htm.browser.ts:310`), so the two builds disagree.

## AUD-07

`src/build.ts:198` calls `importsSupport(sf)`, where `sf` is parsed from the
original source (`src/build.ts:88-93`). Cascade has already run at
`src/build.ts:179-181`. It removes an import whose named specifiers are all
unreferenced (`src/build.ts:391-395`), including one from
`microtags/render-support`.

The trigger is a module with a kept link, `cascade: true`, and a named support
import that is unused or used only in a stripped render. The output then has no
support import.

## AUD-08

`findDefineAliases` collects names from top-level imports
(`src/build.ts:220-247`). `isDefineCall` compares only the identifier text with
that set (`src/build.ts:267-273`), and no scope is resolved.

A function with its own `define` parameter that calls
`define().render().setup()` therefore has its `.render()` link removed at
`src/build.ts:114-148`. This contradicts `README.md:2397`: "Nothing else named
`render` is touched."

## AUD-09

`_serialize` returns `null` for any `v == null` (`src/render-support.ts:30`)
before it reaches the JSON branch at line 32. On the client, `coerceJson(null)`
gives `undefined` (`src/util.ts:30`), while an authored `config="null"` parses
to `null`. The value does not round-trip.

I lowered the severity to info because the omission is documented and tested.
`README.md:1202` says null values are skipped, and `test/ssr.ts:288-292`
asserts it for a number prop. What remains is a gap in the contract for a
`p.json` type that includes `null`.

## AUD-10

For a new clone, `elementData.get(el)` is `undefined`. When the item is also
`undefined`, the check at `src/render.ts:56` is false, so neither `update` nor
`elementData.set` runs.

`render` reaches this path with `{ data: undefined }`, because
`'data' in options` is true (`src/render.ts:96-97`). The element keeps the
template's placeholder content on this and later renders with the same item.

## RED-01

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

## RED-02

`_items` passes a plain object with a string `t` through to `out`
(`src/htm.browser.ts:291-298`). `_create` accepts any object that has a `t` key
and calls `createElement` with it (`src/htm.browser.ts:309-317`). `_str` makes
the same shape check (`src/htm.browser.ts:140-143`). `Markup` is branded, but
the inner node description is not.

A JSON value such as `{"t":"img","p":{"src":"x","onerror":"..."},"c":[]}`
becomes a live element, because a string `onerror` passes `_isEvent` and
`_ATTR`. Warning is right: the consumer must interpolate attacker-controlled
JSON without checking its type.

## RED-03

`_isListener` matches function values only (`src/htm.ts:135-137`), and `_ATTR`
accepts `onerror` (`src/htm.ts:141`). A string `onerror` from a spread is
therefore written as an inline handler at `src/htm.ts:201-209`. In the browser,
the same key passes `src/htm.browser.ts:332-344` and reaches `setAttribute` at
line 269.

`README.md:2165-2170` discusses spreads of user data and says valid keys are
still written. The section on what escaping does not cover never mentions `on*`
names. Warning is right, since the consumer must spread attacker-controlled
keys.

## RED-04

`src/util.ts:82` and `src/util.ts:85` insert values between double quotes with
no escaping, and keys are inserted verbatim. The value `a" b="x` closes the
attribute and adds another.

The helper is public (`package.json:77-81`) and documented as returning "a
string suitable for use as HTML attributes" (`README.md:2059`). The README
gives no warning that values must already be escaped.

## RED-05

`src/htm.ts:218` (and line 215 for void tags) writes `type` directly after `<`.
No check is made on the tag name, although attribute names are checked by
`_ATTR`. A direct call to `h` with `p data-added="yes"` emits that attribute.

I lowered the severity to info. The path needs a consumer that passes an
attacker-controlled element name to `h`. Such an attacker can already choose
`script` or `iframe`, so a syntax check adds little without the application's
own allowlist. The `html` tag does not reach this code with a string hole,
because the hole is wrapped in `_Escaped` first (`src/htm.ts:245-246`).

## RED-06

`src/cli.ts:134-135` collects paths from `globSync` and `src/cli.ts:140` reads
them with `readFileSync`, which follows symlinks. The output is written at
`src/cli.ts:168`. There is no `lstat`, `realpath` or root check. Glob mode also
does not reject non-TypeScript content, since `hasSyntaxErrors` is used only
for stdin (`src/cli.ts:107`).

I lowered the severity to info. The attacker must already be able to commit
source that the victim builds and publishes, and must know the path of a
readable secret. Someone in that position already controls the code in the
artifact.

## RED-07

`.npmrc:1` sets `package-lock=false`, and the repository has no
`package-lock.json`. `.github/workflows/gh-pages.yml:33-36` runs `npm install`
against caret ranges (`package.json:192-230`), then builds the site that is
deployed. `pages: write` and `id-token: write` are set for the whole workflow
at lines 13-16, so the build job holds them too.

Warning is right, because the attack needs a compromised dependency.

## PRA-01

`package.json:141` pipes esbuild into `node -` with no `pipefail` or status
check. If esbuild emits nothing, Node runs an empty program and exits 0, and a
pipeline reports the status of its last command. `test:ssr`
(`package.json:136`) and `test:bundles` (`package.json:174`) use the same
pattern and are part of `gate` (`package.json:172`).

The repository records the problem itself at `AGENTS.md:375-376` and
`AGENTS.md:632-633`. `test/registry.ts:12-14` shows the checked alternative.

## PRA-02

`test/plugins.ts:8-9` imports the plugins from `src/`. `loadEntry` in
`test/build.ts:618-630` bundles `src/build.ts` and asserts only error messages.

The one test that loads the built CommonJS entries explicitly excludes these
three (`test/bundles.ts:197` and `test/bundles.ts:216`). The hydration example
imports `dist/vite.js` by relative path through Vite's config loader
(`example-hydration/vite.config.ts:7`), so it does not exercise the package
subpath in plain Node. AUD-01 is the defect this gap let through.

## PRA-03

`.github/workflows/nodejs.yml:29-34` runs only `npm test` and `test:importmap`.
`test:env` is absent there and from `gate` (`package.json:172`).
`AGENTS.md:514-517` says `npm test` cannot catch the XHTML case-sensitivity
failures and `test:env` does.

`example-hydration/README.md:55-59` says `gate` runs "every check in the repo"
and names only the Playwright e2e suite as an exception.

## PRA-04

`.npmrc:1` disables the lockfile, and `.github/workflows/nodejs.yml:23` runs
`npm install`. `AGENTS.md:416-420` documents a fresh install picking up a
Playwright that needs a different browser. `AGENTS.md:738-742` and
`AGENTS.md:879-882` describe renderer behavior and bundle sizes that vary with
the installed versions.

## PRA-05

`cascadeRemove` calls `ts.createSourceFile` and `collectReferences` on every
pass (`src/build.ts:346-355`) and loops until nothing is removed. In a chain
where each constant is referenced only by the next, only the last is dead on
each pass, so the parse count grows with the chain's depth.

I lowered the severity to info. `AGENTS.md:566-568` describes this as the
intended design, the option is off by default, and the evidence is a synthetic
chain of 300 links. Nothing in the report shows a noticeable cost at the depth
real modules have.

## PRA-06

`AGENTS.md:557-559` says the transform sees `define` only from bare `microtags`
and that a `microtags/generic` component needs the support import by hand.
`src/build.ts:210` lists both `microtags` and `microtags/generic`, and
`test/build.ts:105` tests that a kept generic link gets the import.
`README.md:2395-2397` is already correct, so only the contributor guidance is
stale.

## PRA-07

`src/attributes.ts:5-30` repeats `Attrs` and `toAttributes` from
`src/util.ts:62-87`. The `./util` export points to `dist/util.*`
(`package.json:77-81`), no build script lists `attributes.ts`, and a search
found no import of it. Declarations are still emitted for it
(`dist/attributes.d.ts`), because `tsconfig.build.json` does not exclude the
file.
