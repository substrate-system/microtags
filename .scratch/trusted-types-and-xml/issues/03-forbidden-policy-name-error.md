# 03: Clear error when the page forbids the policy name

**What to build:** a page author whose policy lists allowed names but
leaves out `microtags` gets an error that says what to change. When a
client render is needed on such a page, the error that reaches the
console names the `microtags` policy and the `trusted-types` directive.

Chromium's own error for a refused `createPolicy` names the policy but
not the directive (`Policy "microtags" disallowed.`), so the module
from ticket 02 has to add the directive's name.

**Blocked by:** 02

**Touches:** `src/parse.ts`, `.size-limit.js`, `test/env/` (two
pages, and the expected-error support from ticket 01),
`docs/adr/ADR-018-*.md`, `README.md`

**Status:** done

## Decisions already made

- The error is thrown, not logged and swallowed. From a host fill it
  is uncaught and reaches the page as an error event. From `mount` it
  reaches the caller.
- Nothing is rendered when the policy is refused. There is no
  fallback to a plain string, which the page would block anyway.
- Use the shortest code that puts both names in the message. Measure
  the cost, and raise a limit only if it is exceeded, with the number
  in its comment.
- The page fixture forbids the name with a `trusted-types` directive
  that lists some other name, beside
  `require-trusted-types-for 'script'`. Declare the resulting error
  and the `trusted-types` violation as expected in that page's entry.
- Run this ticket before ticket 04. They do not depend on each other,
  but both edit `src/parse.ts` and the same size comments.

## Acceptance criteria

- [x] On a page that forbids the name, connecting an empty host with a
  kept render link gives an uncaught error whose message includes
  `microtags` and `trusted-types`.
- [x] On that page, `mount` of a template that holds a component
  throws to its caller an error whose message includes `microtags`
  and `trusted-types`.
- [x] On that page, a host with caller content still holds the
  caller's original nodes after the failed render.
- [x] A second page forbids the name and holds only hosts that need no
  client render (their content is in place and their refs resolve).
  Its hosts set up with no error and no violation, which shows the
  policy is created on first use.
- [x] The pages from tickets 01 and 02 still pass.
- [x] `npm run gate` and `npm run size` pass.
- [x] The README's "Content Security Policy" section says what the
  error means and which directive to change. ADR-018 records that the
  refusal is rethrown with the directive's name, and what it costs.
