// Checks the runner itself: each fault page must make it exit non-zero
// for the stated reason. Needs `dist/` and Playwright's chromium.
import { test } from '@substrate-system/tapzero'
import { spawnSync } from 'node:child_process'

const built = spawnSync('npx', [
    'esbuild', 'test/env/run.ts', '--bundle', '--platform=node',
    '--format=cjs', '--packages=external',
], { encoding: 'utf8' })
if (built.status !== 0) throw new Error(built.stderr)

// tapzero names an assertion by the first line of its message and prints
// the rest only when it fails, so messages end with `out`.
function run (...pages:string[]) {
    const ran = spawnSync('node', ['-', ...pages], {
        input: built.stdout,
        encoding: 'utf8',
        timeout: 60_000,
    })
    return {
        status: ran.status,
        failed: ran.stdout.split('\n').filter(l => l.startsWith('not ok')),
        out: '\n' + ran.stdout + ran.stderr,
    }
}

test('the plain page passes', t => {
    const { status, failed, out } = run('plain')
    t.equal(status, 0, 'exit code' + out)
    t.equal(failed.length, 0, 'nothing failed')
})

// Each fault breaks one thing. `kind` must be among the failed lines, and
// nothing else may fail but `also`.
const FAULTS:[name:string, kind:RegExp, also?:RegExp][] = [
    ['fault-headers', / response headers$/],
    ['fault-document-type', / document type$/],
    // a host that is not rendered also has other nodes
    ['fault-check', / case: /, / nodes match /],
    ['fault-snapshot', / nodes match /],
    ['fault-error', / errors$/],
    ['fault-violation', / violations$/],
    ['fault-hang', / finishes$/],
    ['fault-expected-missing', / expected /],
    ['fault-condition', / condition$/],
]

for (const [name, kind, also] of FAULTS) {
    test(`${name} exits non-zero`, t => {
        const { status, failed, out } = run(name)
        t.equal(status, 1, 'exit code' + out)
        t.ok(failed.some(l => kind.test(l)), 'the fault is reported' + out)
        t.ok(failed.every(l => kind.test(l) || also?.test(l)),
            'nothing else failed' + out)
    })
}

test('a page that does what its entry declares passes', t => {
    const { status, out } = run('expected')
    t.equal(status, 0, 'exit code' + out)
})

test('a page whose condition holds passes', t => {
    const { status, out } = run('condition')
    t.equal(status, 0, 'exit code' + out)
    t.ok(/^ok \d+ - \/condition condition$/m.test(out),
        'the condition is reported' + out)
    t.ok(/^ok \d+ - \/condition nodes match /m.test(out),
        'the nodes are compared' + out)
})

test('an unknown page name exits non-zero', t => {
    t.equal(run('no-such-page').status, 1, 'exit code')
})
