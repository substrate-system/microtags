import type { StandardSchemaV1 } from '@standard-schema/spec'
import type { MicrotagHost } from './builders.js'

/**
 * A writable signal, read and written through `.value`. Preact signals
 * fit this shape, as do those made by `signals(lib).signal`.
 */
export type Signal<T> = {
    value:T
    peek():T
}

/** A read-only signal read through `.value`, such as a computed. */
export type ReadonlySignal<T> = {
    readonly value:T
    peek():T
}

/**
 * Shallow unwrap of signal-valued properties: each property that is a
 * signal becomes its value type, other properties pass through. Use it
 * to describe the plain data form of a state object.
 */
export type Serialized<T> = {
    [K in keyof T]:T[K] extends ReadonlySignal<infer V> ? V : T[K]
}

/** Converts a raw attribute string (or null) to T. */
export type Coercer<T> = (raw:string | null) => T

/**
 * A property-only prop: not backed by an attribute.
 * The signal is initialised to `initial` and never updated
 * from an attribute string.
 */
export interface PropertyOnlyProp<T> {
    readonly _microtag:'prop'
    readonly initial:T
}

/**
 * A prop definition accepted by withProps.
 * Either a bare coercer function, a Standard Schema validator,
 * or a property-only marker.
 */
export type PropDef<T = unknown> =
    | Coercer<T>
    | StandardSchemaV1<unknown, T>
    | PropertyOnlyProp<T>

/** Infer T from a PropDef. */
export type PropType<D> =
    D extends Coercer<infer T>
        ? T
        : D extends StandardSchemaV1<infer _I, infer O>
            ? O
            : D extends PropertyOnlyProp<infer T>
                ? T
                : never

/** Map a record of PropDefs to a record of signals. */
export type PropsSignals<Defs extends Record<string, PropDef>> = {
    [K in keyof Defs]: Signal<PropType<Defs[K]>>
}

/** Opaque token identifying a context. */
export interface ContextToken<T> {
    readonly _type?:T
    readonly id:symbol
}

/** Infer the value type from a ContextToken. */
export type ContextValue<Tok> =
    Tok extends ContextToken<infer T> ? T : never

/** Map a record of ContextTokens to their resolved values. */
export type ContextsMap<Tokens extends Record<string, ContextToken<unknown>>> = {
    [K in keyof Tokens]: ContextValue<Tokens[K]> | undefined
}

/**
 * The shape every ref marker shares. Used as the constraint for `withRefs`
 * and `RefsMap`. It deliberately omits the phantom `_type`, so it provides
 * no inference site that could pin the element type during inference — this
 * is what lets an un-annotated `r.one()` fall back to the `HTMLElement`
 * default instead of collapsing to `Element`.
 */
export interface RefDef {
    readonly _microtag:'ref:one' | 'ref:all'
    readonly selector?:string
}

/**
 * Marker: a single element. Resolved by the optional CSS `selector`,
 * or by `[data-ref="<key>"]` when no selector is given. The phantom `T`
 * carries the resolved element type to `RefsMap`.
 */
export interface SingleRefDef<T extends HTMLElement = HTMLElement>
    extends RefDef {
    readonly _microtag:'ref:one'
    /** Phantom only: carries the element type for RefsMap. Never set. */
    readonly _type?:T
}

/**
 * Marker: all matching elements. Resolved by the optional CSS `selector`,
 * or by `[data-ref="<key>"]` when no selector is given. The phantom `T`
 * carries the resolved element type to `RefsMap`.
 */
export interface MultipleRefDef<T extends HTMLElement = HTMLElement>
    extends RefDef {
    readonly _microtag:'ref:all'
    /** Phantom only: carries the element type for RefsMap. Never set. */
    readonly _type?:T
}

/** Resolve a record of RefDefs to their DOM types. */
export type RefsMap<Defs extends Record<string, RefDef>> = {
    [K in keyof Defs]:
        Defs[K] extends MultipleRefDef<infer T> ? T[] :
        Defs[K] extends SingleRefDef<infer T> ? T :
        never
}

/** Options for ctx.bind. Omit `event` for a one-way binding. */
export type BindOptions = { prop?:string; event?:string }

/**
 * A type-only helper that narrows `CustomEvent` to a specific `target`
 * and `detail`. For an event declared with `withEvents`, use `EventOf`,
 * which reads both from the component class.
 */
export type TypedEvent<T extends EventTarget, D = unknown> =
    CustomEvent<D> & { target:T }

/**
 * The name of an event declared with `withEvents`: a string branded
 * with the type of the event's `detail`. The brand is type-only; no
 * such property exists at runtime.
 */
export type EventName<Detail> = string & { readonly _detail:Detail }

/** A string that is not a declared event's name. Literals fit it. */
type PlainName = string & { readonly _detail?:never }

/**
 * What `ctx.emit` takes after the name. A declared name checks its
 * detail: required when a detail type was given, else only an
 * `undefined` placeholder. Any other string takes any detail.
 *
 * A union of names is checked as a whole, not name by name: it takes
 * only a detail that fits every declared name in it. When there is no
 * such detail, no call compiles until the name is narrowed. Plain
 * strings in the union add no rule of their own.
 */
type EmitArgs<Name extends string, Plain> =
    [Extract<Name, EventName<unknown>>] extends [never] ?
        [detail?:Plain, options?:EmitOptions] :
        DeclaredArgs<Meet<Extract<Name, EventName<unknown>>>>

/** The one detail that fits every declared name in the union `Name`. */
type Meet<Name> = (
    Name extends EventName<infer Detail> ? (detail:Detail) => void : never
) extends (detail:infer All) => void ? All : never

type DeclaredArgs<Detail> =
    // `any` is a detail type, but would match `null` below
    unknown extends Detail ? [detail:Detail, options?:EmitOptions] :
        // No detail fits every name. This comes before the `null` test,
        // which `never` passes: the detail would become optional.
        [Detail] extends [never] ? [detail:never, options?:EmitOptions] :
            [Detail] extends [null] ?
                [detail?:undefined, options?:EmitOptions] :
                [detail:Detail, options?:EmitOptions]

type EmitOptions = Omit<CustomEventInit, 'detail'>

/**
 * The detail a listener reads for a declared `Detail`: the DOM turns an
 * `undefined` detail into `null`. `unknown` and `any` stay as they are.
 */
type Heard<Detail> =
    undefined extends Detail ? Exclude<Detail, undefined> | null : Detail

/**
 * The event `on` and `off` give a handler. `currentTarget` is the host
 * listened on, while the handler runs; the DOM sets it to `null`
 * afterwards. `target` is the element that emitted the event, which can
 * be another one. `detail` is `null` where `Detail` has `undefined`.
 *
 * `Host & EventTarget` is there because `Host` may be a `this` type, not
 * known to be an EventTarget.
 */
export type HostEvent<Host, Detail> =
    TypedEvent<Host & EventTarget, Heard<Detail>> &
    { currentTarget:Host & EventTarget }

/**
 * The event a host's `on` hands to a handler for one declared event,
 * for a handler declared out of line:
 *
 * ```ts
 * const onChange = (ev:EventOf<typeof Tabs, 'change'>) => {}
 * tabs.on(Tabs.events.change, onChange)
 * ```
 *
 * `ev.currentTarget` is the host, while the handler runs. `ev.detail`
 * has the declared type, with `null` in place of `undefined`.
 */
export type EventOf<
    El extends {
        new ():object
        readonly events:Readonly<Record<string, EventName<unknown>>>
    },
    Key extends keyof El['events'],
> = HostEvent<
    InstanceType<El>,
    El['events'][Key] extends EventName<infer Detail> ? Detail : never
>

/**
 * The type of `ctx.host`. The default `Props` has an index signature,
 * which would make every property of the host legal, so it counts as no
 * declared props.
 */
type ContextHost<
    Props extends Record<string, PropDef>,
    Events extends Record<string, EventName<unknown>>,
> = MicrotagHost<
    string extends keyof Props ? Record<never, never> : Props,
    Record<never, never>,
    Events
>

/**
 * The setup context (ctx) passed to every component's setup() callback.
 * This is the shape declaration so factory.ts and define.ts can typecheck
 * against it before setup-context.ts is implemented.
 */
export interface SetupContext<
    Props extends Record<string, PropDef> = Record<string, PropDef>,
    Refs extends Record<string, Element | Element[] | null> = Record<
        string,
        Element | Element[] | null
    >,
    Contexts extends Record<string, unknown> = Record<string, unknown>,
    Events extends Record<string, EventName<unknown>> = Record<never, never>,
> {
    /**
     * The host custom element, typed with the declared props, `on`,
     * `off` and `events`. The object `setup` returns is not on this
     * type: that type is inferred from `setup`, so it cannot be used in
     * the type of its argument.
     */
    host:ContextHost<Props, Events>

    /** A signal for each declared prop. */
    props:PropsSignals<Props>

    /** Resolved DOM refs keyed by name. */
    refs:Refs

    /** Resolved context values keyed by name. */
    contexts:Contexts

    /**
     * The declared event names, the same object as the class's
     * `events` static: `ctx.events.change` is `'<tag name>:change'`.
     */
    events:Readonly<Events>

    /**
     * Read a signal's current value without creating a subscription,
     * even when called inside a ctx.effect.
     */
    peek<T>(sig:ReadonlySignal<T>):T

    /**
     * Add a DOM event listener that is auto-removed on disconnect.
     * With a name declared by `withEvents`, such as
     * `Child.events.change`, the handler's event has its `detail` type.
     *
     * @param target The element (or other target) to listen on.
     * @param type The event name.
     * @param handler The listener.
     * @param options Passed to `addEventListener`.
     */
    on<K extends keyof HTMLElementEventMap>(
        target:EventTarget,
        type:K,
        handler:(event:HTMLElementEventMap[K]) => void,
        options?:boolean | AddEventListenerOptions
    ):void
    on<Detail>(
        target:EventTarget,
        type:EventName<Detail>,
        handler:(event:CustomEvent<Heard<Detail>>) => void,
        options?:boolean | AddEventListenerOptions
    ):void
    on(
        target:EventTarget,
        type:string,
        handler:EventListener,
        options?:boolean | AddEventListenerOptions
    ):void

    /**
     * Dispatch an event from the host. Pass a pre-built `Event` to
     * dispatch it as-is, or a name (plus `detail` and
     * `CustomEventInit` options) to construct and dispatch a
     * `CustomEvent` that bubbles and is cancelable unless `options`
     * say otherwise. The detail of a name from an `events` object is
     * checked against its declared type. Returns `dispatchEvent`'s
     * result: `false` when a cancelable event had `preventDefault()`
     * called.
     */
    emit(event:Event):boolean
    // One signature, so that a declared name with a wrong detail cannot
    // fall through to a plain-string overload. `Name` defaults to
    // `PlainName` for a call that writes out `D` alone.
    emit<D, Name extends string = PlainName>(
        name:Name,
        ...args:EmitArgs<Name, D>
    ):boolean

    /**
     * Run an alien-signals effect that auto-tracks the signals it reads.
     * The effect is auto-disposed on disconnect.
     */
    effect(fn:() => void|(() => void)):void

    /**
     * Bind a signal to a DOM element. The signal is the source of
     * truth: the element property is set from the signal on bind and
     * on every change, auto-cleaned on disconnect.
     *
     * With no options the control type is auto-detected and the
     * binding is two-way (user input flows back into the signal).
     * With an options object, `prop` defaults to the auto-detected
     * property and `event` is the write-back event; omit `event` for
     * a one-way binding. A read-only getter (`() => T`) is also
     * accepted as the source for a one-way derived value — pass it
     * with options and omit `event`.
     */
    bind<T>(
        signal:Signal<T>|ReadonlySignal<T>|(() => T),
        element:Element,
        options?:BindOptions
    ):void

    /** Register custom teardown to run on disconnect. */
    onCleanup(fn:() => void):void

    /**
     * Read the value of the nearest ancestor's provided context, or
     * `undefined` when none provides it. Unlike `withContexts`, this
     * does not wait for a provider.
     *
     * @param token A token made with `createContext`.
     */
    consume<T>(token:ContextToken<T>):T | undefined
}

/**
 * Handlers for the form-associated custom element callbacks, passed to
 * `ctx.form()`. Every handler is optional.
 */
export interface FormLifecycleHandlers {
    /** The owning form was reset. Restore the default value. */
    reset?:() => void
    /**
     * The element was disabled or enabled, directly or through a
     * disabled `<fieldset>` ancestor.
     */
    disabled?:(isDisabled:boolean) => void
    /**
     * The browser is restoring the value, after navigation (`mode` is
     * `'restore'`) or from autofill (`mode` is `'autocomplete'`).
     * `state` is what was last passed to `internals.setFormValue`.
     * If it arrives before `ctx.form()` is called, it is replayed then.
     */
    restore?:(state:FormData|string|null, mode:string) => void
    /** The element's owning form changed. `null` when it has none. */
    associated?:(form:HTMLFormElement|null) => void
}

/**
 * Extra setup context members for a component built with
 * `.formAssociated()`.
 */
export interface FormAssociatedContext {
    /**
     * The host's `ElementInternals`. Use it to set the form value
     * (`setFormValue`), validity, and ARIA defaults such as `role`.
     * The same object is kept across reconnects.
     */
    internals:ElementInternals
    /**
     * Register handlers for the form lifecycle callbacks. They are
     * cleared when the host disconnects.
     *
     * @param handlers The callbacks to run; omit any you do not need.
     */
    form(handlers:FormLifecycleHandlers):void
}
