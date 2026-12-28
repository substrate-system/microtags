import type { StandardSchemaV1 } from '@standard-schema/spec'
import type { Markup } from './htm.js'
import type { Markup as BrowserMarkup } from './htm.browser.js'
import type {
    PropDef,
    PropType,
    PropertyOnlyProp,
    SetupContext,
    FormAssociatedContext,
    Coercer,
    RefDef,
    SingleRefDef,
    MultipleRefDef,
    RefsMap,
    ContextToken,
    ContextsMap,
    EventName,
    HostEvent,
} from './types.js'
import {
    coerceNumber,
    coerceString,
    coerceBoolean,
    coerceJson,
} from './util.js'
import { factory } from './factory.js'

// The serializer kind is decided here, by coercer identity, so the
// server render support module never compares coercers from another
// copy of the package.
/** How a prop's value is serialized to a host attribute on the server. */
export type PropKind = 'prop-only'|'schema'|'boolean'|'json'|'coercer'

/** Recorded metadata for one declared prop. */
export interface PropMeta {
    /** How the server serializes the prop's value. */
    kind:PropKind;
    /** Converts the prop's attribute string to its value. */
    coercer:Coercer<unknown>;
}

/**
 * What a `render` static hands the server render support module: tag,
 * prop metadata, ref names and the render function. This shape is a
 * contract between package copies; changing it needs a new symbol key.
 */
export interface RenderRecord {
    t:string;
    m:Record<string, PropMeta>;
    r:Record<string, string>;
    f:RenderFn<any, any>;
}

/** Names of the attribute-backed props, the ones a list may name. */
type AttrProps<P> = {
    [K in keyof P & string]:P[K] extends PropertyOnlyProp<any> ? never : K;
}[keyof P & string]

/** Names every host already uses, refused as declared props. */
type ReservedProps = { on?:never; off?:never; events?:never }

/** The DSL object passed to the withProps callback. */
export type PropDSL = {
    /**
     * A number prop, backed by an attribute. The attribute string is
     * parsed with `Number`; a missing or unparseable attribute is
     * `NaN`.
     */
    number():Coercer<number>
    /**
     * A string prop, backed by an attribute. A missing attribute is the
     * empty string.
     */
    string():Coercer<string>
    /**
     * A boolean prop, backed by an attribute. The attribute's presence
     * is `true` (even `attr=""`), its absence is `false`.
     */
    boolean():Coercer<boolean>
    /**
     * A JSON prop, backed by an attribute. A missing or unparseable
     * attribute is `undefined`.
     *
     * @typeParam T The parsed value's type. Not checked at runtime.
     */
    json<T>():Coercer<T | undefined>
    /**
     * A prop validated by a Standard Schema validator (Zod, Valibot,
     * ArkType and so on), backed by an attribute. The raw attribute
     * string is passed to the validator; a value that fails validation
     * is `undefined`. Async validators throw.
     *
     * @param validator A synchronous Standard Schema validator.
     */
    schema<T>(validator:StandardSchemaV1<unknown, T>):StandardSchemaV1<unknown, T>
    /**
     * A property-only prop, with no attribute. Its value is set through
     * the host's property accessor, so it can hold any value (objects,
     * arrays) without serializing to a string.
     *
     * @param initial The value before anything is assigned.
     */
    prop<T>(initial:T):PropertyOnlyProp<T>
}

export const propDSL:PropDSL = {
    number: () => coerceNumber,
    string: () => coerceString,
    boolean: () => coerceBoolean,
    json: <T>() => coerceJson as Coercer<T | undefined>,
    schema: <T>(v:StandardSchemaV1<unknown, T>) => v,
    prop: <T>(initial:T):PropertyOnlyProp<T> => (
        { _microtag: 'prop', initial }
    ),
}

/**
 * DSL object passed to the withRefs callback.
 * Call `r.one()` for a single element or `r.all()` for multiple. Pass a
 * CSS selector to query by it, or omit it to match `[data-ref="<key>"]`.
 *
 * Element typing:
 * - `r.one()` defaults to `HTMLElement`.
 * - `r.one<T>()` sets the type and keeps the `[data-ref]` selector.
 * - `r.one('button')` infers the type from the tag AND queries by that
 *   tag, exactly like `document.querySelector('button')`.
 */
export type RefsDSL = {
    /**
     * A single element ref. Resolves to the first element inside the
     * host matching a tag name, typed from that tag.
     *
     * @param selector A tag name, e.g. `'button'`.
     */
    one<K extends keyof HTMLElementTagNameMap>(
        selector:K
    ):SingleRefDef<HTMLElementTagNameMap[K]>
    /**
     * A single element ref. Resolves to the first element inside the
     * host matching `selector`, or `[data-ref="<key>"]` when it is
     * omitted.
     *
     * @param selector Optional CSS selector.
     */
    one<T extends HTMLElement = HTMLElement>(selector?:string):SingleRefDef<T>

    /**
     * A multiple element ref. Resolves to an array of every element
     * inside the host matching a tag name, typed from that tag.
     *
     * @param selector A tag name, e.g. `'li'`.
     */
    all<K extends keyof HTMLElementTagNameMap>(
        selector:K
    ):MultipleRefDef<HTMLElementTagNameMap[K]>
    /**
     * A multiple element ref. Resolves to an array of every element
     * inside the host matching `selector`, or `[data-ref="<key>"]` when
     * it is omitted.
     *
     * @param selector Optional CSS selector.
     */
    all<T extends HTMLElement = HTMLElement>(selector?:string):MultipleRefDef<T>
}

export const refsDSL:RefsDSL = {
    one: ((selector?:string):SingleRefDef => (
        { _microtag: 'ref:one', selector }
    )) as RefsDSL['one'],
    all: ((selector?:string):MultipleRefDef => (
        { _microtag: 'ref:all', selector }
    )) as RefsDSL['all'],
}

/**
 * DSL object passed to the withContexts callback.
 * Currently a no-op placeholder; the user references imported
 * context tokens directly in the returned record.
 */
export type ContextDSL = Record<never, never>
const contextDSL:ContextDSL = {}

/**
 * DSL function passed to the withEvents callback. `e<Detail>()` declares
 * an event whose `detail` has that type; `e()` declares one with no
 * detail, which is `null` on the event. It exists for its type: only
 * the keys of the returned record are read. Two signatures, because one
 * with a default would infer `Detail` from the callback's return type.
 */
export type EventsDSL = {
    ():EventName<null>
    <Detail>():EventName<Detail>
}

/**
 * Maps each declared ref key to its own name as a string literal. Exposed
 * as the static `refs` on a registered element so server-rendered templates
 * can fill in `data-ref` values without hardcoding the names, e.g.
 * `data-ref="${MyCounter.refs.dec}"`.
 */
export type RefNames<RefDefs extends Record<string, RefDef>> = {
    readonly [K in keyof RefDefs]:K & string
}

/** Plain values for props (not signals) in the render context. */
export type RenderProps<Defs extends Record<string, PropDef>> = {
    [K in keyof Defs]:PropType<Defs[K]>
}

/** The argument passed to a component's render function. */
export interface RenderContext<
    Props extends Record<string, PropDef> = Record<never, never>,
    RefDefs extends Record<string, RefDef> = Record<never, never>,
> {
    /** Plain values (not signals) for each declared prop. */
    props:RenderProps<Props>
    /**
     * The declared ref names, for `data-ref` values:
     * `data-ref=${ctx.refs.button}`.
     */
    refs:RefNames<RefDefs>
    /** The component's tag name. */
    TAG:string
    /** Serialized HTML for the host's children, or the empty string. */
    children:string
    /**
     * Extra host attributes that are not declared props, unescaped.
     * They are already written on the host tag.
     */
    attrs:Record<string, string>
}

/**
 * A component's render function. Returns the host's inner HTML, either
 * as a string or as markup from `microtags/htm`. It runs on the server,
 * and in the browser for a class that kept its render link.
 */
export type RenderFn<
    Props extends Record<string, PropDef> = Record<never, never>,
    RefDefs extends Record<string, RefDef> = Record<never, never>,
> = (
    ctx:RenderContext<Props, RefDefs>
) => string | Markup | BrowserMarkup

/** Options for the builder's `.render()`. */
export interface RenderOptions {
    /**
     * Keep the render function in the client bundle when the build
     * transform (`microbuild`, or the esbuild/vite plugin) strips
     * render links. Must be written as an object literal.
     */
    client?:boolean
}

/**
 * The `render` static on a class with a render link. Returns the full
 * host tag as an HTML string: the host attributes from the props and
 * `options.attrs`, around the render function's output.
 *
 * Throws unless `microtags/render-support` has been imported.
 */
export type StaticRenderFn<
    Props extends Record<string, PropDef>,
> = (
    props:RenderProps<Props>,
    options?:{ children?:string; attrs?:Record<string, string> }
) => string

/**
 * A component's server render as parts: the host tag name, its
 * serialized host attributes (declared props first, then extra attrs,
 * unescaped; a true boolean is the empty string) and the inner HTML.
 */
export interface RenderParts {
    tag:string
    attrs:Record<string, string>
    html:string
}

/**
 * The `renderParts` static on a class with a render link. Like the
 * `render` static, but returns the tag, attributes and inner HTML
 * separately instead of one string.
 *
 * Throws unless `microtags/render-support` has been imported.
 */
export type StaticRenderPartsFn<
    Props extends Record<string, PropDef>,
> = (
    props:RenderProps<Props>,
    options?:{ children?:string; attrs?:Record<string, string> }
) => RenderParts

/** The type of an `events` object: each key's declared name. */
type EventsMap = Record<string, EventName<unknown>>

/** A handler for `on` and `off`: a function or a listener object. */
type HostHandler<Host, Detail> =
    | ((event:HostEvent<Host, Detail>) => void)
    | { handleEvent(event:HostEvent<Host, Detail>):void }

/** A handler for `on('*')`, called with the event's name and the event. */
type WildcardHandler = (type:string, event:CustomEvent) => void

/**
 * The built-in `on` of a host. An interface, for its `this`: in an
 * intersection that is the whole host, so a handler's target has the
 * props and the Host API. Naming the generic host type here instead
 * makes builder chains fail with TS2590 (union too complex).
 */
export interface HostOn<Events extends EventsMap> {
    /**
     * Listen for a declared event. The listener is the caller's: it
     * stays when the host disconnects, until `off` removes it.
     *
     * @param name A name from the `events` object.
     * @param handler Receives the event.
     * @param options Passed to `addEventListener`.
     */
    on<Name extends Events[keyof Events]>(
        name:Name,
        handler:HostHandler<this, Name['_detail']>,
        options?:boolean | AddEventListenerOptions
    ):void
    /**
     * Hear every event this host's component emits by name through
     * `ctx.emit`, declared or not. Not native events, an `Event` object
     * the component emits, or events from descendants.
     *
     * Throws unless `microtags/wildcard` has been imported.
     *
     * @param name `'*'`.
     * @param handler Receives the event name and the event, after the
     * DOM listeners have run.
     */
    on(name:'*', handler:WildcardHandler):void
}

/** The built-in `off` of a host. An interface for the reason `HostOn` is. */
export interface HostOff<Events extends EventsMap> {
    /**
     * Remove a listener added with `on`.
     *
     * @param name The name given to `on`.
     * @param handler The same function or object given to `on`.
     * @param options Passed to `removeEventListener`; `capture` must
     * match the one given to `on`.
     */
    off<Name extends Events[keyof Events]>(
        name:Name,
        handler:HostHandler<this, Name['_detail']>,
        options?:boolean | EventListenerOptions
    ):void
    /**
     * Remove a wildcard handler.
     *
     * @param name `'*'`.
     * @param handler The same function given to `on`.
     */
    off(name:'*', handler:WildcardHandler):void
}

/**
 * The listening methods every host has, `on` and `off`. They are two
 * interfaces so that a Host API can shadow one and leave the other's
 * `this` the whole host.
 */
export interface HostListeners<Events extends EventsMap>
    extends HostOn<Events>, HostOff<Events> {}

type HostBase<
    Props extends Record<string, PropDef>,
    Events extends Record<string, EventName<unknown>>,
> = HTMLElement & RenderProps<Props> & {
    /** The declared event names, the same object as the class's `events`. */
    readonly events:Readonly<Events>
}

/**
 * A host element: an `HTMLElement` with a property accessor for each
 * declared prop, typed as the prop's value, the declared event names on
 * `events`, and `on` and `off` to listen for those events. A signal
 * bound with `bindProp` makes the prop read through to it. A Host API
 * member replaces the built-in member of the same name, `on` and `off`
 * included; the other of the two keeps its type.
 */
export type MicrotagHost<
    Props extends Record<string, PropDef> = Record<never, never>,
    Api extends object = Record<never, never>,
    Events extends Record<string, EventName<unknown>> = Record<never, never>,
> = keyof Api extends never ?
    HostBase<Props, Events> & HostListeners<Events> :
    Omit<HostBase<Props, Events>, keyof Api> & Api & (
        // Not `Omit` on the listeners: it would fix their `this`
        keyof Api & keyof HostListeners<Events> extends never ?
            HostListeners<Events> :
            ('on' extends keyof Api ? unknown : HostOn<Events>) &
            ('off' extends keyof Api ? unknown : HostOff<Events>)
    )

/**
 * A registered custom element class that also exposes, as static members,
 * the tag name it was registered under (`TAG`), the names of its
 * declared refs (`refs`) and those of its declared events (`events`).
 */
export type MicrotagElementClass<
    Props extends Record<string, PropDef> = Record<never, never>,
    RefDefs extends Record<string, RefDef> = Record<never, never>,
    Api extends object = Record<never, never>,
    Events extends Record<string, EventName<unknown>> = Record<never, never>,
> = {
    new ():MicrotagHost<Props, Api, Events>
    readonly prototype:MicrotagHost<Props, Api, Events>
    /** The custom element tag name, e.g. 'my-counter'. */
    readonly TAG:string
    /**
     * The declared ref names, each mapping to its own `data-ref` string.
     * Lets server-rendered markup reference refs by key instead of a magic
     * string: `MyCounter.refs.dec`.
     */
    readonly refs:RefNames<RefDefs>
    /**
     * The declared event names, each key mapping to `<tag name>:<key>`:
     * `Tabs.events.change` is `'x-tabs:change'`.
     */
    readonly events:Readonly<Events>
    /**
     * Render the full host tag to an HTML string. Present only when
     * the builder chain called `.render()` and the build transform did
     * not strip it. Throws unless `microtags/render-support` has been
     * imported.
     *
     * @param props Values for the declared props.
     * @param options `children` is the host's inner HTML passed to the
     * render function; `attrs` are extra host attributes.
     */
    readonly render:StaticRenderFn<Props>
    /**
     * Like `render`, but returns the host tag name, its attributes and
     * its inner HTML separately. Present under the same conditions as
     * `render`.
     *
     * @param props Values for the declared props.
     * @param options `children` is the host's inner HTML passed to the
     * render function; `attrs` are extra host attributes.
     */
    readonly renderParts:StaticRenderPartsFn<Props>
    /** The names of the declared props, in declaration order. */
    readonly props:readonly (keyof Props & string)[]
}

// The accumulated builder state. Each builder method returns a new
// builder over a copy of it.
interface BuilderConfig {
    tag:string
    coercers:Record<string, Coercer<unknown>>
    observed:string[]
    propNames:string[]
    propMetas:Record<string, PropMeta>
    refDefs:Record<string, RefDef>
    ctxDefs:Record<string, ContextToken<unknown>>
    events:object
    renderFn?:RenderFn<any, any>
    formAssociated?:boolean
    reflect?:string[]
    inner?:string[]
}

/**
 * Fluent builder that accumulates props, refs, contexts and a render
 * function, then registers the custom element with `.setup()`. Start
 * one with `define(tagName)`.
 *
 * Each method returns a new builder and leaves the old one unchanged.
 */
export class ComponentBuilder<
    Props extends Record<string, PropDef> = Record<never, never>,
    RefDefs extends Record<string, RefDef> = Record<never, never>,
    CtxDefs extends Record<string, ContextToken<unknown>> = (
        Record<never, never>
    ),
    FormAssoc extends boolean = false,
    Events extends Record<string, EventName<unknown>> = Record<never, never>,
> {
    private readonly _c:BuilderConfig

    constructor (cfg:string | BuilderConfig) {
        this._c = typeof cfg === 'string' ?
            {
                tag: cfg,
                coercers: {},
                observed: [],
                propNames: [],
                propMetas: {},
                refDefs: {},
                ctxDefs: {},
                events: {},
            } :
            cfg
    }

    /** The tag name this builder registers. */
    get tagName ():string {
        return this._c.tag
    }

    /** The tag name this builder registers. Alias of `tagName`. */
    get TAG ():string {
        return this._c.tag
    }

    /**
     * Declare the component's props. The callback receives the prop DSL
     * and returns a record of prop definitions:
     *
     * ```ts
     * .withProps(p => ({ count: p.number(), label: p.string() }))
     * ```
     *
     * Each prop gets a signal on `ctx.props` in setup, a property
     * accessor on the host, and (unless it is `p.prop()`) an observed
     * attribute. A bare coercer function `(raw:string|null) => T` is
     * also accepted as a definition.
     *
     * `on`, `off` and `events` are taken on every host, so a prop with
     * one of those names is a type error.
     *
     * Call it before `.render()`: it drops a render function set
     * earlier in the chain.
     *
     * @param fn Receives the prop DSL and returns the prop definitions.
     */
    withProps<
        P extends Record<string, PropDef> & ReservedProps,
        R extends AttrProps<P> = never,
        I extends Exclude<AttrProps<P>, R> = never,
    > (
        fn:(p:PropDSL) => P,
        options?:{ reflect?:R[], inner?:I[] }
    ):ComponentBuilder<P, RefDefs, CtxDefs, FormAssoc, Events> {
        const defs = fn(propDSL)
        const coercers:Record<string, Coercer<unknown>> = {}
        const observed:string[] = []
        const propNames:string[] = []
        const propMetas:Record<string, PropMeta> = {}

        for (const [name, def] of Object.entries(defs)) {
            const coercer = normalizePropDef(
                name,
                def as PropDef<unknown>
            )
            coercers[name] = coercer
            propNames.push(name)

            const kind = isPropOnly(def) || options?.inner?.includes(
                name as I
            ) ?
                'prop-only' as const :
                isStandardSchema(def) ?
                    'schema' as const :
                    coercer === coerceBoolean ?
                        'boolean' as const :
                        coercer === coerceJson ?
                            'json' as const :
                            'coercer' as const

            propMetas[name] = { kind, coercer }

            if (!isPropOnly(def)) {
                observed.push(name)
            }
        }

        return new ComponentBuilder<P, RefDefs, CtxDefs, FormAssoc, Events>({
            ...this._c,
            coercers,
            observed,
            propNames,
            propMetas,
            reflect: options?.reflect,
            inner: options?.inner,
            renderFn: undefined,
        })
    }

    /**
     * Declare the elements inside the host that setup needs. The
     * callback receives the refs DSL and returns a record of ref
     * definitions:
     *
     * ```ts
     * .withRefs(r => ({ button: r.one<HTMLButtonElement>() }))
     * ```
     *
     * Refs resolve before setup runs and appear on `ctx.refs`; their
     * names are on the class's static `refs`.
     *
     * @param fn Receives the refs DSL and returns the ref definitions.
     */
    withRefs<R extends Record<string, RefDef>> (
        fn:(r:RefsDSL) => R
    ):ComponentBuilder<Props, R, CtxDefs, FormAssoc, Events> {
        const defs = fn(refsDSL)
        return new ComponentBuilder<Props, R, CtxDefs, FormAssoc, Events>({
            ...this._c,
            refDefs: defs,
        })
    }

    /**
     * Declare the contexts this component consumes. Return a record of
     * tokens made with `createContext` from `microtags/context`:
     *
     * ```ts
     * .withContexts(() => ({ theme: ThemeContext }))
     * ```
     *
     * Setup waits until every declared context has a provider among
     * the host's ancestors; values appear on `ctx.contexts`.
     *
     * @param fn Returns the context tokens, keyed by name.
     */
    withContexts<C extends Record<string, ContextToken<unknown>>> (
        fn:(c:ContextDSL) => C
    ):ComponentBuilder<Props, RefDefs, C, FormAssoc, Events> {
        const defs = fn(contextDSL)
        return new ComponentBuilder<Props, RefDefs, C, FormAssoc, Events>({
            ...this._c,
            ctxDefs: defs,
        })
    }

    /**
     * Declare the events this component emits. The callback receives
     * the events DSL and returns a record of declarations, typed with
     * each event's `detail`:
     *
     * ```ts
     * .withEvents(e => ({ change: e<{ index:number }>(), close: e() }))
     * ```
     *
     * Each event is named `<tag name>:<key>`, with the key as written.
     * Read the names from `events`, on the class, on a host and on
     * `ctx`. A second call replaces the first.
     *
     * In the browser templater, `on<key>` on a host listens for the
     * declared event. A key that is also a native event name, such as
     * `click` or `change`, takes that prop away from the native event
     * on this component's hosts. Use `addEventListener` there to hear
     * the native event.
     *
     * @param fn Receives the events DSL and returns the declarations.
     */
    withEvents<E extends Record<string, EventName<unknown>>> (
        fn:(e:EventsDSL) => E
    ):ComponentBuilder<Props, RefDefs, CtxDefs, FormAssoc, E> {
        return new ComponentBuilder<
            Props, RefDefs, CtxDefs, FormAssoc, E
        >({
            ...this._c,
            events: fn((() => {}) as unknown as EventsDSL),
        })
    }

    /**
     * Make the element form-associated, so it takes part in a
     * `<form>` like a native control: its value is submitted, and it
     * is reset, disabled and restored along with the form.
     *
     * Setup's `ctx` gains `internals` (the host's `ElementInternals`)
     * and `form(handlers)` for the form lifecycle callbacks.
     */
    formAssociated ():ComponentBuilder<
        Props, RefDefs, CtxDefs, true, Events
    > {
        return new ComponentBuilder<
            Props, RefDefs, CtxDefs, true, Events
        >({
            ...this._c,
            formAssociated: true,
        })
    }

    /**
     * Set the function that renders the host's inner HTML. It powers
     * the `render` and `renderParts` statics on the server and fills
     * an empty host in the browser.
     *
     * The build transform strips this call from client bundles unless
     * `options.client` is `true` or the tag is in its `keep` list.
     *
     * @param fn Returns the inner HTML from the props, ref names,
     * children and extra attributes.
     * @param _options Read by the build transform, not at runtime.
     */
    render (
        fn:RenderFn<Props, RefDefs>,
        _options?:RenderOptions
    ):ComponentBuilder<Props, RefDefs, CtxDefs, FormAssoc, Events> {
        return new ComponentBuilder<
            Props, RefDefs, CtxDefs, FormAssoc, Events
        >({
            ...this._c,
            renderFn: fn,
        })
    }

    /**
     * Finish the chain: create the element class and register it with
     * `customElements.define` (skipped when the tag is already
     * registered, or outside a browser).
     *
     * `fn` runs each time the host connects, once its refs and
     * contexts resolve. Effects, listeners and cleanups registered
     * through `ctx` are torn down when the host disconnects.
     *
     * @param fn The setup function. Receives the setup context.
     * @returns The element class, with `TAG`, `refs`, `events`,
     * `props` and, when there is a render function, `render` and
     * `renderParts` statics.
     */
    setup<Api extends object = Record<never, never>> (
        fn:(ctx:SetupContext<
            Props,
            RefsMap<RefDefs>,
            ContextsMap<CtxDefs>,
            Events
        > & (
            FormAssoc extends true ?
                FormAssociatedContext :
                unknown
        )) => Api|void
    ):MicrotagElementClass<Props, RefDefs, Api, Events> {
        const c = this._c
        const events:Record<string, string> = {}
        for (const key of Object.keys(c.events)) {
            events[key] = c.tag + ':' + key
        }
        Object.freeze(events)
        const El = factory({
            props: c.coercers,
            observedAttrNames: c.observed,
            refs: c.refDefs,
            contexts: c.ctxDefs,
            formAssociated: c.formAssociated,
            reflect: c.reflect,
            inner: c.inner,
            events,
            setup: fn as any,
        })
        const refNames:Record<string, string> = {}
        for (const key of Object.keys(c.refDefs)) {
            refNames[key] = key
        }
        Object.defineProperties(El, {
            TAG: { value: c.tag, enumerable: true },
            refs: { value: Object.freeze(refNames), enumerable: true },
            props: {
                value: Object.freeze([...c.propNames]),
                enumerable: true,
            },
        })
        if (c.renderFn) {
            const rec:RenderRecord = {
                t: c.tag,
                m: c.propMetas,
                r: Object.freeze({ ...refNames }),
                f: c.renderFn,
            }
            // One helper per registry key, so both statics share the
            // lookup and the error.
            const link = (k:string) => (p:unknown, o:unknown) => {
                const f = (globalThis as any)[Symbol.for('microtags.' + k)]
                if (!f) {
                    throw new Error(
                        `microtags: ${k} needs "microtags/render-support"`
                    )
                }
                return f(rec, p, o)
            }
            Object.defineProperties(El, {
                render: { value: link('render'), enumerable: true },
                renderParts: {
                    value: link('renderParts'),
                    enumerable: true,
                },
            })
        }

        // A tag that is already registered (the module was loaded twice)
        // keeps its first class, since define would throw.
        if (
            typeof customElements !== 'undefined' &&
            !customElements.get(c.tag)
        ) {
            customElements.define(c.tag, El)
        }
        return El as unknown as MicrotagElementClass<
            Props, RefDefs, Api, Events
        >
    }
}

/**
 * Start defining a custom element. Chain `withProps`, `withRefs`,
 * `withContexts`, `withEvents`, `formAssociated` and `render` as
 * needed, then call `setup` to register it.
 *
 * ```ts
 * export const Counter = define('my-counter')
 *     .withProps(p => ({ count: p.number() }))
 *     .setup(ctx => { ... })
 * ```
 *
 * @param tagName The custom element name. Must contain a hyphen.
 */
export function define (tagName:string):ComponentBuilder {
    return new ComponentBuilder(tagName)
}

function isPropOnly (def:unknown):def is PropertyOnlyProp<unknown> {
    return (def as { _microtag?:unknown }|null)?._microtag === 'prop'
}

function isStandardSchema (def:unknown):def is StandardSchemaV1 {
    return (
        typeof def === 'object' &&
        def !== null &&
        '~standard' in def
    )
}

function normalizePropDef (
    name:string,
    def:PropDef<unknown>
):Coercer<unknown> {
    if (isPropOnly(def)) {
        return (_raw:string | null) => def.initial
    }
    if (isStandardSchema(def)) {
        return (raw:string | null):unknown => {
            const result = def['~standard'].validate(raw)
            if (result instanceof Promise) {
                throw new TypeError(
                    `withProps: async schemas are not supported (prop "${name}")`
                )
            }
            if (result.issues) return undefined
            return result.value
        }
    }
    return def as Coercer<unknown>
}
