# 03: An inherited key is never a declared prop

**What to build:** an enumerable key on `Object.prototype` does not
throw and is not written on a host tag. A component renders the same
output, on the server and in the browser, whatever old library or
prototype-pollution bug left a key there.

Server render support walks a component's prop metadata with a loop
that also visits inherited keys, so such a key is read as a declared
prop:

- With `Object.prototype.x = null`, building the host tag throws
  "Cannot read properties of null (reading 'kind')". Nothing renders,
  on the server or in the browser.
- With any other value, the key is written on the host tag as an
  attribute: `Object.prototype.x = 1` gives `<my-host x="1">`. This
  happens in the `render` static, in render parts, and on every host
  that `mount` creates. Declared prop names skip the attribute name
  check, so even `~standard="1"` is written.

**Blocked by:** 01, 02 (02 moves the same size entries and adds a row
to the same pages table)

**Touches:** `src/render-support.ts` (`renderParts`), `test/engine.ts`,
`test/ssr.ts`, `test/env/pages.ts` (`PAGES`), `.size-limit.js`,
`AGENTS.md`

**Status:** done

## Decisions already made

- Render support walks own keys only when it serializes declared
  props. From a probe that patched the built no-build bundle:

  ```ts
  for (const k of Object.keys(rec.m)) {
  ```

  The change is in the render support module, not in core, so it costs
  core nothing. The render record's shape does not change: it is a
  contract between package copies.
- Core's two loops over inherited keys in `src/factory.ts` stay as they
  are. One copies prop values for the host fill, where an extra key is
  ignored once render support walks own keys. The other removes Host
  API members at teardown, where an inherited key could only delete a
  same-named property that the page itself set on the host. Neither has
  a reported effect, and core is near its size limit (ADR-004).
- The Preact adapter's loops stay as they are. Preact walks vnode props
  with the same kind of loop, so an inherited key is in every vnode on
  such a page whatever the adapter does.
- `test/engine.ts` passes named imports to `signals()`, as
  `src/bundle/index.ts` does, instead of the namespace. With a
  namespace import esbuild adds a helper to the page's bundle that
  walks the namespace with a loop over inherited keys, and on a
  polluted page it throws "Getter must be a function" before microtags
  runs, for any key. Do this first, or the new page fails for the wrong
  reason. `test/engine.preact.ts` is not used by the page environment
  suite and stays as it is.
- The new page is `/inherited-keys` in `PAGES`, served as HTML with the
  default body and checks, so its nodes are compared with the plain
  page's. Its `init` script sets two enumerable keys on
  `Object.prototype` before any script: one `null`, one with another
  value. Its `holds` condition (ticket 01) is that a new object has
  both keys.
- Choose key names that are valid attribute names and that microtags
  does not read from a plain object. Not usable: `value`, `writable`,
  `get`, `set`, `key`, `reflect`, `inner`, `preact`, `ops`. Those are
  the unsupported cases that ticket 04 documents.
- No new case is needed in `checks.ts`. The empty host throws on the
  `null` key, and the mounted host's tag shows the other key in the
  node comparison.
- See the page fail before the render support change, with the engine
  change already in: run
  `npm run build && npm run test:env -- inherited-keys`. It must fail
  for the stated reasons, with its `condition` line passing.
- Not tried in the probe: the runner reads the results back from a
  polluted page through Playwright. If the inherited keys reach the
  data it returns, fix that in the runner. Do not weaken the baseline
  comparison.
- The unminified `dist/` files that the suite bundles carry esbuild's
  `__name` helper. It breaks only for the four descriptor keys, so it
  does not get in the way of this page.
- The page environment suite is not in the gate, so `npm run test:ssr`
  is what keeps this fix from regressing unseen. A test there sets an
  inherited key inside its body and removes it in a `finally`. Do not
  assert an exact HTML string: compare with the same call made before
  the key was set.
- Do not add a case to the browser suite (`npm test`). The condition is
  page-wide state, and a leak from one test would reach every later
  one.

## Size

Ticket 02's size table gives the numbers measured with both fixes in.
The same rules apply here, starting from ticket 02's result:

- Measure the commit this ticket starts from first, in the same
  install. A `microtags/bundle/preact` failure that is already there is
  not counted against this ticket.
- If `microtags/bundle` is over its limit, try equivalent forms first.
  If none fits and ticket 02 did not already raise it, raise that one
  limit by one step of 0.05 kB. Either way, append the measured number
  to the limit's comment. No other limit should need to move.

## Acceptance criteria

- [x] `PAGES` has `/inherited-keys`, which sets one `null` key and one
  key with another value on `Object.prototype` before any script. On
  that page every case passes and every "nodes match the baseline" line
  passes, so no host carries an inherited key as an attribute.
- [x] Its `condition` line passes: a new object has both keys on that
  page.
- [x] The page reports no error and no violation.
- [x] In `npm run test:ssr`, with an inherited key whose value is
  `null`, the `render` static returns what it returned before the key
  was set, and so do the render parts' attributes.
- [x] The same holds for an inherited key with another value.
- [x] After each of those tests `Object.prototype` has no such key,
  whether the test passed or threw.
- [x] `npm run build`, then `npm run test:env` and
  `npm run test:env-faults`, all pass.
- [x] `npm run gate` passes, apart from a `microtags/bundle/preact`
  size failure that the starting commit already has in this install.
- [x] `npm run size` holds for every other entry, and a raised limit
  carries its measured number in its comment.
- [x] `AGENTS.md` records that render support walks own keys only when
  it serializes declared props, that `test/engine.ts` passes named
  imports because the namespace helper throws on a polluted page, and
  that `/inherited-keys` and the `test:ssr` cases cover it.
