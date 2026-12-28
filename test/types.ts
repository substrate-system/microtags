import { define } from '../src/index.js'
import { refsDSL } from '../src/builders.js'
import type { resolveContextSignal } from '../src/context.js'
import { html, type Markup } from '../src/htm.js'
import type {
    RefsMap,
    SingleRefDef,
    MultipleRefDef,
    TypedEvent,
    SetupContext,
} from '../src/types.js'
import type {
    Serialized as PublicSerialized,
    Signal as PublicSignal,
    ReadonlySignal as PublicReadonlySignal,
    RenderParts as PublicRenderParts,
    EventName,
    EventOf,
    HostListeners as PublicHostListeners,
    HostOn as PublicHostOn,
    HostOff as PublicHostOff,
    TypedEvent as PublicTypedEvent,
    FormLifecycleHandlers as PublicFormLifecycleHandlers,
} from 'microtags'
import { bindProp } from 'microtags'
import type * as core from 'microtags'
import type { signals as publicSignals } from 'microtags/signals/alien'
import type {
    Signal as PreactSignal,
    ReadonlySignal as PreactReadonlySignal,
} from '@preact/signals-core'
import type {
    Signal as AppSignal,
    ReadonlySignal as AppReadonlySignal,
} from '@preact/signals'
import { signal, computed } from './engine.js'
import type { signals as preactSignals } from 'microtags/signals/preact'
import type * as preactCore from '@preact/signals-core'
import type * as preactFull from '@preact/signals'
import { toPreact } from 'microtags/preact'
import type { toPreact as serverToPreact } from '../src/preact.js'
import type { toPreact as browserToPreact } from '../src/preact.browser.js'
import type { toPreact as distServerToPreact } from '../dist/preact.js'

/**
 * Compile-time assertions for the typed-refs feature. This file is never
 * executed or bundled into the runtime suite; it is type-checked by
 * `npm run typecheck` and exists purely to gate the ref type behaviour.
 */

// Type-level equality helpers (the standard Equal / Expect pattern).
type Equal<X, Y> =
    (<T>() => T extends X ? 1 : 2) extends
    (<T>() => T extends Y ? 1 : 2) ? true : false
type Expect<T extends true> = T

// RefsMap maps a single marker to its element type.
type _mapDisplay = Expect<Equal<
    RefsMap<{ display:SingleRefDef<HTMLDivElement> }>['display'],
    HTMLDivElement
>>

// An un-annotated single marker defaults to HTMLElement.
type _mapDefault = Expect<Equal<
    RefsMap<{ host:SingleRefDef }>['host'],
    HTMLElement
>>

// A multi marker maps to an array of its element type.
type _mapMulti = Expect<Equal<
    RefsMap<{ items:MultipleRefDef<HTMLLIElement> }>['items'],
    HTMLLIElement[]
>>

// An un-annotated multi marker defaults to HTMLElement[].
type _mapMultiDefault = Expect<Equal<
    RefsMap<{ items:MultipleRefDef }>['items'],
    HTMLElement[]
>>

// The DSL infers element types from its arguments.
const _oneBare = refsDSL.one()
const _oneTag = refsDSL.one('button')
const _oneGeneric = refsDSL.one<HTMLInputElement>()
const _allTag = refsDSL.all('li')

type _dslBare = Expect<Equal<typeof _oneBare, SingleRefDef<HTMLElement>>>
type _dslTag = Expect<Equal<
    typeof _oneTag,
    SingleRefDef<HTMLButtonElement>
>>
type _dslGeneric = Expect<Equal<
    typeof _oneGeneric,
    SingleRefDef<HTMLInputElement>
>>
type _dslAll = Expect<Equal<typeof _allTag, MultipleRefDef<HTMLLIElement>>>

const _allBare = refsDSL.all()
type _dslAllBare = Expect<Equal<
    typeof _allBare,
    MultipleRefDef<HTMLElement>
>>

// Types flow end-to-end through withRefs into ctx.refs. If the RefDef
// constraint regressed to a union of concrete markers, the callback's
// object literal would be contextually typed and `host` would collapse to
// `Element`, which is NOT assignable to HTMLElement below.
function expectAssignable<T> (_value:T):void {}

define('mt-types-probe')
    .withRefs(r => ({
        display: r.one<HTMLDivElement>(),
        host: r.one(),
        save: r.one('button'),
        items: r.all('li'),
    }))
    .setup(ctx => {
        expectAssignable<HTMLDivElement>(ctx.refs.display)
        expectAssignable<HTMLElement>(ctx.refs.host)
        expectAssignable<HTMLButtonElement>(ctx.refs.save)
        expectAssignable<HTMLLIElement[]>(ctx.refs.items)
    })

// The registered class exposes `.refs`: each declared ref key mapped to its
// own name as a string literal, so SSR can write `data-ref="${El.refs.dec}"`.
const _refsProbe = define('mt-refs-probe')
    .withRefs(r => ({
        display: r.one<HTMLDivElement>(),
        dec: r.one(),
        copy: r.one('button'),
    }))
    .setup(() => {})

type _refDecLiteral = Expect<Equal<typeof _refsProbe.refs.dec, 'dec'>>
type _refKeys = Expect<Equal<
    keyof typeof _refsProbe.refs,
    'display' | 'dec' | 'copy'
>>

// Static render is typed from withProps: wrong prop type fails typecheck.
const _renderProbe = define('mt-render-probe')
    .withProps(r => ({
        count: r.number(),
        label: r.string(),
    }))
    .render(({ props }) => `<span>${props.count}</span>`)
    .setup(() => {})

// Correct usage compiles
_renderProbe.render({ count: 5, label: 'hi' })

// @ts-expect-error: string where number expected
_renderProbe.render({ count: 'bad', label: 'hi' })

// renderParts takes the same typed props and returns RenderParts.
type _renderPartsReturn = Expect<Equal<
    ReturnType<typeof _renderProbe.renderParts>,
    PublicRenderParts
>>
type _renderPartsShape = Expect<Equal<
    PublicRenderParts,
    { tag:string; attrs:Record<string, string>; html:string }
>>
_renderProbe.renderParts({ count: 5, label: 'hi' }, { children: '' })

// @ts-expect-error: string where number expected
_renderProbe.renderParts({ count: 'bad', label: 'hi' })

// props static lists declared names
type _renderProps = Expect<Equal<
    typeof _renderProbe.props,
    readonly ('count' | 'label')[]
>>

// A component that declares no refs still exposes an empty `.refs` map.
const _noRefsProbe = define('mt-norefs-probe').setup(() => {})
type _refsEmpty = Expect<Equal<keyof typeof _noRefsProbe.refs, never>>

// TypedEvent narrows `detail` to D, and D defaults to `unknown`.
type _evtDetail = Expect<Equal<
    TypedEvent<HTMLElement, { index:number }>['detail'],
    { index:number }
>>
type _evtDetailDefault = Expect<Equal<
    TypedEvent<HTMLElement>['detail'],
    unknown
>>

// TypedEvent narrows `target` to T while staying a CustomEvent.
class XTabs extends HTMLElement {}
declare const _tabsEvt:TypedEvent<XTabs, { index:number }>
expectAssignable<XTabs>(_tabsEvt.target)
expectAssignable<CustomEvent>(_tabsEvt)

// `html` returns opaque markup, not a string.
const _markup = html`<p>hi</p>`
type _isMarkup = Expect<Equal<typeof _markup, Markup>>
// @ts-expect-error: markup is not assignable to string
const _notString:string = _markup

// Hosts expose a typed accessor for each declared prop.
const _AccessorProbe = define('mt-accessor-probe')
    .withProps(p => ({ count: p.number(), label: p.string() }))
    .setup(() => {})
declare const _accessorHost:InstanceType<typeof _AccessorProbe>
type _accessorCount = Expect<Equal<typeof _accessorHost.count, number>>
type _accessorLabel = Expect<Equal<typeof _accessorHost.label, string>>
_accessorHost.count = 3
// @ts-expect-error: string where number expected
_accessorHost.count = 'bad'

// bindProp takes a signal or computed whose value matches the prop type.
bindProp(_accessorHost, 'count', signal(1))
bindProp(_accessorHost, 'label', computed(() => 'x'))
// @ts-expect-error: a string signal for a number prop
bindProp(_accessorHost, 'count', signal('1'))
// @ts-expect-error: a number computed for a string prop
bindProp(_accessorHost, 'label', computed(() => 1))
// @ts-expect-error: a getter is not a signal, so it would not bind
bindProp(_accessorHost, 'count', () => 1)
// @ts-expect-error: only declared props, not HTMLElement properties
bindProp(_accessorHost, 'id', signal('x'))

// `microtags/signals/alien` is a public subpath that hands out the
// public signal type.
type _publicSignal = Expect<Equal<
    ReturnType<ReturnType<typeof publicSignals>['signal']>,
    PublicSignal<unknown>
>>

// Untracked reads come from the signal API, not the core entry.
type _noCorePeek = Expect<Equal<
    Extract<keyof typeof core, 'peek'|'untracked'>,
    never
>>

// Signal and Serialized are public types on the core entry.
type _serializedPublic = Expect<Equal<
    PublicSerialized<{ n:PublicSignal<number> }>,
    { n:number }
>>

// Serialized unwraps each signal property to its value type.
type _serializedUnwrap = Expect<Equal<
    PublicSerialized<{
        a:PublicSignal<number>;
        b:PublicSignal<string[]>;
    }>,
    { a:number; b:string[] }
>>

// Non-signal properties, functions included, pass through unchanged.
type _serializedPassThrough = Expect<Equal<
    PublicSerialized<{
        a:PublicSignal<number>;
        n:number;
        tags:string[];
        meta:{ id:string }|null;
        format:() => string;
    }>,
    {
        a:number;
        n:number;
        tags:string[];
        meta:{ id:string }|null;
        format:() => string;
    }
>>

// A Preact signal fits the public shapes as it is.
declare const _preactSignal:PreactSignal<number>
expectAssignable<PublicSignal<number>>(_preactSignal)
expectAssignable<PublicReadonlySignal<number>>(_preactSignal)
bindProp(_accessorHost, 'count', _preactSignal)
declare const _preactStringSignal:PreactSignal<string>
// @ts-expect-error: a Preact string signal for a number prop
bindProp(_accessorHost, 'count', _preactStringSignal)

// A state object holding signals from `@preact/signals` serializes to
// its plain values.
declare const _preactState:{
    count:AppSignal<number>;
    tags:AppSignal<string[]>;
    total:AppReadonlySignal<number>;
    route:string;
}
type _serializedPreact = Expect<Equal<
    PublicSerialized<typeof _preactState>,
    { count:number; tags:string[]; total:number; route:string }
>>

// A read-only signal, such as a computed, cannot be written.
declare const _readonlySignal:PublicReadonlySignal<number>
// @ts-expect-error: `.value` is read-only
_readonlySignal.value = 1
// @ts-expect-error: a computed cannot be written
computed(() => 1).value = 2

// The unwrap is shallow: signals nested inside a property are kept.
type _serializedShallow = Expect<Equal<
    PublicSerialized<{
        outer:PublicSignal<{ inner:PublicSignal<number> }>;
        plain:{ inner:PublicSignal<string> };
    }>,
    {
        outer:{ inner:PublicSignal<number> };
        plain:{ inner:PublicSignal<string> };
    }
>>

// Serialized unwraps read-only signals too.
type _serializedReadonly = Expect<Equal<
    PublicSerialized<{ b:PublicReadonlySignal<string>; n:number }>,
    { b:string; n:number }
>>

// Prop signals are `.value` objects, not callables.
define('mt-props-not-callable')
    .withProps(p => ({ count: p.number() }))
    .setup(ctx => {
        expectAssignable<number>(ctx.props.count.peek())
        // @ts-expect-error: a prop signal cannot be called
        ctx.props.count()
    })

// Provided context signals are not callable either.
declare const _ctxSignal:NonNullable<ReturnType<
    typeof resolveContextSignal<string>
>>
expectAssignable<string>(_ctxSignal.value)
// @ts-expect-error: a context signal cannot be called
_ctxSignal()

// formAssociated: ctx.internals is ElementInternals after opt-in.
define('mt-fa-types')
    .formAssociated()
    .setup(ctx => {
        expectAssignable<ElementInternals>(ctx.internals)
    })

// formAssociated: ctx.internals is a type error without opt-in.
define('mt-fa-no-types')
    // @ts-expect-error: internals not available without formAssociated
    .setup(ctx => { ctx.internals })

// formAssociated: composes with all other links.
define('mt-fa-compose-types')
    .withProps(p => ({ count: p.number() }))
    .withRefs(r => ({ out: r.one() }))
    .formAssociated()
    .setup(ctx => {
        expectAssignable<ElementInternals>(ctx.internals)
        expectAssignable<number>(ctx.props.count.value)
        expectAssignable<HTMLElement>(ctx.refs.out)
    })

// formAssociated: ctx.form exists after opt-in.
define('mt-fa-form-types')
    .formAssociated()
    .setup(ctx => {
        ctx.form({
            reset: () => {},
            disabled: (_d:boolean) => {},
            restore: (_s, _m) => {},
            associated: (_f) => {},
        })
    })

// formAssociated: ctx.form is a type error without opt-in.
define('mt-fa-no-form-types')
    // @ts-expect-error: form not available without formAssociated
    .setup(ctx => { ctx.form })

// FormLifecycleHandlers is importable from 'microtags'.
type _flhExists = Expect<Equal<
    keyof PublicFormLifecycleHandlers,
    'reset' | 'disabled' | 'restore' | 'associated'
>>

// microtags/preact: the adapter's props are typed from the class.
const PreactEl = define('types-preact')
    .withProps(p => ({ count: p.number(), label: p.string() }))
    .render(({ props }) => `${props.count}`)
    .setup(() => {})
const _PreactC = toPreact(PreactEl, {
    events: { onChange: 'types-preact:change' },
})
type PreactCProps = Parameters<typeof _PreactC>[0]

// Declared props are accepted with their types; so is a mapped callback.
export const _preactOk:PreactCProps = {
    count: 1,
    label: 'a',
    onChange: (_ev:CustomEvent) => {},
    class: 'c',
    id: 'i',
    'aria-label': 'l',
    'data-x': 1,
}
type _preactCount = Expect<Equal<
    PreactCProps['count'],
    number | PublicReadonlySignal<number> | undefined
>>

// A declared prop also takes a Preact signal or computed of its type.
declare const _preactString:PreactSignal<string>
declare const _preactComputed:PreactReadonlySignal<string>
export const _preactSignalProps:PreactCProps = {
    count: _preactSignal,
    label: _preactComputed,
}

// @ts-expect-error fixture
export const _preactWrongSignal:PreactCProps = { count: _preactString }
// @ts-expect-error fixture
export const _preactUndeclared:PreactCProps = { nope: 1 }
// @ts-expect-error fixture
export const _preactWrongType:PreactCProps = { count: 'one' }
// Text children are accepted, an element child is not.
export const _preactText:PreactCProps = { children: ['Save ', 1, null] }
// @ts-expect-error fixture
export const _preactChildren:PreactCProps = { children: { type: 'span' } }

// The browser build of microtags/preact has the same type as the
// default build. The root typecheck resolves `microtags/preact` with
// the `browser` condition, so that import is the browser build too.
type _preactBuildsEqual = Expect<Equal<
    typeof browserToPreact,
    typeof serverToPreact
>>
type _preactPublicEqual = Expect<Equal<
    typeof toPreact,
    typeof distServerToPreact
>>

// `signals(lib)` accepts either Preact package, and its signals are
// microtags signals
type PreactLib = Parameters<typeof preactSignals>[0]
export type _PreactCoreLib = Expect<
    typeof preactCore extends PreactLib ? true : false
>
export type _PreactFullLib = Expect<
    typeof preactFull extends PreactLib ? true : false
>
export type _PreactApiSignal = Expect<
    ReturnType<ReturnType<typeof preactSignals>['signal']> extends
    core.Signal<unknown> ? true : false
>

// Host API: the object `setup` returns types the element class.
const _apiProbe = define('mt-api-probe')
    .withProps(p => ({ value: p.number(), label: p.string() }))
    .setup(() => ({
        copy: ():boolean => true,
        get value () { return 'text' },
    }))
type _ApiHost = InstanceType<typeof _apiProbe>
type _apiMethod = Expect<Equal<_ApiHost['copy'], () => boolean>>
// A shadowed member has the API's type, not `never`
type _apiShadow = Expect<Equal<_ApiHost['value'], string>>
type _apiKeepsProps = Expect<Equal<_ApiHost['label'], string>>
type _apiKeepsNative = Expect<Equal<_ApiHost['click'], HTMLElement['click']>>

// No API: the same host type as before the third parameter.
const _noApiProbe = define('mt-noapi-probe')
    .withProps(p => ({ n: p.number() }))
    .setup(() => {})
type _NoApiEvent<Host, D> = TypedEvent<
    Host & EventTarget,
    undefined extends D ? Exclude<D, undefined> | null : D
> & { currentTarget:Host & EventTarget }
type _NoApiHandler<Host, D> =
    | ((event:_NoApiEvent<Host, D>) => void)
    | { handleEvent(event:_NoApiEvent<Host, D>):void }
interface _NoApiListeners {
    on<Name extends never>(
        name:Name,
        handler:_NoApiHandler<this, Name['_detail']>,
        options?:boolean | AddEventListenerOptions
    ):void
    on(
        name:'*',
        handler:(type:string, event:CustomEvent) => void
    ):void
    off<Name extends never>(
        name:Name,
        handler:_NoApiHandler<this, Name['_detail']>,
        options?:boolean | EventListenerOptions
    ):void
    off(
        name:'*',
        handler:(type:string, event:CustomEvent) => void
    ):void
}
type _noApiHost = Expect<Equal<
    InstanceType<typeof _noApiProbe>,
    HTMLElement & { n:number } & {
        readonly events:Readonly<Record<never, never>>
    } & _NoApiListeners
>>

// reflect and inner name declared, attribute-backed props, never both
define('types-reflect-ok')
    .withProps(p => ({ a: p.number(), b: p.string(), c: p.prop(1) }), {
        reflect: ['a'],
        inner: ['b'],
    })

define('types-reflect-undeclared')
    .withProps(p => ({ a: p.number() }), {
        // @ts-expect-error not a declared prop
        reflect: ['nope'],
    })

define('types-inner-prop-only')
    .withProps(p => ({ a: p.prop(1) }), {
        // @ts-expect-error a property-only prop has no attribute
        inner: ['a'],
    })

define('types-reflect-prop-only')
    .withProps(p => ({ a: p.prop(1) }), {
        // @ts-expect-error a property-only prop has no attribute
        reflect: ['a'],
    })

define('types-both-lists')
    .withProps(p => ({ a: p.number() }), {
        reflect: ['a'],
        // @ts-expect-error already in reflect
        inner: ['a'],
    })

// Declared events: keys and detail types on the class, host and ctx.
type _Declared = {
    readonly change:EventName<{ index:number }>
    readonly close:EventName<null>
}
const _eventsProbe = define('types-events')
    .withEvents(e => ({ change: e<{ index:number }>(), close: e() }))
    .setup(ctx => {
        type _ctx = Expect<Equal<typeof ctx.events, _Declared>>
        // @ts-expect-error not a declared event
        ctx.events.nope
    })
const _eventsHost = new _eventsProbe()
type _eventsClass = Expect<Equal<typeof _eventsProbe.events, _Declared>>
type _eventsOnHost = Expect<Equal<typeof _eventsHost.events, _Declared>>
// @ts-expect-error not a declared event
export const _eventsClassNope = _eventsProbe.events.nope
// @ts-expect-error not a declared event
export const _eventsHostNope = _eventsHost.events.nope

// A name is a string, but a plain string is not a declared name
export const _eventsAsString:string = _eventsProbe.events.change
// @ts-expect-error not read from an `events` object
export const _eventsPlain:EventName<null> = 'types-events:close'

// `ctx.emit` checks the detail of a declared name
define('types-emit')
    .withEvents(e => ({
        change: e<{ index:number }>(),
        close: e(),
        maybe: e<string | null>(),
        loose: e<any>(),
    }))
    .setup(ctx => {
        const { change, close, maybe, loose } = ctx.events
        type _returns = Expect<Equal<
            ReturnType<typeof ctx.emit>,
            boolean
        >>

        ctx.emit(change, { index: 2 })
        ctx.emit(change, { index: 2 }, { bubbles: false })
        // @ts-expect-error missing detail
        ctx.emit(change)
        // @ts-expect-error `undefined` is not the declared detail
        ctx.emit(change, undefined, { bubbles: false })
        // @ts-expect-error wrong detail
        ctx.emit(change, { index: 'a' })
        // @ts-expect-error an explicit type argument is no way around it
        ctx.emit<{ index:string }>(change, { index: 'a' })
        // @ts-expect-error `detail` is not an option
        ctx.emit(change, { index: 2 }, { detail: 1 })

        ctx.emit(close)
        ctx.emit(close, undefined, { cancelable: false })
        // @ts-expect-error declared with no detail
        ctx.emit(close, 1)
        // @ts-expect-error a value, where only a placeholder is allowed
        ctx.emit(close, null)

        // A detail type that includes `null`, or `any`, is still a detail
        ctx.emit(maybe, 'a')
        ctx.emit(maybe, null)
        // @ts-expect-error missing detail
        ctx.emit(maybe)
        ctx.emit(loose, 1)
        // @ts-expect-error missing detail
        ctx.emit(loose)

        // Any other string is unchecked, a declared key included
        const name:string = 'dynamic'
        ctx.emit('change')
        ctx.emit('change', 1)
        ctx.emit('change', { index: 'a' }, { composed: true })
        ctx.emit(name)
        ctx.emit(name, { any: 'thing' })
        ctx.emit<number>('change', 1)
        // @ts-expect-error `detail` is not an option
        ctx.emit('change', 1, { detail: 1 })

        ctx.emit(new Event('built'))
        ctx.emit(new CustomEvent('built', { detail: 1 }))
    })

// The same without `withEvents`
define('types-emit-none').setup(ctx => {
    ctx.emit('ping')
    ctx.emit('ping', { any: 'thing' })
    ctx.emit(new Event('built'))
    // Another component's name is checked too
    ctx.emit(_eventsProbe.events.change, { index: 1 })
    // @ts-expect-error missing detail
    ctx.emit(_eventsProbe.events.change)
})

// A union of names takes only a detail that fits every name in it
define('types-emit-union')
    .withEvents(e => ({
        change: e<number>(),
        step: e<number>(),
        close: e(),
        open: e(),
        move: e<{ x:number }>(),
        size: e<{ width:number }>(),
    }))
    .setup(ctx => {
        const { change, step, close, open, move, size } = ctx.events
        const flag = ctx.host.isConnected

        const mixed = flag ? change : close
        // @ts-expect-error `change` needs a number
        ctx.emit(mixed)
        // @ts-expect-error `close` takes no detail
        ctx.emit(mixed, 1)
        // @ts-expect-error `undefined` does not fit `change`
        ctx.emit(mixed, undefined)
        // @ts-expect-error the same for a name written in place
        ctx.emit(flag ? change : close)
        // Narrowing the name first is the way to emit either
        if (flag) ctx.emit(change, 1)
        else ctx.emit(close)

        // Two events with no detail
        ctx.emit(flag ? open : close)
        ctx.emit(flag ? open : close, undefined, { bubbles: false })
        // @ts-expect-error neither takes a detail
        ctx.emit(flag ? open : close, 1)

        // Two events with the same detail type
        ctx.emit(flag ? change : step, 1)
        // @ts-expect-error missing detail
        ctx.emit(flag ? change : step)

        // One object can fit two object details
        const either = flag ? move : size
        const both = { x: 1, width: 2 }
        ctx.emit(either, both)
        const onlyX = { x: 1 }
        // @ts-expect-error `size` needs a `width`
        ctx.emit(either, onlyX)
        // @ts-expect-error missing detail
        ctx.emit(either)

        // With a plain string, the declared name's rule holds
        const orPlain = flag ? change : 'ping'
        ctx.emit(orPlain, 1)
        // @ts-expect-error missing detail
        ctx.emit(orPlain)
        // @ts-expect-error wrong detail
        ctx.emit(orPlain, 'a')

        // Another component's name counts like the component's own
        const foreign = _eventsProbe.events
        // @ts-expect-error no detail fits both
        ctx.emit(flag ? close : foreign.change)
        // @ts-expect-error no detail fits both
        ctx.emit(flag ? close : foreign.change, { index: 1 })
        ctx.emit(flag ? move : foreign.change, { x: 1, index: 1 })
        // @ts-expect-error the other component's `change` needs `index`
        ctx.emit(flag ? move : foreign.change, onlyX)
    })

// The declared names survive every other link and a Host API
const _eventsLinks = define('types-events-links')
    .withEvents(e => ({ change: e<{ index:number }>(), close: e() }))
    .withProps(p => ({ n: p.number() }))
    .withRefs(r => ({ button: r.one() }))
    .withContexts(() => ({}))
    .formAssociated()
    .render(() => '')
    .setup(() => ({ open: ():boolean => true }))
type _eventsLinksClass = Expect<Equal<typeof _eventsLinks.events, _Declared>>
type _eventsLinksHost = Expect<Equal<
    InstanceType<typeof _eventsLinks>['events'],
    _Declared
>>

// A second call replaces the first
const _eventsTwice = define('types-events-twice')
    .withEvents(e => ({ first: e() }))
    .withEvents(e => ({ second: e() }))
    .setup(() => {})
type _eventsReplaced = Expect<Equal<
    keyof typeof _eventsTwice.events,
    'second'
>>

// Without `withEvents` there are no keys
const _noEvents = define('types-events-none').setup(ctx => {
    const names = ctx.events
    type _ctx = Expect<Equal<keyof typeof names, never>>
    return { names: ():object => names }
})
type _noEventsClass = Expect<Equal<keyof typeof _noEvents.events, never>>
type _noEventsHost = Expect<Equal<
    keyof InstanceType<typeof _noEvents>['events'],
    never
>>

// Host `on` and `off` take a declared name; the handler's event has the
// declared detail and the host as its target.
type _EventsHost = typeof _eventsHost
_eventsHost.on(_eventsHost.events.change, ev => {
    type _detail = Expect<Equal<typeof ev.detail, { index:number }>>
    expectAssignable<_EventsHost>(ev.target)
    expectAssignable<PublicTypedEvent<_EventsHost, { index:number }>>(ev)
    type _of = Expect<Equal<
        typeof ev,
        EventOf<typeof _eventsProbe, 'change'>
    >>
}, { once: true })
_eventsHost.off(_eventsProbe.events.close, ev => {
    type _detail = Expect<Equal<typeof ev.detail, null>>
    expectAssignable<_EventsHost>(ev.target)
    type _of = Expect<Equal<typeof ev, EventOf<typeof _eventsProbe, 'close'>>>
}, { capture: true })

// A hand-typed name does not compile, nor does a wrong detail
// @ts-expect-error not read from an `events` object
_eventsHost.on('change', () => {})
// @ts-expect-error not read from an `events` object
_eventsHost.off('types-events:change', () => {})
// @ts-expect-error the detail is not a string
_eventsHost.on(_eventsHost.events.change, (_ev:CustomEvent<string>) => {})
// @ts-expect-error the detail is not a string
_eventsHost.off(_eventsHost.events.change, (_ev:CustomEvent<string>) => {})
const _noEventsEl = new _noEvents()
// @ts-expect-error no declared events
_noEventsEl.on('change', () => {})
// @ts-expect-error no declared events
_noEventsEl.off('change', () => {})

// The wildcard form, on hosts with and without declared events
const _onAny = (_type:string, _event:CustomEvent):void => {}
_eventsHost.on('*', _onAny)
_eventsHost.off('*', _onAny)
_noEventsEl.on('*', _onAny)
_noEventsEl.off('*', _onAny)
// `Parameters` reads the last form of an overloaded method
type _wildOn = Expect<Equal<
    Parameters<_EventsHost['on']>,
    [name:'*', handler:typeof _onAny]
>>
type _wildOff = Expect<Equal<
    Parameters<_EventsHost['off']>,
    [name:'*', handler:typeof _onAny]
>>
// @ts-expect-error the wildcard takes no options
_eventsHost.on('*', _onAny, { once: true })
// @ts-expect-error nor does its `off`
_eventsHost.off('*', _onAny, { capture: true })
// @ts-expect-error nor without declared events
_noEventsEl.on('*', _onAny, true)
// @ts-expect-error a wildcard handler gets the type first
_eventsHost.on('*', (_ev:CustomEvent) => {})

// A listener object works in both
const _listener = {
    handleEvent (ev:EventOf<typeof _eventsProbe, 'change'>) {
        expectAssignable<number>(ev.detail.index)
    },
}
_eventsHost.on(_eventsHost.events.change, _listener)
_eventsHost.off(_eventsHost.events.change, _listener)
_eventsHost.on(_eventsHost.events.change, {
    handleEvent (ev) {
        expectAssignable<{ index:number }>(ev.detail)
    },
})

// A handler declared out of line, typed with EventOf
const _onChange = (_ev:EventOf<typeof _eventsProbe, 'change'>) => {}
_eventsHost.on(_eventsProbe.events.change, _onChange)
_eventsHost.off(_eventsProbe.events.change, _onChange)
const _onTyped = (
    _ev:PublicTypedEvent<_EventsHost, { index:number }>
) => {}
_eventsHost.on(_eventsProbe.events.change, _onTyped)
// @ts-expect-error not a declared event
export type _eventOfNope = EventOf<typeof _eventsProbe, 'nope'>

// With a Host API, the target is the whole host, API included
const _eventsLinksEl = new _eventsLinks()
_eventsLinksEl.on(_eventsLinksEl.events.change, ev => {
    expectAssignable<typeof _eventsLinksEl>(ev.target)
    type _of = Expect<Equal<typeof ev, EventOf<typeof _eventsLinks, 'change'>>>
    expectAssignable<boolean>(ev.target.open())
})

// `EventOf` takes a class whose Host API shadows an HTMLElement member
// with another type (ADR-016)
const _eventsShadow = define('types-events-shadow')
    .withEvents(e => ({ change: e<string>() }))
    .setup(() => ({ click (n:number):number { return n } }))
const _eventsShadowEl = new _eventsShadow()
_eventsShadowEl.on(_eventsShadow.events.change, ev => {
    type _of = Expect<Equal<
        typeof ev,
        EventOf<typeof _eventsShadow, 'change'>
    >>
    expectAssignable<number>(ev.target.click(1))
})

// A Host API member named `on` has the API's type
const _apiOn = define('types-api-on').setup(() => ({
    on: ():boolean => true,
}))
type _apiOnShadow = Expect<Equal<
    InstanceType<typeof _apiOn>['on'],
    () => boolean
>>

// A Host API that shadows only one of `on` and `off` leaves the other
// fully typed: here `off` is the API's, `on` the built-in one
const _apiOffOnly = define('types-api-off-only')
    .withProps(p => ({ index: p.number() }))
    .withEvents(e => ({ change: e<string>() }))
    .setup(() => ({
        off: ():boolean => true,
        close: ():boolean => true,
    }))
const _apiOffOnlyEl = new _apiOffOnly()
const _onApiOffOnly = (_ev:EventOf<typeof _apiOffOnly, 'change'>) => {}
_apiOffOnlyEl.on(_apiOffOnly.events.change, _onApiOffOnly)
_apiOffOnlyEl.on(_apiOffOnly.events.change, ev => {
    type _of = Expect<Equal<
        typeof ev,
        EventOf<typeof _apiOffOnly, 'change'>
    >>
    expectAssignable<typeof _apiOffOnlyEl>(ev.target)
    expectAssignable<number>(ev.target.index)
    expectAssignable<boolean>(ev.target.close())
    // @ts-expect-error neither a declared prop nor a Host API member
    ev.target.nope
})
// @ts-expect-error the detail is not a number
_apiOffOnlyEl.on(_apiOffOnly.events.change, (_ev:CustomEvent<number>) => {})
// @ts-expect-error not read from an `events` object
_apiOffOnlyEl.on('change', () => {})
_apiOffOnlyEl.on('*', _onAny)
// @ts-expect-error a wildcard handler gets the type first
_apiOffOnlyEl.on('*', (_ev:CustomEvent) => {})
type _apiOffOnlyOff = Expect<Equal<
    (typeof _apiOffOnlyEl)['off'],
    () => boolean
>>
// @ts-expect-error the API's `off` takes no arguments
_apiOffOnlyEl.off(_apiOffOnly.events.change, _onApiOffOnly)

// The mirror: `on` is the API's, `off` the built-in one
const _apiOnOnly = define('types-api-on-only')
    .withProps(p => ({ index: p.number() }))
    .withEvents(e => ({ change: e<string>() }))
    .setup(() => ({
        on: ():boolean => true,
        close: ():boolean => true,
    }))
const _apiOnOnlyEl = new _apiOnOnly()
const _onApiOnOnly = (_ev:EventOf<typeof _apiOnOnly, 'change'>) => {}
_apiOnOnlyEl.off(_apiOnOnly.events.change, _onApiOnOnly)
_apiOnOnlyEl.off(_apiOnOnly.events.change, ev => {
    type _of = Expect<Equal<
        typeof ev,
        EventOf<typeof _apiOnOnly, 'change'>
    >>
    expectAssignable<typeof _apiOnOnlyEl>(ev.target)
    expectAssignable<number>(ev.target.index)
    expectAssignable<boolean>(ev.target.close())
    // @ts-expect-error neither a declared prop nor a Host API member
    ev.target.nope
})
// @ts-expect-error the detail is not a number
_apiOnOnlyEl.off(_apiOnOnly.events.change, (_ev:CustomEvent<number>) => {})
// @ts-expect-error not read from an `events` object
_apiOnOnlyEl.off('change', () => {})
_apiOnOnlyEl.off('*', _onAny)
// @ts-expect-error a wildcard handler gets the type first
_apiOnOnlyEl.off('*', (_ev:CustomEvent) => {})
type _apiOnOnlyOn = Expect<Equal<
    (typeof _apiOnOnlyEl)['on'],
    () => boolean
>>
// @ts-expect-error the API's `on` takes no arguments
_apiOnOnlyEl.on(_apiOnOnly.events.change, _onApiOnOnly)

// With both shadowed, both are the API's
const _apiOnOff = define('types-api-on-off')
    .withEvents(e => ({ change: e<string>() }))
    .setup(() => ({
        on: ():boolean => true,
        off: ():number => 1,
    }))
const _apiOnOffEl = new _apiOnOff()
type _apiOnOffBoth = Expect<Equal<
    [(typeof _apiOnOffEl)['on'], (typeof _apiOnOffEl)['off']],
    [() => boolean, () => number]
>>
// @ts-expect-error the API's `on` takes no arguments
_apiOnOffEl.on(_apiOnOff.events.change, () => {})
// @ts-expect-error the API's `off` takes no arguments
_apiOnOffEl.off(_apiOnOff.events.change, () => {})

// The listener types are public, one for each method and one for both
type _ChangeEvents = { change:EventName<string> }
export const _publicListeners = (
    onOnly:PublicHostOn<_ChangeEvents>,
    offOnly:PublicHostOff<_ChangeEvents>,
    both:PublicHostListeners<_ChangeEvents>
) => {
    onOnly.on(_apiOnOff.events.change, () => {})
    offOnly.off(_apiOnOff.events.change, () => {})
    expectAssignable<typeof onOnly & typeof offOnly>(both)
    // @ts-expect-error it has `on` only
    onOnly.off
    // @ts-expect-error it has `off` only
    offOnly.on
}

// ctx.on types the event of a declared name, and keeps its other forms
define('types-ctx-on').setup(ctx => {
    ctx.on(_eventsHost, _eventsProbe.events.change, ev => {
        type _event = Expect<Equal<typeof ev, CustomEvent<{ index:number }>>>
        expectAssignable<number>(ev.detail.index)
    }, { once: true })
    // @ts-expect-error the detail has no such key
    ctx.on(_eventsHost, _eventsProbe.events.change, ev => ev.detail.nope)
    const onString = (_ev:CustomEvent<string>) => {}
    // @ts-expect-error the detail is not a string
    ctx.on(_eventsHost, _eventsProbe.events.change, onString)
    ctx.on(ctx.host, 'click', ev => {
        expectAssignable<HTMLElementEventMap['click']>(ev)
    })
    const listener:EventListener = () => {}
    ctx.on(window, 'some:event', listener)
    ctx.on(window, 'some:event', ev => { expectAssignable<Event>(ev) })
})

// The DOM delivers `null` for an `undefined` detail, so a listener's
// detail has `null` where the declared type has `undefined`.
const _undefProbe = define('types-events-undefined')
    .withProps(p => ({ index: p.number() }))
    .withEvents(e => ({
        pick: e<number | undefined>(),
        change: e<{ index:number }>(),
        close: e(),
        loose: e<any>(),
        opaque: e<unknown>(),
    }))
    .setup(ctx => {
        const { pick } = ctx.events
        // `ctx.emit` takes the declared type
        ctx.emit(pick, undefined)
        ctx.emit(pick, 1)
        // @ts-expect-error `null` is not the declared detail
        ctx.emit(pick, null)
        return { open: ():boolean => true }
    })
const _undefHost = new _undefProbe()
const _undefEvents = _undefProbe.events
_undefHost.on(_undefEvents.pick, ev => {
    type _detail = Expect<Equal<typeof ev.detail, number | null>>
    type _of = Expect<Equal<typeof ev, EventOf<typeof _undefProbe, 'pick'>>>
    // @ts-expect-error the detail is `null`, never `undefined`
    expectAssignable<number | undefined>(ev.detail)
})
_undefHost.off(_undefEvents.pick, ev => {
    type _detail = Expect<Equal<typeof ev.detail, number | null>>
    // @ts-expect-error the detail is `null`, never `undefined`
    expectAssignable<number | undefined>(ev.detail)
})
_undefHost.on(_undefEvents.pick, {
    handleEvent (ev) {
        type _detail = Expect<Equal<typeof ev.detail, number | null>>
        // @ts-expect-error the detail is `null`, never `undefined`
        expectAssignable<number | undefined>(ev.detail)
    },
})
_undefHost.off(_undefEvents.pick, {
    handleEvent (ev) {
        type _detail = Expect<Equal<typeof ev.detail, number | null>>
        // @ts-expect-error the detail is `null`, never `undefined`
        expectAssignable<number | undefined>(ev.detail)
    },
})
type _undefOf = Expect<Equal<
    EventOf<typeof _undefProbe, 'pick'>['detail'],
    number | null
>>
export const _undefOutOfLine = (ev:EventOf<typeof _undefProbe, 'pick'>) => {
    // @ts-expect-error the detail is `null`, never `undefined`
    expectAssignable<number | undefined>(ev.detail)
}
define('types-ctx-on-undefined').setup(ctx => {
    ctx.on(_undefHost, _undefEvents.pick, ev => {
        type _detail = Expect<Equal<typeof ev.detail, number | null>>
        // @ts-expect-error the detail is `null`, never `undefined`
        expectAssignable<number | undefined>(ev.detail)
    })
    // A handler declared on its own writes `null` for `undefined` too
    const onPick = (_ev:CustomEvent<number | null>) => {}
    ctx.on(_undefHost, _undefEvents.pick, onPick)
    const onDeclared = (_ev:CustomEvent<number | undefined>) => {}
    // @ts-expect-error the detail is `null`, never `undefined`
    ctx.on(_undefHost, _undefEvents.pick, onDeclared)
    // Other details are as declared
    ctx.on(_undefHost, _undefEvents.change, ev => {
        type _detail = Expect<Equal<typeof ev.detail, { index:number }>>
        // @ts-expect-error `null` is not added
        expectAssignable<null>(ev.detail)
    })
    ctx.on(_undefHost, _undefEvents.close, ev => {
        type _detail = Expect<Equal<typeof ev.detail, null>>
        // @ts-expect-error declared with no detail
        expectAssignable<undefined>(ev.detail)
    })
})
_undefHost.on(_undefEvents.change, ev => {
    type _detail = Expect<Equal<typeof ev.detail, { index:number }>>
    // @ts-expect-error `null` is not added
    expectAssignable<null>(ev.detail)
})
_undefHost.on(_undefEvents.close, ev => {
    type _detail = Expect<Equal<typeof ev.detail, null>>
    // @ts-expect-error declared with no detail
    expectAssignable<undefined>(ev.detail)
})
type _undefOfOthers = Expect<Equal<
    [
        EventOf<typeof _undefProbe, 'change'>['detail'],
        EventOf<typeof _undefProbe, 'close'>['detail'],
        EventOf<typeof _undefProbe, 'loose'>['detail'],
        EventOf<typeof _undefProbe, 'opaque'>['detail'],
    ],
    [{ index:number }, null, any, unknown]
>>

// `ev.currentTarget` is the host `on` was called on, API included
_undefHost.on(_undefEvents.change, ev => {
    expectAssignable<typeof _undefHost>(ev.currentTarget)
    expectAssignable<number>(ev.currentTarget.index)
    expectAssignable<boolean>(ev.currentTarget.open())
    // @ts-expect-error neither a declared prop nor a Host API member
    ev.currentTarget.nope
})
_undefHost.off(_undefEvents.change, {
    handleEvent (ev) {
        expectAssignable<typeof _undefHost>(ev.currentTarget)
        // @ts-expect-error neither a declared prop nor a Host API member
        ev.currentTarget.nope
    },
})
export const _currentOutOfLine = (
    ev:EventOf<typeof _undefProbe, 'change'>
) => {
    expectAssignable<boolean>(ev.currentTarget.open())
    // @ts-expect-error neither a declared prop nor a Host API member
    ev.currentTarget.nope
}

// `on`, `off` and `events` are taken on every host
define('types-prop-on')
    // @ts-expect-error reserved
    .withProps(p => ({ on: p.boolean() }))
define('types-prop-off')
    // @ts-expect-error reserved
    .withProps(p => ({ n: p.number(), off: p.prop(1) }))
define('types-prop-events')
    // @ts-expect-error reserved
    .withProps(p => ({ events: p.json<string[]>() }))

// ctx.host has the declared props, `on`, `off` and `events`. Reading it
// does not stop the Host API from being inferred on the class.
const _ctxHost = define('types-ctx-host')
    .withProps(p => ({
        index: p.number(),
        label: p.string(),
        items: p.prop<string[]>([]),
    }))
    .withEvents(e => ({ change: e<{ index:number }>(), close: e() }))
    .setup(ctx => {
        const { host } = ctx
        type _index = Expect<Equal<typeof host.index, number>>
        type _label = Expect<Equal<typeof host.label, string>>
        type _items = Expect<Equal<typeof host.items, string[]>>
        expectAssignable<HTMLElement>(host)
        type _events = Expect<Equal<typeof host.events, _Declared>>
        host.on(host.events.change, ev => {
            type _detail = Expect<Equal<typeof ev.detail, { index:number }>>
            expectAssignable<number>(ev.target.index)
            expectAssignable<number>(ev.currentTarget.index)
            // @ts-expect-error not a declared prop
            ev.currentTarget.nope
        })
        // @ts-expect-error not read from an `events` object
        host.on('change', () => {})
        // @ts-expect-error not a declared prop
        host.nope
        // @ts-expect-error a Host API member is not on ctx.host
        host.open
        return { open: ():number => host.index }
    })
type _ctxHostApi = Expect<Equal<
    ReturnType<InstanceType<typeof _ctxHost>['open']>,
    number
>>

// With no Host API, it is the type of `new El()`
type _CtxHostOf<B extends { setup:(fn:never) => unknown }> =
    Parameters<Parameters<B['setup']>[0]>[0] extends { host:infer H } ?
        H :
        never
const _ctxSameBuilder = define('types-ctx-host-same')
    .withProps(p => ({ index: p.number() }))
    .withEvents(e => ({ change: e<{ index:number }>(), close: e() }))
const _ctxSame = _ctxSameBuilder.setup(() => {})
type _CtxSame = _CtxHostOf<typeof _ctxSameBuilder>
type _NewSame = InstanceType<typeof _ctxSame>
type _ctxHostOn = Expect<Equal<_CtxSame['on'], _NewSame['on']>>
type _ctxHostOff = Expect<Equal<_CtxSame['off'], _NewSame['off']>>
type _ctxHostEvents = Expect<Equal<_CtxSame['events'], _NewSame['events']>>
type _ctxHostWhole = Expect<Equal<_CtxSame, _NewSame>>

// Undeclared props add no index signature, in the chain or in a bare
// `SetupContext`
define('types-ctx-host-bare').setup(ctx => {
    expectAssignable<HTMLElement>(ctx.host)
    // @ts-expect-error no declared props
    ctx.host.nope
    // @ts-expect-error no declared events
    ctx.host.on('change', () => {})
})
export const _bareContext = (ctx:SetupContext) => {
    expectAssignable<HTMLElement>(ctx.host)
    // @ts-expect-error no declared props
    ctx.host.nope
}

// A form-associated context keeps its members beside the typed host
define('types-ctx-host-form')
    .withProps(p => ({ index: p.number() }))
    .formAssociated()
    .setup(ctx => {
        expectAssignable<number>(ctx.host.index)
        expectAssignable<ElementInternals>(ctx.internals)
        ctx.form({ reset: () => {} })
    })
define('types-ctx-host-no-form')
    .withProps(p => ({ index: p.number() }))
    .setup(ctx => {
        // @ts-expect-error needs formAssociated
        ctx.internals
        // @ts-expect-error needs formAssociated
        ctx.form
    })
