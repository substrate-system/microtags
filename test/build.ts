import { test } from '@substrate-system/tapzero'
import ts from 'typescript'
import { spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'

// Will import from src once it exists
import { transform } from '../src/build.js'

/**
 * Parse source and return whether any `.render(` call exists
 * in a define chain (a call chain rooted at a `define(...)` call).
 */
function hasRenderInDefineChain (code:string):boolean {
    const sf = ts.createSourceFile(
        'test.ts', code, ts.ScriptTarget.Latest, true
    )
    let found = false
    function visit (node:ts.Node) {
        if (
            ts.isCallExpression(node) &&
            ts.isPropertyAccessExpression(node.expression) &&
            node.expression.name.text === 'render'
        ) {
            if (isDefineChainRoot(node.expression.expression)) {
                found = true
            }
        }
        ts.forEachChild(node, visit)
    }
    ts.forEachChild(sf, visit)
    return found
}

function isDefineChainRoot (node:ts.Node):boolean {
    if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression)
    ) {
        return node.expression.text === 'define' ||
            node.expression.text === 'd'
    }
    if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression)
    ) {
        return isDefineChainRoot(node.expression.expression)
    }
    return false
}

test('strip: define chain .render() is removed', t => {
    const input = `
import { define } from 'microtags'
const El = define('my-el')
    .render(() => '<p>hi</p>')
    .setup(() => {})
`
    const result = transform(input)
    t.ok(!hasRenderInDefineChain(result.code),
        'no .render() call in define chain after transform')
    t.ok(result.code.includes('.setup('),
        'setup call is preserved')
})

test('strip: works with aliased import', t => {
    const input = `
import { define as d } from 'microtags'
const El = d('my-el')
    .render(() => '<p>hi</p>')
    .setup(() => {})
`
    const result = transform(input)
    t.ok(!hasRenderInDefineChain(result.code),
        'no .render() call with aliased define')
})

test('strip: define from microtags/generic is stripped', t => {
    const input = `
import { define } from 'microtags/generic'
const El = define('my-el')
    .render(() => '<p>hi</p>')
    .setup(() => {})
`
    const result = transform(input)
    t.ok(!hasRenderInDefineChain(result.code),
        'no .render() call in a generic define chain')
    t.ok(result.code.includes('.setup('), 'setup call is preserved')
    t.equal(result.warnings.length, 0, 'no warnings')
})

test('strip: aliased define from microtags/generic', t => {
    const input = `
import { define as d } from 'microtags/generic'
const El = d('my-el')
    .render(() => '<p>hi</p>')
    .setup(() => {})
`
    const result = transform(input)
    t.ok(!hasRenderInDefineChain(result.code),
        'no .render() call with an aliased generic define')
})

/**
 * The first argument, as written, of the root call of each chain that
 * still has a `.render(` call. It tells an inner chain from the
 * module's own, whatever the root is named.
 */
function renderedTags (code:string):string[] {
    const sf = ts.createSourceFile(
        'test.ts', code, ts.ScriptTarget.Latest, true
    )
    const tags:string[] = []
    function visit (node:ts.Node) {
        if (
            ts.isCallExpression(node) &&
            ts.isPropertyAccessExpression(node.expression) &&
            node.expression.name.text === 'render'
        ) {
            let root:ts.Node = node
            while (
                ts.isCallExpression(root) &&
                ts.isPropertyAccessExpression(root.expression)
            ) {
                root = root.expression.expression
            }
            if (ts.isCallExpression(root)) {
                tags.push(root.arguments[0].getText())
            }
        }
        ts.forEachChild(node, visit)
    }
    visit(sf)
    return tags
}

const INNER = `define('x-inner')
        .render(() => '<p>in</p>')
        .setup(() => {})`

// A module with a chain of its own, rooted at the import, and `body`.
function withOwnChain (body:string):string {
    return `import { define } from 'microtags'
export const El = define('x-own')
    .render(() => '<p>own</p>')
    .setup(() => {})
${body}
`
}

/** Sources whose inner chain is rooted at a local binding. */
const LOCAL_DEFINES:Record<string, string> = {
    'a parameter': `export function make (define) {
    return ${INNER}
}`,
    'an arrow function parameter':
        `export const make = (define) => ${INNER}`,
    'a parameter, in a later default value':
        `export function make (define, El = ${INNER}) {}`,
    'a destructured parameter': `export function make ({ define }) {
    return ${INNER}
}`,
    'a nested destructured parameter':
        `export function make ({ a: [, { b: define = null }] }) {
    return ${INNER}
}`,
    'a const above it': `export function make (other) {
    const define = other
    return ${INNER}
}`,
    'a const below it': `export function make (other) {
    const El = () => ${INNER}
    const define = other
    return El
}`,
    'a destructured let': `export function make (other) {
    let { define } = other
    return ${INNER}
}`,
    'a const in a class static block': `export class A {
    static { const define = other; ${INNER} }
}`,
    'a const in a switch case': `export function make (other) {
    switch (other) {
        case 1: const define = other
        default: return ${INNER}
    }
}`,
    'a for loop variable': `for (let define = other; ;) {
    ${INNER}
}`,
    'a for...of variable': `for (const define of others) {
    ${INNER}
}`,
    'a var in a nested block': `export function make (other) {
    if (other) { for (var define of other) {} }
    return ${INNER}
}`,
    'a nested function declaration': `export function make () {
    return ${INNER}
    function define () {}
}`,
    'a nested class declaration': `export function make () {
    class define {}
    return ${INNER}
}`,
    'the name of a function expression':
        `export const make = function define () {
    return ${INNER}
}`,
    'the name of a class expression': `export const A = class define {
    El = ${INNER}
}`,
    'a catch binding': `try { other() } catch (define) {
    ${INNER}
}`,
    'a destructured catch binding':
        `try { other() } catch ({ define }) {
    ${INNER}
}`,
}

for (const [name, body] of Object.entries(LOCAL_DEFINES)) {
    test(`strip: a chain rooted at ${name} is left alone`, t => {
        const input = withOwnChain(body)
        const { code } = transform(input)
        t.deepEqual(renderedTags(code), ["'x-inner'"],
            'only the inner .render() call stays')
        t.ok(code.includes(body), 'the inner chain is unchanged')
        t.equal(code.split('\n').length, input.split('\n').length,
            'the line count is unchanged')
    })
}

/** Sources whose inner chain is rooted at the import. */
const IMPORTED_DEFINES:Record<string, string> = {
    'a function whose parameter has another name':
        `export function make (other) {
    return ${INNER}
}`,
    'a function that renames a destructured define':
        `export function make ({ define: other }) {
    return ${INNER}
}`,
    'a function beside one with a define parameter':
        `export function first (define) {}
export function make () {
    return ${INNER}
}`,
    'a function with a const define in an inner block':
        `export function make (other) {
    { const define = other }
    return ${INNER}
}`,
    'a function with a var define in an inner function':
        `export function make (other) {
    function inner () { var define = other }
    return ${INNER}
}`,
    'a default value, beside a var define in the body':
        `export function make (El = ${INNER}) {
    var define = El
}`,
    'the try block beside a catch binding': `try {
    ${INNER}
} catch (define) {}`,
}

for (const [name, body] of Object.entries(IMPORTED_DEFINES)) {
    test(`strip: an imported define in ${name} is stripped`, t => {
        const input = withOwnChain(body)
        const { code, warnings } = transform(input)
        t.deepEqual(renderedTags(code), [], 'no .render() call stays')
        t.equal(warnings.length, 0, 'no warnings')
        t.equal(code.split('\n').length, input.split('\n').length,
            'the line count is unchanged')
    })
}

test('strip: a local binding shadows the alias, not define', t => {
    const input = `import { define as d } from 'microtags'
export const El = d('x-own').render(() => '').setup(() => {})
export function shadowed (d) {
    return d('x-inner').render(() => '').setup(() => {})
}
export function notShadowed (define) {
    return d('x-other').render(() => '').setup(() => {})
}
`
    const { code } = transform(input)
    t.deepEqual(renderedTags(code), ["'x-inner'"],
        'only the chain rooted at the local d keeps its .render()')
    t.equal(code.split('\n').length, input.split('\n').length,
        'the line count is unchanged')
})

test('warning: a chain rooted at a local define is outside-chain', t => {
    const input = withOwnChain(`export function make (define, tag) {
    return define(tag).render(() => '').setup(() => {})
}`)
    const { code, warnings } = transform(input, { keep: ['x-kept'] })
    t.deepEqual(renderedTags(code), ['tag'], 'the inner call stays')
    t.deepEqual(warnings.map(w => [w.kind, w.line]),
        [['outside-chain', 6]],
        'one warning, with the line of the inner chain')
})

test('support: client:true on a local define adds no import', t => {
    const input = withOwnChain(`export function make (define) {
    return define('x-inner')
        .render(() => '', { client: true })
        .setup(() => {})
}`)
    const { code } = transform(input)
    t.deepEqual(renderedTags(code), ["'x-inner'"], 'the inner call stays')
    t.ok(!hasImportFrom(code, 'microtags/render-support'),
        'no support import')
})

test('keep: generic client:true link keeps render and adds support', t => {
    const input = `import { define } from 'microtags/generic'
const El = define('my-el')
    .render(() => '<p>hi</p>', { client: true })
    .setup(() => {})
`
    const result = transform(input)
    t.ok(hasRenderInDefineChain(result.code), '.render() is kept')
    t.ok(result.code.includes("import 'microtags/render-support'"),
        'support import is added')
})

test('no strip: define from another entry is left alone', t => {
    const input = `
import { define } from 'microtags/context'
const El = define('my-el')
    .render(() => '<p>hi</p>')
    .setup(() => {})
`
    const result = transform(input)
    t.ok(hasRenderInDefineChain(result.code),
        'a define from another module keeps its .render()')
})

test('keep: client:true preserves .render()', t => {
    const input = `
import { define } from 'microtags'
const El = define('my-el')
    .render(() => '<p>hi</p>', { client: true })
    .setup(() => {})
`
    const result = transform(input)
    t.ok(hasRenderInDefineChain(result.code),
        '.render() with client:true is kept')
})

test('keep: keep option preserves .render() by tag name', t => {
    const input = `
import { define } from 'microtags'
const El = define('my-tag')
    .render(() => '<p>hi</p>')
    .setup(() => {})
`
    const result = transform(input, { keep: ['my-tag'] })
    t.ok(hasRenderInDefineChain(result.code),
        '.render() kept when tag in keep list')
})

test('keep: different tag name still strips', t => {
    const input = `
import { define } from 'microtags'
const El = define('my-tag')
    .render(() => '<p>hi</p>')
    .setup(() => {})
`
    const result = transform(input, { keep: ['other-tag'] })
    t.ok(!hasRenderInDefineChain(result.code),
        '.render() stripped when tag not in keep list')
})

test('warning: .render() outside define chain', t => {
    const input = `
import { define } from 'microtags'
const other = { render: (x:any) => x }
other.render(123)
`
    const result = transform(input)
    t.ok(result.code.includes('other.render('),
        'non-define .render() call is unchanged')
    const w = result.warnings.find(
        w => w.kind === 'outside-chain'
    )
    t.ok(w, 'warning of outside-chain kind is emitted')
    t.ok(typeof w!.line === 'number', 'warning has a line number')
})

test('warning: stripped static still referenced', t => {
    const input = `
import { define } from 'microtags'
const Foo = define('my-foo')
    .render(() => '<p>hi</p>')
    .setup(() => {})

Foo.render('test')
`
    const result = transform(input)
    const w = result.warnings.find(
        w => w.kind === 'stripped-static'
    )
    t.ok(w, 'stripped-static warning is emitted')
})

test('warning: non-literal tag with keep set', t => {
    const input = `
import { define } from 'microtags'
const tagVar = 'my-el'
const El = define(tagVar)
    .render(() => '<p>hi</p>')
    .setup(() => {})
`
    const result = transform(input, { keep: ['my-el'] })
    const w = result.warnings.find(
        w => w.kind === 'non-literal-tag'
    )
    t.ok(w, 'non-literal-tag warning when keep is set')
})

test('no warning: non-literal tag without keep', t => {
    const input = `
import { define } from 'microtags'
const tagVar = 'my-el'
const El = define(tagVar)
    .render(() => '<p>hi</p>')
    .setup(() => {})
`
    const result = transform(input)
    const w = result.warnings.find(
        w => w.kind === 'non-literal-tag'
    )
    t.ok(!w, 'no non-literal-tag warning without keep')
})

test('line count preserved', t => {
    const input = `import { define } from 'microtags'
const El = define('my-el')
    .render(() => {
        return '<p>hello</p>'
    })
    .setup(() => {})
`
    const result = transform(input)
    const inputLines = input.split('\n').length
    const outputLines = result.code.split('\n').length
    t.equal(outputLines, inputLines,
        'output line count equals input line count')
})

test('untouched lines are byte-identical', t => {
    const input = `import { define } from 'microtags'
const x = 42
const El = define('my-el')
    .render(() => '<p>hi</p>')
    .setup(() => {})
const y = 'hello'
`
    const result = transform(input)
    const inputLines = input.split('\n')
    const outputLines = result.code.split('\n')
    // Lines 1 (import), 2 (const x), and last (const y) should
    // be preserved. We check non-blank output lines match input.
    t.equal(outputLines[0], inputLines[0], 'import line preserved')
    t.equal(outputLines[1], inputLines[1], 'const x line preserved')
    t.equal(
        outputLines[outputLines.length - 1],
        inputLines[inputLines.length - 1],
        'last line preserved'
    )
})

test('non-chained define is left unchanged', t => {
    const input = `
import { define } from 'microtags'
const b = define('x')
b.render(() => '<p>hi</p>')
`
    const result = transform(input)
    t.ok(result.code.includes('b.render('),
        'non-chained .render() is left untouched')
})

function hasImportSpecifier (
    code:string, specifier:string
):boolean {
    const sf = ts.createSourceFile(
        'test.ts', code, ts.ScriptTarget.Latest, true
    )
    let found = false
    ts.forEachChild(sf, node => {
        if (
            ts.isImportDeclaration(node) &&
            node.importClause?.namedBindings &&
            ts.isNamedImports(
                node.importClause.namedBindings
            )
        ) {
            for (const el of
                node.importClause.namedBindings.elements
            ) {
                if (el.name.text === specifier) found = true
            }
        }
    })
    return found
}

function hasImportFrom (
    code:string, moduleSpecifier:string
):boolean {
    const sf = ts.createSourceFile(
        'test.ts', code, ts.ScriptTarget.Latest, true
    )
    let found = false
    ts.forEachChild(sf, node => {
        if (
            ts.isImportDeclaration(node) &&
            ts.isStringLiteral(node.moduleSpecifier) &&
            node.moduleSpecifier.text === moduleSpecifier
        ) {
            found = true
        }
    })
    return found
}

// The import clause of the first import of a module in `code`.
function importClauseOf (
    code:string, moduleSpecifier:string
):ts.ImportClause|undefined {
    const sf = ts.createSourceFile(
        'test.ts', code, ts.ScriptTarget.Latest, true
    )
    for (const node of sf.statements) {
        if (
            ts.isImportDeclaration(node) &&
            ts.isStringLiteral(node.moduleSpecifier) &&
            node.moduleSpecifier.text === moduleSpecifier
        ) {
            return node.importClause
        }
    }
}

function defaultImportOf (
    code:string, moduleSpecifier:string
):string|undefined {
    return importClauseOf(code, moduleSpecifier)?.name?.text
}

function namespaceImportOf (
    code:string, moduleSpecifier:string
):string|undefined {
    const nb = importClauseOf(code, moduleSpecifier)?.namedBindings
    return nb && ts.isNamespaceImport(nb) ? nb.name.text : undefined
}

function syntaxErrorsIn (code:string):number {
    const { diagnostics } = ts.transpileModule(code, {
        reportDiagnostics: true,
        compilerOptions: { target: ts.ScriptTarget.Latest },
    })
    return diagnostics!.length
}

function hasTopLevelDeclaration (
    code:string, name:string
):boolean {
    const sf = ts.createSourceFile(
        'test.ts', code, ts.ScriptTarget.Latest, true
    )
    let found = false
    ts.forEachChild(sf, node => {
        if (
            ts.isVariableStatement(node)
        ) {
            for (const decl of
                node.declarationList.declarations
            ) {
                if (
                    ts.isIdentifier(decl.name) &&
                    decl.name.text === name
                ) {
                    found = true
                }
            }
        }
        if (
            ts.isFunctionDeclaration(node) &&
            node.name?.text === name
        ) {
            found = true
        }
        if (
            ts.isClassDeclaration(node) &&
            node.name?.text === name
        ) {
            found = true
        }
    })
    return found
}

test('cascade: import used only in render is removed', t => {
    const input = `
import { define } from 'microtags'
import { html } from 'microtags/htm'
const El = define('my-el')
    .render(() => html\`<p>hi</p>\`)
    .setup(() => {})
console.log(El)
`
    const result = transform(input, { cascade: true })
    t.ok(!hasImportFrom(result.code, 'microtags/htm'),
        'import from microtags/htm is removed')
    t.ok(hasImportFrom(result.code, 'microtags'),
        'import from microtags remains')
})

test('cascade: mixed import keeps live specifier', t => {
    const input = `
import { define } from 'microtags'
import { html, raw } from 'microtags/htm'
const El = define('my-el')
    .render(() => html\`<p>hi</p>\`)
    .setup(() => {})
console.log(El, raw('x'))
`
    const result = transform(input, { cascade: true })
    t.ok(!hasImportSpecifier(result.code, 'html'),
        'dead specifier html is removed')
    t.ok(hasImportSpecifier(result.code, 'raw'),
        'live specifier raw remains')
})

test('cascade: top-level const removed', t => {
    const input = `
import { define } from 'microtags'
const tpl = '<p>hi</p>'
const El = define('my-el')
    .render(() => tpl)
    .setup(() => {})
console.log(El)
`
    const result = transform(input, { cascade: true })
    t.ok(!hasTopLevelDeclaration(result.code, 'tpl'),
        'const used only in render is removed')
    t.ok(hasTopLevelDeclaration(result.code, 'El'),
        'El remains (still referenced)')
})

test('cascade: top-level let removed', t => {
    const input = `
import { define } from 'microtags'
let tpl = '<p>hi</p>'
const El = define('my-el')
    .render(() => tpl)
    .setup(() => {})
console.log(El)
`
    const result = transform(input, { cascade: true })
    t.ok(!hasTopLevelDeclaration(result.code, 'tpl'),
        'let used only in render is removed')
})

test('cascade: top-level function removed', t => {
    const input = `
import { define } from 'microtags'
function renderEl () { return '<p>hi</p>' }
const El = define('my-el')
    .render(() => renderEl())
    .setup(() => {})
console.log(El)
`
    const result = transform(input, { cascade: true })
    t.ok(!hasTopLevelDeclaration(result.code, 'renderEl'),
        'function used only in render is removed')
})

test('cascade: top-level class removed', t => {
    const input = `
import { define } from 'microtags'
class Tpl { run () { return '<p>hi</p>' } }
const El = define('my-el')
    .render(() => new Tpl().run())
    .setup(() => {})
console.log(El)
`
    const result = transform(input, { cascade: true })
    t.ok(!hasTopLevelDeclaration(result.code, 'Tpl'),
        'class used only in render is removed')
})

test('cascade: transitive dead declaration removed', t => {
    const input = `
import { define } from 'microtags'
const helper = () => 'hi'
const tpl = helper()
const El = define('my-el')
    .render(() => tpl)
    .setup(() => {})
console.log(El)
`
    const result = transform(input, { cascade: true })
    t.ok(!hasTopLevelDeclaration(result.code, 'tpl'),
        'tpl removed on first pass')
    t.ok(!hasTopLevelDeclaration(result.code, 'helper'),
        'helper removed on second pass (cascade)')
})

test('cascade: side-effect import preserved', t => {
    const input = `
import { define } from 'microtags'
import './side-effect.js'
const tpl = '<p>hi</p>'
const El = define('my-el')
    .render(() => tpl)
    .setup(() => {})
console.log(El)
`
    const result = transform(input, { cascade: true })
    t.ok(hasImportFrom(result.code, './side-effect.js'),
        'side-effect import remains')
})

test('cascade: exported declaration preserved', t => {
    const input = `
import { define } from 'microtags'
export const tpl = '<p>hi</p>'
const El = define('my-el')
    .render(() => tpl)
    .setup(() => {})
console.log(El)
`
    const result = transform(input, { cascade: true })
    t.ok(hasTopLevelDeclaration(result.code, 'tpl'),
        'exported const remains even with no refs')
})

test('cascade: declaration used by setup remains', t => {
    const input = `
import { define } from 'microtags'
const shared = 'hello'
const El = define('my-el')
    .render(() => shared)
    .setup(() => { console.log(shared) })
console.log(El)
`
    const result = transform(input, { cascade: true })
    t.ok(hasTopLevelDeclaration(result.code, 'shared'),
        'declaration used in setup remains')
})

test('cascade: line count preserved', t => {
    const input = `import { define } from 'microtags'
import { html } from 'microtags/htm'
const helper = () => 'hi'
const tpl = helper()
const El = define('my-el')
    .render(() => {
        return html\`<p>\${tpl}</p>\`
    })
    .setup(() => {})
console.log(El)
`
    const result = transform(input, { cascade: true })
    const inputLines = input.split('\n').length
    const outputLines = result.code.split('\n').length
    t.equal(outputLines, inputLines,
        'line count preserved after cascade')
})

// `imported` is the import clause under test. The render link is
// stripped, so a binding used only in `render` is dead.
function moduleImporting (
    imported:string, uses:{ render:string, setup:string }
):string {
    return `import { define } from 'microtags'
import ${imported} from './format.js'
const El = define('my-el')
    .render(() => ${uses.render})
    .setup(() => { ${uses.setup} })
console.log(El)
`
}

test('cascade: live default beside dead named bindings', t => {
    const input = moduleImporting('format, { serverOnly, other }', {
        render: 'serverOnly(other)',
        setup: "format('x')",
    })
    const { code } = transform(input, { cascade: true })
    t.equal(defaultImportOf(code, './format.js'), 'format',
        'the default import stays')
    t.ok(!hasImportSpecifier(code, 'serverOnly'), 'serverOnly is removed')
    t.ok(!hasImportSpecifier(code, 'other'), 'other is removed')
    t.equal(syntaxErrorsIn(code), 0, 'the output parses')
})

test('cascade: trimming named bindings keeps the line count', t => {
    const input = moduleImporting('format, {\n    serverOnly,\n    other\n}', {
        render: 'serverOnly(other)',
        setup: "format('x')",
    })
    const { code } = transform(input, { cascade: true })
    t.equal(defaultImportOf(code, './format.js'), 'format',
        'the default import stays')
    t.ok(!hasImportSpecifier(code, 'serverOnly'), 'serverOnly is removed')
    t.equal(code.split('\n').length, input.split('\n').length,
        'line count is preserved')
    t.equal(syntaxErrorsIn(code), 0, 'the output parses')
})

// Named imports in which only `live` (and `last`) are used by `setup`.
// Each lists the names cascade must leave.
const TRIMMED_IMPORTS:Record<string, string[]> = {
    '{live, a, b}': ['live'],
    '{live,a,b}': ['live'],
    '{live, a, b,}': ['live'],
    '{live, a, b, c}': ['live'],
    'd, {live, a, b}': ['live'],
    '{a, b, live}': ['live'],
    '{a, live, b, c}': ['live'],
    '{live, a, b, last}': ['live', 'last'],
    '{a, live, b, last, c}': ['live', 'last'],
    '{live, x as a, type b}': ['live'],
    '{\n    live,\n    a,\n    b\n}': ['live'],
    '{live,\n    a,\n    b}': ['live'],
    '{live, a /* one */, b /* two */}': ['live'],
}

test('cascade: dead names are trimmed wherever they stand', t => {
    for (const [imported, names] of Object.entries(TRIMMED_IMPORTS)) {
        const input = moduleImporting(imported, {
            render: 'a(b, c, d)',
            setup: `use(${names})`,
        })
        const { code } = transform(input, { cascade: true })
        const label = JSON.stringify(imported)
        t.equal(syntaxErrorsIn(code), 0, `${label}: the output parses`)
        const nb = importClauseOf(code, './format.js')?.namedBindings
        t.deepEqual(
            nb && ts.isNamedImports(nb) ?
                nb.elements.map(el => el.name.text) :
                [],
            names,
            `${label}: the live names stay`
        )
        t.equal(code.split('\n').length, input.split('\n').length,
            `${label}: line count is preserved`)
    }
})

test('cascade: dead default and dead named bindings are removed', t => {
    const input = moduleImporting('format, { serverOnly }', {
        render: 'format(serverOnly)',
        setup: '',
    })
    const { code } = transform(input, { cascade: true })
    t.ok(!hasImportFrom(code, './format.js'), 'the import is removed')
})

test('cascade: dead default beside a live namespace binding', t => {
    const input = moduleImporting('d, * as ns', {
        render: 'd()',
        setup: 'ns.format()',
    })
    const { code } = transform(input, { cascade: true })
    t.equal(namespaceImportOf(code, './format.js'), 'ns',
        'the namespace import stays')
    t.equal(syntaxErrorsIn(code), 0, 'the output parses')
})

test('cascade: live default beside a dead namespace binding', t => {
    const input = moduleImporting('d,\n    * as ns', {
        render: 'ns.format()',
        setup: 'd()',
    })
    const { code } = transform(input, { cascade: true })
    t.equal(defaultImportOf(code, './format.js'), 'd',
        'the default import stays')
    t.equal(namespaceImportOf(code, './format.js'), undefined,
        'the namespace binding is removed')
    t.equal(syntaxErrorsIn(code), 0, 'the output parses')
    t.equal(code.split('\n').length, input.split('\n').length,
        'line count is preserved')
})

test('cascade: live default and namespace bindings stay', t => {
    const input = moduleImporting('d, * as ns', {
        render: 'd()',
        setup: 'd(ns)',
    })
    const { code } = transform(input, { cascade: true })
    t.ok(code.includes("import d, * as ns from './format.js'"),
        'the import stays as written')
})

test('cascade: dead default and namespace bindings are removed', t => {
    const input = moduleImporting('d, * as ns', {
        render: 'd(ns)',
        setup: '',
    })
    const { code } = transform(input, { cascade: true })
    t.ok(!hasImportFrom(code, './format.js'), 'the import is removed')
})

test('cascade off: default and namespace imports remain', t => {
    const imports = [
        'format, { serverOnly }',
        'format, {\n    serverOnly\n}',
        'format, * as serverOnly',
    ]
    const uses = [
        { render: 'serverOnly', setup: 'format()' },
        { render: 'format()', setup: 'serverOnly' },
        { render: 'format(serverOnly)', setup: '' },
        { render: '1', setup: 'format(serverOnly)' },
    ]
    for (const imported of imports) {
        for (const use of uses) {
            const { code } = transform(moduleImporting(imported, use))
            t.ok(code.includes(`import ${imported} from './format.js'`),
                'the import stays as written')
        }
    }
})

test('cascade off: dead imports remain', t => {
    const input = `
import { define } from 'microtags'
import { html } from 'microtags/htm'
const El = define('my-el')
    .render(() => html\`<p>hi</p>\`)
    .setup(() => {})
console.log(El)
`
    const result = transform(input)
    t.ok(hasImportFrom(result.code, 'microtags/htm'),
        'import remains without cascade')
})

const SUPPORT = 'microtags/render-support'

function countImportsFrom (code:string, moduleSpecifier:string):number {
    const sf = ts.createSourceFile(
        'test.ts', code, ts.ScriptTarget.Latest, true
    )
    return sf.statements.filter(node =>
        ts.isImportDeclaration(node) &&
        ts.isStringLiteral(node.moduleSpecifier) &&
        node.moduleSpecifier.text === moduleSpecifier
    ).length
}

const keptInput = `import { define } from 'microtags'
import { html } from 'microtags/htm'
const tpl = '<p>hi</p>'
const El = define('my-el')
    .render(() => html\`\${tpl}\`, { client: true })
    .setup(() => {})
console.log(El)
`

const strippedInput = `import { define } from 'microtags'
import { html } from 'microtags/htm'
const tpl = '<p>hi</p>'
const El = define('my-el')
    .render(() => html\`\${tpl}\`)
    .setup(() => {})
console.log(El)
`

test('support: a kept render link adds one support import', t => {
    const once = transform(keptInput).code
    t.equal(countImportsFrom(once, SUPPORT), 1,
        'one support import after the first transform')
    const twice = transform(once).code
    t.equal(countImportsFrom(twice, SUPPORT), 1,
        'still one support import after a second transform')
})

test('support: a link kept by tag name adds the import', t => {
    const code = transform(strippedInput, { keep: ['my-el'] }).code
    t.equal(countImportsFrom(code, SUPPORT), 1, 'support import added')
})

test('support: kept link under cascade keeps the import', t => {
    const code = transform(keptInput, { cascade: true }).code
    t.equal(countImportsFrom(code, SUPPORT), 1, 'support import added')
    const again = transform(code, { cascade: true }).code
    t.equal(countImportsFrom(again, SUPPORT), 1, 'no second import')
})

test('support: the import does not shift existing lines', t => {
    const code = transform(keptInput).code
    const inLines = keptInput.split('\n')
    const outLines = code.split('\n')
    t.deepEqual(outLines.slice(0, inLines.length - 1),
        inLines.slice(0, -1), 'original lines are unchanged')
})

test('support: all links stripped adds no support import', t => {
    const code = transform(strippedInput).code
    t.equal(countImportsFrom(code, SUPPORT), 0, 'no support import')
    const cascaded = transform(strippedInput, { cascade: true }).code
    t.equal(countImportsFrom(cascaded, SUPPORT), 0,
        'no support import after cascade')
})

const unusedSupport = "import { register } from 'microtags/render-support'\n"

test('support: an unused import cascade removes is put back', t => {
    const code = transform(unusedSupport + keptInput, {
        cascade: true,
    }).code
    t.equal(countImportsFrom(code, SUPPORT), 1, 'one support import')
    const again = transform(code, { cascade: true }).code
    t.equal(countImportsFrom(again, SUPPORT), 1, 'no second import')
})

test('support: no line moves when cascade removes the import', t => {
    const code = transform(unusedSupport + keptInput, {
        cascade: true,
    }).code
    // The removed import leaves an empty line in its place.
    t.equal(code, `\n${keptInput}\nimport '${SUPPORT}'\n`,
        'the import is appended after the lines of the source')
})

test('support: without cascade an unused import is enough', t => {
    const input = unusedSupport + keptInput
    t.equal(transform(input).code, input, 'the source is unchanged')
})

test('support: an import that setup uses is enough', t => {
    const input = unusedSupport +
        keptInput.replace('.setup(() => {})', '.setup(() => { register() })')
    const code = transform(input, { cascade: true }).code
    t.equal(code, input, 'the source is unchanged')
    t.equal(countImportsFrom(code, SUPPORT), 1, 'one support import')
})

// Bundlers erase these, so none of them loads the module.
const TYPE_ONLY_IMPORTS = [
    'import type { renderParts }',
    'import type * as support',
    'import { type renderParts }',
    'import { type renderParts, type register }',
]

test('support: a type-only import is not enough', t => {
    for (const imported of TYPE_ONLY_IMPORTS) {
        const input = `${imported} from '${SUPPORT}'\n${keptInput}`
        const { code } = transform(input)
        t.equal(code, `${input}\nimport '${SUPPORT}'\n`,
            `the import is appended beside ${imported}`)
        t.equal(transform(code).code, code, 'no second import')
    }
})

test('support: a type-only import still in use is not enough', t => {
    const input = `import type { renderParts } from '${SUPPORT}'
${keptInput}export type Parts = typeof renderParts
`
    const { code } = transform(input, { cascade: true })
    t.equal(code, `${input}\nimport '${SUPPORT}'\n`,
        'the import is appended')
})

test('support: a value beside a type in one import is enough', t => {
    const input = "import { type renderParts, register } from '" +
        `${SUPPORT}'\n${keptInput}`
    t.equal(transform(input).code, input, 'the source is unchanged')
})

test('support: stripped links do not put the import back', t => {
    const code = transform(unusedSupport + strippedInput, {
        cascade: true,
    }).code
    t.equal(countImportsFrom(code, SUPPORT), 0, 'no support import')
})

const deadKept = `const Dead = define('x-dead')
    .render(() => '', { client: true })
    .setup(() => {})
`

test('support: no import when cascade removes the only kept link', t => {
    const input = "import { define } from 'microtags'\n" +
        `${deadKept}export const x = 1\n`
    const { code } = transform(input, { cascade: true })
    t.ok(!hasTopLevelDeclaration(code, 'Dead'), 'the component is removed')
    t.equal(countImportsFrom(code, SUPPORT), 0, 'no support import')
    t.equal(countImportsFrom(transform(input).code, SUPPORT), 1,
        'the link stays with cascade off, and so does its import')
})

test('support: one kept link left after cascade adds the import', t => {
    const { code } = transform(keptInput + deadKept, { cascade: true })
    t.ok(!hasTopLevelDeclaration(code, 'Dead'), 'the dead one is removed')
    t.equal(countImportsFrom(code, SUPPORT), 1, 'one support import')
})

test('support: a module with no define adds no import', t => {
    const code = transform('export const x = 1\n').code
    t.equal(countImportsFrom(code, SUPPORT), 0, 'no support import')
})

/**
 * Bundle the build entry from source in the given format, with
 * typescript left external, and run it with node in `cwd`.
 * Returns stderr.
 */
function loadEntry (format:'esm'|'cjs', cwd:string):string {
    const code = spawnSync('npx', [
        'esbuild', 'src/build.ts', '--bundle', '--platform=node',
        '--packages=external', `--format=${format}`,
    ], { encoding: 'utf8' }).stdout
    const args = format === 'esm' ? ['--input-type=module'] : []
    const result = spawnSync('node', args, {
        input: code,
        cwd,
        encoding: 'utf8',
    })
    return result.stderr
}

test('loading without require explains the built form', t => {
    const stderr = loadEntry('esm', process.cwd())
    t.ok(/require/.test(stderr) && /built/.test(stderr),
        'error mentions require and the built form')
    t.ok(!/peer dependency/.test(stderr),
        'error does not claim typescript is missing')
})

test('typescript that does not resolve gives the peer message', t => {
    const stderr = loadEntry('cjs', mkdtempSync(resolve(tmpdir(), 'mt-')))
    t.ok(/peer dependency/.test(stderr),
        'error says typescript is a missing peer dependency')
})

// -- form-associated: transform strips render from chains --

test('strip: .formAssociated() before .render() is stripped', t => {
    const input = `
import { define } from 'microtags'
const El = define('my-fa')
    .formAssociated()
    .render(() => '<p>hi</p>')
    .setup(() => {})
`
    const result = transform(input)
    t.ok(!hasRenderInDefineChain(result.code),
        'no .render() after transform')
    t.ok(result.code.includes('.formAssociated('),
        'formAssociated call preserved')
    t.ok(result.code.includes('.setup('),
        'setup call preserved')
})

test('strip: .render() before .formAssociated() is stripped', t => {
    const input = `
import { define } from 'microtags'
const El = define('my-fa2')
    .render(() => '<p>hi</p>')
    .formAssociated()
    .setup(() => {})
`
    const result = transform(input)
    t.ok(!hasRenderInDefineChain(result.code),
        'no .render() after transform')
    t.ok(result.code.includes('.formAssociated('),
        'formAssociated call preserved')
    t.ok(result.code.includes('.setup('),
        'setup call preserved')
})

test('a vite config importing source does not blame typescript', t => {
    const result = spawnSync('npx', [
        'vite', 'build', '--config',
        'test/fixtures/vite-config-src/vite.config.ts',
    ], { encoding: 'utf8' })
    const output = result.stdout + result.stderr
    t.ok(result.status !== 0, 'the config fails to load')
    t.ok(/built form/.test(output), 'error points at the built form')
    t.ok(!/peer dependency/.test(output),
        'error does not claim typescript is missing')
})
