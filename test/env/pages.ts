export interface EnvPage {
    /** Path the page is served at; the name for the command line. */
    path:string
    /** The response's content type. */
    type:string
    /** Further response headers. */
    headers?:Record<string, string>
    /**
     * Name of the page's own body and script, `<name>.html` and
     * `<name>.ts`. Its nodes are not compared with the baseline's.
     * Without it the page gets `page.html` and `checks.ts`.
     */
    fixture?:string
    /**
     * Errors and violations this page must produce. Each is matched
     * against the lines the runner collects (`pageerror: ...`,
     * `console.error: ...`, `violation: ...`). Any line that none of
     * them matches fails the page, and so does one that matches nothing.
     */
    expected?:RegExp[]
    /**
     * Markup placed at the start of the body, outside every case's root.
     * It must be well-formed XML, since the body is also served as XML.
     */
    prelude?:string
    /**
     * JavaScript expression that must be `true` in the page once it has
     * finished. It proves that a hostile setup took effect.
     */
    holds?:string
    /** Script run before the page's own, to break it on purpose. */
    init?:string
    /** Milliseconds the page has to finish. */
    timeout?:number
}

const HTML = 'text/html; charset=utf-8'
const XHTML = 'application/xhtml+xml; charset=utf-8'

const REQUIRE_TT = "require-trusted-types-for 'script'"

const FORBID_NAME = {
    'content-security-policy': `${REQUIRE_TT}; trusted-types other`,
}

/** Every member of `document` that a named element took from microtags. */
const MEMBERS = [
    'implementation',
    'importNode',
    'createElement',
    'createTextNode',
    'createComment',
    'createDocumentFragment',
    'createTreeWalker',
]

/** The first page is the baseline the others are compared with. */
export const PAGES:EnvPage[] = [
    { path: '/plain', type: HTML },
    {
        path: '/trusted-types',
        type: HTML,
        headers: { 'content-security-policy': REQUIRE_TT },
    },
    // without 'allow-duplicates', so a second policy would throw
    {
        path: '/trusted-types-named',
        type: HTML,
        headers: {
            'content-security-policy':
                `${REQUIRE_TT}; trusted-types microtags`,
        },
    },
    { path: '/xhtml', type: XHTML },
    {
        path: '/xhtml-trusted-types',
        type: XHTML,
        headers: { 'content-security-policy': REQUIRE_TT },
    },
    // the policy name is not among those the page allows
    {
        path: '/trusted-types-forbidden',
        type: HTML,
        headers: FORBID_NAME,
        fixture: 'forbidden',
        expected: [
            // both names, in either order
            /^pageerror: (?=.*microtags).*trusted-types/,
            /^console\.error: .*trusted-types other/,
            /^violation: trusted-types .*microtags/,
        ],
    },
    // the same policy, but nothing is parsed (no `raw`), so none is created
    {
        path: '/trusted-types-hydrated',
        type: HTML,
        headers: FORBID_NAME,
        fixture: 'hydrated',
    },
    // each image shadows the member of `document` it is named after
    {
        path: '/named-elements',
        type: HTML,
        prelude: MEMBERS.map(name => `<img name="${name}" />`).join(''),
        holds: `${JSON.stringify(MEMBERS)}.every(name =>
            document[name] instanceof HTMLImageElement)`,
    },
    // an old library left enumerable keys on `Object.prototype`, two of
    // them named like the control properties the templater keeps a record of
    {
        path: '/inherited-keys',
        type: HTML,
        init: `Object.prototype.envNull = null
            Object.prototype.envOne = 1
            Object.prototype.checked = true
            Object.prototype.selected = true`,
        holds: `({}).envNull === null && ({}).envOne === 1 &&
            ({}).checked === true && ({}).selected === true`,
    },
]

const THROW = 'setTimeout(() => { throw new Error("fault") })'
const NO_IMG = { 'content-security-policy': "img-src 'none'" }
const IMG = 'new Image().src = "/blocked.png"'

/** Pages for `faults.ts`, run only when named. */
export const FAULTS:EnvPage[] = [
    // HTTP trims the value, so the response differs from the entry
    { path: '/fault-headers', type: HTML, headers: { 'x-env': ' padded ' } },
    // the header is right, but the browser made another kind of document
    {
        path: '/fault-document-type',
        type: HTML,
        init: `Object.defineProperty(document, 'contentType', {
            value: 'application/xhtml+xml',
        })`,
    },
    // no host is ever upgraded
    {
        path: '/fault-check',
        type: HTML,
        init: 'customElements.define = () => {}',
    },
    // every case holds, but the nodes differ from the baseline's
    {
        path: '/fault-snapshot',
        type: HTML,
        init: `const { define } = customElements
            customElements.define = function (tag, El) {
                define.call(this, tag, El)
                for (const el of document.querySelectorAll(tag)) {
                    el.append('extra')
                }
            }`,
    },
    { path: '/fault-error', type: HTML, init: THROW },
    {
        path: '/fault-violation',
        type: HTML,
        headers: NO_IMG,
        init: IMG,
        // the browser logs a violation too; only the event is undeclared
        expected: [/^console\.error: /],
    },
    {
        path: '/fault-hang',
        type: HTML,
        init: 'window.setTimeout = () => 0',
        timeout: 1000,
    },
    { path: '/fault-expected-missing', type: HTML, expected: [/never/] },
    // no fault: the page does all that its entry declares, and its type is
    // not the baseline's
    {
        path: '/expected',
        type: 'text/html',
        headers: NO_IMG,
        init: `${THROW}; ${IMG}`,
        expected: [
            /^pageerror: fault/,
            /^console\.error: .*img-src/,
            /^violation: img-src/,
        ],
    },
    // an `id` on an `img` shadows nothing, so the setup has no effect
    {
        path: '/fault-condition',
        type: HTML,
        prelude: '<img id="importNode" />',
        holds: "typeof document.importNode !== 'function'",
    },
    // no fault: the prelude is on the page, and in no snapshot
    {
        path: '/condition',
        type: HTML,
        prelude: '<img name="envProbe" />',
        holds: 'document.envProbe instanceof HTMLImageElement',
    },
]
