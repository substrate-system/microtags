<!-- redeye:review from=a51f7386d94fc173c34c6d9d7954f21ef2cb631c to=9908a45242bbf737d32a6f7c29f18a2a9f61609d status=fixed -->
## 2026-12-24 00:16 -- review a51f738..9908a45 -- 2 of 2 fixed
- [x] Hydrating a template that contains `raw()` parses HTML, so it throws on a page that refuses the `microtags` policy, though README and ADR-018 say a hydrate-only page never needs the policy
    src/htm.browser.ts:284 (`_items` calls `parse` for `raw` values, and `_adopt` goes through `_items`) -- confirmed in chromium: with CSP `require-trusted-types-for 'script'; trusted-types other` and server markup `<div id="h"><p><b>x</b></p></div>`, `mount(h, html`<p>${raw('<b>x</b>')}</p>`)` throws `trusted-types microtags: ... Policy "microtags" disallowed`, so the rest of the page is left without bindings. Contradicts README.md "a page that only hydrates server markup does not need it" and ADR-018 "Hydration writes no HTML" / "Created on first use". `test/env/hydrated.ts` only covers core hosts, never `mount` over server markup, so the suite does not catch it. Either adopt `raw()` without the policy or correct both docs, and add a `mount` + `raw()` case to the forbidden-policy pages.
- [x] Mixed-case declared props and template attributes silently stop working on XHTML pages, although the spec and README promise the same render as on an HTML page
    src/factory.ts:170 and src/htm.browser.ts:260 -- `parse` uses the HTML parser, which lower-cases attribute names, but `getAttribute`/`setAttribute` keep case in an XML document. Confirmed in chromium: a host whose render returns `<p-inner maxLen="7"></p-inner>`, where `p-inner` declares `maxLen: p.number()`, gets 7 on `text/html` and NaN on `application/xhtml+xml`; `mount(box, html`<input readOnly=${true} tabIndex="3" />`)` gives `readOnly === true, tabIndex === 3` on HTML and `false, 0` on XHTML. No error or warning. README "XHTML Pages" says there is "nothing to set up" and restricts only tag names to lower case; `test/env/checks.ts` has no mixed-case attribute case. Handle the names or document the restriction for attributes and props too, and cover it in `test:env`.

### Fix
- attempts: 1 of 4
- effort: medium
- agent exit code: 0
- result: merged

# Notes

## Finding 1: raw() hydration needs the policy (done, docs route)
- Reproduced first as a failing case on /trusted-types-hydrated that
  asserted the README's claim. The claim was wrong, so README, ADR-018,
  and the comment in src/parse.ts were corrected (the finding allows it).
- Not adopted without the policy: the parsed node count is needed, every
  browser HTML parser is a Trusted Types sink, and an own tokenizer costs
  client bytes (ADR-004).
- Tests: forbidden.ts (`mount` + `raw()` throws, server nodes kept),
  hydrated.ts (`mount` without raw binds with no policy).

## Finding 2: mixed-case names on XHTML (done, handled in code)
- src/factory.ts `attrName`: declared name if the host has it, else lower
  case; used for the connect read and for reflect.
- src/htm.browser.ts `_setAttr`: lower-cases names on HTML elements only.
  SVG guard checked against a mutant that always lower-cases (fails).
- Tests: four cases in test/env/checks.ts, run on every env page.
- README and ADR-018 document the remaining limit: built-in attributes in
  the page's own XML markup must be lower case.
- Limits raised one step: microtags 5 kB, generic 3.55 kB, bundle/preact
  9.45 kB. microtags/bundle is at 9395 B of 9.4 kB, so it is nearly full.
- Unchanged, not in the findings: a mixed-case prop's later attribute
  changes do not reach attributeChangedCallback on an HTML page, since
  observedAttributes holds the declared case.

## Verification
`npm run gate` (includes `npm test` and lint), test:env, test:env-faults
and test:importmap all pass.
---
