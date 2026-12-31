<!-- redeye:review from=0605ba8195eed05d8173f9dd32fcc3e98daa7453 to=fbbae4ec9956056df17c7fef71ea722828f7fd30 status=fixed -->
## 2026-12-30 03:32 -- review 0605ba8..fbbae4e -- 4 of 4 fixed
- [x] A type-only import of `microtags/render-support` stops the transform from adding the runtime import, so a kept render link throws in the browser
    src/build.ts:213 (`importsSupport`) counts any import declaration of that module, including `import type { renderParts } from 'microtags/render-support'` and `import { type renderParts } from ...`. Input: either line plus `define('x-a').render(() => '', { client: true }).setup(() => {})`. The transform appends nothing, then esbuild erases the type import (confirmed by running both), so no render support is loaded and the render static throws. This happens with cascade off, and with cascade on when the type is still referenced. It is the AUD-07 failure by another route. A type-only clause, or named imports that are all `type`, should not count. No case in test/build.ts covers a type-only import.
- [x] Render support is appended when cascade has removed the only kept render link
    src/build.ts:198 tests `keptLink`, which is set while visiting the original source, before cascade. The build-tooling spec says the import is appended only "if a kept render link remains" in the output after cascade. Input with `cascade: true`: `import { define } from 'microtags'`, `const Dead = define('x-dead').render(() => '', { client: true }).setup(() => {})`, `export const x = 1`. Confirmed output: only `export const x = 1` and `import 'microtags/render-support'`, so the client bundle ships the serializer for nothing. No test covers it.
- [x] Cascade writes invalid syntax when the last two or more names of a compact named import are dead (older than this change)
    src/build.ts:502-517: for `import {live, a, b} from './f.js'` with `a` and `b` used only in a stripped render, the span for `a` takes its trailing comma and the span for `b` starts at that same comma. The spans overlap by one character, so removing both also deletes the `}`. Confirmed output: `import {live,  from './f.js'`, which esbuild rejects; `import d, {live, a, b}` fails the same way. With a space or newline before `}` the output still parses, which hides it. The span code predates this branch, but the branch reworked cascade's import handling and added tests that skip this case.
- [x] `src/attributes.ts` is still in the tree, so test-trust finding PRA-07 is not delivered
    src/attributes.ts:1: the spec requires the unused copy of `toAttributes` to be deleted, and `.scratch/test-trust/progress.md` records ticket 03 as failed. Its learnings say the file was deleted on the ticket branch, but that deletion is not in this range. A contributor can still edit the dead copy and see no effect, and the coming `toAttributes` escaping fix could land in the wrong file.

### Fix
- attempts: 1 of 4
- effort: medium
- agent exit code: 0
- result: merged

# Notes: review fix

1. Type-only support import: done. `importsSupport` in src/build.ts skips
   a type-only clause and named imports that are all `type`. An unused
   *value* import still counts with cascade off, as the spec and an
   existing test say.
2. Kept link removed by cascade: done. `hasRenderLink` looks for a render
   link in the output; every link still there is a kept one.
3. Overlapping spans: done. `deadSpecifierSpans` cuts the trailing run of
   dead names once. Table test `TRIMMED_IMPORTS`; 6 of 13 forms failed
   before the fix.
4. src/attributes.ts deleted (PRA-07). No new test, by the ticket's own
   decision; the proof is that dist/ no longer has attributes.d.ts.
   Ticket 03's boxes and progress.md were left to the orchestrator.
Also: AGENTS.md and CHANGELOG.md updated.

## Verification (after the last source commit)
Gate steps run as parallel lanes, not as the single `npm run gate`:
lint, build, size, scripts 42, bundles 169, registry 19, env 248, ssr 218,
preact-ssr 21, build 235, plugins 16, cli 23, hydration 136 + 17,
hydration-dev 17, all exit 0. test:generic and test:preact bundles: 853
each, on tapout copies with private ports (8141, 8142).
Port 8123 was contended by other repos: `npm test` can lose the race
between its typecheck and tapout (EADDRINUSE). Retry; not a code fault.
The real npm test on 8123: 853 passed, exit 0.
---
<!-- redeye:review from=fbbae4ec9956056df17c7fef71ea722828f7fd30 to=1e4d5d0368e10c2657b1070545e71a0b58d87406 status=fixed -->
## 2026-12-30 15:07 -- review fbbae4e..1e4d5d0 -- 2 of 2 fixed
- [x] Releasing a bound prop runs the host's effects with the prop's own stale value first, so a prop with no attribute reads as `undefined`, the effect throws out of `dispose()` or the signal write, and the prop loses its value
    src/htm.browser.ts:422 (`Reflect.set` in the release; the accessor at src/factory.ts:419 clears the binding before it writes the value). Props `user: p.json<{ name:string }>()` listed in `inner` and `n: p.number()`, with `ctx.effect(() => { ctx.host.title = ctx.props.user.value.name })` in setup. Mount `${() => open.value && html`<${El} user=${user} n=${n} />`}` and set `open.value = false`: the write throws "Cannot read properties of undefined (reading 'name')". Confirmed in chromium on alien-signals; the base commit does not throw. Afterwards `host.user` is `undefined`, not its last value, and `n` still follows its signal, because the throw also stops the loop in `_off` (src/htm.browser.ts:244) before the remaining releases. The same happens for a `p.prop()` prop and when the function `mount` returned is called. The effect must not see the intermediate value (for example, write both in one batch), and one failing release must not skip the others. The current tests use only a string prop backed by an attribute, so they miss this; add an inner or prop-only case for dispose and for a dropped host.
- [x] A created host's render function does not get the server's `children` string when a child holds a signal or function, though the spec and ADR-007 say it does, and the test covers static children only
    src/htm.browser.ts:165 (`_str` reads a live child and writes no region markers, even with `mark`); test/index.ts:2942. For `<${Wrap}><b>${signal(1)}</b></${Wrap}>` the server passes `<!--[c--><b><!--[-->1<!--]--></b><!--]-->` and the browser passes `<!--[c--><b>1</b><!--]-->`. Either write the markers when `mark` is set, or correct the claim and state the exception.

### Fix
- attempts: 1 of 4
- effort: medium
- agent exit code: 0
- result: merged

# Notes: review fix, bound prop release and children string

## Finding 1: release runs effects with the stale own value (done)
- `src/factory.ts`: the accessor writes `_own[name]` first, then clears the
  binding. `src/htm.browser.ts` `_off`: every release runs, the first error
  is thrown at the end.
- Deviation from the spec: "Core is not changed". A batch in the templater
  (the finding's example) also passes all tests, but puts
  `microtags/htm (browser)` at 5.75 kB, three steps over, because it pulls
  in alien-signals' flush code, and needs a `batch` in the engine record.
  The spec allows one step. The finding names the accessor as the cause.
- `reduce`/recursive forms of `_off` are smaller but overflow on long lists.

## Finding 2: children string of a created host (done)
- `_str` in `src/htm.browser.ts` writes `<!--[-->`/`<!--]-->` around a live
  child when `mark` is set. `String(markup)` still writes no markers.
- I took the first option of the finding (write the markers), since it fits.

## Sizes (measured / limit)
- htm (browser) 5.62 / 5.65 kB (was 5.6), bundle 9.68 / 9.7 kB (was 9.65),
  bundle/preact 9.70 / 9.7 kB, generic 3.60 / 3.6 kB, core 4.96 / 5.05 kB.
- Each raise is the one step the spec allows. Preact bundle and generic have
  about 2 B and 1 B left. Equivalent forms swing the bundles by 50 B.

## Known and left alone
- A thunk that throws on its last read still leaves the prop `undefined`
  (stated in ADR-007), so an effect reading through it can throw.

## Verified
- All gate steps, plus test:importmap and test:env-faults. test:generic and
  test:preact ran on tapout copies on other ports. test:e2e was not run.
---
