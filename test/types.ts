import { define } from '../src/index.js'
import { refsDSL } from '../src/builders.js'
import type { resolveContextSignal } from '../src/context.js'
import { html, type Markup } from '../src/htm.js'
import type {
    RefsMap,
    SingleRefDef,
    MultipleRefDef,
    TypedEvent,
} from '../src/types.js'
import type {
    Serialized as PublicSerialized,
    Signal as PublicSignal,
    ReadonlySignal as PublicReadonlySignal,
    RenderParts as PublicRenderParts,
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
type _noApiHost = Expect<Equal<
    InstanceType<typeof _noApiProbe>,
    HTMLElement & { n:number }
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
