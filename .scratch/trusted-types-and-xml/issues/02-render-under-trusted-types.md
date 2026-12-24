# 02: Hosts and templates render under Trusted Types

**What to build:** on a page that enforces Trusted Types
(`Content-Security-Policy: require-trusted-types-for 'script'`), an
empty host, a host with caller content and a mounted `html` template
all render the same DOM as on a plain HTML page, with no error and no
CSP violation. A page author does nothing new. A page that also lists
allowed policy names adds one name, `microtags`.

Today both browser sinks assign a plain string to `innerHTML`: the host
fill in `tryRunSetup` in `src/factory.ts`, and `_parse` in
`src/htm.browser.ts`. The policy blocks both with a `TypeError`.

One new module owns "HTML string to nodes". Both sinks call it and
nothing else in the package assigns an HTML string. Where
`trustedTypes` exists, the module creates a policy named `microtags`
once, on first use, whose `createHTML` returns its input, and passes
every string through it. Where `trustedTypes` does not exist, the
string is used as it is.

**Blocked by:** 01

**Touches:** `src/parse.ts` (new, exports `parse`), `src/factory.ts`
(`tryRunSetup`), `src/htm.browser.ts` (`_parse`, `_items`,
`_createHost`), `.size-limit.js`, `test/env/` (two pages),
`docs/adr/ADR-018-*.md` (new), `docs/adr/INDEX.md`, `README.md`,
`AGENTS.md`

**Status:** done

## Decisions already made

- The policy is a pass-through on purpose. The markup is the
  component's own render output, and escaping stays the job of the
  templater and of render functions.
- The policy is created on first use, not at module load, so a page
  that only hydrates server markup never creates it.
- The policy is not shared between package copies through a global
  symbol. That would hand a pass-through policy to any script on the
  page. A page that loads two copies of microtags and lists allowed
  names adds `'allow-duplicates'` to its `trusted-types` directive.
  The README says so.
- The host fill becomes `this.replaceChildren(parse(...))`. The
  caller's nodes still replace the `template[data-mt-children]`
  placeholder afterwards, so identity is kept (ADR-014).
- This ticket keeps making the `<template>` in the page's document.
  Ticket 04 moves it to an inert HTML document.
- The module imports nothing: core must stay free of
  `render-support.ts`, and a module without `reactivity.js` needs no
  generic twin in `scripts/generic.ts`. Both bundles reach it through
  core and the templater.
- Core is at its size limit, so write the shortest equivalent code
  (`export const parse = ...` minifies shorter than a function
  declaration). The Preact adapter is out of scope: it hands its HTML
  to Preact.

This shape came from a prototype that was built and measured for size
but never run in a browser:

```ts
let p:any

export const parse = (s:string):DocumentFragment => {
    const tt = (globalThis as any).trustedTypes
    const t = document.createElement('template')
    t.innerHTML = tt ?
        (p ??= tt.createPolicy('microtags', { createHTML: (x:string) => x }))
            .createHTML(s) :
        s
    // importNode upgrades defined custom elements synchronously
    return document.importNode(t.content, true)
}
```

Sizes measured with that prototype, against the sizes before it:

| Entry | Before | Prototype |
|-------|--------|-----------|
| `microtags` | 4781 B | 4894 B |
| `microtags/generic` | 3339 B | 3432 B |
| `microtags/htm (browser)` | 5458 B | 5479 B |
| `microtags/bundle` | 9233 B | 9304 B |
| `microtags/bundle/preact` | 9298 B | 9305 B |

The maintainer has accepted a cost of this order. Raise each limit
that is exceeded, append the measured number to that entry's comment,
and round up to the next 0.05 kB as the other comments do. A result
well above the table means something else was pulled in: find it
before raising a limit.

Two behaviour changes to record in the ADR as consequences:

- A fragment parsed in a `<template>` accepts content that the host as
  parsing context would drop, such as a bare `<tr>`.
- `importNode` upgrades a nested component before it is inserted; with
  `innerHTML` on a connected host it was upgraded on insertion.

## Acceptance criteria

- [x] `test/env` has a page served with
  `Content-Security-Policy: require-trusted-types-for 'script'`. Its
  three snapshots equal the plain page's.
- [x] `test/env` has a page served with
  `require-trusted-types-for 'script'; trusted-types microtags`. Its
  three snapshots equal the plain page's. All three cases run on that
  one page without `'allow-duplicates'`, which shows that core and the
  templater share one policy.
- [x] On both pages no `securitypolicyviolation` event fires and no
  error is thrown.
- [x] On both pages the caller's node in the host-content case is the
  same node object before and after the render.
- [x] The plain page still passes.
- [x] `npm run gate` passes, with the `empty host:` and
  `host content:` cases in `test/index.ts` unchanged.
- [x] `npm run size` passes, and every raised limit carries its
  measured number in its comment.
- [x] `docs/adr/ADR-018-*.md` exists and has a row in
  `docs/adr/INDEX.md`. It covers the policy name, why it is a
  pass-through, why it is not shared between copies, the cost in
  bytes, and the two consequences above. It names the rejected
  alternative: building nodes with no HTML sink, which needs no policy
  but means a client templater that never parses strings (against
  ADR-004).
- [x] `README.md` has a short "Content Security Policy" section that
  names the `microtags` policy, shows the `trusted-types microtags`
  directive, and says when `'allow-duplicates'` is needed. No em
  dashes.
- [x] `AGENTS.md` records that `src/parse.ts` is the only place an
  HTML string becomes nodes and that it must import nothing.
