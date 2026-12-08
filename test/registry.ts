// The signal engine registry is page-wide, so each case runs a fixture in
// its own process. Fixtures import the package subpaths, which resolve to
// `dist/` (run `npm run build` first).
import { test } from '@substrate-system/tapzero'
import { spawnSync } from 'node:child_process'

function run (fixture:string) {
    const built = spawnSync('npx', [
        'esbuild', `test/fixtures/${fixture}.ts`, '--bundle',
        '--platform=node', '--format=cjs',
    ], { encoding: 'utf8' })
    if (built.status !== 0) {
        return { status: built.status, out: '', err: built.stderr }
    }
    const ran = spawnSync('node', [], {
        input: built.stdout,
        encoding: 'utf8',
    })
    return { status: ran.status, out: ran.stdout.trim(), err: ran.stderr }
}

test('a generic entry with no engine throws, naming both subpaths', t => {
    const { out, err } = run('generic-unregistered')
    t.ok(out.startsWith('threw: '), out || err)
    t.ok(out.includes('microtags/signals/alien'), 'names the alien subpath')
    t.ok(out.includes('microtags/signals/preact'),
        'names the preact subpath')
})

test('registering the same library again returns a working API', t => {
    const { status, out, err } = run('generic-register-twice')
    t.equal(status, 0, err || 'ran')
    t.equal(out, '[0,1,2]', 'both APIs work')
})

test('alien-signals can be registered beside a default entry', t => {
    const { status, out, err } = run('generic-beside-default')
    t.equal(status, 0, err || 'ran')
    t.equal(out, 'ok', 'the generic entry runs on it')
})

for (const [fixture, name] of [
    ['preact-after-alien', 'Preact signals after alien-signals'],
    ['alien-after-preact', 'alien-signals after Preact signals'],
    ['preact-beside-default', 'Preact signals beside a default entry'],
    ['default-after-preact', 'a default entry after Preact signals'],
    ['alien-two-copies', 'a second copy of alien-signals'],
]) {
    test(`${name} throws`, t => {
        const { out, err } = run(fixture)
        t.ok(out.startsWith('threw: '), out || err)
        t.ok(out.includes('signal engine'), 'an engine error')
    })
}

test('both Preact packages are accepted, on one graph', t => {
    const { status, out, err } = run('preact-both-libs')
    t.equal(status, 0, err || 'ran')
    t.equal(out, '[0,1]', 'one owner across both APIs')
})
