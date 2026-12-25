# Spec: page names and inherited keys cannot stop a render

**Status:** ready-for-agent

Written on 2026-12-24 from two fault reports, one for named elements
and one for inherited keys. They were the first two files in this
feature's `issues/` directory, and tickets 01 to 04 there have since
replaced them. Both reports were written by reading, with nothing run
in this repo. Both faults were then reproduced the same day in
chromium against the `wip` branch (0.1.13), and the fixes named below
were tried by patching the built no-build bundle. The numbers in this
spec were measured, not estimated. Where a probe found more than a
report says, this spec is the wider of the two.

## Problem Statement

A page author puts a component on a page that holds things the
component author never sees: markup from a CMS or from visitors, and
scripts from other vendors. Two ordinary things on such a page stop
microtags from rendering, and neither is a mistake in the component.

**A named element.** HTML lets a named `img`, `form`, `embed`, `object`
or `iframe` shadow a member of `document`. With
`<img name="importNode">` on the page, `document.importNode` is that
image, not the method. microtags reads seven members of `document`, and
each one can be taken this way:

| Member | Read by | What stops |
|--------|---------|------------|
| `implementation` | core (HTML parse) | every host fill, `mount`, `raw()` |
| `importNode` | core (HTML parse) | the same |
| `createElement` | browser templater | `mount`, region re-runs |
| `createTextNode` | browser templater | text in a mounted template |
| `createComment` | browser templater | reactive regions |
| `createDocumentFragment` | browser templater | reactive regions |
| `createTreeWalker` | browser templater | adopting server markup |

A host that needs a client render throws a `TypeError` from
`connectedCallback` and stays empty. `mount` throws to its caller. The
error names a `document` method, which tells the page author nothing
about the image that caused it. The named-element report covers
`importNode` and reads `implementation`; the other five were found by
the probe.

**An inherited key.** Old libraries and prototype-pollution bugs leave
enumerable keys on `Object.prototype`. Server render support walks a
component's prop metadata with a loop that also visits inherited keys,
so such a key is read as a declared prop:

- With `Object.prototype.x = null`, building the host tag throws
  "Cannot read properties of null (reading 'kind')". Nothing renders,
  on the server or in the browser.
- With any other value, the key is written on the host tag as an
  attribute: `Object.prototype.x = 1` gives `<my-host x="1">`. This
  happens in the `render` static, in render parts, and on every host
  that `mount` creates. Declared prop names skip the attribute name
  check, so even `~standard="1"` is written.

**No stated boundary.** A few inherited keys break microtags in ways
it cannot reasonably prevent (below), and nothing says so. A consumer
that tests against hostile pages, as `md-input` does, cannot tell a bug
from a limit.

## Solution

A `name` or `id` chosen by a page author cannot change how a component
renders. An inherited key is never a declared prop: it does not throw
and it is not written on a host tag. Both hold on the server and in the
browser, for core's host fill and for the browser templater.

Nothing changes for a component author: no new API, no new option, and
the same output on a page without these things.

The README says which pages are not supported, and a new ADR records
why, so later reports of this kind can be judged against a written
rule.

## User Stories

1. As a page author, I want a `name` or `id` on an element of my page
   to have no effect on a component, so that page content cannot
   disable a script.
2. As a page author, I want a component to render the same nodes on a
   page with a named element as on a page without it, so that I never
   have to learn which names a library reads.
3. As a page author whose page carries a script that left a key on
   `Object.prototype`, I want components to render anyway, so that one
   old library does not blank every host.
4. As a page author, I want no attribute on a host that I did not
   write and the component did not declare, so that an inherited key
   never shows up in my markup or in a CSS selector.
5. As a server author, I want the `render` static and render parts to
   return the same output whatever is on `Object.prototype` in my
   process, so that a polluted dependency does not change my HTML.
6. As a component author, I want to know which hostile pages microtags
   does and does not run on, so that I can write my own tests against
   the right expectation.
7. As a maintainer, I want the page environment suite to prove that a
   hostile condition was really in force on a page, so that a page
   cannot pass without testing anything.

## Implementation Decisions

**Named elements**

- The HTML parse module and the browser templater stop reading members
  of `document` by name. A method is taken from `Document.prototype`
  and called on the page's document, which a named element cannot
  shadow. This is the fix the named-element report proposes, applied to
  all seven members.
- `implementation` is an accessor, so the parse module reaches it
  through a document that holds no elements and therefore nothing that
  could shadow it. From the probe:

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
  ADR-018's consequences stay as written.
- The identifier `document` itself and the globals `customElements`
  and `globalThis` need no change: `window.document` cannot be
  shadowed, and a named element never shadows an existing global.
- The implementer is free to share one reference to `Document.prototype`
  or to keep the calls inline, whichever measures smaller.

**Inherited keys**

- Render support walks own keys only when it serializes declared
  props. From the probe:

  ```ts
  for (const k of Object.keys(rec.m)) {
  ```

  The change is in the render support module, not in core, so it costs
  core nothing. The render record's shape does not change (it is a
  contract between package copies).
- Core's two loops over inherited keys stay as they are. One copies
  prop values for the host fill, where an extra key is ignored once
  render support walks own keys, and the server passes the caller's
  own object to the render function anyway. The other removes Host API
  members at teardown, where an inherited key could only delete a
  same-named property that the page itself set on the host. Neither
  has a reported effect, and core is near its size limit (ADR-004).
- The Preact adapter's loops stay as they are. Preact walks vnode
  props with the same kind of loop, so an inherited key is in every
  vnode on such a page whatever the adapter does.

**The boundary (the decision the inherited-key report asks for)**

- Not supported: a page whose `Object.prototype` has an enumerable
  `value`, `writable`, `get` or `set`. Every property descriptor
  written as an object literal inherits them. The probe shows that
  microtags' own descriptors throw there (statics, prop accessors,
  signal brands), on the minified bundle that carries no helper from
  esbuild. The unminified build also carries esbuild's `__name` helper,
  and `@preact/signals-core` fails the same way. Guarding every
  descriptor would cost client bytes on every page to serve a page
  that most other libraries cannot run on either.
- Not supported: an inherited key whose name microtags reads from a
  plain object. Seen in the probe: `key` (every element of a region
  reads it, so `mount` throws "duplicate key"), `reflect` and `inner`
  (the `withProps` options), and `preact` and `ops` (the signal engine
  record, which throws "two signal engines"). The README names the
  public ones (`key`, `reflect`, `inner`) and says that the rule covers
  any option name; the ADR lists all of them.
- Supported, and tested: any other inherited enumerable key, with any
  value, `null` included.
- The README gets a short section beside "Content Security Policy" and
  "XHTML Pages" that states: named elements have no effect; inherited
  keys are never props; the two unsupported cases above. It also says
  that a namespace import passed to `signals()`, which the README's own
  examples use, makes esbuild emit a helper that walks the namespace
  with the same kind of loop, so an app bundled that way fails on a
  polluted page before microtags runs, and that named imports avoid
  it. Regenerate the table of contents afterwards.
- A new ADR, with the next free number and a row in the index, records
  the rule: what a page may hold, what it may not, and the reasons
  above. It relates to ADR-004 (size) and ADR-018 (the parse module).
  It is not a change to either.

**Size**

- Measured with all three source changes, each side built by the
  repo's own build scripts in the same install:

  | Entry | Base | With fixes | Limit |
  |-------|------|------------|-------|
  | `microtags` | 4978 B | 4961 B | 5 kB |
  | `microtags/generic` | 3516 B | 3521 B | 3.55 kB |
  | `microtags/htm` | 2051 B | 2057 B | 5 kB |
  | `microtags/htm (browser)` | 5524 B | 5546 B | 5.55 kB |
  | `microtags/bundle` | 9395 B | 9430 B | 9.4 kB |
  | `microtags/bundle/preact` | 9451 B | 9425 B | 9.45 kB |

- `microtags/bundle` goes over its limit with the inline form. Try the
  equivalent forms first (a shared prototype reference, statement
  order), since brotli sizes of the bundles swing by tens of bytes.
  If none fits, raise that one limit by one step of 0.05 kB and record
  the measured numbers in the limit's comment and in the ADR, as
  ADR-018 did. No other limit should need to move.

## Testing Decisions

A good test here loads a page that holds the hostile thing from before
the first script, and asserts what a page author would see: the same
nodes as the plain page, and no error. It does not assert which method
was called or how a loop is written.

**Seam 1: the page environment suite (`npm run test:env`).** This is
the existing seam for "the same render on another kind of page", and
its baseline comparison is the acceptance criterion of both reports
word for word. Two new entries, both on the default body and checks, so
their nodes are compared with the plain page's:

- A page with a named element for each of the seven members, before
  the hosts.
- A page with two inherited keys set before any script: one `null`,
  one with another value. The existing cases already cover it: the
  empty host throws on the `null` key, and the mounted host's tag shows
  the other key in the node comparison.

Each new page must be seen to fail before its fix, for the stated
reason.

The runner needs three small additions:

- An entry can name markup to place at the start of the body. It sits
  outside every case's root, so it is in no snapshot. The shared body
  must stay well-formed XML, so the markup is written that way too
  (`<img name="importNode" />`).
- An entry can name a condition that must be true on the page once it
  has finished, such as "none of the seven members is a function" or
  "a new object has the key". The runner reports it as a line of its
  own, like the document type line, so a page whose hostile setup did
  not take effect fails.
- The runner's own fault suite (`npm run test:env-faults`) gets a
  fault page for that line: an entry whose condition is false must
  make the runner exit 1 for that reason.

One thing blocks the inherited-key page today and is part of this
work: the module the suites get their signals from uses a namespace
import, so esbuild adds a helper to the page's bundle that walks the
namespace with a loop over inherited keys. On a polluted page that
helper throws "Getter must be a function" before microtags runs, for
any key. Pass named imports there, as the no-build bundle entries
already do. The same module is swapped for another engine in the
Preact run of the browser suite, which the page environment suite does
not use.

**Seam 2: the server render suite (`npm run test:ssr`).** It is in the
gate, and the page environment suite is not, so this is what keeps the
render support fix from regressing unseen. A test sets an inherited key
inside its body, removes it in a `finally`, and compares the `render`
static's output and the render parts' attributes with those of the
same call made before the key was set. Cover a `null` value and
another value. Do not assert an exact HTML string.

Not used: the browser suite (`npm test`). Both conditions are page-wide
state, and a leak from one test would reach every later one.

Prior art: the Trusted Types and XHTML entries of the page environment
table; the document type check in its runner and the fault page that
proves it; the registry fixtures, which run page-wide state in a
process of their own.

After changing the parse module, run `npm run build` and then both
page environment commands by hand, as for any change there. A mutant
check is cheap and worth doing once: put one direct `document` read
back and see the named-element page fail.

## Out of Scope

- Supporting the four descriptor keys, or an inherited key that
  collides with a name microtags reads. Both are documented, not fixed.
- Form state after a Back navigation. The named-element report notes
  that `importNode` upgrades an editor before it is connected, and that
  neither Chromium nor WebKit restores form state to such an element.
  Fixing that means changing when a parsed host is upgraded, which
  ADR-014, ADR-018 and the browser templater all depend on. It needs
  its own ticket and probably its own ADR.
- Named controls inside a `<form>`, which shadow members of that form
  in the same way. A host is never a form, but a `mount` container or
  a form in a template can be. Not reported, not probed.
- A named element that becomes a global in a browser where that global
  does not exist, such as `trustedTypes` in a browser without Trusted
  Types. The suites run in chromium, where it exists.
- The Preact adapter.
- XHTML variants of the two new pages.
- Removing `--keep-names` from the build.
- Any change in `~/code/markdown-input`. Its two chaos properties
  (`wild-dom-named-element-clobbering` for the name `importNode`, and
  `wild-dom-polluted-prototype` for a `null` value) are the reports'
  last criteria, but they run against a published microtags, so the
  owner checks them after a release. They are not criteria for the
  agent.

## Further Notes

- On the base commit, in the install these numbers were measured in,
  `microtags/bundle/preact` is 9451 B against a limit of 9.45 kB, so
  `npm run size` fails before any change. There is no lockfile, and
  that entry moves with the installed signals version. Measure the
  base commit first, in the same install, and do not count that
  failure against this work. With the fixes the entry measured 9425 B.
- Which elements shadow: a `name` on `img`, `form`, `embed`, `object`
  or `iframe`. An `id` alone shadows only for `object`; in the probe
  `<img id="importNode">` and `<form id="importNode">` left the method
  in place. The new page should use `name` on `img`.
- The unminified `dist/` files that the page environment suite bundles
  carry esbuild's `__name` helper. It breaks only for the four
  unsupported keys, so it does not get in the way of the new page.
- Each report was narrower than this spec: one named two of the seven
  members, and the other listed core's two loops under `Touches`, which
  this spec leaves alone. Tickets 01 to 04 are written from this spec,
  not from the reports. Ticket 04 keeps where the reports came from.
