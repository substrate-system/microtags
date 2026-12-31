---
persona: auditor
iteration: 1
budget: 5
re: null
scope: .
mode: full
verdict: reject
findings:
  - id: AUD-01
    severity: critical
    title: The Node ESM build entry fails during import
    file: src/build.ts
    line: 7
  - id: AUD-02
    severity: critical
    title: Cascade removes a live default import
    file: src/build.ts
    line: 391
  - id: AUD-03
    severity: critical
    title: Mixed-case props miss attribute updates in HTML
    file: src/builders.ts
    line: 570
  - id: AUD-04
    severity: critical
    title: Client-created hosts leave caller children inert
    file: src/htm.browser.ts
    line: 397
  - id: AUD-05
    severity: critical
    title: Mount disposal leaves component props bound
    file: src/htm.browser.ts
    line: 369
  - id: AUD-06
    severity: critical
    title: Server templates change literal text inside arrays
    file: src/htm.ts
    line: 244
  - id: AUD-07
    severity: warning
    title: Cascade can remove the support import a kept render link needs
    file: src/build.ts
    line: 198
  - id: AUD-08
    severity: warning
    title: The transform strips render calls on shadowed imports
    file: src/build.ts
    line: 272
  - id: AUD-09
    severity: warning
    title: JSON props lose explicit null values during server rendering
    file: src/render-support.ts
    line: 30
  - id: AUD-10
    severity: warning
    title: A new row skips its first update when its item is undefined
    file: src/render.ts
    line: 56
defended: []
withdrawn: []
---

## AUD-01: The Node ESM build entry fails during import

The ESM export for `microtags/build` loads TypeScript through `require` at
module evaluation. In native Node ESM, esbuild’s generated `__require` throws
because `require` is unavailable. With TypeScript installed, I reproduced the
import failure for `microtags/build`, `microtags/esbuild`, and
`microtags/vite`.

**Fix:** Load TypeScript through an ESM-compatible loader in the ESM build,
such as `createRequire(import.meta.url)`.

## AUD-02: Cascade removes a live default import

Given `import format, { serverOnly } from './format.js'`, use `serverOnly` only
in `.render()` and `format` in `.setup()`. After stripping the render link,
`live.length` is zero because it counts only named specifiers. Cascade deletes
the entire import, and the setup callback throws `ReferenceError` when it calls
`format`. I reproduced the transformed output with the `format()` call still
present.

**Fix:** Account for the default binding before deleting the import. If it is
live, remove only the dead named bindings.

## AUD-03: Mixed-case props miss attribute updates in HTML

Declaring `maxLen: p.number()` registers `maxLen` in `observedAttributes`. On
an HTML element, `setAttribute('maxLen', '8')` writes `maxlen`, which does not
match the registered name. The connection-time read can pick up the initial
value, but a later attribute write leaves `host.maxLen` and
`ctx.props.maxLen.value` stale.

**Fix:** Observe the lowercase alias and map callback names back to their
declared props, while retaining the authored-case alias for XHTML.

## AUD-04: Client-created hosts leave caller children inert

Mount `<${Wrap}><button onclick=${increment}>${count}</button></${Wrap}>` into
an empty container, where `Wrap` inserts its `children` into its render output.
`_createHost` stringifies the button, which omits its listener and reads
`count` only for the initial text. After parsing, it binds the host itself and
returns without visiting the marked children range. The button never calls
`increment`, and its text stays at the initial count.

**Fix:** Create and bind caller nodes inside the marked range during host
creation, including the markers for reactive children.

## AUD-05: Mount disposal leaves component props bound

`_bindHost` assigns the signal directly to the host’s prop accessor without
registering a cleanup. `dispose()` stops the mount’s effects and listeners, but
the host accessor keeps reading the signal. I verified that mounting an adopted
host with `label=${label}`, disposing, and then writing to `label.value` still
changes `host.label` and notifies an effect reading it.

**Fix:** When disposing a mount-owned prop binding, detach it and preserve its
last value. Check that the mount still owns the binding before clearing it.

## AUD-06: Server templates change literal text inside arrays

`html` escapes string holes only when the hole itself is a string. An array
reaches `_flatten`, which writes its string items directly into the output. I
reproduced `html` rendering a `<p>` with `['Fish &amp; Chips']` as its child.
The browser displays `Fish & Chips` instead of the literal `Fish &amp; Chips`.

**Fix:** Escape strings recursively in interpolated arrays and in arrays
returned by reactive holes. Preserve the existing treatment of static template
text and `Markup`.

## AUD-07: Cascade can remove the support import a kept render link needs

When a module has a kept render link and an unused named import from
`microtags/render-support`, cascade deletes the import. The later
`importsSupport(sf)` check examines the original source, sees the deleted
import, and suppresses the replacement. I reproduced output containing the kept
link and no support import. Calling the render static then throws if no other
module registered render support.

**Fix:** Check the post-cascade output for a runtime support import before
deciding whether to append one.

## AUD-08: The transform strips render calls on shadowed imports

Given a top-level `import { define } from 'microtags'`, the transform also
strips `.render()` from `define().render().setup()` inside a function that
takes its own `define` parameter. `isDefineCall` checks the spelling against a
module-wide set, so it mistakes the local parameter for the import. I
reproduced the rewritten chain with the local factory’s `.render()` call
removed.

**Fix:** Resolve the receiver identifier to its lexical binding and strip only
when that binding is the supported import.

## AUD-09: JSON props lose explicit null values during server rendering

A prop declared with `p.json<{ id: number } | null>()` accepts `null`.
Rendering with `{ config: null }` omits the attribute because `_serialize`
returns before reaching the JSON branch. On upgrade, the missing attribute
coerces to `undefined`. I reproduced identical markup for `config: null` and
`config: undefined`, even though an authored `config="null"` decodes to `null`.

**Fix:** Serialize explicit `null` as `"null"` for JSON props and omit
`undefined`.

## AUD-10: A new row skips its first update when its item is undefined

`elementData.get(el)` returns `undefined` for a newly cloned row. If its item
is also `undefined`, the identity check skips `update`, so the row retains the
template’s placeholder content. I reproduced this with `renderList` using
`data: [undefined]` and with `render` using `{ data: undefined }`.

**Fix:** Run `update` when `elementData.has(el)` is false, then use the
identity check on subsequent renders.
