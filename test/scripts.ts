// A script that bundles a program with esbuild and runs it with `node`
// must exit non-zero when the bundle fails. Each such step in package.json
// is run here with an entry that does not exist. Needs no `dist/`.
import { test } from '@substrate-system/tapzero'
import { spawnSync } from 'node:child_process'
import {
    mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync
} from 'node:fs'
import { delimiter, dirname, join, resolve } from 'node:path'

const MISSING = './no-such-entry.ts'

const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as {
    scripts:Record<string, string>
}

const env = {
    ...process.env,
    PATH: resolve('node_modules/.bin') + delimiter + process.env.PATH,
}

// A script as alternating commands and operators. Quoted text is skipped,
// since a `--define` value may hold any character.
function split (script:string):string[] {
    const parts = ['']
    for (const [token] of script.matchAll(
        /'[^']*'|"(?:\\.|[^"\\])*"|&&|\|\||[|;&]|[^'"|;&]+|['"]/g
    )) {
        if (/^(?:&&|\|\||[|;&])$/.test(token)) parts.push(token, '')
        else parts[parts.length - 1] += token
    }
    return parts
}

const isEsbuild = (cmd:string) => /^\s*(?:npx\s+)?esbuild\s/.test(cmd)
const isNode = (cmd:string) => /^\s*node(?:\s|$)/.test(cmd)

// A step is an esbuild command and the `node` that runs its output: the
// one at the end of its pipe, or the one that follows it.
function findSteps (script:string):string[] {
    const parts = split(script)
    const steps:string[] = []
    for (let i = 0; i < parts.length; i += 2) {
        if (!isEsbuild(parts[i])) continue
        let end = i + 2
        while (parts[end - 1] === '|' && !isNode(parts[end])) end += 2
        if (end >= parts.length || !isNode(parts[end])) continue
        const broken = parts[i].replace(
            /(\s)(?!-)[^\s'"]+\.[cm]?[jt]sx?(?=\s|$)/g,
            (_, space) => space + MISSING
        )
        steps.push([broken, ...parts.slice(i + 1, end + 1)].join('').trim())
    }
    return steps
}

// Run in an empty directory of the checkout, so that a script running at
// the same time keeps its bundle. The directory holds a stale bundle that
// exits 0, which `node` must not reach.
function run (step:string) {
    mkdirSync('.bundles', { recursive: true })
    const cwd = mkdtempSync(resolve('.bundles/fault-'))
    try {
        const outfile = /\s--outfile=(\S+)/.exec(step)?.[1]
        if (outfile) {
            mkdirSync(dirname(join(cwd, outfile)), { recursive: true })
            writeFileSync(join(cwd, outfile), '')
        }
        return spawnSync('sh', ['-c', step], {
            cwd,
            env,
            encoding: 'utf8',
            input: '',
            timeout: 60_000,
        })
    } finally {
        rmSync(cwd, { recursive: true, force: true })
    }
}

const found = Object.entries(scripts).flatMap(([name, script]) => {
    return findSteps(script).map((step, i, all) => ({
        name: all.length > 1 ? `${name} (${i + 1})` : name,
        step,
    }))
})

test('package.json has steps to check', t => {
    t.ok(found.length > 0, `${found.length} steps`)
})

for (const { name, step } of found) {
    test(`${name} exits non-zero when its bundle fails`, t => {
        const { status, stderr } = run(step)
        // any other failure, such as a missing esbuild, proves nothing
        t.ok(stderr.includes(`Could not resolve "${MISSING}"`),
            'esbuild refuses the entry\n' + stderr)
        t.ok(status !== null && status !== 0,
            `exit code is ${status}\n${step}`)
    })
}

test('a script with a good entry exits 0 and gets its arguments', t => {
    const { status, stdout, stderr } = spawnSync(
        'npm',
        ['run', '--silent', 'generic', '--', 'test'],
        { encoding: 'utf8', maxBuffer: 2 ** 26 }
    )
    t.equal(status, 0, 'exit code\n' + stderr)
    // only the `test` mode bundles this module
    t.ok(stdout.includes('// test/engine.ts'), 'the argument arrives')
    const parsed = spawnSync('node', ['--check', '-'], {
        input: stdout,
        encoding: 'utf8',
    })
    t.equal(parsed.status, 0,
        'standard output holds only what the program prints\n' +
            parsed.stderr)
})
