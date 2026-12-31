import htm from 'htm'
// Registers the server render support module, so `render` statics work.
import './render-support.js'
import { isSignal, read } from './brand.js'
import type { MicrotagElementClass } from './builders.js'
import type { PropDef } from './types.js'

const _esc:Record<string, string> = {
    '&': '&amp;',
    '"': '&quot;',
    "'": '&#39;',
    '<': '&lt;',
    '>': '&gt;',
}

function _escHtml (s:string):string {
    return s.replace(/[&"'<>]/g, c => _esc[c])
}

const VOID = new Set([
    'area', 'base', 'br', 'col', 'embed', 'hr',
    'img', 'input', 'link', 'meta', 'param',
    'source', 'track', 'wbr',
])

// htm does not know void tags, so an unclosed one takes everything
// after it as children. Fail loudly instead of dropping them.
function _checkVoid (type:unknown, children:unknown[]):void {
    if (typeof type === 'string' && VOID.has(type) && children.length) {
        throw new Error(
            `<${type}> has children: an unclosed void element ` +
            `swallows what follows it. Write it as <${type} />.`
        )
    }
}

// Any other tag name could change the shape of the opening tag. In the
// browser, `createElement` is what throws for such a name.
const _TAG = /^[a-z][^\s/>]*$/i

function _checkTag (type:unknown):void {
    if (typeof type === 'string' && !_TAG.test(type)) {
        throw new Error(`Invalid tag name: "${type}"`)
    }
}

// Brands markup across package copies, where `instanceof` fails.
const _M = Symbol.for('microtags.markup')

/**
 * Opaque, trusted output of the templater. Convert it with `String(m)`
 * to get the HTML. Interpolating markup into `html` never escapes it.
 */
export class Markup {
    readonly _v:string
    constructor (v:string) { this._v = v }
    toString ():string { return this._v }
}

// on the prototype, so the brand stays out of the declared type
(Markup.prototype as unknown as Record<symbol, boolean>)[_M] = true

function _isMarkup (v:unknown):v is Markup {
    return v != null && (v as Record<symbol, unknown>)[_M] === true
}

// An interpolated string, escaped for markup. Components receive the
// original text as a prop, so their own serializer escapes it once.
class _Escaped extends Markup {
    readonly _raw:string
    constructor (raw:string) {
        super(_escHtml(raw))
        this._raw = raw
    }
}

/**
 * Mark a string as trusted HTML, so `html` inserts it without
 * escaping. Never pass it user input.
 *
 * @param s An HTML string.
 */
export function raw (s:string):Markup {
    return new Markup(s)
}

function _isMicrotag (
    t:unknown
):t is MicrotagElementClass<Record<string, PropDef>> {
    return (
        typeof t === 'function' &&
        'TAG' in t &&
        'render' in t &&
        'props' in t
    )
}

// Comment markers around a reactive region, so the browser can find it.
// Component children open with their own marker, so the browser can
// tell them from regions in the component's own render.
const _OPEN = '<!--[-->'
const _KIDS = '<!--[c-->'
const _CLOSE = '<!--]-->'

// A signal or function in child position is evaluated once.
function _region (f:unknown):string {
    return _OPEN + _flatten([read(f)]) + _CLOSE
}

// `htm` passes static template text as a plain string. An interpolated
// string is already `_Escaped`, so a plain one at the top level of the
// children is the author's own text. Never use this on nested values.
function _static (v:unknown):unknown {
    return typeof v === 'string' ? new Markup(v) : v
}

// Children to HTML. A value that is not markup is text, at every depth.
function _flatten (
    children:unknown[]
):string {
    let out = ''
    for (const c of children) {
        if (c == null || c === false) continue
        if (Array.isArray(c)) {
            out += _flatten(c)
        } else if (typeof c === 'function' || isSignal(c)) {
            out += _region(c)
        } else {
            out += _isMarkup(c) ? String(c) : _escHtml(String(c))
        }
    }
    return out
}

// Evaluate a signal or function in a prop or attribute hole, and
// unwrap an interpolated string, so attributes are escaped only once.
function _val (v:unknown):unknown {
    const r = typeof v === 'function' || isSignal(v) ? read(v) : v
    return r instanceof _Escaped ? r._raw : r
}

// A function-valued on<event> prop is a listener, which the browser
// binds. It has no server output.
function _isListener (k:string, v:unknown):boolean {
    return typeof v === 'function' && k.startsWith('on')
}

// A key that is not a valid attribute name, e.g. from a spread of user
// data, is skipped so it cannot break out of the tag. A name that starts
// with `on` is skipped too, so data cannot write an event handler.
const _ATTR = /^(?!on)[a-z_:][-\w:.]*$/i

/**
 * The hyperscript function `html` is built on. Prefer the `html`
 * tagged template. A child that is not markup is text and is escaped;
 * wrap an HTML string in `raw` to write it as markup. Throws when a
 * void tag (such as `input`) has children, and for a tag name that does
 * not start with an ASCII letter or that holds whitespace, `/` or `>`.
 *
 * @param type A tag name, a microtags element class, or a function.
 * @param props Attributes and props, or `null`.
 * @param children Child nodes.
 */
export function h (
    type:string | ((...a:unknown[]) => unknown),
    props:Record<string, unknown> | null,
    ...children:unknown[]
):Markup {
    _checkTag(type)
    _checkVoid(type, children)
    const inner = _flatten(children)

    if (_isMicrotag(type)) {
        const declared = new Set(
            type.props as readonly string[]
        )
        const compProps:Record<string, unknown> = {}
        const attrs:Record<string, string> = {}

        if (props) {
            for (const [k, pv] of Object.entries(props)) {
                if (_isListener(k, pv)) continue
                const own = declared.has(k)
                if (!own && !_ATTR.test(k)) continue
                const v = _val(pv)
                if (own) {
                    compProps[k] = v
                } else if (v === true) {
                    attrs[k] = ''
                } else if (v !== false && v != null) {
                    attrs[k] = String(v)
                }
            }
        }

        const result = type.render(
            compProps as any,
            {
                children: children.length > 0 ?
                    _KIDS + inner + _CLOSE :
                    inner,
                attrs: Object.keys(attrs).length > 0 ?
                    attrs :
                    undefined,
            }
        )
        return new Markup(String(result))
    }

    if (typeof type === 'string') {
        let a = ''
        if (props) {
            for (const [k, pv] of Object.entries(props)) {
                if (!_ATTR.test(k)) continue
                const v = _val(pv)
                if (v === true) {
                    a += ` ${k}`
                } else if (
                    v !== false &&
                    v != null
                ) {
                    a += ` ${k}="${_escHtml(String(v))}"`
                }
            }
        }

        if (VOID.has(type)) {
            return new Markup(`<${type}${a}>`)
        }
        return new Markup(
            `<${type}${a}>${inner}</${type}>`
        )
    }

    return new Markup(inner)
}

// The `h` that `htm` calls: it trusts static template text. Not
// exported, since a direct caller's strings may be data.
const _htm = htm.bind((
    type:Parameters<typeof h>[0],
    props:Record<string, unknown> | null,
    ...children:unknown[]
) => h(type, props, ...children.map(_static)))

/**
 * Tagged template for HTML. Interpolated values are escaped, inside
 * arrays too; markup from `html`, `h` or `raw` is inserted as-is. A
 * microtags element class used as a tag renders through its `render`
 * static. A signal or function in a hole is read once, and `on*`
 * listener props are dropped, since the server output is static.
 *
 * ```ts
 * html`<p class=${cls}>${text}</p>`
 * ```
 *
 * @returns Markup; convert it with `String(m)` for the HTML.
 */
export function html (
    strings:TemplateStringsArray,
    ...values:unknown[]
):Markup {
    const escaped = values.map(v => {
        if (typeof v === 'string') {
            return new _Escaped(v)
        }
        return v
    })
    const result = (_htm as (...a:unknown[]) => unknown)(
        strings, ...escaped
    )
    if (_isMarkup(result)) return result
    // With no enclosing element, `htm` returns the one value itself, or
    // a new array that may hold static text. An array from a hole is
    // data, not one that `htm` made.
    const made = Array.isArray(result) && !escaped.includes(result)
    return new Markup(_flatten((made ? result : [result]).map(_static)))
}
