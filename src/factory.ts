import {
    signal,
    effect,
    isSignal,
    asSignal,
    type Callable,
} from './reactivity.js'
import { runAll } from './util.js'
import { parse } from './parse.js'
import { makeSetupContext } from './setup-context.js'
import {
    resolveContextSignal,
    onContextAvailable,
} from './context.js'
import type {
    PropsSignals,
    Signal,
    SetupContext,
    Coercer,
    ContextToken,
    RefDef,
    FormLifecycleHandlers,
    ReadonlySignal,
} from './types.js'

/**
 * Map of prop name to coercer function.
 * The factory accepts coercers exclusively; Standard Schema support is
 * layered on top in the withProps builder (US-005).
 */
export type FactoryProps = Record<string, Coercer<unknown>>

/**
 * The class to extend for custom elements. In the browser this is the
 * real HTMLElement; in Node (e.g. reading `.TAG` for SSR) it falls back
 * to an empty stub so the class can be defined without a DOM. The stub
 * is never instantiated or registered outside the browser.
 */
const HTMLElementBase = typeof HTMLElement !== 'undefined' ?
    HTMLElement :
    (class {} as unknown as typeof HTMLElement)

/** Configuration passed to factory(). */
export interface FactoryConfig<Props extends FactoryProps = FactoryProps> {
    /** Coercer for each observed attribute / prop. */
    props:Props
    /** Attribute names to pass to observedAttributes. */
    observedAttrNames:string[]
    /** Ref definitions keyed by name. */
    refs?:Record<string, RefDef>
    /** Context tokens keyed by name. */
    contexts?:Record<string, ContextToken<unknown>>
    /** Make the host a form-associated custom element. */
    formAssociated?:boolean
    /** Props whose values are written back to the host attribute. */
    reflect?:string[]
    /** Props read from an attribute, then removed from the host. */
    inner?:string[]
    /** Declared event names keyed by event key. */
    events?:Readonly<Record<string, string>>
    /** Setup callback receiving the component context. */
    setup:(ctx:SetupContext<Props, any, any, any>) => object|void
}

/** What core uses of the emitter `microtags/wildcard` registers. */
interface Emitter {
    on:(type:string, handler:unknown) => void
    off:(type:string, handler:unknown) => void
    emit:(type:string, event:Event) => void
}

const refSel = (key:string, def:RefDef) =>
    def.selector ?? `[data-ref="${key}"]`

/**
 * The name a prop's attribute has on `el`. `parse` lower-cases names and
 * an XML document matches them by case, so on an XHTML page a mixed-case
 * prop is lower case in rendered output, and as written in the page.
 */
const attrName = (el:Element, name:string) =>
    el.hasAttribute(name) ? name : name.toLowerCase()

/**
 * Collect resolved DOM refs from within a host element.
 * Throws if any single-ref element is missing.
 */
function collectRefs (
    host:HTMLElement,
    defs:Record<string, RefDef>
):Record<string, Element|Element[]> {
    const result:Record<string, Element|Element[]> = {}
    const missing:string[] = []
    for (const [key, def] of Object.entries(defs)) {
        const sel = refSel(key, def)
        if (def._microtag === 'ref:all') {
            result[key] = [...host.querySelectorAll(sel)]
        } else {
            const el = host.querySelector(sel)
            if (!el) {
                missing.push(key)
            } else {
                result[key] = el
            }
        }
    }
    if (missing.length) {
        throw new Error(
            `${host.tagName}: missing refs: ${missing.join(', ')}`
        )
    }
    return result
}

/**
 * Create an HTMLElement subclass with the microtags lifecycle.
 * The returned class has no Shadow DOM, tracks its own prop signals,
 * and runs setup() on connect / cleanups a microtask after disconnect.
 */
export function factory<Props extends FactoryProps = FactoryProps> (
    config:FactoryConfig<Props>
):typeof HTMLElement {
    const {
        props: propDefs,
        observedAttrNames,
        setup,
        refs: refDefs = {},
        contexts: ctxDefs = {},
        formAssociated: isFormAssociated,
        reflect = [],
        inner = [],
        events,
    } = config

    class MicrotagElement extends HTMLElementBase {
        static get observedAttributes () { return observedAttrNames }

        _props:Record<string, Signal<unknown>> = {}
        // Per prop: the signal it reads when no other one is bound.
        _own:Record<string, Callable<unknown>> = {}
        // Per prop: the external signal assigned to the accessor, if any.
        _bound:Record<string, Callable<ReadonlySignal<unknown>|undefined>> = {}
        _cleanups:(() => void)[] = []
        // Connected and set up, not yet torn down.
        _live = false
        // `declare` emits no field; each reads as undefined until set.
        declare _internals:ElementInternals|undefined
        declare _fh:FormLifecycleHandlers|undefined
        declare _fp:[unknown, string]|undefined
        // Wildcard handlers, from the first `on('*')`; teardown keeps them
        declare _w:Emitter|undefined

        constructor () {
            super()
            if (isFormAssociated) {
                this._internals = this.attachInternals()
            }
            for (const [name, coercer] of Object.entries(propDefs)) {
                const own = this._own[name] = signal(coercer(null))
                const bound = signal<ReadonlySignal<unknown>|undefined>(undefined)
                this._bound[name] = bound
                // Reads go through the bound signal when one is set,
                // so setup's prop signal tracks it. A bound prop is
                // owned by the parent, so writing it here throws.
                this._props[name] = asSignal(((...args:unknown[]) => {
                    const ext = bound()
                    if (!args.length) return ext ? ext.value : own()
                    if (ext) {
                        throw new Error(`${this.localName}: prop "${name}"` +
                            ' is bound and read-only; emit an event instead')
                    }
                    own(args[0])
                }) as Callable<unknown>)
                // Pick up a property set before the upgrade; it
                // shadows the prototype accessor until removed.
                if (Object.prototype.hasOwnProperty.call(this, name)) {
                    const pre = (this as any)[name]
                    delete (this as any)[name]
                    ;(this as any)[name] = pre
                }
            }
        }

        connectedCallback () {
            // Back before the queued teardown ran: this was a move.
            if (this._live) return
            this._live = true
            // Start a fresh cleanup scope for each connection cycle.
            this._cleanups = []

            // Hydrate prop signals from attributes; preserve any
            // programmatically-set value when the attribute is absent.
            for (const [name, coercer] of Object.entries(propDefs)) {
                const attrVal = this.getAttribute(attrName(this, name))
                if (attrVal !== null && !this._bound[name]()) {
                    this._props[name].value = coercer(attrVal)
                }
            }

            const cleanups = this._cleanups
            for (const name of reflect) {
                const coercer = propDefs[name]
                cleanups.push(effect(() => {
                    const v = this._props[name].value
                    const attr = attrName(this, name)
                    if (Object.is(v, coercer(this.getAttribute(attr)))) {
                        return
                    }
                    if (Object.is(v, coercer(null))) {
                        this.removeAttribute(attr)
                    } else {
                        this.setAttribute(attr, v === true ? '' : String(v))
                    }
                }))
            }
            const props = this._props as PropsSignals<Props>

            // Reactive Proxy: reading a key inside a ctx.effect creates
            // a subscription to the provider's alien-signals signal.
            const contexts = new Proxy({} as Record<string, unknown>, {
                get: (_target, key) => {
                    const token = ctxDefs[key as string]
                    return token && resolveContextSignal(this, token)?.value
                },
                has: (_target, key) => key in ctxDefs,
            })

            let setupRan = false
            // Tracks pending-context cancel functions so they are
            // removed from the global registry when setup runs or
            // when the element disconnects.
            const cancelCallbacks:(() => void)[] = []

            const tryRunSetup = ():void => {
                if (setupRan) return
                for (const token of Object.values(ctxDefs)) {
                    if (!resolveContextSignal(this, token)) return
                }
                setupRan = true
                for (const cancel of cancelCallbacks) cancel()

                // A host with a kept render link is filled from its
                // current props before refs resolve: when empty
                // (ADR-011), or when it holds caller content and an
                // `r.one` ref does not resolve (ADR-014). Comments
                // count as content: region markers must survive.
                const rp = (this.constructor as any).renderParts
                const html = this.innerHTML.trim()
                if (rp && (!html || Object.entries(refDefs).some(
                    ([k, d]) => d._microtag !== 'ref:all' &&
                        !this.querySelector(refSel(k, d))
                ))) {
                    const v:any = {}
                    for (const k in propDefs) v[k] = (this as any)[k]
                    const kids = html ? [...this.childNodes] : []
                    // Build the output detached and attach it last, so
                    // a custom element in it connects with the caller's
                    // nodes already in place. The fragment belongs to
                    // this document, so moving them through it fires no
                    // `adoptedCallback`.
                    const f = parse(rp(v, kids[0] && {
                        children: '<template data-mt-children></template>',
                    }).html)
                    f.querySelector('template[data-mt-children]')
                        ?.replaceWith(...kids)
                    this.replaceChildren(f)
                }

                const refs = collectRefs(this, refDefs)
                const ctx = makeSetupContext(
                    this, props, refs, contexts, cleanups, events,
                    this._internals
                )
                const api = setup(ctx)
                if (api) {
                    // Own descriptors go on the instance, shadowing the
                    // prototype; teardown deletes them again.
                    const d = Object.getOwnPropertyDescriptors(api)
                    Object.defineProperties(this, d)
                    cleanups.push(() => {
                        for (const k in d) delete (this as any)[k]
                    })
                }
            }

            // Register pending listeners for any missing contexts.
            for (const token of Object.values(ctxDefs)) {
                if (!resolveContextSignal(this, token)) {
                    const cancel = onContextAvailable(
                        token.id,
                        // The host may have left before the provider came
                        () => { if (this.isConnected) tryRunSetup() }
                    )
                    cancelCallbacks.push(cancel)
                    // Also cancel on disconnect so we don't leak.
                    cleanups.push(cancel)
                }
            }

            tryRunSetup()
        }

        // `attr` is the declared name or its lower-case form, whichever
        // the host holds; everything but the removal uses the declared one.
        attributeChangedCallback (
            attr:string,
            _old:string|null,
            next:string|null
        ) {
            for (const [name, coercer] of Object.entries(propDefs)) {
                if (name.toLowerCase() === attr.toLowerCase()) {
                    const isInner = inner.includes(name)
                    if (next === null && isInner) return
                    if (!this._bound[name]()) {
                        this._props[name].value = coercer(next)
                    }
                    if (isInner) this.removeAttribute(attr)
                }
            }
        }

        // A DOM move (`moveBefore`) keeps the host set up
        connectedMoveCallback () {}

        // The caller owns these listeners, so teardown leaves them.
        // Only the types refuse an undeclared name. A wildcard handler
        // is no DOM listener: `ctx.emit` calls it.
        on (
            name:string,
            handler:EventListenerOrEventListenerObject,
            options?:boolean|AddEventListenerOptions
        ) {
            if (name === '*') {
                if (!this._w) {
                    const make = (globalThis as any)[
                        Symbol.for('microtags.wildcard')
                    ]
                    if (!make) {
                        throw new Error(
                            'microtags: "*" needs "microtags/wildcard"'
                        )
                    }
                    this._w = make() as Emitter
                }
                this._w.on(name, handler)
            } else {
                this.addEventListener(name, handler, options)
            }
        }

        off (
            name:string,
            handler:EventListenerOrEventListenerObject,
            options?:boolean|EventListenerOptions
        ) {
            if (name === '*') {
                this._w?.off(name, handler)
            } else {
                this.removeEventListener(name, handler, options)
            }
        }

        // Teardown waits a microtask, so a host removed and re-inserted
        // in the same tick (`insertBefore` without `moveBefore`) keeps
        // its setup.
        disconnectedCallback () {
            queueMicrotask(() => {
                if (this.isConnected || !this._live) return
                this._live = false
                this._fh = undefined
                this._fp = undefined
                // Snapshot and clear BEFORE running so re-entrant calls
                // are safe and the array is empty after this throws.
                const fns = this._cleanups
                this._cleanups = []
                runAll(fns)
            })
        }
    }

    if (isFormAssociated) {
        Object.defineProperty(MicrotagElement, 'formAssociated', {
            value: true,
        })
        const p = MicrotagElement.prototype as any
        p.formResetCallback = function () {
            this._fh?.reset?.()
        }
        p.formDisabledCallback = function (d:boolean) {
            this._fh?.disabled?.(d)
        }
        p.formAssociatedCallback = function (
            f:HTMLFormElement|null
        ) {
            this._fh?.associated?.(f)
        }
        p.formStateRestoreCallback = function (
            s:unknown, m:string
        ) {
            if (this._fh?.restore) {
                this._fh.restore(s as FormData|string|null, m)
            } else {
                this._fp = [s, m]
            }
        }
    }

    // The one object is on the class and on every host. Set before the
    // accessors, so a prop of this name wins.
    ;(MicrotagElement as any).events =
        (MicrotagElement.prototype as any).events = events

    // One accessor per prop. A signal is bound; anything else, functions
    // included, writes the prop and unbinds it. In that order: an effect
    // follows `own` only once it is unbound, so it sees the new value and
    // never the one `own` held before.
    for (const name of Object.keys(propDefs)) {
        Object.defineProperty(MicrotagElement.prototype, name, {
            get (this:MicrotagElement) { return this._props[name].value },
            set (this:MicrotagElement, v:unknown) {
                if (isSignal(v)) {
                    this._bound[name](v)
                } else {
                    this._own[name](v)
                    this._bound[name](undefined)
                }
            },
            configurable: true,
        })
    }

    return MicrotagElement
}

/**
 * Bind a signal (or computed) to a declared prop of a host, so the prop
 * reads through to it. Same as assigning the signal to the accessor,
 * but typed: the signal's value must match the prop's type.
 */
export const bindProp = <
    H extends HTMLElement,
    K extends Exclude<keyof H, keyof HTMLElement>,
> (
    host:H,
    name:K,
    source:ReadonlySignal<H[K]>
):void => {
    (host as any)[name] = source
}
