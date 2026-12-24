# Spec: attach host content with the caller's nodes in place

**Status:** ready-for-agent

Written on 2026-12-23 from ticket 01 in this feature's `issues/`
directory. The mechanism below was prototyped the same day against the `wip`
branch (core 0.1.12): the browser suite passes on it, and the numbers
in this spec were measured, not estimated.

## Problem Statement

A page author writes content inside a host, such as
`<md-input>hello</md-input>`. The component is a client-rendered
component whose render function wraps `children` in another custom
element (`<markdown-area>` in the report). The authored content is
lost, with no error: the editor comes up empty.

The cause is the order in which core fills the host (ADR-014). Core
writes the render output into the connected host first, with a
placeholder where `children` goes, and only afterwards swaps the
placeholder for the caller's nodes. A custom element in the output is
upgraded and connected during that write. If it wraps the placeholder,
it sets itself up on the placeholder, not on the host content. An
element that reads its children when it connects and then writes over
them (the `<markdown-area>` shape) reads nothing and destroys the
placeholder, so core finds nothing to swap and drops the caller's
nodes.

A component author cannot work around this from the render function
or from setup: both run on the wrong side of the write.

## Solution

Core builds the render output where nothing is connected, puts the
caller's nodes where the render function placed `children`, and only
then attaches the finished output to the host, in one step. Every
custom element in the output connects with the host content already
inside it.

Nothing changes for a page author or a component author: no new API,
no new option. The empty-host render (ADR-011) takes the same path, so
core has one way of filling a host.

## User Stories

1. As a component author, I want a custom element in my render output
   that wraps `children` to connect with the host content already
   inside it, so that an element that reads its children when it
   connects gets what the page authored.
2. As a page author, I want the content I put in a host to survive
   the render whatever elements the component wraps it in, so that
   authored text is never dropped silently.
3. As a page author, I want the nodes in the host afterwards to be
   the same objects I created, in the same order, so that references
   and listeners I hold stay valid.
4. As a page author, I want custom elements in my content to stay in
   their document during the render, so that they receive no
   `adoptedCallback` and no other effect of changing document.
5. As a component author, I want a render function that ignores
   `children` to drop the host content as before, so that ADR-014's
   rule is unchanged.
6. As a component author, I want an empty host to be rendered once
   from its current props as before, with each custom element in the
   output connecting once, under the host.
7. As a page author who server-renders, I want a host whose `r.one`
   refs all resolve to be left alone as before, so that hydration
   creates and moves nothing.
8. As a component author, I want a render function that throws to
   leave the host content where it was, so that a failed render does
   not also destroy the page's nodes.

## Implementation Decisions

- Only the host fill in core's connect path changes (the factory
  module). The conditions for rendering, the point in the connect
  path, the render context and the placeholder are as ADR-011 and
  ADR-014 define them.
- The render output is parsed in a native `<template>`. Its content
  is inert: a custom element there is neither upgraded nor connected.
- The caller's nodes never enter the template's content. That content
  belongs to another document, and moving the nodes through it fires
  `adoptedCallback` twice on every custom element among them
  (measured). The parsed output is moved into the page's document
  first, still detached, and the placeholder is replaced there.
- The finished output replaces the host's children in one call. That
  call also removes what the host still holds: whitespace in a host
  that counts as empty, and the host content when the render function
  ignored `children`.
- The render function is called before any node is moved, so a throw
  leaves the host untouched. This holds today and must keep holding.
- The empty-host render uses the same code, with no placeholder.
- The prototype's shape, which passed the suite and was the smallest
  variant that keeps the caller's nodes in their document:

  ```ts
  const t = document.createElement('template')
  t.innerHTML = rp(v, kids[0] && { children: PLACEHOLDER }).html
  // A template element's own child list is in the page's document,
  // unlike `t.content`, and nothing in it is connected.
  t.append(t.content)
  t.querySelector('template[data-mt-children]')?.replaceWith(...kids)
  this.replaceChildren(...t.childNodes)
  ```

  The global `document` is the host's document here, as in the
  browser templater's parse.
- Size (ADR-004). Brotli bytes, measured with the size check on a
  copy of the repo:

  | Entry | Today | Prototype | Limit today |
  |-------|-------|-----------|-------------|
  | `microtags` | 4781 | 4820 | 4800 |
  | `microtags/generic` | 3339 | 3372 | 3350 |
  | `microtags/bundle` | 9233 | 9276 | 9300 |
  | `microtags/bundle/preact` | 9298 | 9290 | 9350 |

  No variant fits the first two limits (the cheapest one measured
  costs 27 B and core has 19 B left), so both are raised by one step:
  `microtags` to 4.85 kB and `microtags/generic` to 3.4 kB. Each
  raised entry gets its measured number appended to its comment. The
  bundle limits stay. A result well above the table means something
  else came in: find it before raising a limit further.
- Two behaviour changes follow, and ADR-014 records them:
  - A custom element in the render output used to be upgraded and
    connected during the write, before the host content was in place.
    It now connects when the finished output is attached.
  - The output is parsed with a template as its context, no longer
    the host. By the HTML parsing rules a template keeps content that
    an ordinary element as context drops, such as a bare `<tr>`.
- Docs. No new ADR: the decision of ADR-014 stands and its mechanism
  is corrected. ADR-014's "Identity" bullet is rewritten, with a dated
  note that it was amended, the two changes above and the size cost.
  ADR-011's "Output" bullet gets one sentence pointing at it. The
  README's "Host content" section, the "Host content" entry in the
  glossary and the "Host content" section of `AGENTS.md` say that the
  output is attached with the caller's nodes already in place. The
  `AGENTS.md` remark about core's distance from its limit is brought
  up to date. The README size table is generated at release and is
  not edited by hand.

## Testing Decisions

- A good test here connects a host in a real browser and asserts on
  what the page, or an element inside the host, can observe: which
  node objects are where, what a nested element saw when it
  connected, how often a callback ran. No test compares HTML strings,
  reads the placeholder's markup or checks docs.
- One seam: the existing browser suite, in its `host content:` and
  `empty host:` groups. The same bodies run on the generic and Preact
  signal engines through the existing scripts, so nothing new is
  wired up. Prior art is those two groups and their `kidsShell`
  fixture.
- New cases, each drafted and run during the prototype:
  - A plain custom element (not a microtags component) in the render
    output wraps `children`. In its `connectedCallback` it records its
    child nodes and then replaces them. It must have seen exactly the
    caller's nodes, in order. This fails on today's core and passes
    on the prototype.
  - Host content holds a custom element with an `adoptedCallback`
    counter. After the render it sits where `children` was placed and
    the counter is zero. This passes today and is a guard: it fails
    as soon as the caller's nodes are put into a template's content,
    which is the shortest code and so the likely shortcut.
  - A render function that throws: the error surfaces and the host
    still holds its original node. Passes today; a guard on the
    ordering.
  - An empty host holding only whitespace, whose render output holds a
    custom element: that element connects once, under the host, and
    the whitespace is gone. Passes today; a guard on the shared path.
- The existing `host content:` and `empty host:` cases stay as they
  are and must pass unchanged. They already cover identity for plain
  nodes, the ignored-`children` drop, server markup left alone, no
  render after a reconnect and the region-marker hosts.
- Done means `npm run gate` passes with the two raised limits.

## Out of Scope

- Trusted Types and XML documents
  (`.scratch/trusted-types-and-xml/spec.md`). This change still
  assigns a string to `innerHTML`, on the template.
- A host the main-document parser creates after its class is defined.
  It connects before its children are parsed and is rendered as empty
  (ADR-014's trade-off). Unchanged.
- The browser templater and the Preact adapter. Both fill a host
  before it connects, so they do not reach this path.
- Server rendering, which takes `children` as a string.
- A render function that places `children` more than once: the first
  placeholder is replaced, as today.

## Further Notes

- This spec differs from the ticket in one point. The ticket replaces
  the placeholder inside the template's content. That works and is
  12 B smaller in core (4808), but it moves the caller's nodes into
  the template's inert document and back, and custom elements among
  them get `adoptedCallback` twice. The other variants measured, for
  `microtags`: a detached `<div>` as the parse container, 4812 (in
  Chromium it upgrades a nested custom element during the parse, with
  the placeholder as its child); `new DocumentFragment()` as the
  holding place, 4832; `document.importNode` of the content, 4840.
- The Trusted Types work changes the same statement. Ticket 02 there
  says the host fill becomes `replaceChildren(parse(...))` with the
  placeholder replaced afterwards. That order brings this bug back.
  Whichever change lands second, the placeholder is replaced in the
  detached fragment and the fragment is attached last. A `parse` that
  returns an `importNode` clone is compatible: a probe of that variant
  connected the nested element with the content in place and adopted
  nothing. The new nested-element case here fails if the order
  regresses, and ticket 02 already requires the `host content:`
  cases to pass.
- The probes ran in the headless Chromium that Playwright 1.63.0
  installs. No other browser was measured.
- Found while planning the `md-input` rewrite
  (`~/code/markdown-input/.scratch/md-input-rewrite/spec.md`), whose
  content model depends on this.
