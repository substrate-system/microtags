<!-- redeye:review from=743cae85bf57f33c63ce034d736f354482bf6cf8 to=297c3923bf752f6ca676d2f973a20510bda3584f status=fixed -->
## 2026-12-24 19:27 -- review 743cae8..297c392 -- 3 of 3 fixed
- [x] Every CommonJS build throws at load on a page or server with an inherited key, which README and ADR-019 call supported
    docs/adr/ADR-019-supported-page-boundary.md:41 (also README.md:1515), build in package.json:138 (`build-cjs`). Confirmed on the built files: `node -e "Object.prototype.old = 1; require('./dist/index.cjs')"` throws "Getter must be a function: 1", and so do `htm.cjs`, `render.cjs`, `context.cjs`, `render-support.cjs` and `generic/index.cjs`. The ESM builds load. The cause is the esbuild `__export` helper, which loops over inherited keys; it is the same helper the README warns about for namespace imports to `signals()`, but here it is in microtags' own output, so named imports in the app do not avoid it. ADR-019 says a failure with such a key "is a bug". Tests miss it because `test/ssr.ts` sets the key after loading, from source, and `/inherited-keys` bundles ESM. Either fix the CJS output, or state the limit in both documents (the key must be set after a CJS load, or use ESM), and add a load test in a child process.
- [x] An inherited `checked` key silently leaves a bound checkbox unchecked, and the documents do not list the name
    src/htm.browser.ts:254 (`k in rec`, where `rec` is `{}`), README.md:1526, docs/adr/ADR-019-supported-page-boundary.md:59. Confirmed in chromium with `dist/bundle/index.min.js`: with `Object.prototype.checked = true` set before load, mounting `<input type="checkbox" checked=${true} />` gives `input.checked === false`, against `true` on a plain page. The inherited value is taken for the last bound value, so the write is skipped with no error. `selected` and `value` go through the same check. The README's second unsupported group is "the name of an option", which `checked` is not, so a reader takes it as supported. Use an own-key check or a null-prototype record there, or, as `microtags/htm (browser)` has 2 B left, list `checked` and `selected` in both documents.
- [x] README promises that no `name` or `id` on the page changes a render, but ADR-019 lists named elements that can
    README.md:1511-1514 against docs/adr/ADR-019-supported-page-boundary.md:130-136. The ADR leaves out named controls inside a `<form>` used as a `mount` container or in a template, and a named element that becomes a global the browser lacks. By reading src/parse.ts:24: in a browser without Trusted Types, `<img name="trustedTypes">` makes `globalThis.trustedTypes` the image, so `createPolicy` is not a function and every client render throws "trusted-types microtags: TypeError ...". The README has no such exception, and ADR-019's own "Supported" list says "A named element anywhere on the page". Limit the README sentence to the shadowed `document` members and name the two exceptions.

### Fix
- attempts: 1 of 4
- effort: medium
- agent exit code: 0
- result: merged

# Notes: review fix

1. CJS load: `scripts/own-keys.ts` (run by `build-cjs`) rewrites esbuild's
   `__export` loop. Test in `test/bundles.ts`, one process per load.
   `build`, `esbuild`, `vite` CJS entries are excluded: `typescript` itself
   throws beside an inherited key. Stated in README and ADR-019.
2. Bound control record in `_setAttr` (`src/htm.browser.ts`) is now
   `Object.create(null)`. Tests: new case in `test/env/checks.ts`, with
   `checked`/`selected` added to the `/inherited-keys` page. The statement
   order, `k !== 'value'` and `Object.is(v, rec[k])` are there for size only
   (about 40 forms measured; most went over a limit by 1-20 B). No limit
   was raised: htm (browser) 5543, bundle 9385, bundle/preact 9442 B.
3. README and ADR-019 now limit the named element promise to members of
   `document` and name the two exceptions. Docs only, so no test (the
   user's rules forbid tests for docs). Both exceptions were confirmed in
   chromium with a throwaway probe: `trustedTypes` deleted plus a `name` or
   `id` of that name throws; `<input name="setAttribute">` in a templated
   form with an attribute throws at first `mount`.

Checks: every gate step passes, plus test:env, test:env-faults and
test:importmap. The first browser run hit EADDRINUSE on port 8123; retried.

Seen by reading, not fixed (outside the findings): when adopting, a
`select` has no `defaultValue`, so `_setAttr` could read an inherited
`Object.prototype.defaultValue`. The same check reads `checked` and
`selected` defaults from the element.
---
