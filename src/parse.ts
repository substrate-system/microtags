// The Trusted Types policy, made on first use so that a page which parses
// nothing never creates it. Hydration parses only `raw` values.
let policy:any
// An inert HTML document. Its templates use the HTML parser even when the
// page itself is an XML document. Made through a new, empty document: a
// named element on the page can shadow `document.implementation`.
let doc:Document

/**
 * Turn an HTML string into detached nodes owned by the page's document.
 *
 * The only place in the package that assigns an HTML string, so the only
 * one a Trusted Types page has to allow (ADR-018). The policy passes its
 * input through: escaping is the job of the templater and of render
 * functions. This module must import nothing, since core includes it.
 *
 * @throws {Error} If the page's `trusted-types` directive refuses the
 * policy. Nothing is parsed then.
 */
export const parse = (s:string):DocumentFragment => {
    const t = (doc ??= new Document().implementation.createHTMLDocument())
        .createElement('template')
    try {
        policy ??= (globalThis as any).trustedTypes?.createPolicy(
            'microtags',
            { createHTML: (x:string) => x }
        )
    } catch (err) {
        // The browser's error does not name the directive to change
        throw Error('trusted-types microtags: ' + err)
    }
    t.innerHTML = policy ? policy.createHTML(s) : s
    // importNode upgrades defined custom elements synchronously. Taken from
    // the prototype, since a named element can shadow it on `document`.
    return Document.prototype.importNode.call(
        document,
        t.content,
        true
    ) as DocumentFragment
}
