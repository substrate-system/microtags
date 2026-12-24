<!-- redeye:entry ticket=host-content-order:1 attempt=1 outcome=done -->
## 2026-12-23 23:44 -- host-content-order/01 attempt 1 -- done

Effort: medium. Agent exit: 0. Subagents: 0. Cost: $1.20. Checked items: "A plain custom element (not a microtags component) in the render output wraps `children`. In its `connectedCallback` it records its child nodes and then replaces them. It recorded exactly the caller's nodes, in order.", "Host content holds a custom element that counts its `adoptedCallback` calls. After the render it sits where `children` was placed and the count is zero.", "When the render function throws, connecting the host throws that error and the host still holds its original node.", "An empty host holding only whitespace, whose render output holds a custom element: that element connects once, under the host, and the host's whitespace text node is gone.", "The existing `host content:` and `empty host:` cases pass unchanged. They cover identity for plain nodes, the ignored `children` drop, server markup left alone, no render after a reconnect and the region-marker hosts.", "`npm run gate` passes. In `.size-limit.js` the `microtags` limit is 4.85 kB and the `microtags/generic` limit is 3.4 kB, each with its measured number appended to its comment. No other limit changed.", "ADR-014's "Identity" bullet describes the new mechanism, with a note dated 2026-12-23 that it was amended, the two behaviour changes above and the size cost. ADR-011's "Output" bullet has one sentence pointing at it.", "The README's "Host content" section, the "Host content" entry in `CONTEXT.md` and the "Host content" section of `AGENTS.md` say that the output is attached with the caller's nodes already in place. The `AGENTS.md` remark that core is within about 20 B of its limit is brought up to date. The README size table is not edited by hand. No em dashes and no arrow characters in any of them.".

### Agent notes
# Notes: host-content-order 01

All 8 acceptance criteria done.

- `src/factory.ts` `tryRunSetup`: output parsed in a detached template,
  moved into the page's document, placeholder replaced, attached last.
  Same as the prototype except that the template is created before the
  props loop, which only matters for brotli size.
- `test/index.ts`: 3 new `host content:` cases, 1 new `empty host:` case.
- `.size-limit.js`, ADR-014, ADR-011, README, CONTEXT.md, AGENTS.md.
  Config and docs, so no test-first.

Sizes: microtags 4811, generic 3377, bundle 9266, bundle/preact 9319.
The literal prototype order gave bundle/preact 9361 here, over its fixed
9350 limit (spec: 9290). The unchanged base is 9306 here against the
spec's 9298, probably newer signals packages (no lockfile); the rest is
brotli variation between equivalent statement orders.

Red: only the nested-element case failed on the old code. Mutants:
placeholder replaced in `t.content` fails the adoptedCallback case
(count 2); detaching nodes before render fails the throwing case;
`append` instead of `replaceChildren` fails the whitespace case.

Gate: each step of `npm run gate` was run and passed, but as separate
commands, partly in parallel, not as the single chained script.

`src/parse.ts` (Trusted Types work) did not exist at the start.

---
