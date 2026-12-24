# 01: Attach host content with the caller's nodes already in place

**What to build:** a page author writes content inside a host, such as
`<md-input>hello</md-input>`, and the component's render function
wraps `children` in another custom element. That element connects with
the authored content already inside it, so nothing is lost. Today it
connects on a placeholder and the content can be dropped with no
error. Nothing changes for a page author or a component author: no new
API and no new option. The empty-host render (ADR-011) takes the same
path, so core has one way of filling a host.

The spec is `.scratch/host-content-order/spec.md`. Read it first: it
holds the measurements behind every decision below.

**Blocked by:** None (can start immediately)

**Touches:** `src/factory.ts` (the host fill in `tryRunSetup`),
`test/index.ts` (the `host content:` and `empty host:` groups),
`.size-limit.js` (the `microtags` and `microtags/generic` entries),
`docs/adr/ADR-014-host-content.md`,
`docs/adr/ADR-011-core-renders-empty-host.md`, `README.md` (the "Host
content" section), `CONTEXT.md` (the "Host content" entry),
`AGENTS.md`

**Status:** done

## What is wrong

When a host connects with content and an `r.one` ref does not resolve,
core renders around that content (ADR-014). It detaches the caller's
nodes, writes the render output as the host's `innerHTML` with a
`<template data-mt-children>` placeholder in it, and then replaces the
placeholder with the detached nodes.

A custom element inside the render output is upgraded and connected
during the `innerHTML` write, before the placeholder is replaced. If
the placeholder is inside that element, the element sets itself up on
a `<template>` and not on the caller's content.

`<md-input>` renders `<markdown-area>` around its content.
`<markdown-area>` takes its default value from its children when it
connects, then writes its preview over them. So:

1. The page has `<md-input>hello</md-input>`.
2. Core writes `<div role="toolbar">...</div><markdown-area><template
   data-mt-children></template></markdown-area>`.
3. `<markdown-area>` connects, reads an empty default value and
   replaces its children. The placeholder is gone.
4. Core's `querySelector('template[data-mt-children]')` finds nothing,
   and the caller's nodes are dropped.

The editor's `value` is the empty string. The authored text is lost
with no error.

Measured on 2026-12-23 in headless Chromium, with `microtags` 0.1.12
and the `markdown-area` build on its `wip` branch. Found while
breaking the `md-input` rewrite spec into tickets:
`~/code/markdown-input/.scratch/md-input-rewrite/spec.md`. That spec's
content model depends on this fix.

## Decisions already made

- Only the host fill in `tryRunSetup` changes. When a host is
  rendered, the point in the connect path, the render context and the
  placeholder stay as ADR-011 and ADR-014 define them.
- The render output is parsed in a native `<template>`. Its content
  is inert, so a custom element there is neither upgraded nor
  connected.
- The caller's nodes never enter the template's content. That content
  belongs to another document, and moving the nodes through it fires
  `adoptedCallback` twice on every custom element among them. The
  parsed output is moved into the page's document first, still
  detached, and the placeholder is replaced there. Replacing the
  placeholder inside `t.content` is 12 B smaller and is the wrong
  shortcut.
- The finished output replaces the host's children in one call. That
  call also removes what the host still holds: the whitespace in a
  host that counts as empty, and the host content when the render
  function ignored `children`.
- The render function is called before any node is moved, so a throw
  leaves the host untouched.
- The empty-host render uses the same code, with no placeholder.

This shape came from a prototype that passed the browser suite. It was
the smallest variant measured that keeps the caller's nodes in their
document:

```ts
const t = document.createElement('template')
t.innerHTML = rp(v, kids[0] && { children: PLACEHOLDER }).html
// A template element's own child list is in the page's document,
// unlike `t.content`, and nothing in it is connected.
t.append(t.content)
t.querySelector('template[data-mt-children]')?.replaceWith(...kids)
this.replaceChildren(...t.childNodes)
```

Sizes in brotli bytes, measured with that prototype on a copy of the
repo:

| Entry | Today | Prototype | Limit today |
|-------|-------|-----------|-------------|
| `microtags` | 4781 | 4820 | 4800 |
| `microtags/generic` | 3339 | 3372 | 3350 |
| `microtags/bundle` | 9233 | 9276 | 9300 |
| `microtags/bundle/preact` | 9298 | 9290 | 9350 |

No variant fits the first two limits, and the maintainer has accepted
the cost. Raise `microtags` to 4.85 kB and `microtags/generic` to
3.4 kB, and append the measured number to each entry's comment. The
bundle limits stay. A result well above the table means something else
came in: find it before raising a limit further.

Two behaviour changes follow. ADR-014 records both:

- A custom element in the render output used to be upgraded and
  connected during the write, before the host content was in place. It
  now connects when the finished output is attached.
- The output is parsed with a template as its context, no longer the
  host. A template keeps content that an ordinary element as context
  drops, such as a bare `<tr>`.

No new ADR: the decision of ADR-014 stands and its mechanism is
corrected.

## The Trusted Types work changes the same statement

`.scratch/trusted-types-and-xml/issues/02-render-under-trusted-types.md`
moves this assignment into a new `src/parse.ts`. That file does not
exist on `wip` today. If it exists when this ticket starts, keep
`parse` as the only place an HTML string becomes nodes: replace the
placeholder in the detached fragment `parse` returns, then attach the
fragment last. Do not add a second `innerHTML` assignment. A `parse`
that returns an `importNode` clone is compatible: a probe of that
variant connected the nested element with the content in place and
adopted nothing.

## Tests

All new cases go in `test/index.ts`, in the `host content:` and
`empty host:` groups, beside the `kidsShell` fixture. They assert on
what the page or a nested element can observe: which node objects are
where, what a nested element saw when it connected, how often a
callback ran. No test compares HTML strings, reads the placeholder's
markup or checks docs. The same bodies run on the generic and Preact
engines through `npm run test:generic` and `npm run test:preact`.

Only the first criterion below fails on today's core. The second, third
and fourth pass today and are guards, so there is no red step for
them. Check each guard against a mutant instead, then restore the
code: the `adoptedCallback` case must fail when the placeholder is
replaced inside `t.content`, and the throwing case must fail when the
caller's nodes are detached before the render function is called.

A throw in `connectedCallback` during `appendChild` is reported to
`window`, not thrown to the caller, and an uncaught error fails the
tapout run. Call `host.connectedCallback()` inside `try`/`catch`, as
`empty host: no render link still throws missing refs` does.

A fresh worktree needs `npm run build` before `npm test` typechecks.

## Acceptance criteria

- [x] A plain custom element (not a microtags component) in the render
  output wraps `children`. In its `connectedCallback` it records its
  child nodes and then replaces them. It recorded exactly the caller's
  nodes, in order.
- [x] Host content holds a custom element that counts its
  `adoptedCallback` calls. After the render it sits where `children`
  was placed and the count is zero.
- [x] When the render function throws, connecting the host throws that
  error and the host still holds its original node.
- [x] An empty host holding only whitespace, whose render output holds
  a custom element: that element connects once, under the host, and
  the host's whitespace text node is gone.
- [x] The existing `host content:` and `empty host:` cases pass
  unchanged. They cover identity for plain nodes, the ignored
  `children` drop, server markup left alone, no render after a
  reconnect and the region-marker hosts.
- [x] `npm run gate` passes. In `.size-limit.js` the `microtags` limit
  is 4.85 kB and the `microtags/generic` limit is 3.4 kB, each with
  its measured number appended to its comment. No other limit changed.
- [x] ADR-014's "Identity" bullet describes the new mechanism, with a
  note dated 2026-12-23 that it was amended, the two behaviour changes
  above and the size cost. ADR-011's "Output" bullet has one sentence
  pointing at it.
- [x] The README's "Host content" section, the "Host content" entry
  in `CONTEXT.md` and the "Host content" section of `AGENTS.md` say
  that the output is attached with the caller's nodes already in
  place. The `AGENTS.md` remark that core is within about 20 B of its
  limit is brought up to date. The README size table is not edited by
  hand. No em dashes and no arrow characters in any of them.

## Out of scope

- Trusted Types and XML documents. This change still assigns a string
  to `innerHTML`, on the template.
- A host the main-document parser creates after its class is defined.
  It connects before its children are parsed and is rendered as empty
  (ADR-014's trade-off).
- The browser templater and the Preact adapter. Both fill a host
  before it connects, so they do not reach this path.
- Server rendering, which takes `children` as a string.
- A render function that places `children` more than once: the first
  placeholder is replaced, as today.

## Comments

2026-12-23: specified in `.scratch/host-content-order/spec.md`. The
spec keeps this ticket's goal and criteria and changes one step of "A
way to fix it": the caller's nodes are not put into the template's
content, because that moves them through another document and fires
`adoptedCallback` twice on custom elements among them. The spec also
raises two size limits, which no measured variant avoids.

2026-12-23: triaged to `ready-for-agent`. The body now follows the
spec: "A way to fix it" became "Decisions already made", the criteria
gained the three guard cases, the size limits and the remaining docs,
and `**Touches:**` lists every file. The report under "What is wrong"
is unchanged.
