import htm from 'htm'
import {
    effect,
    effectScope,
    untracked,
    isSignal,
    read,
} from './reactivity.js'
import { thunkSignal } from './brand.js'
import type { MicrotagElementClass } from './builders.js'
import { parse } from './parse.js'
import { register } from './render-support.js'
import type { PropDef } from './types.js'

// Browser build of `microtags/htm`, selected by the `browser` export
// condition. `html` describes nodes instead of building a string, and
// `mount` turns that description into DOM with live bindings.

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

type Comp = MicrotagElementClass<Record<string, PropDef>>
type VType = string | Comp | ((...a:unknown[]) => unknown)

interface VNode {
    t:VType
    p:Record<string, unknown> | null
    c:unknown[]
}

// Brands markup across package copies, where `instanceof` fails: `true`
// on markup. The same key holds 1 on a node description that `h` made.
// Data from JSON or a structured clone cannot carry a symbol key, so any
// other object is text. One key is smaller than two.
const _M = Symbol.for('microtags.markup')

/**
 * Opaque, trusted output of the templater. In the browser it describes
 * nodes for `mount`; `String(m)` still yields static HTML.
 */
export class Markup {
    // a node description, or trusted HTML from `raw`
    readonly _n:VNode | unknown[] | null
    readonly _h:string | null
    constructor (n:VNode | unknown[] | null, h:string | null = null) {
        this._n = n
        this._h = h
    }

    toString ():string {
        return this._h ?? _str(this._n)
    }
}

// on the prototype, so the brand stays out of the declared type
(Markup.prototype as unknown as Record<symbol, boolean>)[_M] = true

/**
 * Mark a string as trusted HTML, so `html` inserts it without
 * escaping. Never pass it user input.
 *
 * @param s An HTML string.
 */
export function raw (s:string):Markup {
    return new Markup(null, s)
}

function _isMarkup (c:unknown):c is Markup {
    return c != null && (c as Record<symbol, unknown>)[_M] === true
}

// Check this before reading `t`, `p` or `c` of a child value. Never call
// it with null or undefined.
function _isVNode (c:unknown):c is VNode {
    return !!(c as Record<symbol, unknown>)[_M]
}

function _isMicrotag (t:unknown):t is Comp {
    return typeof t === 'function' && 'TAG' in t && 'props' in t
}

// Such a prop is a listener. Any other value under an `on` name is
// skipped by `_ATTR`, so data cannot write an event handler.
function _isEvent (k:string, v:unknown):boolean {
    return /^on/i.test(k) && typeof v === 'function'
}

// A key that is not a valid attribute name, e.g. from a spread of user
// data, is skipped so it cannot break out of a tag or make
// `setAttribute` throw. So is a name that starts with `on`.
const _ATTR = /^(?!on)[a-z_:][-\w:.]*$/i

// A signal, or a function (a thunk), is reactive.
function _live (v:unknown):boolean {
    return typeof v === 'function' || isSignal(v)
}

function _read (v:unknown):unknown {
    return _live(v) ? untracked(() => read(v)) : v
}

function _renderLink (type:Comp):Comp['render'] {
    if (typeof type.render !== 'function') {
        throw new Error(
            `microtags: cannot create <${type.TAG}> in the browser: its ` +
            'render link was stripped. Keep it with ' +
            '`.render(fn, { client: true })` or the build-time keep list.'
        )
    }
    return type.render
}

// Render a host to HTML: declared props go to the render static as props,
// the rest as extra attributes. Signals and functions are read once. With
// `mark`, non-empty children are marked as a range, as on the server, so
// that they can be bound.
function _render (
    type:Comp,
    p:Record<string, unknown> | null,
    kids:unknown[],
    mark?:boolean
):string {
    const inner = _str(kids, mark)
    const declared = new Set(type.props as readonly string[])
    const compProps:Record<string, unknown> = {}
    const attrs:Record<string, string> = {}
    for (const [k, v] of Object.entries(p ?? {})) {
        if (declared.has(k)) {
            compProps[k] = _read(v)
        } else if (_ATTR.test(k)) {
            const r = _read(v)
            if (r === true) attrs[k] = ''
            else if (r !== false && r != null) attrs[k] = String(r)
        }
    }
    return _renderLink(type)(compProps as any, {
        children: mark && kids.length > 0 ?
            `<!--[c-->${inner}<!--]-->` :
            inner,
        attrs: Object.keys(attrs).length > 0 ? attrs : undefined,
    })
}

// With `mark`, regions and the children of each host in `c` are marked, as
// on the server. `String(m)` leaves markers out.
function _str (c:unknown, mark?:boolean):string {
    if (c == null || c === false) return ''
    if (Array.isArray(c)) return c.map(x => _str(x, mark)).join('')
    if (_isMarkup(c)) return c._n ? _str(c._n, mark) : String(c)
    if (_live(c)) {
        c = _str(_read(c), mark)
        return mark ? `<!--[-->${c}<!--]-->` : c as string
    }
    if (!_isVNode(c)) return _escHtml(String(c))
    const { t, p, c: kids } = c
    if (_isMicrotag(t)) return _render(t, p, kids, mark)
    const inner = _str(kids, mark)
    if (typeof t !== 'string') return inner
    let a = ''
    for (const [k, v] of Object.entries(p ?? {})) {
        if (!_ATTR.test(k)) continue
        const r = _read(v)
        if (r === true) a += ` ${k}`
        else if (r !== false && r != null) {
            a += ` ${k}="${_escHtml(String(r))}"`
        }
    }
    if (VOID.has(t)) return `<${t}${a}>`
    return `<${t}${a}>${inner}</${t}>`
}

/**
 * The hyperscript function `html` is built on. Prefer the `html`
 * tagged template. Throws when a void tag (such as `input`) has
 * children.
 *
 * @param type A tag name, a microtags element class, or a function.
 * @param props Attributes and props, or `null`.
 * @param children Child nodes.
 */
export function h (
    type:VType,
    props:Record<string, unknown> | null,
    ...children:unknown[]
):Markup {
    // htm does not know void tags, so an unclosed one takes everything
    // after it as children. Fail loudly instead of dropping them.
    if (typeof type === 'string' && VOID.has(type) && children.length) {
        throw new Error(
            `<${type}> has children: an unclosed void element ` +
            `swallows what follows it. Write it as <${type} />.`
        )
    }
    return new Markup({ [_M]: 1, t: type, p: props, c: children } as VNode)
}

const _htm = htm.bind(h)

/**
 * Tagged template for HTML. In the browser it returns a description
 * of nodes for `mount`, which binds the reactive parts: a signal or
 * function in a hole updates the DOM when what it reads changes, and an
 * `on*` prop holding a function becomes an event listener (on a host,
 * `on<key>` listens for the event the component declared as `key`). Strings
 * are inserted as text; use `raw` for trusted HTML.
 *
 * ```ts
 * html`<button onclick=${inc}>${count}</button>`
 * ```
 *
 * @returns Markup for `mount`; `String(m)` gives static HTML.
 */
export function html (
    strings:TemplateStringsArray,
    ...values:unknown[]
):Markup {
    const result = (_htm as (...a:unknown[]) => unknown)(
        strings, ...values
    )
    if (_isMarkup(result)) return result
    return new Markup(Array.isArray(result) ? result : [result])
}

// Mounting

// A cleanup. It may return a second step, for after the next morph.
type Off = () => Off | void

// Run the first step of each cleanup, and return the second steps as one.
// Each of those runs even if one throws, as a host's effect may; the first
// error is thrown at the end.
function _off (offs:Off[]):Off {
    const late = offs.splice(0).map(off => off())
    return () => {
        const errs:unknown[] = []
        for (const off of late) {
            try { off?.() } catch (err) { errs.push(err) }
        }
        if (errs.length) throw errs[0]
    }
}

// Per element: the last value each control property was bound to, or on
// a host, a token for the last binding of each prop.
const _bound = new WeakMap<Element, Record<string, unknown>>()

const _rec = (el:Element):Record<string, unknown> => {
    // no prototype: an inherited `checked` is not a bound value
    const rec = _bound.get(el) ?? Object.create(null)
    _bound.set(el, rec)
    return rec
}

// `value`, `checked` and `selected` on form controls are DOM
// properties, written only when the bound value changed, so a
// re-render keeps what the visitor typed and a new value still wins.
function _ctl (el:Element, k:string):boolean {
    return /^(value|checked|selected)$/.test(k) &&
        /^(input|textarea|select|option)$/.test(el.localName)
}

// Write an attribute; with `keep`, only if it does not already match.
function _setAttr (
    el:Element,
    k:string,
    v:unknown,
    keep?:boolean
):void {
    if (_ctl(el, k)) {
        const o = el as unknown as Record<string, unknown>
        const x = k !== 'value' ? !!v : String(v ?? '')
        const rec = _rec(el)
        // adopting: compare with what the server wrote (`defaultValue`
        // and so on; a select has none), so a value the visitor typed
        // before hydration stays when the server value matches
        const d = o['default' + k[0].toUpperCase() + k.slice(1)]
        if (k in rec ? !Object.is(v, rec[k]) : !(keep && (d ?? o[k]) === x)) {
            o[k] = x
        }
        rec[k] = v
        return
    }
    const s = v === false || v == null ?
        null :
        v === true ? '' : String(v)
    // as `setAttribute` does by itself, but only in an HTML document
    if (el instanceof HTMLElement) k = k.toLowerCase()
    if (keep && el.getAttribute(k) === s) return
    if (s === null) el.removeAttribute(k)
    else el.setAttribute(k, s)
}

function _listen (el:Element, type:string, fn:unknown, offs:Off[]):void {
    const handler = fn as EventListener
    el.addEventListener(type, handler)
    offs.push(() => el.removeEventListener(type, handler))
}

// Flatten a child value into the items a range holds: node
// descriptions, regions (functions), parsed raw HTML and text.
function _items (c:unknown, out:unknown[] = []):unknown[] {
    if (c == null || c === false) return out
    if (Array.isArray(c)) {
        for (const x of c) _items(x, out)
    } else if (_isMarkup(c)) {
        // a node description, else HTML (`raw`, or server markup)
        if (c._n) _items(c._n, out)
        else out.push(...parse(String(c)).childNodes)
    } else if (isSignal(c)) {
        // a region, like a function
        out.push(() => c.value)
    } else if (
        _isVNode(c) && typeof c.t !== 'string' && !_isMicrotag(c.t)
    ) {
        _items(c.c, out)
    } else {
        out.push(c)
    }
    return out
}

// Methods of `document` are taken from `Document.prototype` here and
// below: an `<img name="createElement">` on the page shadows the method
// on `document` itself.
function _create (c:unknown, offs:Off[]):Node[] {
    if (c instanceof Node) return [c]
    if (typeof c === 'function') return _region(c as () => unknown, offs)
    if (!_isVNode(c)) {
        return [Document.prototype.createTextNode.call(document, String(c))]
    }
    const { t, p, c: kids } = c
    if (_isMicrotag(t)) return [_createHost(t, p, kids, offs)]
    const el = Document.prototype.createElement.call(document, t as string)
    // children first: a select's value needs its options
    _morph(el, null, null, kids, offs)
    _bindEl(el, p, offs)
    return [el]
}

// Bind attributes and listeners. When adopting, static values are
// left as the server wrote them (a control's is compared like a bound
// one), and a bound value's first run writes only if it differs from
// the attribute already there.
function _bindEl (
    el:Element,
    p:Record<string, unknown> | null,
    offs:Off[],
    adopt?:boolean
):void {
    for (const [k, v] of Object.entries(p ?? {})) {
        if (_isEvent(k, v)) {
            _listen(el, k.slice(2), v, offs)
        } else if (!_ATTR.test(k)) {
            continue
        } else if (_live(v)) {
            let first = adopt
            effect(() => {
                _setAttr(el, k, read(v), first)
                first = false
            })
        } else if (!adopt || _ctl(el, k)) {
            // an adopted control's static value seeds its record
            _setAttr(el, k, v, adopt)
        }
    }
}

// Bind a host's props and listeners, then its caller's children: the
// marked range in its markup, if its render function kept them.
function _bindHost (
    host:Element,
    type:Comp,
    p:Record<string, unknown> | null,
    kids:unknown[],
    offs:Off[],
    adopt?:boolean
):void {
    const declared = new Set(type.props as readonly string[])
    for (const [k, v] of Object.entries(p ?? {})) {
        // like `_isEvent`, but a declared prop such as `OnAir` stays a prop
        if (
            (declared.has(k) ? /^on/ : /^on/i).test(k) &&
            typeof v === 'function'
        ) {
            // own keys only: the name may come from data, and an
            // inherited key is not a declared event; a class built by
            // an older copy of microtags has no `events`
            const x = k.slice(2)
            _listen(host, Object.hasOwn(type.events || {}, x) ?
                (type.events as Record<string, string>)[x] :
                x, v, offs)
        } else if (declared.has(k)) {
            // a signal makes the prop read through to it, and so does
            // a thunk, handed over in a signal's shape
            (host as unknown as Record<string, unknown>)[k] =
                typeof v === 'function' ?
                    thunkSignal(v as () => unknown) :
                    v
            if (_live(v)) {
                // Unbind in the second step, unless a later binding has
                // replaced this one: a region that keeps the host has
                // bound it again by then, so the host's effects never
                // see the prop unbound.
                const rec = _rec(host)
                const id = rec[k] = {}
                offs.push(() => () => {
                    // untracked: a region's effect may be running
                    if (rec[k] === id) {
                        untracked(() => {
                            // the accessor, which a Host API may shadow
                            let v
                            // a thunk may throw once its data is gone
                            try {
                                v = Reflect.get(
                                    host.constructor.prototype, k, host
                                )
                            } catch {}
                            Reflect.set(
                                host.constructor.prototype, k, v, host
                            )
                        })
                    }
                })
            }
        } else if (k === 'key') {
            _setAttr(host, k, _read(v), adopt)
        }
    }
    const r = _range(host)
    if (r) (adopt ? _adopt : _morph)(r[0].parentNode!, ...r, kids, offs)
}

function _createHost (
    type:Comp,
    p:Record<string, unknown> | null,
    kids:unknown[],
    offs:Off[]
):Element {
    let host!:Element
    // A kept component's render static needs the support module.
    register()
    // untracked, here and in `_morph`, so hosts connected by DOM work set
    // up their own effects outside any region
    untracked(() => {
        host = parse(_render(type, p, kids, true)).firstElementChild!
    })
    _bindHost(host, type, p, kids, offs)
    return host
}

// A reactive region: nodes between two comment markers, morphed toward
// the function's new value whenever what it reads changes. Given
// existing markers, the first run adopts the nodes between them.
function _region (
    fn:() => unknown,
    offs:Off[],
    at?:[Node, Node]
):Node[] {
    // the second argument of `map` is the method's `this`
    const [start, end] = at || ['[', ']'].map(
        Document.prototype.createComment,
        document
    )
    const own:Off[] = []
    let adopt = !!at
    const frag = Document.prototype.createDocumentFragment.call(document)
    if (!at) frag.append(start, end)
    effect(() => {
        const v = fn()
        const late = _off(own)
        try {
            (adopt ? _adopt : _morph)(start.parentNode!, start, end, v, own)
        } finally {
            adopt = false
            late()
        }
    })
    offs.push(() => _off(own))
    return Array.from(frag.childNodes)
}

function _key (x:unknown):string | null {
    if (x instanceof Element) return x.getAttribute('key')
    if (_isVNode(x)) {
        const k = x.p?.key
        return k == null ? null : String(_read(k))
    }
    return null
}

// Compared with `localName`, which is lower case in HTML and XML
// documents alike; `tagName` is upper case only in an HTML one.
function _tag (x:VNode):string {
    return (_isMicrotag(x.t) ? x.t.TAG : x.t as string).toLowerCase()
}

// Find a host's children range, opened by its own marker so a region
// in the host's render is not mistaken for it. Skips nested hosts.
function _range (host:Element):[Node, Node] | null {
    const w = Document.prototype.createTreeWalker.call(
        document,
        host,
        NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_COMMENT,
        {
            acceptNode: n => n instanceof Element && n.tagName.includes('-') ?
                NodeFilter.FILTER_REJECT :
                NodeFilter.FILTER_ACCEPT,
        }
    )
    let n:Node | null
    while ((n = w.nextNode())) {
        if (n instanceof Comment && n.data === '[c') {
            const end = _close(n)
            if (end) return [n, end]
        }
    }
    return null
}

// Patch an old node toward a new item, or return null if it cannot be.
function _patch (old:Node, item:unknown, offs:Off[]):Node | null {
    if (typeof item === 'function' || item instanceof Node) return null
    if (!_isVNode(item)) {
        if (old.nodeType !== Node.TEXT_NODE) return null
        const s = String(item)
        if (old.textContent !== s) old.textContent = s
        return old
    }
    const v = item
    // parsed svg may hold a mixed-case tag, such as `clipPath`
    if (
        !(old instanceof Element) ||
        old.localName.toLowerCase() !== _tag(v)
    ) return null
    if (_isMicrotag(v.t)) {
        _bindHost(old, v.t, v.p, v.c, offs)
        return old
    }
    for (const a of old.getAttributeNames()) {
        if (!Object.hasOwn(v.p ?? {}, a)) old.removeAttribute(a)
    }
    _morph(old, null, null, v.c, offs)
    _bindEl(old, v.p, offs)
    return old
}

/**
 * Morph the nodes of `parent` between `start` and `end` (exclusive;
 * null means the edge) toward `value`. Keyed elements are matched by
 * key, the rest by position; unmatched old nodes are removed.
 */
function _morph (
    parent:Node,
    start:Node | null,
    end:Node | null,
    value:unknown,
    offs:Off[]
):void {
    const old:Node[] = []
    for (
        let n = start ? start.nextSibling : parent.firstChild;
        n && n !== end;
        n = n.nextSibling
    ) old.push(n)
    const keyed = new Map<string, Node>()
    const unkeyed:Node[] = []
    for (const n of old) {
        const k = _key(n)
        if (k !== null) keyed.set(k, n)
        else unkeyed.push(n)
    }

    let u = 0
    const nodes:Node[] = []
    const used = new Set<Node>()
    const seen = new Set<string>()
    for (const item of _items(value)) {
        const k = _key(item)
        if (seen.has(k!)) throw new Error('duplicate key ' + k)
        if (k !== null) seen.add(k)
        const cand = k !== null ? keyed.get(k) : unkeyed[u]
        const kept = cand && !used.has(cand) ?
            _patch(cand, item, offs) :
            null
        if (k === null && kept) u++
        if (kept) {
            used.add(kept)
            nodes.push(kept)
        } else {
            nodes.push(..._create(item, offs))
        }
    }

    untracked(() => {
        for (const n of old) {
            if (!used.has(n)) (n as ChildNode).remove()
        }
        // place from the end, moving only nodes out of position
        let ref:Node | null = end
        for (let i = nodes.length - 1; i >= 0; i--) {
            const n = nodes[i]
            if (n.parentNode !== parent || n.nextSibling !== ref) {
                const p = parent as Node & {
                    moveBefore?:(n:Node, r:Node | null) => void
                }
                // kept nodes move when the parent is connected; a
                // missing or throwing moveBefore falls back to insert
                let moved = used.has(n) && parent.isConnected
                if (moved) {
                    try { p.moveBefore!(n, ref) } catch { moved = false }
                }
                if (!moved) parent.insertBefore(n, ref)
            }
            ref = n
        }
    })
}

// The comment closing the region or children range opened by `start`.
function _close (start:Node):Node | null {
    let depth = 0
    for (let s = start.nextSibling; s; s = s.nextSibling) {
        if (!(s instanceof Comment)) continue
        if (s.data === '[' || s.data === '[c') depth++
        else if (s.data === ']' && depth-- === 0) return s
    }
    return null
}

// Next node to adopt: skips whitespace text and comments other than
// region markers.
function _skip (n:Node | null, end:Node | null):Node | null {
    while (n && n !== end && (
        (n instanceof Comment && n.data !== '[') ||
        (n.nodeType === Node.TEXT_NODE && !n.textContent!.trim())
    )) n = n.nextSibling
    return n === end ? null : n
}

/**
 * Bind `value` to the nodes of `parent` between `start` and `end`,
 * which the server rendered from the same markup. Creates no nodes.
 * Hosts are opaque except for their marked children range.
 */
function _adopt (
    parent:Node,
    start:Node | null,
    end:Node | null,
    value:unknown,
    offs:Off[]
):void {
    let n:Node | null = start ? start.nextSibling : parent.firstChild
    for (const item of _items(value)) {
        if (item instanceof Node) {
            // parsed raw HTML: one DOM node per parsed node. Skip only
            // before the span (its first node has no previous sibling
            // in the parsed fragment), and only nodes that could not be
            // that first node.
            if (!item.previousSibling) {
                while (
                    n && n !== end && n.nodeType !== item.nodeType &&
                    _skip(n, end) !== n
                ) n = n.nextSibling
            }
            // a text node only consumes text: one that meets an
            // element was merged into the text before it
            if (n && n !== end && (
                item.nodeType !== 3 || n.nodeType === 3
            )) n = n.nextSibling
            continue
        }
        if (typeof item === 'function') {
            n = _skip(n, end)
            const close = n instanceof Comment ? _close(n) : null
            if (!close) {
                console.warn('microtags: adopt: missing region markers')
                continue
            }
            _region(item as () => unknown, offs, [n!, close])
            n = close.nextSibling
            continue
        }
        if (!_isVNode(item)) {
            if (n && n !== end && n.nodeType === Node.TEXT_NODE) {
                n = n.nextSibling
            }
            continue
        }
        n = _skip(n, end)
        const v = item
        const tag = _tag(v)
        if (!(n instanceof Element) || n.localName !== tag) {
            console.warn(
                `microtags: adopt: expected <${tag}>, ` +
                `found ${n instanceof Element ? `<${n.localName}>` : 'none'}`
            )
            // look ahead for the expected tag, stepping over regions;
            // if none, try the next item against the same node
            let m = n
            while (m && m !== end && (
                !(m instanceof Element) || m.localName !== tag
            )) {
                m = (m instanceof Comment && /^\[c?$/.test(m.data) &&
                    _close(m)) || m
                // a close at `end` means the range is unbalanced
                if (m !== end) m = m.nextSibling
            }
            if (!m || m === end) continue
            n = m
        }
        const el = n as Element
        if (_isMicrotag(v.t)) {
            _bindHost(el, v.t, v.p, v.c, offs, true)
        } else {
            _bindEl(el, v.p, offs, true)
            _adopt(el, null, null, v.c, offs)
        }
        n = n.nextSibling
    }
}

const _mounted = new WeakSet<Element>()

/**
 * Turn markup into DOM inside `container`, binding signals and
 * listeners. Returns a function that stops the bindings and removes
 * the listeners, leaving the DOM in place. A component prop bound to a
 * signal is unbound and keeps its last value.
 */
export function mount (container:Element, markup:Markup):() => void {
    if (_mounted.has(container)) {
        throw new Error('microtags: this container is already mounted')
    }
    _mounted.add(container)
    const offs:Off[] = []
    const stop = effectScope(() => {
        (container.firstChild ? _adopt : _morph)(
            container, null, null, markup, offs
        )
    })
    return () => {
        stop()
        _off(offs)()
    }
}
