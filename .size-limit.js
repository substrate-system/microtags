// .size-limit.js
export default [
    {
        name: 'microtags',
        path: 'dist/index.js',
        // measured 3.96 kB with server render support moved out of
        // core (ADR-009) and the typed bind helper; 3.99 kB with the
        // renderParts static; 4.06 kB with an empty host rendered
        // through a kept render link (ADR-011); 4.03 kB with comments
        // counted as content; 4.04 kB skipping define for a tag that
        // is already registered; 4.04 kB after builder config object
        // refactor (positional args -> single config); 4.09 kB with
        // form-associated custom element support (ADR-012); 4.23 kB
        // with form lifecycle handlers (ctx.form); 4.38 kB with `.value`
        // signals beside the callable ones (ADR-013); 4.37 kB with
        // callable signals and the peek/untracked exports removed;
        // 4.37 kB recording the built-in engine; 4.39 kB refusing to
        // load beside Preact signals; 4.48 kB (same code) measured from
        // the split ESM build, which replaced the per-entry min file,
        // rounded up to the next 0.05 kB; 4.62 kB with host content
        // rendered around caller content (ADR-014); 4.76 kB with
        // reflected and inner props (ADR-015); 4.79 kB merged with the
        // Host API (ADR-016); 4.81 kB attaching host content with the
        // caller's nodes in place (ADR-014); 4.87 kB parsing through
        // a Trusted Types policy (ADR-018); 4.92 kB parsing in an
        // inert HTML document (ADR-018); 4.92 kB naming the directive
        // when the page refuses that policy; 4.98 kB finding
        // mixed-case props on an XHTML page (ADR-018), rounded up to
        // the next 0.05 kB; 5.02 kB with declared events (ADR-020);
        // 5.02 kB with emitted events cancelable by default (ADR-020);
        // 5.04 kB with host `on` and `off` (ADR-020); 5.04 kB with the
        // wildcard hook (ADR-020), about 95 B paid for by shorter
        // equivalent forms elsewhere in core; 5.03 kB following a
        // mixed-case attribute after the first read (ADR-018), paid
        // for by dropping a second list of prop names
        limit: '5.05 kB',
    },
    {
        name: 'microtags/generic',
        path: 'dist/generic/index.js',
        // core with no signals library (ADR-013); measured 2.91 kB
        // from a min file, 3.04 kB from the split ESM build, rounded
        // up to the next 0.05 kB; 3.17 kB with host content
        // (ADR-014); 3.30 kB with reflected and inner props (ADR-015);
        // 3.34 kB merged with the Host API (ADR-016); 3.38 kB
        // attaching host content with the caller's nodes in place
        // (ADR-014); 3.44 kB parsing through a Trusted Types policy
        // (ADR-018); 3.47 kB parsing in an inert HTML document
        // (ADR-018); 3.48 kB naming the directive when the page
        // refuses that policy; 3.52 kB finding mixed-case props on an
        // XHTML page (ADR-018), rounded up to the next 0.05 kB;
        // 3.58 kB with declared events (ADR-020); 3.58 kB with emitted
        // events cancelable by default (ADR-020); 3.6 kB with host
        // `on` and `off` (ADR-020); 3.59 kB with the wildcard hook and
        // the shorter forms that pay for it (ADR-020); 3.59 kB
        // following a mixed-case attribute after the first read
        // (ADR-018); 3.6 kB writing a prop before it is unbound
        // (ADR-007)
        limit: '3.6 kB',
    },
    {
        name: 'microtags/htm',
        path: 'dist/htm.js',
        limit: '5 kB',
    },
    {
        name: 'microtags/htm (browser)',
        path: 'dist/htm.browser.js',
        // measured 4.77 kB after the guarded moveBefore, the duplicate
        // key check, raw() span adoption, the Markup brand symbol and
        // the void-element children check; 4.82 kB after the
        // attribute name guard; 4.94 kB with form controls bound as
        // DOM properties; 4.99 kB with the adoption mismatch
        // lookahead; 5.25 kB carrying the server render support
        // module (ADR-009); 5.29 kB with adopted controls compared
        // against the server value; 5.31 kB with the lookahead held
        // inside its range; 5.39 kB with render support building the
        // host tag from render parts; 5.48 kB reading `.value` signals
        // in holes (ADR-013); 5.49 kB recording the built-in engine;
        // 5.53 kB binding a thunk in a component prop hole; 5.54 kB
        // refusing to load beside Preact signals; 5.46 kB measured
        // from the split ESM build; 5.51 kB naming the directive when
        // the page refuses the Trusted Types policy (ADR-018); 5.53 kB
        // merged with the inert HTML document parse (ADR-018), rounded
        // up to the next 0.05 kB; 5.55 kB with own keys only
        // read as declared props; 5.57 kB with `on<key>` on a host
        // listening for a declared event (ADR-020); 5.57 kB with no
        // attribute written under an `on` name (ADR-021); 5.55 kB with
        // an object read as an element only when `h` made it (ADR-021);
        // 5.52 kB with a created host's children bound (ADR-007);
        // 5.58 kB with bound props released on dispose (ADR-007);
        // 5.6 kB with each release run even if one throws (ADR-007);
        // 5.62 kB with regions marked in a created host's children
        // (ADR-007), rounded up to the next 0.05 kB
        limit: '5.65 kB',
    },
    {
        name: 'microtags/wildcard',
        path: 'dist/wildcard.js',
        // `mitt` and its registration (ADR-020); measured 243 B,
        // rounded up to the next 0.05 kB
        limit: '250 B',
    },
    {
        name: 'microtags/preact (browser)',
        path: 'dist/preact.browser.js',
        // measures the adapter alone (preact is a peer); measured
        // 585 B; 759 B taking signals as declared props (ADR-013);
        // 923 B with text children (ADR-017), rounded up to the next
        // 0.05 kB
        ignore: ['preact'],
        limit: '950 B',
    },
    {
        name: 'microtags/bundle',
        path: 'dist/bundle/index.min.js',
        // the whole no-build file: alien-signals, core, context,
        // render helpers, browser templater and signal API; measured
        // 8.91 kB, rounded up to the next 0.05 kB; 9.08 kB with host
        // content (ADR-014); 9.2 kB with reflected and inner props
        // (ADR-015); 9.28 kB merged with the Host API (ADR-016); 9.36 kB
        // naming the directive when the page refuses the Trusted Types
        // policy (ADR-018); 9.39 kB with own keys only read as
        // declared props; 9.44 kB with declared events (ADR-020);
        // 9.48 kB with `on<key>` on a host listening for one;
        // 9.45 kB with emitted events cancelable by default (ADR-020);
        // 9.46 kB merged with host `on` and `off` (ADR-020); 9.53 kB
        // merged with `on<key>` on a host, rounded up to the next
        // 0.05 kB; 9.54 kB with the wildcard hook (ADR-020); 9.64 kB
        // with wildcard support built in and `mitt` inlined (ADR-020);
        // 9.64 kB following a mixed-case attribute after the first
        // read (ADR-018); 9.63 kB with no attribute written under an
        // `on` name (ADR-021); 9.64 kB with an object read as an
        // element only when `h` made it (ADR-021); 9.63 kB
        // with a new element updated for an `undefined` item; 9.61 kB
        // with a null JSON prop rendered as `null`; 9.6 kB with a
        // created host's children bound (ADR-007); 9.65 kB with bound
        // props released on dispose (ADR-007); 9.68 kB with a prop
        // written before it is unbound, each release run even if one
        // throws, and regions marked in a created host's children
        // (ADR-007), rounded up to the next 0.05 kB
        limit: '9.7 kB',
    },
    {
        name: 'microtags/bundle/preact',
        path: 'dist/bundle/preact.min.js',
        // the same file on Preact signals; measured 9.00 kB, rounded
        // up to the next 0.05 kB; 9.10 kB with host content (ADR-014); 9.25 kB with reflected and inner props
        // (ADR-015); 9.30 kB merged with the Host API (ADR-016);
        // 9.39 kB parsing in an inert HTML document and naming the
        // directive when the page refuses the Trusted Types policy
        // (ADR-018); 9.41 kB matching mixed-case names on an XHTML
        // page (ADR-018); 9.47 kB with declared events (ADR-020);
        // 9.52 kB with `on<key>` on a host listening for one;
        // 9.48 kB with emitted events cancelable by default (ADR-020);
        // 9.53 kB merged with host `on` and `off` (ADR-020); 9.56 kB
        // merged with `on<key>` on a host, rounded up to the next
        // 0.05 kB; 9.57 kB with the wildcard hook (ADR-020); 9.67 kB
        // with wildcard support built in and `mitt` inlined (ADR-020);
        // 9.67 kB following a mixed-case attribute after the first
        // read (ADR-018); 9.68 kB with no attribute written under an
        // `on` name (ADR-021); 9.64 kB with an object read as an
        // element only when `h` made it (ADR-021); 9.64 kB
        // with a new element updated for an `undefined` item; 9.64 kB
        // with a null JSON prop rendered as `null`; 9.61 kB with a
        // created host's children bound (ADR-007); 9.68 kB with bound
        // props released on dispose (ADR-007); 9.7 kB with a prop
        // written before it is unbound, each release run even if one
        // throws, and regions marked in a created host's children
        // (ADR-007)
        limit: '9.7 kB',
    },
    {
        name: 'microtags/min/alien',
        path: 'dist/min/alien.min.js',
        // `signals()` alone; the page passes alien-signals in;
        // measured 426 B, rounded up to the next 0.05 kB
        limit: '450 B',
    },
    {
        name: 'microtags/min/preact',
        path: 'dist/min/preact.min.js',
        // `signals()` alone, with the effect ownership layer;
        // measured 483 B, rounded up to the next 0.05 kB
        limit: '500 B',
    },
]
