# Architecture Decision Records

Decisions that are hard to reverse, surprising without context, and the
result of a real trade-off. See `docs/agents/domain.md` for how agents
consume these and `CONTEXT.md` for the project glossary.

| # | Decision | Date |
|---|----------|------|
| [ADR-001](ADR-001-alien-signals-for-reactivity.md) | alien-signals as the reactivity primitive (superseded by ADR-013) | 2026-06-28 |
| [ADR-002](ADR-002-no-shadow-dom.md) | No Shadow DOM | 2026-06-28 |
| [ADR-003](ADR-003-standard-schema-for-prop-validation.md) | Standard Schema for prop validation | 2026-06-28 |
| [ADR-004](ADR-004-client-bundle-size-outranks-ergonomics.md) | Client bundle size outranks API ergonomics | 2026-07-25 |
| [ADR-005](ADR-005-single-file-components-with-build-time-render-stripping.md) | Single-file components with build-time stripping of render code | 2026-09-23 |
| [ADR-006][adr-006] | Authored HTML scaffold served by Hono | 2026-09-25 |
| [ADR-007][adr-007] | Client templater: signal props, reactive regions, mount | 2026-10-04 |
| [ADR-008][adr-008] | Serialized server state and unidirectional hydration | 2026-10-04 |
| [ADR-009][adr-009] | Server render support loaded through the render link (amends ADR-005) | 2026-10-14 |
| [ADR-010][adr-010] | Preact owns the host, the element owns its children | 2026-11-08 |
| [ADR-011][adr-011] | Core renders an empty host with a kept render link (amends ADR-010) | 2026-11-10 |
| [ADR-012][adr-012] | Form-associated custom elements | 2026-11-24 |
| [ADR-013][adr-013] | Pluggable signal engine (supersedes ADR-001) | 2026-11-30 |
| [ADR-014][adr-014] | Host content: render around caller content (amends ADR-011) | 2026-12-08 |
| [ADR-015][adr-015] | Reflected and inner props | 2026-12-08 |
| [ADR-016][adr-016] | Host API from the setup return value | 2026-12-08 |
| [ADR-017][adr-017] | Text children in the Preact adapter (amends ADR-010) | 2026-12-08 |
| [ADR-018][adr-018] | One pass-through Trusted Types policy for parsed HTML | 2026-12-23 |
| [ADR-019][adr-019] | What a page may hold and still be supported | 2026-12-24 |
| [ADR-020][adr-020] | Declared events, host `on`/`off` and an opt-in wildcard | 2026-12-27 |
| [ADR-021][adr-021] | What a template hole may hold | 2026-12-30 |

[adr-006]: ADR-006-hono-html-scaffold.md
[adr-007]: ADR-007-client-templater.md
[adr-008]: ADR-008-serialized-server-state.md
[adr-009]: ADR-009-server-render-support-through-render-link.md
[adr-010]: ADR-010-preact-adapter-ownership-split.md
[adr-011]: ADR-011-core-renders-empty-host.md
[adr-012]: ADR-012-form-associated-components.md
[adr-013]: ADR-013-pluggable-signal-engine.md
[adr-014]: ADR-014-host-content.md
[adr-015]: ADR-015-reflected-and-inner-props.md
[adr-016]: ADR-016-host-api.md
[adr-017]: ADR-017-preact-text-children.md
[adr-018]: ADR-018-trusted-types-policy.md
[adr-019]: ADR-019-supported-page-boundary.md
[adr-020]: ADR-020-declared-events.md
[adr-021]: ADR-021-what-a-template-hole-may-hold.md
