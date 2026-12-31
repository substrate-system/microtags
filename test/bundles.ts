// Reads the built `dist/` (run `npm run build` first) and proves the
// adapter split holds: the browser adapter carries no render support
// and no `preact-render-to-string`, and no entry but the adapter
// imports `preact`. Markers are fixed strings, never regexes. Each one
// is first proven present in its control file, so a marker that
// bundling renamed or dropped fails as stale instead of passing.
import { test } from '@substrate-system/tapzero'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { execFile } from 'node:child_process'

const DIST = path.resolve('dist')

// `build-esm` uses `--splitting`, so an entry's code may live in shared
// chunks. Follow relative import specifiers transitively.
const REL_IMPORT = /(?:from|import)\s*["'](\.\.?\/[^"']+)["']/g

function withChunks (entry:string):string[] {
    const seen = new Set<string>()
    const queue = [path.join(DIST, entry)]
    while (queue.length) {
        const file = queue.pop()!
        if (seen.has(file)) continue
        seen.add(file)
        const text = fs.readFileSync(file, 'utf8')
        for (const m of text.matchAll(REL_IMPORT)) {
            queue.push(path.resolve(path.dirname(file), m[1]))
        }
    }
    return [...seen]
}

const rel = (f:string) => path.relative(process.cwd(), f)

interface Marker {
    name:string;
    marker:string;
    // files whose union must contain the marker
    control:string[];
    // files that must each lack it
    checked:string[];
}

const BROWSER_ADAPTER = withChunks('preact.browser.js')

// the only minified files: for no-build pages, one bundle per signal
// engine, and each `signals()` module on its own
const BUNDLE = ['bundle/index.min.js', 'bundle/preact.min.js']
const MIN = ['min/alien.min.js', 'min/preact.min.js']
const [BUNDLE_ALIEN, BUNDLE_PREACT] = BUNDLE.map(f => path.join(DIST, f))
const MIN_SIGNALS = MIN.map(f => path.join(DIST, f))

const NON_ADAPTER_ENTRIES = [
    'index.js',
    ...BUNDLE,
    ...MIN,
    'render.js',
    'context.js',
    'util.js',
    'htm.js',
    'htm.browser.js',
    'render-support.js',
    'wildcard.js',
    'signals/alien.js',
    'signals/preact.js',
    'generic/index.js',
    'generic/context.js',
    'generic/htm.browser.js',
    'build.js',
    'esbuild.js',
    'vite.js',
]

const GENERIC = ['index', 'context', 'htm.browser'].map(n => `generic/${n}`)

// core, and the entries with core's code swapped for the generic one
const NO_WILDCARD = ['index', ...GENERIC].flatMap(n => [
    ...withChunks(`${n}.js`),
    path.join(DIST, `${n}.cjs`),
])

const MARKERS:Marker[] = [
    {
        // an entry of the attribute escaper's table; core holds the
        // `microtags.render*` symbol keys too, so those are not markers
        name: 'render support escaper',
        marker: '&#39;',
        control: withChunks('render-support.js'),
        checked: BROWSER_ADAPTER,
    },
    {
        // the default adapter build does not import it (the caller
        // renders), so the package's own manifest is the control that
        // proves the specifier's spelling
        name: 'preact-render-to-string specifier',
        marker: '"preact-render-to-string"',
        control: [
            path.resolve('node_modules/preact-render-to-string/package.json')
        ],
        checked: BROWSER_ADAPTER,
    },
    {
        name: 'bare preact import',
        marker: '"preact"',
        control: withChunks('preact.js'),
        checked: [...new Set(NON_ADAPTER_ENTRIES.flatMap(withChunks))],
    },
    {
        // the unminified builds leave dependencies external
        name: 'alien-signals import',
        marker: '"alien-signals"',
        control: [...withChunks('index.js'), path.join(DIST, 'index.cjs')],
        checked: [...new Set(GENERIC.flatMap(n => [
            ...withChunks(`${n}.js`),
            path.join(DIST, `${n}.cjs`),
        ]))],
    },
    {
        name: 'mitt import',
        marker: '"mitt"',
        control: [
            ...withChunks('wildcard.js'),
            path.join(DIST, 'wildcard.cjs'),
        ],
        checked: [...new Set(NO_WILDCARD)],
    },
    {
        // `mitt` looks up its own wildcard handlers this way, minified
        // or not; only the no-build bundles inline it
        name: 'inlined mitt',
        marker: '.get("*")',
        control: BUNDLE.map(f => path.join(DIST, f)),
        checked: [...new Set([...NO_WILDCARD, ...MIN_SIGNALS])],
    },
    {
        // the bundles inline it; `--keep-names` keeps this name
        name: 'inlined alien-signals',
        marker: '"createReactiveSystem"',
        control: [BUNDLE_ALIEN],
        checked: [BUNDLE_PREACT, ...MIN_SIGNALS],
    },
    {
        // an error message of the signals library, kept by minifying
        name: 'inlined Preact signals',
        marker: 'Cycle detected',
        control: [BUNDLE_PREACT],
        checked: [BUNDLE_ALIEN, ...MIN_SIGNALS, ...new Set(GENERIC.flatMap(n => [
            ...withChunks(`${n}.js`),
            path.join(DIST, `${n}.cjs`),
        ]))],
    },
]

test('the only published min files are the engine bundles', t => {
    const found = (fs.readdirSync(DIST, { recursive: true }) as string[])
        .filter(f => f.endsWith('.min.js'))
        .sort()
    t.deepEqual(found, [...BUNDLE, ...MIN],
        'no per-entry min files in dist')

    const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'))
    const exported = Object.keys(pkg.exports).filter(k => {
        return /^\.\/(min|bundle)/.test(k)
    })
    t.deepEqual(exported.sort(), [
        './bundle',
        './bundle/preact',
        './min/alien',
        './min/preact',
    ], 'each is exported, and `./min` is not')
})

test('the bundle scan follows chunks', t => {
    const files = withChunks('preact.browser.js')
    t.ok(files.length > 1, 'the browser adapter imports at least one chunk')
})

for (const { name, marker, control, checked } of MARKERS) {
    test(`${name} stays out of the files that must lack it`, t => {
        const where = control.find(f => {
            return fs.readFileSync(f, 'utf8').includes(marker)
        })
        t.ok(where, where ?
            `${name} is in ${rel(where)}` :
            `${name} marker is stale: not found in ` +
                control.map(rel).join(', '))
        if (!where) return
        for (const file of checked) {
            const text = fs.readFileSync(file, 'utf8')
            t.ok(!text.includes(marker), `${rel(file)} lacks the ${name}`)
        }
    })
}

// These load `typescript`, whose own CommonJS file throws beside an
// inherited key. They run in a build tool, not on a page or a server.
const BUILD_TOOLS = ['./build', './esbuild', './vite']

// The key has to be there before the entry loads, and it is page-wide
// state, so each load gets a process of its own. Resolves to the names
// the entry exports, or to the error.
function loadCjs (file:string, setup:string):Promise<string> {
    const code = `${setup}
        const names = Object.keys(require(${JSON.stringify(file)}))
        process.stdout.write(JSON.stringify(names))`
    return runNode(['-e', code])
}

// Resolves to what the process prints, or to its error, which holds
// what it wrote to stderr.
function runNode (args:string[]):Promise<string> {
    return new Promise(resolve => {
        execFile('node', args, (err, stdout) => {
            resolve(err ? err.message : stdout)
        })
    })
}

test('CommonJS entries load beside an inherited key', async t => {
    const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'))
    const files = Object.entries<{ require?:string }>(pkg.exports)
        .filter(([name]) => !BUILD_TOOLS.includes(name))
        .flatMap(([, e]) => e.require ? [path.resolve(e.require)] : [])
    t.ok(files.length > 0, 'the package has CommonJS entries')

    // esbuild's export helper throws on the first two, and would export
    // the third
    const values = ['null', '1', '() => {}']
    for (const file of new Set(files)) {
        const [plain, ...beside] = await Promise.all([
            loadCjs(file, ''),
            ...values.map(v => loadCjs(file, `Object.prototype.old = ${v}`)),
        ])
        t.ok(plain.startsWith('["'), `${rel(file)} exports something`)
        beside.forEach((got, i) => {
            t.equal(got, plain,
                `${rel(file)} exports the same beside ${values[i]}`)
        })
    }
})

// What a consumer does with each of `BUILD_TOOLS`: `use` calls the
// export and evaluates to whether the result is usable.
const SOURCE = `import { define } from 'microtags'
define('my-el').render(() => '<p></p>').setup(() => {})`
const PLUGIN = `(p => typeof p === 'object' && p !== null &&
    typeof p.name === 'string')(entry.microtags())`
const TOOL_USES:Record<string, string> = {
    './build': `(r => typeof r.code === 'string' &&
        Array.isArray(r.warnings))(entry.transform(${
            JSON.stringify(SOURCE)}))`,
    './esbuild': PLUGIN,
    './vite': PLUGIN,
}

// The package name resolves to `dist/` through the self-reference, so
// this needs the checkout as the working directory.
for (const tool of BUILD_TOOLS) {
    const name = 'microtags' + tool.slice(1)
    const print = `process.stdout.write(String(${TOOL_USES[tool]}))`

    test(`${name} loads through import and require`, async t => {
        const [esm, cjs] = await Promise.all([
            runNode(['--input-type=module', '-e',
                `import * as entry from '${name}'\n${print}`]),
            runNode(['--input-type=commonjs', '-e',
                `const entry = require('${name}')\n${print}`]),
        ])
        t.equal(esm, 'true', `import: ${name} loads and its export works`)
        t.equal(cjs, 'true', `require: ${name} loads and its export works`)
    })
}

test('a missing typescript gives the peer message', async t => {
    // outside the checkout, so that `typescript` does not resolve
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-'))
    try {
        for (const [built, copy] of [
            ['build.js', 'build.mjs'],
            ['build.cjs', 'build.cjs'],
        ]) {
            const file = path.join(dir, copy)
            fs.copyFileSync(path.join(DIST, built), file)
            const got = await runNode([file])
            const named = got.includes('peer dependency')
            t.ok(named, `${built} names the peer dependency` +
                (named ? '' : `: ${got}`))
        }
    } finally {
        fs.rmSync(dir, { recursive: true, force: true })
    }
})
