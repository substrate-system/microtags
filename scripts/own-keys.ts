/**
 * Make the CommonJS files in `dist/` load beside an inherited key.
 *
 * esbuild defines a CommonJS file's exports with a helper that loops
 * over inherited keys, so an enumerable key on `Object.prototype` throws
 * before any microtags code runs (ADR-019). No esbuild option changes
 * the helper, so its loop is rewritten here to walk own keys. The line
 * count stays the same, which keeps the source maps right.
 *
 * Run by `build-cjs`. The build tool entries (`build:node`) are left as
 * they are: they load `typescript`, whose own file has the same loop. A
 * file that is already rewritten is left alone.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const HELPER = 'var __export = '
const INHERITED = 'for (var name in all)'
const OWN = 'for (var name of Object.keys(all))'

const files = (readdirSync('dist', { recursive: true }) as string[])
    .filter(f => f.endsWith('.cjs'))
    .map(f => join('dist', f))

for (const file of files) {
    const text = readFileSync(file, 'utf8')
    // a file with no exports, such as the CLI, has no helper
    if (!text.includes(HELPER) || text.includes(OWN)) continue
    if (!text.includes(INHERITED)) {
        throw new Error(`${file}: esbuild's export helper has changed, ` +
            'so scripts/own-keys.ts cannot rewrite it')
    }
    writeFileSync(file, text.replace(INHERITED, OWN))
}
