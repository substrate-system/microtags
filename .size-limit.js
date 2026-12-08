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
        // rounded up to the next 0.05 kB
        limit: '4.5 kB',
    },
    {
        name: 'microtags/generic',
        path: 'dist/generic/index.js',
        // core with no signals library (ADR-013); measured 2.91 kB
        // from a min file, 3.04 kB from the split ESM build, rounded
        // up to the next 0.05 kB
        limit: '3.05 kB',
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
        // from the split ESM build, rounded up to the next 0.05 kB
        limit: '5.5 kB',
    },
    {
        name: 'microtags/preact (browser)',
        path: 'dist/preact.browser.js',
        // measures the adapter alone (preact is a peer); measured
        // 585 B; 759 B taking signals as declared props (ADR-013),
        // rounded up to the next 0.05 kB
        ignore: ['preact'],
        limit: '800 B',
    },
    {
        name: 'microtags/bundle',
        path: 'dist/bundle/index.min.js',
        // the whole no-build file: alien-signals, core, context,
        // render helpers, browser templater and signal API; measured
        // 8.91 kB, rounded up to the next 0.05 kB
        limit: '8.95 kB',
    },
    {
        name: 'microtags/bundle/preact',
        path: 'dist/bundle/preact.min.js',
        // the same file on Preact signals; measured 9.00 kB, rounded
        // up to the next 0.05 kB
        limit: '9 kB',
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
