// `microtags/preact`, browser build. Renders the host tag only: the
// declared props go to the host's prop accessors, mapped events become
// `on<event-name>` listeners, and a per-instance fixed
// `dangerouslySetInnerHTML` keeps Preact out of the host's children.
// Never imports render support. See ADR-010.
import { h, type VNode } from 'preact'
import { useRef } from 'preact/hooks'
import { isSignal } from './brand.js'
import {
    escapeText,
    propValues,
    splitProps,
    type EventMap,
    type PreactComponent,
    type PreactElementClass,
    type ToPreactOptions,
} from './preact-shared.js'

export type {
    DeclaredProps,
    EventMap,
    PassthroughProps,
    PreactComponent,
    PreactElementClass,
    PreactProps,
    TextChildren,
    ToPreactOptions,
} from './preact-shared.js'

interface State {
    /** the host has been committed once (hydrated or mounted) */
    live:boolean
    /** the inner HTML, fixed once the host is live */
    html:string
    /** the joined text children of the render that committed the host */
    text:string
    inner?:{ readonly __html:string }
}

const wrapped = new WeakMap<object, object>()

/**
 * Stand in for a signal in the host's vnode props. `@preact/signals`
 * takes over a DOM prop that is one of its own signals and writes plain
 * values to the host, which would unbind the prop. This carries what a
 * host reads from a bound signal (`brand` and `value`) without the
 * class. One per signal, so a re-render does not rebind.
 */
const hide = (v:unknown):unknown => {
    if (!isSignal(v)) return v
    let w = wrapped.get(v)
    if (!w) {
        w = {
            brand: (v as { brand?:symbol }).brand,
            get value () { return v.value },
        }
        wrapped.set(v, w)
    }
    return w
}

/**
 * Wrap a microtags element class as a Preact component. Preact owns the
 * host and its attributes; the element owns the host's children.
 */
export function toPreact<
    C extends PreactElementClass,
    E extends EventMap = Record<never, never>,
> (El:C, options?:ToPreactOptions<E>):PreactComponent<C, E> {
    const events:EventMap = options?.events ?? {}
    return (props:Record<string, unknown>):VNode<any> => {
        const { own, on, rest, text } = splitProps(El, events, props)
        const s = useRef<State>({ live: false, html: '', text }).current!
        if (!s.live) s.text = text
        else if (text !== s.text) {
            throw new Error(
                `microtags/preact: <${El.TAG}> text children are fixed ` +
                'once rendered. Pass a changing label as a declared prop.'
            )
        }
        const vprops:Record<string, unknown> = { ...rest }
        for (const k in own) vprops[k] = hide(own[k])
        for (const k in on) vprops['on' + k] = on[k]
        // Preact reads `__html` only outside hydration: on a client-only
        // mount (before the ref below runs), when the element's render
        // fills the host. Once live the value never changes, so Preact
        // never writes `innerHTML` over the element's children again.
        vprops.dangerouslySetInnerHTML = s.inner ??= {
            get __html () {
                if (!s.live && El.renderParts) {
                    const extra:Record<string, string> = {}
                    for (const k in rest) {
                        if (rest[k] != null) extra[k] = String(rest[k])
                    }
                    s.html = El.renderParts(
                        propValues(own),
                        { attrs: extra, children: escapeText(s.text) }
                    ).html
                }
                return s.html
            },
        }
        // A fresh ref per render runs on every commit. Preact skips
        // non-function props while hydrating and later skips a value
        // equal to the hydrated one, and it never assigns an `on*`
        // name, so assign any the host lacks.
        vprops.ref = (el:Record<string, unknown>|null) => {
            if (!el) return
            s.live = true
            for (const k in own) {
                const v = vprops[k]
                if (el[k] !== v) el[k] = v
            }
        }
        return h(El.TAG, vprops)
    }
}
