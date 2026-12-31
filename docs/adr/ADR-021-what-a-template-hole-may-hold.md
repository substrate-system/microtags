# ADR-021: What a template hole may hold

Status: accepted

## Context

A page author passes data into a template and relies on the README:
"Every interpolated string is escaped". A review on 2026-12-29 found six
cases that broke that promise, each with no error or warning:

1. On the server, a string inside an array was written as markup. The
   browser templater made a text node from it.
2. The server `h` wrote a string child as markup. The browser `h` made a
   text node from it.
3. In the browser, a plain object with a `t` key in child position
   became an element. The server wrote it as text. Data from JSON can
   have that shape.
4. An attribute named `onerror` with a string value was written as an
   inline event handler, and a spread of user data can hold one.
5. `toAttributes` wrote values without escaping them, and names as
   given.
6. The server `h` wrote a tag name as given, so a name with a space could
   add an attribute.

This record holds the rules that close them.

## Decision

One set of rules holds for every place microtags writes a value that may
come from data, the same on the server and in the browser.

### Children

- In child position, a value is text unless it is markup. A string is
  escaped at any depth of array nesting: in a plain hole, in the result
  of a signal or function, and in a direct call to `h`.
- Any other value that is not markup, such as a number or an object, is
  turned into a string and escaped the same way.
- `null`, `undefined` and `false` write nothing. A signal or function is
  a reactive region, and the rule applies to what it returns.

### Objects

- In the browser, an object in child position is an element only when `h`
  made it, directly or through `html`. Any other object is text,
  `String(value)`, whatever keys it has. The server has always done this.
- `h` marks each node description it creates. Each place that recognises
  one requires the mark: serializing, flattening items, creating,
  patching, adopting, and reading a `key`.
- The mark is a property under `Symbol.for('microtags.markup')`, the key
  that also brands markup. It holds `1` on a node description and `true`
  on markup. Data from JSON or from a structured clone has no symbol
  keys, so it cannot carry the mark. A registry symbol is the same in
  every copy of the package, so one copy mounts what another made.
- One key for both measured smallest over the three browser entries. A
  symbol of its own cost up to 40 B more in a no-build bundle.
- A DOM `Node` in a hole is not covered. It is inserted, as before.

### Attributes that start with `on`

- An attribute whose name starts with `on`, in any letter case, is never
  written. It only ever binds a listener, and only when its value is a
  function: the browser adds the listener, and the server writes nothing.
- Any other value under such a name is skipped without an error, as an
  invalid name is. A signal is not a function, so it is skipped too,
  whatever it holds.
- The rule holds wherever an attribute is written: on a plain element in
  both templaters, in the browser's `String(markup)`, among the non-prop
  attributes of a host, and among the extra `attrs` of a component's
  `render` and `renderParts`. It is part of the attribute name rule below.
- A declared prop is not affected. Its name is the component author's, not
  data, and it goes through its accessor and its serializer. A function
  under a declared name in lower-case `on` is still a listener, as before.
- The rule is all or nothing. `htm` merges a spread into the same props
  object that holds the attributes typed in the template, so by the time
  `h` runs, a typed `onclick="go()"` cannot be told from a key of the data.

### Tag names

- The server `h` throws for a string tag name that does not start with an
  ASCII letter, or that holds whitespace, `/` or `>`. The error names the
  tag.
- In the browser, `createElement` throws for a name that would reshape
  the tag, with its own message. Its rule is slightly looser: it also
  accepts a name that starts with `_`, `:` or a non-ASCII character, and
  one that holds a space HTML does not count as whitespace, such as a
  no-break space. The HTML parser starts a tag only at an ASCII letter,
  so the server does not copy those exceptions.
- Only a string is checked. A component class or a function in tag
  position is not, and neither is a string hole in tag position inside
  `html`, which does not reach `h` as a plain string.

### `toAttributes`

- `toAttributes` from `microtags/util` escapes every value it writes, a
  joined array included, with the same five characters as the templaters
  (`&`, `"`, `'`, `<`, `>`).
- It skips a name that fails the attribute name rule: a letter, `_` or
  `:`, then letters, digits, `-`, `_`, `:` or `.`, and not `on` at the
  start, in any letter case. It skips an `on` name whatever its value,
  since it writes strings only and can never bind a listener. The skip is
  silent.
- The util entry imports nothing, so it has its own copy of the escape
  and of the name rule. The name rule has four copies: `src/htm.ts`,
  `src/htm.browser.ts`, `src/render-support.ts` and `src/util.ts`. They
  must stay identical.

### What stays trusted

- Markup: the output of `html`, `h` and `raw`. Nesting it never escapes
  it again.
- The output of a render function.
- The static text of a template. `htm` hands it to `h` as plain strings,
  so on the server `html` uses an internal function that trusts a
  top-level string. That function is not exported.

## Trade-offs

- A caller of the server `h` who passed a string of HTML must now wrap it
  in `raw()`. In return, both builds give the same result for the same
  call, and trust is always written out.
- `raw()` is trusted by construction, so data passed to it is not made
  safe.
- The mark works across copies from this change on. A node description
  from an older copy of microtags has none, so a newer `mount` shows it
  as text. To accept it would be to trust the shape of the object, which
  is the defect. Load one version of the package on a page. An older
  `mount` still reads newer markup, since the
  node description keeps its other keys.
- A bad tag name throws, while a bad attribute name is skipped. An
  attribute name often comes from a spread of data and can be left out.
  An element with no usable name has no output that would be right.
- Escaping does not make a value safe in every place, such as a
  `javascript:` URL. The README lists what it does not cover.

## Consequences

- The server `h` escapes string children, which is a breaking change.
- Strings in arrays are escaped on the server. A page that relied on an
  array of HTML strings must wrap each in `raw()`.
- A page whose holes held only markup and plain strings gets the same
  bytes as before.
- The server `h` throws for an invalid tag name, which is a breaking
  change. The static tags of a template go through the same check, so
  `<!doctype html>` and the empty tag `<>` in `html` throw too. Neither
  gave valid HTML before.
- `toAttributes` escapes values, which is a breaking change. A caller
  that escaped them first must stop, or they are escaped twice. Names it
  used to write as given, such as `onclick` or `only`, are left out.
- A string under an `on` name is no longer written, which is a breaking
  change. Two effects of it are accepted:
    - An inline handler typed in a template, such as `onclick="go()"`, is
      skipped too. Pass a function, or write the element with `raw()`.
    - A non-prop attribute that merely starts with `on`, such as `only`,
      is skipped.
- In the browser, an object in child position is text unless `h` made it,
  which is a breaking change. A page that wrote node descriptions by hand
  must call `h`, and markup from an older copy of microtags mounts as
  text.
- `test/parity.ts` holds the child, object and `on` cases and runs them against
  both templaters.
