import type TypeScript from 'typescript'

declare const require:(id:string) => unknown

let ts:typeof TypeScript
try {
    ts = require('typescript') as typeof TypeScript
} catch (err) {
    // Only a failure to resolve the bare name means typescript is
    // missing. Anything else is a context that cannot `require` it:
    // an ESM bundle without `require`, or a Vite config bundle, which
    // hands `require` a file URL.
    const { code, message } = err as { code?:string, message?:string }
    if (
        code === 'MODULE_NOT_FOUND' &&
        message?.includes("'typescript'")
    ) {
        throw new Error(
            'microtags/build requires "typescript" as a peer dependency. ' +
            'Install it with: npm install --save-dev typescript'
        )
    }
    throw new Error(
        'microtags/build could not load "typescript" because `require` ' +
        'is unavailable or unusable here. Load the entry from its ' +
        'built form (microtags/build, or dist/ in this repo) instead ' +
        'of from source.',
        { cause: err }
    )
}

/** Something the transform could not handle, with its location. */
export interface TransformWarning {
    /**
     * `outside-chain`: a `.render(` call not in a `define` chain.
     * `stripped-static`: `X.render(` after X's render link was
     * stripped. `non-literal-tag`: `define(variable)` with `keep` set.
     */
    kind:'outside-chain'|'stripped-static'|'non-literal-tag'
    /** The `filename` option, when given. */
    file?:string
    /** 1-based line number. */
    line:number
    /** Human-readable description. */
    message:string
}

/** Options for `transform` and the bundler plugins. */
export interface TransformOptions {
    /**
     * Also remove imports and declarations left unreferenced by the
     * stripping, repeating until nothing changes. Default `false`.
     */
    cascade?:boolean
    /** Tag names whose `.render()` link is kept. */
    keep?:string[]
    /** The source file's name, used in warnings. */
    filename?:string
}

/** The output of `transform`. */
export interface TransformResult {
    /** The transformed source. Line numbers match the input. */
    code:string
    /** Calls the transform could not handle. */
    warnings:TransformWarning[]
}

/**
 * Strip `.render()` links from `define` chains, so a client bundle has
 * no server render code. A link is kept when its options are an object
 * literal with `client: true`, or its tag is in `options.keep`. When
 * any link is kept, `import 'microtags/render-support'` is appended.
 *
 * Removed spans become the same number of newlines, so line numbers
 * do not shift. Requires the `typescript` peer dependency.
 *
 * @param code TypeScript or JavaScript source.
 * @param options Keep list, cascade and filename.
 */
export function transform (
    code:string,
    options?:TransformOptions
):TransformResult {
    const keep = options?.keep ?? []
    const filename = options?.filename

    const sf = ts.createSourceFile(
        filename ?? 'input.ts',
        code,
        ts.ScriptTarget.Latest,
        true
    )

    const defineAliases = findDefineAliases(sf)
    const spans:{ start:number, end:number }[] = []
    const strippedBindings:Set<string> = new Set()
    const warnings:TransformWarning[] = []
    let keptLink = false

    function visit (node:TypeScript.Node) {
        if (!ts.isCallExpression(node)) {
            ts.forEachChild(node, visit)
            return
        }

        if (
            ts.isPropertyAccessExpression(node.expression) &&
            node.expression.name.text === 'render'
        ) {
            const receiver = node.expression.expression
            const chainRoot = findChainRoot(receiver)

            if (
                chainRoot &&
                isDefineCall(chainRoot, defineAliases)
            ) {
                const tagName = getDefineLiteralTag(chainRoot)

                if (tagName === null && keep.length > 0) {
                    const line = sf.getLineAndCharacterOfPosition(
                        chainRoot.getStart()
                    ).line + 1
                    warnings.push({
                        kind: 'non-literal-tag',
                        file: filename,
                        line,
                        message:
                            'define() call with non-literal ' +
                            'tag name cannot be matched ' +
                            'by --keep',
                    })
                }

                if (shouldKeep(node, tagName, keep)) {
                    keptLink = true
                    ts.forEachChild(node, visit)
                    return
                }

                const binding = findBindingName(node)
                if (binding) strippedBindings.add(binding)

                spans.push({
                    start: dotPosition(node),
                    end: node.getEnd(),
                })
                return
            }

            const line = sf.getLineAndCharacterOfPosition(
                node.getStart()
            ).line + 1
            warnings.push({
                kind: 'outside-chain',
                file: filename,
                line,
                message:
                    '.render() call outside a define chain',
            })
        }

        ts.forEachChild(node, visit)
    }

    ts.forEachChild(sf, visit)

    spans.sort((a, b) => b.start - a.start)

    let result = code
    for (const span of spans) {
        const removed = result.slice(span.start, span.end)
        const newlines = removed.split('\n').length - 1
        result = result.slice(0, span.start) +
            '\n'.repeat(newlines) +
            result.slice(span.end)
    }

    if (options?.cascade) {
        result = cascadeRemove(result, filename)
    }

    if (keptLink || strippedBindings.size > 0) {
        const resultSf = ts.createSourceFile(
            filename ?? 'input.ts',
            result,
            ts.ScriptTarget.Latest,
            true
        )
        findStrippedStaticCalls(
            resultSf, strippedBindings, warnings, filename
        )

        // A kept render link needs the server render support module at
        // runtime (ADR-009). Both checks read the output, since cascade may
        // have removed the link or the source's own import. Appended so no
        // existing line moves; imports are hoisted, so its position does
        // not matter.
        if (
            keptLink &&
            hasRenderLink(resultSf, defineAliases) &&
            !importsSupport(resultSf)
        ) {
            result += `\nimport '${SUPPORT}'\n`
        }
    }

    return { code: result, warnings }
}

const SUPPORT = 'microtags/render-support'

// Entries whose `define` starts a chain the transform strips. The
// generic entry shares `define` with the default one; only its signal
// engine differs (ADR-013).
const DEFINE_SOURCES = new Set(['microtags', 'microtags/generic'])

// Whether any define chain at or below `node` has a render link.
function hasRenderLink (
    node:TypeScript.Node,
    aliases:Set<string>
):boolean {
    if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === 'render'
    ) {
        const root = findChainRoot(node.expression.expression)
        if (root && isDefineCall(root, aliases)) return true
    }
    return !!ts.forEachChild(node, child => hasRenderLink(child, aliases))
}

// Whether the module loads render support itself. A type-only import
// does not count, since it is erased.
function importsSupport (sf:TypeScript.SourceFile):boolean {
    return sf.statements.some(node =>
        ts.isImportDeclaration(node) &&
        ts.isStringLiteral(node.moduleSpecifier) &&
        node.moduleSpecifier.text === SUPPORT &&
        !isTypeOnly(node.importClause)
    )
}

function isTypeOnly (
    clause:TypeScript.ImportClause|undefined
):boolean {
    if (!clause) return false
    if (clause.isTypeOnly) return true
    const nb = clause.namedBindings
    return !clause.name && !!nb && ts.isNamedImports(nb) &&
        nb.elements.every(el => el.isTypeOnly)
}

function findDefineAliases (
    sf:TypeScript.SourceFile
):Set<string> {
    const aliases = new Set<string>()
    ts.forEachChild(sf, node => {
        if (
            ts.isImportDeclaration(node) &&
            ts.isStringLiteral(node.moduleSpecifier) &&
            DEFINE_SOURCES.has(node.moduleSpecifier.text) &&
            node.importClause?.namedBindings &&
            ts.isNamedImports(
                node.importClause.namedBindings
            )
        ) {
            for (const spec of
                node.importClause.namedBindings.elements
            ) {
                const origName =
                    spec.propertyName?.text ??
                    spec.name.text
                if (origName === 'define') {
                    aliases.add(spec.name.text)
                }
            }
        }
    })
    return aliases
}

function findChainRoot (
    node:TypeScript.Node
):TypeScript.CallExpression | null {
    if (ts.isCallExpression(node)) {
        if (ts.isIdentifier(node.expression)) {
            return node
        }
        if (
            ts.isPropertyAccessExpression(node.expression)
        ) {
            return findChainRoot(
                node.expression.expression
            )
        }
    }
    return null
}

function isDefineCall (
    node:TypeScript.CallExpression,
    aliases:Set<string>
):boolean {
    return ts.isIdentifier(node.expression) &&
        aliases.has(node.expression.text) &&
        !isLocal(node.expression)
}

// Whether a scope between the identifier and the module declares its
// name. The module scope needs no check: a module cannot import a name
// and declare it at the top level too.
function isLocal (id:TypeScript.Identifier):boolean {
    let from:TypeScript.Node = id
    while (!ts.isSourceFile(from.parent)) {
        const scope:TypeScript.Node = from.parent
        if (scopeDeclares(scope, from, id.text)) return true
        from = scope
    }
    return false
}

// Whether `scope` itself declares `name` for code in its child `from`.
function scopeDeclares (
    scope:TypeScript.Node,
    from:TypeScript.Node,
    name:string
):boolean {
    if (ts.isFunctionLike(scope)) {
        // A computed method name is outside the function's own scope.
        return from !== scope.name && (
            scope.parameters.some(p => binds(p.name, name)) ||
            (
                ts.isFunctionExpression(scope) &&
                scope.name?.text === name
            )
        )
    }
    if (ts.isClassExpression(scope)) return scope.name?.text === name
    if (ts.isCatchClause(scope)) {
        const caught = scope.variableDeclaration
        return !!caught && binds(caught.name, name)
    }
    if (
        ts.isForStatement(scope) ||
        ts.isForInStatement(scope) ||
        ts.isForOfStatement(scope)
    ) {
        return listBinds(scope.initializer, name)
    }
    if (ts.isCaseBlock(scope)) {
        return scope.clauses.some(clause =>
            statementsDeclare(clause.statements, name)
        )
    }
    if (ts.isBlock(scope) || ts.isModuleBlock(scope)) {
        return statementsDeclare(scope.statements, name) ||
            (isVarScope(scope) && hasVar(scope, name))
    }
    return false
}

// Whether one of these statements declares `name` in their own block. A
// module is strict code, so a function declaration is block-scoped.
function statementsDeclare (
    statements:readonly TypeScript.Statement[],
    name:string
):boolean {
    return statements.some(node =>
        ts.isVariableStatement(node) ?
            listBinds(node.declarationList, name) :
            (
                ts.isFunctionDeclaration(node) ||
                ts.isClassDeclaration(node)
            ) && node.name?.text === name
    )
}

function listBinds (
    node:TypeScript.Node|undefined,
    name:string
):boolean {
    return !!node && ts.isVariableDeclarationList(node) &&
        node.declarations.some(d => binds(d.name, name))
}

// Whether a block is where the `var`s inside it are hoisted to.
function isVarScope (node:TypeScript.Node):boolean {
    return ts.isModuleBlock(node) || (
        ts.isBlock(node) && (
            ts.isFunctionLike(node.parent) ||
            ts.isClassStaticBlockDeclaration(node.parent)
        )
    )
}

// Whether a `var` at any depth below `node` binds `name`, not counting
// those that belong to a nested function.
function hasVar (node:TypeScript.Node, name:string):boolean {
    return !!ts.forEachChild(node, child => {
        if (isVarScope(child)) return false
        const isVar = ts.isVariableDeclarationList(child) &&
            !(child.flags & ts.NodeFlags.BlockScoped)
        return (isVar && listBinds(child, name)) || hasVar(child, name)
    })
}

// Whether a binding name, destructured or not, binds `name`.
function binds (
    binding:TypeScript.BindingName,
    name:string
):boolean {
    if (ts.isIdentifier(binding)) return binding.text === name
    return binding.elements.some(el =>
        ts.isBindingElement(el) && binds(el.name, name)
    )
}

function getDefineLiteralTag (
    node:TypeScript.CallExpression
):string | null {
    if (
        node.arguments.length > 0 &&
        ts.isStringLiteral(node.arguments[0])
    ) {
        return node.arguments[0].text
    }
    return null
}

function shouldKeep (
    renderCall:TypeScript.CallExpression,
    tagName:string | null,
    keep:string[]
):boolean {
    if (renderCall.arguments.length >= 2) {
        const opts = renderCall.arguments[1]
        if (ts.isObjectLiteralExpression(opts)) {
            for (const prop of opts.properties) {
                if (
                    ts.isPropertyAssignment(prop) &&
                    ts.isIdentifier(prop.name) &&
                    prop.name.text === 'client' &&
                    prop.initializer.kind ===
                        ts.SyntaxKind.TrueKeyword
                ) {
                    return true
                }
            }
        }
    }

    if (tagName !== null && keep.includes(tagName)) {
        return true
    }

    return false
}

function dotPosition (
    renderCall:TypeScript.CallExpression
):number {
    const pa = renderCall
        .expression as TypeScript.PropertyAccessExpression
    return pa.expression.getEnd()
}

function findBindingName (
    node:TypeScript.Node
):string | null {
    let current:TypeScript.Node = node
    while (current.parent) {
        current = current.parent
        if (
            ts.isVariableDeclaration(current) &&
            ts.isIdentifier(current.name)
        ) {
            return current.name.text
        }
    }
    return null
}

function cascadeRemove (
    code:string,
    filename?:string
):string {
    let changed = true
    let result = code
    while (changed) {
        changed = false
        const sf = ts.createSourceFile(
            filename ?? 'input.ts',
            result,
            ts.ScriptTarget.Latest,
            true
        )

        const refs = collectReferences(sf)
        const removeSpans:{
            start:number, end:number
        }[] = []

        ts.forEachChild(sf, node => {
            if (
                ts.isImportDeclaration(node) &&
                node.importClause
            ) {
                if (isExportedNode(node)) return
                const nb = node.importClause.namedBindings
                if (!nb) return
                if (!ts.isNamedImports(nb)) {
                    // An import with only a namespace binding is left.
                    if (
                        node.importClause.name &&
                        !refs.has(nb.name.text)
                    ) {
                        removeSpans.push(deadImportSpan(node, refs))
                    }
                    return
                }
                const isLive = (el:TypeScript.ImportSpecifier) =>
                    refs.has(el.name.text)
                if (nb.elements.every(isLive)) return
                removeSpans.push(...(
                    nb.elements.some(isLive) ?
                        deadSpecifierSpans(nb.elements, isLive) :
                        [deadImportSpan(node, refs)]
                ))
                return
            }

            if (ts.isVariableStatement(node)) {
                if (isExportedNode(node)) return
                const allDead = node
                    .declarationList
                    .declarations
                    .every(d =>
                        ts.isIdentifier(d.name) &&
                        !refs.has(d.name.text)
                    )
                if (allDead) {
                    removeSpans.push({
                        start: node.getStart(),
                        end: node.getEnd(),
                    })
                }
                return
            }

            if (ts.isFunctionDeclaration(node)) {
                if (isExportedNode(node)) return
                if (
                    node.name &&
                    !refs.has(node.name.text)
                ) {
                    removeSpans.push({
                        start: node.getStart(),
                        end: node.getEnd(),
                    })
                }
                return
            }

            if (ts.isClassDeclaration(node)) {
                if (isExportedNode(node)) return
                if (
                    node.name &&
                    !refs.has(node.name.text)
                ) {
                    removeSpans.push({
                        start: node.getStart(),
                        end: node.getEnd(),
                    })
                }
            }
        })

        if (removeSpans.length === 0) break

        changed = true
        removeSpans.sort((a, b) => b.start - a.start)
        for (const span of removeSpans) {
            const removed = result.slice(
                span.start, span.end
            )
            const newlines =
                removed.split('\n').length - 1
            result = result.slice(0, span.start) +
                '\n'.repeat(newlines) +
                result.slice(span.end)
        }
    }

    return result
}

// What to remove from a named import that has a live name. A dead name
// before a live one goes with the comma after it. The dead names after
// the last live one go as a single span, from the comma before them, so
// no two spans share a comma.
function deadSpecifierSpans (
    elements:readonly TypeScript.ImportSpecifier[],
    isLive:(el:TypeScript.ImportSpecifier) => boolean
):{ start:number, end:number }[] {
    const spans:{ start:number, end:number }[] = []
    let lastLive = elements.length - 1
    while (!isLive(elements[lastLive])) lastLive--
    elements.slice(0, lastLive).forEach((el, i) => {
        if (isLive(el)) return
        // The full start of a name is the end of the comma before it.
        spans.push({
            start: el.getStart(),
            end: elements[i + 1].getFullStart(),
        })
    })
    if (lastLive < elements.length - 1) {
        spans.push({
            start: elements[lastLive].getEnd(),
            end: elements[elements.length - 1].getEnd(),
        })
    }
    return spans
}

// What to remove from an import whose named or namespace bindings are
// all dead. A live default keeps the declaration, so the span is then
// the comma after the default through the last of the dead bindings.
function deadImportSpan (
    node:TypeScript.ImportDeclaration,
    refs:Set<string>
):{ start:number, end:number } {
    const name = node.importClause?.name
    const bindings = node.importClause?.namedBindings
    if (name && bindings && refs.has(name.text)) {
        return { start: name.getEnd(), end: bindings.getEnd() }
    }
    return { start: node.getStart(), end: node.getEnd() }
}

function collectReferences (
    sf:TypeScript.SourceFile
):Set<string> {
    const refs = new Set<string>()
    const declared = new Set<string>()

    ts.forEachChild(sf, node => {
        if (ts.isImportDeclaration(node)) {
            if (node.importClause?.name) {
                declared.add(node.importClause.name.text)
            }
            const nb = node.importClause?.namedBindings
            if (nb && ts.isNamespaceImport(nb)) {
                declared.add(nb.name.text)
            } else if (nb) {
                for (const el of nb.elements) {
                    declared.add(el.name.text)
                }
            }
            return
        }
        if (ts.isVariableStatement(node)) {
            for (const d of
                node.declarationList.declarations
            ) {
                if (ts.isIdentifier(d.name)) {
                    declared.add(d.name.text)
                }
            }
        }
        if (
            ts.isFunctionDeclaration(node) && node.name
        ) {
            declared.add(node.name.text)
        }
        if (
            ts.isClassDeclaration(node) && node.name
        ) {
            declared.add(node.name.text)
        }
    })

    function visitRefs (node:TypeScript.Node) {
        if (
            ts.isIdentifier(node) &&
            declared.has(node.text)
        ) {
            const parent = node.parent
            if (
                ts.isImportSpecifier(parent) ||
                (
                    ts.isVariableDeclaration(parent) &&
                    parent.name === node
                ) ||
                (
                    ts.isFunctionDeclaration(parent) &&
                    parent.name === node
                ) ||
                (
                    ts.isClassDeclaration(parent) &&
                    parent.name === node
                )
            ) {
                return
            }
            refs.add(node.text)
        }
        ts.forEachChild(node, visitRefs)
    }

    ts.forEachChild(sf, node => {
        if (ts.isImportDeclaration(node)) return
        visitRefs(node)
    })

    return refs
}

function isExportedNode (
    node:TypeScript.Node
):boolean {
    if (!ts.canHaveModifiers(node)) return false
    const mods = ts.getModifiers(node)
    if (!mods) return false
    return mods.some(
        m => m.kind === ts.SyntaxKind.ExportKeyword
    )
}

function findStrippedStaticCalls (
    sf:TypeScript.SourceFile,
    bindings:Set<string>,
    warnings:TransformWarning[],
    filename?:string
) {
    function visit (node:TypeScript.Node) {
        if (
            ts.isCallExpression(node) &&
            ts.isPropertyAccessExpression(
                node.expression
            ) &&
            node.expression.name.text === 'render' &&
            ts.isIdentifier(
                node.expression.expression
            ) &&
            bindings.has(
                node.expression.expression.text
            )
        ) {
            const line = sf.getLineAndCharacterOfPosition(
                node.getStart()
            ).line + 1
            warnings.push({
                kind: 'stripped-static',
                file: filename,
                line,
                message:
                    `${node.expression.expression.text}` +
                    '.render() called but render ' +
                    'was stripped',
            })
        }
        ts.forEachChild(node, visit)
    }
    ts.forEachChild(sf, visit)
}
