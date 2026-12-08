import type { StandardSchemaV1 } from '@standard-schema/spec'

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
 * and `detail`. Combine with `HTMLElementEventMap` augmentation for
 * app-wide type-safe events that flow through `ctx.emit` and `ctx.on`.
 */
export type TypedEvent<T extends EventTarget, D = unknown> =
    CustomEvent<D> & { target:T }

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
> {
    /** The host custom element. */
    host:HTMLElement

    /** A signal for each declared prop. */
    props:PropsSignals<Props>

    /** Resolved DOM refs keyed by name. */
    refs:Refs

    /** Resolved context values keyed by name. */
    contexts:Contexts

    /**
     * Read a signal's current value without creating a subscription,
     * even when called inside a ctx.effect.
     */
    peek<T>(sig:ReadonlySignal<T>):T

    /**
     * Add a DOM event listener that is auto-removed on disconnect.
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
    on(
        target:EventTarget,
        type:string,
        handler:EventListener,
        options?:boolean | AddEventListenerOptions
    ):void

    /**
     * Dispatch an event from the host. Pass a pre-built `Event` to
     * dispatch it as-is, or a name (plus optional `detail` and
     * `CustomEventInit` options) to construct and dispatch a
     * bubbling `CustomEvent`. Returns `dispatchEvent`'s result:
     * `false` when a cancelable event had `preventDefault()` called.
     */
    emit(event:Event):boolean
    emit<D>(
        name:string,
        detail?:D,
        options?:Omit<CustomEventInit<D>, 'detail'>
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
