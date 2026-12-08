/**
 * Build the generic entries, or bundle the browser suite against them.
 *
 * The generic entries share source with the default ones, and so does
 * `microtags/bundle/preact`. A resolver
 * swaps `reactivity.js` for the variant that reads the registered signal
 * engine. esbuild's `--alias` cannot redirect a relative import, hence
 * the plugin.
 *
 * Usage: `generic.ts cjs|esm|bundle|test|preact`. `test` and `preact`
 * write the bundle to stdout.
 */
import { build, type BuildOptions, type Plugin } from 'esbuild'
import { relative, resolve } from 'node:path'

const swap:Plugin = {
    name: 'generic-reactivity',
    setup (b) {
        b.onResolve({ filter: /\/reactivity\.js$/ }, () => {
            return { path: resolve('src/reactivity.generic.ts') }
        })
    },
}

// The suite's package imports go to source too, so that the bundle holds
// one copy of microtags, and that copy is the generic one.
const PACKAGE:Record<string, string> = {
    microtags: 'src/index.ts',
    'microtags/context': 'src/context.ts',
    'microtags/htm': 'src/htm.browser.ts',
    'microtags/signals/alien': 'src/signals/alien.ts',
    'microtags/signals/preact': 'src/signals/preact.ts',
}

const fromSource:Plugin = {
    name: 'package-from-source',
    setup (b) {
        b.onResolve({ filter: /^microtags(\/|$)/ }, args => {
            const file = PACKAGE[args.path]
            return file ?
                { path: resolve(file) } :
                { errors: [{ text: `no source for ${args.path}` }] }
        })
    },
}

// The suite and the example take their signals from one of these two
// modules; on the Preact engine both become the Preact bootstrap.
const preactBootstrap:Plugin = {
    name: 'preact-bootstrap',
    setup (b) {
        b.onResolve({ filter: /^\.\.?\/(engine|signals)\.js$/ }, args => {
            const from = relative('.', args.importer)
            const swapped =
                (args.path === './engine.js' && /^test\//.test(from)) ||
                (args.path.endsWith('signals.js') &&
                    from.startsWith('example-hydration/'))
            return swapped ?
                { path: resolve('test/engine.preact.ts') } :
                undefined
        })
    },
}

const shared:BuildOptions = {
    bundle: true,
    keepNames: true,
    tsconfig: 'tsconfig.build.json',
    sourcemap: true,
    plugins: [swap],
}

const entries:BuildOptions = {
    ...shared,
    entryPoints: ['src/index.ts', 'src/context.ts', 'src/htm.browser.ts'],
    outdir: 'dist/generic',
}

// `stray` matches inputs that would let the suite pass without testing
// the intended path.
async function testBundle (extra:Plugin[], stray:RegExp) {
    const result = await build({
        bundle: true,
        entryPoints: ['test/index.ts'],
        loader: { '.css': 'empty' },
        plugins: [...extra, swap, fromSource],
        metafile: true,
        write: false,
    })
    const found = Object.keys(result.metafile!.inputs).filter(file => {
        return stray.test(file)
    })
    if (found.length) {
        throw new Error('not the intended bundle: ' + found.join(', '))
    }
    process.stdout.write(result.outputFiles![0].text)
}

const MODES:Record<string, () => Promise<unknown>> = {
    cjs: () => build({
        ...entries,
        packages: 'external',
        format: 'cjs',
        outExtension: { '.js': '.cjs' },
    }),
    // Splitting keeps core and context on one provider registry.
    esm: () => build({
        ...entries,
        packages: 'external',
        format: 'esm',
        splitting: true,
    }),
    // the no-build file for the Preact engine, on the same swap
    bundle: () => build({
        ...shared,
        entryPoints: ['src/bundle/preact.ts'],
        outfile: 'dist/bundle/preact.min.js',
        format: 'esm',
        minify: true,
    }),
    // no default copy of microtags
    test: () => testBundle([], /^src\/reactivity\.ts$|^dist\//),
    // and no alien-signals at all
    preact: () => testBundle(
        [preactBootstrap],
        /^src\/reactivity\.ts$|^dist\/|alien/
    ),
}

MODES[process.argv[2]]().catch(err => {
    console.error(err.message)
    process.exit(1)
})
