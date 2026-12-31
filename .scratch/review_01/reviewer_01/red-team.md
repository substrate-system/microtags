---
persona: red-team
iteration: 1
budget: 5
re: null
scope: .
mode: full
verdict: conditional
findings:
  - id: RED-01
    severity: warning
    title: Server child arrays bypass HTML escaping
    file: src/htm.ts
    line: 120
  - id: RED-02
    severity: warning
    title: Browser child data can impersonate a virtual node
    file: src/htm.browser.ts
    line: 309
  - id: RED-03
    severity: warning
    title: Attribute spreads accept inline event handlers
    file: src/htm.ts
    line: 201
  - id: RED-04
    severity: warning
    title: toAttributes lets values break out of quotes
    file: src/util.ts
    line: 85
  - id: RED-05
    severity: warning
    title: Server hyperscript inserts tag names verbatim
    file: src/htm.ts
    line: 218
  - id: RED-06
    severity: warning
    title: CLI copies source symlink targets into build output
    file: src/cli.ts
    line: 140
  - id: RED-07
    severity: warning
    title: Pages deploys output built from unlocked npm dependencies
    file: .github/workflows/gh-pages.yml
    line: 34
defended: []
withdrawn: []
---

## RED-01: Server child arrays bypass HTML escaping

An attacker who controls a label in an array rendered by an SSR consumer can
inject HTML into another visitor’s page. `html` escapes top-level string
arguments, while `_flatten` descends into arrays and appends each leaf with
`String(c)`. A direct interpolation of `['<em>test</em>']` emitted an actual
`<em>` element in a read-only check. A thunk or signal returning a nested array
reaches the same sink because `_region` only escapes the first array level.
Active markup can execute in the site’s origin when the page’s CSP permits it.

Escape strings at every leaf in `_flatten` and preserve the explicit trust path
for branded `Markup`.

## RED-02: Browser child data can impersonate a virtual node

An attacker who controls a JSON value interpolated into a browser template can
turn that value into a DOM element. A plain object with a `t` field reaches
`_create`, which casts it to `VNode`, passes `t` to `createElement`, and mounts
its children. The serializer makes the same shape check in `_str`. A read-only
check confirmed that `{"t":"em","p":null,"c":["test"]}` serializes as an `<em>`
element. The same path can create an active element and insert it into the page
through `mount`.

Brand internal node descriptions when `h` creates them and require that brand
before serializing, creating, patching, or adopting a node.

## RED-03: Attribute spreads accept inline event handlers

A consumer following the documented pattern of spreading user-data attributes
into a fixed `<img>` lets an attacker supply an `onerror` string. `_isListener`
only recognizes functions and `_ATTR` accepts the handler name. SSR emits the
string as an inline handler. The browser path also accepts it and passes it to
`setAttribute` in `src/htm.browser.ts:269`. An image load failure can then run
attacker-controlled JavaScript in the page’s origin when CSP permits inline
handlers.

Reject case-insensitive `on*` attribute names in both templaters while
preserving function-valued listener bindings.

## RED-04: toAttributes lets values break out of quotes

An attacker who supplies the value of a fixed attribute such as `title` can
close its quotes and add an attribute when the consumer inserts `toAttributes`
output into an HTML tag. With the harmless input value `a" b="x`, the helper
emitted `title="a" b="x"`. Array members reach the same sink after `join`, and
keys are inserted verbatim. This can inject an inline handler even when the
application fixes the original attribute name.

Validate attribute names and HTML-escape each serialized value, including
joined arrays, before interpolating it into the output.

## RED-05: Server hyperscript inserts tag names verbatim

When a server consumer passes a data-driven element name to the public `h` API,
the attacker controls the opening tag syntax. The serializer appends `type`
directly after `<`. Supplying the harmless value `p data-added="yes"` produced
an opening `<p>` with that attribute. An attacker can use the same position to
add an event handler to the response.

Require a valid tag name before serialization. Document that applications
accepting element names from users should allowlist the elements they support.

## RED-06: CLI copies source symlink targets into build output

A contributor who can add files to a checkout processed with the documented
`src/**/*.ts` glob can add a matching symlink to a file readable by the build
worker. `globSync` matches file symlinks, `readFileSync` follows them, and
`writeFileSync` copies the transformed contents to the output path. A private
configuration file with no matching render call can pass through verbatim and
become readable to anyone with access to the resulting artifact.

Resolve and check input paths against the real source root before reading.
Reject symlinks that leave that root.

## RED-07: Pages deploys output built from unlocked npm dependencies

`.npmrc:1` disables the lockfile, and the Pages workflow runs `npm install`
against dependency ranges on each deploy. An attacker who gains publish access
to a dependency can release a version inside an accepted range. A later deploy
can run the altered build tool or bundle the altered runtime dependency, then
upload the resulting public site. This path does not require a dependency
lifecycle script.

Commit a lockfile and use `npm ci` for the deploy build. Scope `pages: write`
and `id-token: write` to the deployment job.
