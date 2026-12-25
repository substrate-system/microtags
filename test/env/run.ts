/// <reference types="node" />
import { createServer, type Server } from 'node:http'
import { readFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import { build } from 'esbuild'
import { chromium, type Browser, type Page } from 'playwright'
import { PAGES, FAULTS, type EnvPage } from './pages.js'
import type { CaseResult, EnvWindow } from './cases.js'

/**
 * Loads microtags on pages served with chosen headers and a chosen
 * content type, which tapout's one fixed page cannot do. A page without a
 * `fixture` of its own gets the same body and the same checks as the first
 * page, and its resulting nodes are compared with that page's.
 *
 * Needs `dist/` and Playwright's chromium. Arguments name the pages to
 * run (the baseline always runs); the default is all of `PAGES`.
 */

const TIMEOUT = 15_000
const BASE = PAGES[0]
const DEFAULT_FIXTURE = 'checks'

/** A fixture's page body and its bundled script. */
interface Fixture { body:string; script:string }

let count = 0
let failures = 0

function report (ok:boolean, name:string, details:string[] = []) {
    count++
    if (!ok) failures++
    console.log(`${ok ? 'ok' : 'not ok'} ${count} - ${name}`)
    if (!ok) for (const d of details) console.log('# ' + d)
}

async function loadFixture (name:string):Promise<Fixture> {
    const out = await build({
        entryPoints: [`test/env/${name}.ts`],
        bundle: true,
        write: false,
        // A classic script: chromium runs no module scripts in XML
        // documents.
        format: 'iife',
        platform: 'browser',
        conditions: ['browser'],
    })
    const file = name === DEFAULT_FIXTURE ? 'page' : name
    return {
        body: await readFile(`test/env/${file}.html`, 'utf8'),
        script: out.outputFiles[0].text,
    }
}

function startServer (
    fixtures:Map<string, Fixture>
):Promise<{ server:Server; port:number }> {
    const server = createServer((req, res) => {
        const script = fixtures.get(
            req.url?.match(/^\/(.+)\.js$/)?.[1] ?? ''
        )?.script
        if (script) {
            res.writeHead(200, {
                'content-type': 'text/javascript; charset=utf-8',
            }).end(script)
            return
        }
        const page = [...PAGES, ...FAULTS].find(p => p.path === req.url)
        if (!page) {
            res.writeHead(404).end('not found')
            return
        }
        const { fixture = DEFAULT_FIXTURE, prelude = '' } = page
        res.writeHead(200, {
            ...page.headers,
            'content-type': page.type,
        }).end(fixtures.get(fixture)?.body.replace(
            '<body>',
            tag => tag + prelude
        ))
    })

    return new Promise(resolve => {
        server.listen(0, '127.0.0.1', () => {
            const addr = server.address()
            const port = typeof addr === 'object' && addr ? addr.port : 0
            resolve({ server, port })
        })
    })
}

// Runs before every script of the page, so no violation is missed.
function watchViolations () {
    const lines:string[] = []
    ;(window as EnvWindow).__ENV_VIOLATIONS__ = lines
    document.addEventListener('securitypolicyviolation', e => {
        lines.push(`violation: ${e.violatedDirective} ` +
            `blocked ${e.blockedURI} ${e.sample}`)
    })
}

/** Report whether an entry's `holds` is true. An error is a failure. */
async function checkCondition (page:Page, path:string, holds:string) {
    let got:string
    try {
        const value:unknown = await page.evaluate(holds)
        got = value === true ? '' : `got ${String(value)}`
    } catch (err) {
        got = String(err)
    }
    report(!got, `${path} condition`, [
        `want true: ${holds}`,
        ...got.split('\n'),
    ])
}

/**
 * Load one page and report on it. Returns its cases, to serve as the
 * baseline for later pages.
 */
async function runPage (
    browser:Browser,
    origin:string,
    entry:EnvPage,
    baseline:CaseResult[]|null
):Promise<CaseResult[]> {
    const { path, type, headers, expected = [] } = entry
    const timeout = entry.timeout ?? TIMEOUT
    const errors:string[] = []
    let violations:string[] = []
    let cases:CaseResult[] = []

    const page = await browser.newPage()
    page.on('pageerror', err => errors.push(`pageerror: ${err.message}`))
    page.on('console', msg => {
        const text = `console.${msg.type()}: ${msg.text()}`
        if (msg.type() === 'error') errors.push(text)
        // shown, but does not fail the page
        if (msg.type() === 'warning') console.log(`# ${path} ${text}`)
    })
    await page.addInitScript(watchViolations)
    if (entry.init) await page.addInitScript(entry.init)

    try {
        const res = await page.goto(origin + path, { timeout })
        const got = res?.headers() ?? {}
        const wrong = Object.entries({ ...headers, 'content-type': type })
            .filter(([k, v]) => got[k.toLowerCase()] !== v)
            .map(([k, v]) => `${k}: want "${v}", ` +
                `got "${got[k.toLowerCase()]}"`)
        report(wrong.length === 0, `${path} response headers`, wrong)

        // the browser's own view: a page parsed as HTML would pass
        // every case without testing anything
        const docType = await page.evaluate(() => document.contentType)
        report(docType === type.split(';')[0], `${path} document type`, [
            `want "${type}", got "${docType}"`,
        ])

        await page.waitForFunction(
            () => (window as EnvWindow).__ENV_RESULTS__,
            undefined,
            { timeout }
        )
        ;[cases, violations] = await page.evaluate(() => {
            const w = window as EnvWindow
            return [w.__ENV_RESULTS__!, w.__ENV_VIOLATIONS__!]
        })
        report(true, `${path} finishes`)
    } catch (err) {
        report(false, `${path} finishes`, [
            ...String(err).split('\n'),
            ...errors,
        ])
        return []
    }

    if (entry.holds !== undefined) {
        await checkCondition(page, path, entry.holds)
    }

    report(cases.length > 0, `${path} has cases`)
    for (const c of cases) {
        report(c.ok, `${path} case: ${c.name}`, c.error ? [c.error] : [])
    }
    for (const b of baseline ?? []) {
        const got = cases.find(c => c.name === b.name)?.snapshot
        report(
            isDeepStrictEqual(got, b.snapshot),
            `${path} nodes match the baseline: ${b.name}`,
            [
                'want ' + JSON.stringify(b.snapshot),
                'got  ' + JSON.stringify(got),
            ]
        )
    }

    const undeclared = (lines:string[]) =>
        lines.filter(l => !expected.some(re => re.test(l)))
    const badErrors = undeclared(errors)
    const badViolations = undeclared(violations)
    report(!badErrors.length, `${path} no undeclared errors`, badErrors)
    report(!badViolations.length, `${path} no undeclared violations`,
        badViolations)
    const seen = [...errors, ...violations]
    for (const re of expected) {
        report(seen.some(l => re.test(l)), `${path} expected ${re}`, seen)
    }

    await page.close()
    return cases
}

async function main ():Promise<number> {
    const names = process.argv.slice(2)
    const all = [...PAGES, ...FAULTS]
    const chosen = names.length === 0 ?
        PAGES :
        names.map(name => {
            const page = all.find(p => p.path === '/' + name)
            if (!page) throw new Error(`no page named "${name}"`)
            return page
        })

    const fixtures = new Map<string, Fixture>()
    for (const { fixture = DEFAULT_FIXTURE } of [BASE, ...chosen]) {
        if (!fixtures.has(fixture)) {
            fixtures.set(fixture, await loadFixture(fixture))
        }
    }
    const { server, port } = await startServer(fixtures)
    const browser = await chromium.launch()
    const origin = `http://127.0.0.1:${port}`

    try {
        console.log('TAP version 13')
        const baseline = await runPage(browser, origin, BASE, null)
        for (const page of chosen) {
            if (page !== BASE) {
                await runPage(browser, origin, page,
                    page.fixture ? null : baseline)
            }
        }
        console.log(`1..${count}`)
        console.log(`# tests ${count}`)
        console.log(`# pass ${count - failures}`)
        console.log(`# fail ${failures}`)
        return failures ? 1 : 0
    } finally {
        await browser.close()
        await new Promise<void>(resolve => server.close(() => resolve()))
    }
}

main().then(code => process.exit(code)).catch(err => {
    console.error(err)
    process.exit(1)
})
