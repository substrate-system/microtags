# 02: A named element cannot stop a render

**What to build:** a component renders the same nodes on a page that
holds a named element as on a page without it. A `name` or `id` that a
page author chose has no effect on a host fill, on `mount`, on `raw()`,
on a reactive region or on adopting server markup.

HTML lets a named `img`, `form`, `embed`, `object` or `iframe` shadow a
member of `document`. With `<img name="importNode">` on the page,
`document.importNode` is that image, not the method. microtags reads
seven members of `document` by name, and each can be taken this way:

| Member | Read by | What stops today |
|--------|---------|------------------|
| `implementation` | `parse` | every host fill, `mount`, `raw()` |
| `importNode` | `parse` | the same |
| `createElement` | `_create` | `mount`, region re-runs |
| `createTextNode` | `_create` | text in a mounted template |
| `createComment` | `_region` | reactive regions |
| `createDocumentFragment` | `_region` | reactive regions |
| `createTreeWalker` | `_range` | adopting server markup |

Today a host that needs a client render throws a `TypeError` from
`connectedCallback` and stays empty, and `mount` throws to its caller.

**Blocked by:** 01

**Touches:** `src/parse.ts` (`parse`), `src/htm.browser.ts` (`_create`,
`_region`, `_range`), `test/env/pages.ts` (`PAGES`), `.size-limit.js`,
`AGENTS.md`

**Status:** done

## Decisions already made

- Neither module reads a member of `document` by name any more. A
  method is taken from `Document.prototype` and called on the page's
  document, which a named element cannot shadow. This applies to all
  seven members.
- `implementation` is an accessor, so `parse` reaches it through a
  document that holds no elements and therefore nothing that could
  shadow it. This shape came from a probe that patched the built
  no-build bundle and ran it in chromium:

  ```ts
  doc ??= new Document().implementation.createHTMLDocument()
  // ...
  Document.prototype.importNode.call(document, t.content, true)
  ```

  The inert document is still made once and reused, and the parsed
  nodes are still imported into the page's document.
- `importNode` stays. The browser templater relies on it upgrading a
  host synchronously, and ADR-014 relies on the fragment belonging to
  the page's document. Only how the method is reached changes, so
  ADR-018 stays as written.
- The identifier `document` itself and the globals `customElements`
  and `globalThis` need no change: `window.document` cannot be
  shadowed, and a named element never shadows an existing global.
- Share one reference to `Document.prototype` or keep the calls
  inline, whichever measures smaller.
- `parse.ts` still imports nothing.
- The new page is `/named-elements` in `PAGES`, served as HTML with the
  default body and checks, so its nodes are compared with the plain
  page's. Its `prelude` (ticket 01) holds one `img` per member, each
  with a `name`, written as well-formed XML. Use `name` on `img`: an
  `id` alone shadows only for `object`.
- Its `holds` condition is that each of the seven members of `document`
  is an `HTMLImageElement`. "Not a function" is too weak, since
  `implementation` is never a function.
- Add the page first and see it fail before touching `src/`: run
  `npm run build && npm run test:env -- named-elements`. It must fail
  for the stated reason (a `TypeError` naming a `document` member), with
  its `condition` line passing.
- Do not add a case to the browser suite (`npm test`). A named element
  is page-wide state and would reach every later test.
- Out of scope: named controls inside a `<form>`, form state after a
  Back navigation, an XHTML variant of the page, the Preact adapter.

## Size

Measured with the fixes of tickets 02 and 03 together, each side built
by the repo's own build scripts in the same install. This ticket's own
share was not measured apart:

| Entry | Base | With both fixes | Limit |
|-------|------|-----------------|-------|
| `microtags` | 4978 B | 4961 B | 5 kB |
| `microtags/generic` | 3516 B | 3521 B | 3.55 kB |
| `microtags/htm` | 2051 B | 2057 B | 5 kB |
| `microtags/htm (browser)` | 5524 B | 5546 B | 5.55 kB |
| `microtags/bundle` | 9395 B | 9430 B | 9.4 kB |
| `microtags/bundle/preact` | 9451 B | 9425 B | 9.45 kB |

- Measure the base commit first, in the same install. There is no
  lockfile, and `microtags/bundle/preact` may already be over its limit
  there (9451 B in the install the table came from). That failure is
  not counted against this ticket.
- `microtags/bundle` goes over its limit with the inline form. Try the
  equivalent forms first (a shared prototype reference, statement
  order): brotli sizes of the bundles swing by tens of bytes.
- If none fits, raise that one limit by one step of 0.05 kB and append
  the measured number to the limit's comment, as the other comments do.
  No other limit should need to move. A result well above the table
  means something else was pulled in: find it before raising a limit.

## Acceptance criteria

- [x] `PAGES` has `/named-elements`, whose body starts with an `img`
  named for each of the seven members. On that page every case passes
  and every "nodes match the baseline" line passes.
- [x] Its `condition` line passes: each of the seven members of
  `document` is an image on that page.
- [x] The page reports no error and no violation.
- [x] With one direct `document.<member>` read put back in `src/` (a
  mutant, tried once and reverted), the page fails. The member tried
  and the failing line are noted under `## Comments` in this file.
- [x] `npm run build`, then `npm run test:env` and
  `npm run test:env-faults`, all pass.
- [x] `npm run gate` passes, apart from a `microtags/bundle/preact`
  size failure that the base commit already has in this install.
- [x] `npm run size` holds for every other entry, and a raised limit
  carries its measured number in its comment.
- [x] `AGENTS.md` records the rule for `src/parse.ts` and
  `src/htm.browser.ts`: never read a member of `document` by name, take
  the method from `Document.prototype`; and that `/named-elements` is
  the page that catches a lapse, since `npm test` cannot.

## Comments

Mutant check, 2026-12-24. Each of the seven members was put back as a
direct `document.<member>` read, one at a time, in a scratch copy that
was then deleted. `npm run test:env -- named-elements` exited 1 for all
seven. For `importNode` the first failing line was
`not ok 22 - /named-elements case: empty host is rendered`, with
`pageerror: document.importNode is not a function` under
`/named-elements no undeclared errors`.

Sizes in this install, base then with this ticket: `microtags` 4978 and
4961 B, `microtags/generic` 3516 and 3521 B, `microtags/htm (browser)`
5524 and 5546 B, `microtags/bundle` 9395 and 9389 B,
`microtags/bundle/preact` 9410 and 9442 B. No limit was raised. The
inline form measured 5562, 9429 and 9452 B for the last three, so
`_region` makes its two markers with one `map` call instead.
