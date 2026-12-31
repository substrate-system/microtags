import { test } from '@substrate-system/tapzero'
import type { StandardSchemaV1 } from '@standard-schema/spec'
import {
    signal,
    computed,
    effect,
    batch,
    untracked,
} from './engine.js'
import { define, bindProp } from '../src/index.js'
import { factory } from '../src/factory.js'
import { coerceNumber } from '../src/util.js'
import { ComponentBuilder } from '../src/builders.js'
import {
    createContext,
    provide,
    resolveContextSignal,
} from '../src/context.js'
import type { ContextToken } from '../src/types.js'
import { render, renderList } from '../src/render.js'
import { html, raw } from '../src/htm.js'
import { parityCases, stripMarkers } from './parity.js'
import {
    html as bhtml,
    raw as braw,
    mount,
} from '../src/htm.browser.js'
import { Counter } from '../example-hydration/components/counter.js'
import { Badge } from '../example-hydration/components/badge.js'
import { Notice } from '../example-hydration/components/notice.js'
import { IndexPage } from '../example-hydration/pages/index.js'
import { NoticePage } from '../example-hydration/pages/notice.js'
// `microtags/htm` resolves to dist, a second copy of the templater
import {
    mount as pageMount,
    html as dhtml,
    raw as draw,
} from 'microtags/htm'
import { State } from '../example-hydration/state.js'
import { libraryButton } from './library-button.js'
import '../src/wildcard.js'

test('placeholder test', t => {
    t.ok(true, 'test harness is wired')
})

test('peek reads a signal without subscribing', t => {
    const count = signal(0)
    let runs = 0

    effect(() => {
        runs++
        // peek inside an effect should NOT create a subscription
        count.peek()
    })

    t.equal(runs, 1, 'effect runs once on creation')

    count.value = 1
    t.equal(runs, 1, 'effect does NOT re-run when peeked signal changes')
})

test('untracked reads do not create subscriptions', t => {
    const a = signal(10)
    let runs = 0

    effect(() => {
        runs++
        untracked(() => a.value)
    })

    t.equal(runs, 1, 'effect runs once on creation')
    a.value = 20
    t.equal(runs, 1, 'effect does NOT re-run after untracked read')
})

test('peek returns current signal value', t => {
    const s = signal('hello')
    t.equal(s.peek(), 'hello', 'peek returns current value')
    s.value = 'world'
    t.equal(s.peek(), 'world', 'peek returns updated value')
})

test('untracked restores subscription context', t => {
    const a = signal(0)
    const b = signal(0)
    let runs = 0

    effect(() => {
        runs++
        a.value // tracked
        untracked(() => b.value) // not tracked
    })

    t.equal(runs, 1, 'initial run')
    b.value = 1
    t.equal(runs, 1, 'b change does not trigger re-run')
    a.value = 1
    t.equal(runs, 2, 'a change does trigger re-run')
})

// US-011: define and reactive-props tests

test('define: registers a working custom element', t => {
    define('test-us011-define').setup(() => {})
    const el = document.createElement('test-us011-define')
    document.body.appendChild(el)
    t.ok(el instanceof HTMLElement, 'created element is an HTMLElement')
    t.ok(
        customElements.get('test-us011-define') !== undefined,
        'element is registered in customElements registry'
    )
    document.body.removeChild(el)
})

test('define: a second setup for a registered tag does not throw', t => {
    let runs = 0
    const First = define('test-define-twice').setup(() => { runs++ })
    try {
        define('test-define-twice').setup(() => {})
        t.ok(true, 'second setup did not throw')
    } catch (err) {
        t.fail('second setup threw: ' + String(err))
    }
    t.equal(
        customElements.get('test-define-twice'),
        First,
        'the first registration is kept'
    )
    const el = document.createElement('test-define-twice')
    document.body.appendChild(el)
    t.equal(runs, 1, 'the registered component runs its setup')
    document.body.removeChild(el)
})

test('reactive props: reading, writing, and reacting', t => {
    let effectRuns = 0
    let lastValue:number | undefined
    let propSignal:{ value:number } | undefined

    define('test-us011-reactive-props')
        .withProps((p) => ({ count: p.number() }))
        .setup((ctx) => {
            propSignal = ctx.props.count
            ctx.effect(() => {
                lastValue = ctx.props.count.value
                effectRuns++
            })
        })

    const el = document.createElement('test-us011-reactive-props')
    el.setAttribute('count', '1')
    document.body.appendChild(el)

    t.equal(lastValue, 1, 'effect reads initial prop value')
    t.equal(effectRuns, 1, 'effect ran once on connect')

    // Write to the prop signal directly (not via attribute)
    propSignal!.value = 99
    t.equal(lastValue, 99, 'effect re-ran after writing to prop signal')
    t.equal(effectRuns, 2, 'effect ran twice total')

    document.body.removeChild(el)
})

// US-004: factory lifecycle tests

test('factory: creates HTMLElement subclass with no shadow DOM', t => {
    const El = factory({
        props: {},
        observedAttrNames: [],
        setup: () => {},
    })
    customElements.define('test-factory-basic', El)
    const el = document.createElement('test-factory-basic')
    document.body.appendChild(el)
    t.ok(el instanceof HTMLElement, 'is an HTMLElement')
    t.equal(el.shadowRoot, null, 'no shadow DOM')
    document.body.removeChild(el)
})

test('factory: connectedCallback hydrates props from attributes', t => {
    let capturedCount:number | undefined
    const El = factory({
        props: { count: coerceNumber },
        observedAttrNames: ['count'],
        setup: (ctx) => {
            capturedCount = ctx.props.count.value
        },
    })
    customElements.define('test-factory-hydrate', El)
    const el = document.createElement('test-factory-hydrate')
    el.setAttribute('count', '42')
    document.body.appendChild(el)
    t.equal(capturedCount, 42, 'prop hydrated from attribute on connect')
    document.body.removeChild(el)
})

test('factory: attributeChangedCallback updates prop signal', t => {
    let effectRunCount = 0
    const El = factory({
        props: { count: coerceNumber },
        observedAttrNames: ['count'],
        setup: (ctx) => {
            ctx.effect(() => {
                ctx.props.count.value // track the signal
                effectRunCount++
            })
        },
    })
    customElements.define('test-factory-attr-changed', El)
    const el = document.createElement('test-factory-attr-changed')
    document.body.appendChild(el)
    t.equal(effectRunCount, 1, 'effect ran once on connect')
    el.setAttribute('count', '5')
    t.equal(effectRunCount, 2, 'effect re-ran after attributeChangedCallback')
    document.body.removeChild(el)
})

test('factory: disconnectedCallback runs all registered cleanups', async t => {
    let cleanupCount = 0
    const El = factory({
        props: {},
        observedAttrNames: [],
        setup: (ctx) => {
            ctx.onCleanup(() => cleanupCount++)
            ctx.onCleanup(() => cleanupCount++)
        },
    })
    customElements.define('test-factory-cleanup', El)
    const el = document.createElement('test-factory-cleanup')
    document.body.appendChild(el)
    t.equal(cleanupCount, 0, 'cleanups not run before disconnect')
    document.body.removeChild(el)
    await Promise.resolve()
    t.equal(cleanupCount, 2, 'both cleanups ran on disconnect')
})

test('factory: effects are disposed on disconnect', async t => {
    let effectRunCount = 0
    const count = signal(0)
    const El = factory({
        props: {},
        observedAttrNames: [],
        setup: (ctx) => {
            ctx.effect(() => {
                count.value // track external signal
                effectRunCount++
            })
        },
    })
    customElements.define('test-factory-effect-dispose', El)
    const el = document.createElement('test-factory-effect-dispose')
    document.body.appendChild(el)
    t.equal(effectRunCount, 1, 'effect ran on connect')
    count.value = 1
    t.equal(effectRunCount, 2, 'effect ran after signal change')
    document.body.removeChild(el)
    await Promise.resolve()
    count.value = 2
    t.equal(effectRunCount, 2, 'effect did NOT run after disconnect')
})

test('factory: reconnecting re-runs setup with fresh scope', async t => {
    let setupCount = 0
    let cleanupCount = 0
    const El = factory({
        props: {},
        observedAttrNames: [],
        setup: (ctx) => {
            setupCount++
            ctx.onCleanup(() => cleanupCount++)
        },
    })
    customElements.define('test-factory-reconnect', El)
    const el = document.createElement('test-factory-reconnect')
    document.body.appendChild(el)
    t.equal(setupCount, 1, 'setup ran once on first connect')
    document.body.removeChild(el)
    await Promise.resolve()
    t.equal(cleanupCount, 1, 'cleanup ran on disconnect')
    document.body.appendChild(el)
    t.equal(setupCount, 2, 'setup re-ran on reconnect')
    document.body.removeChild(el)
    await Promise.resolve()
    t.equal(cleanupCount, 2, 'cleanup ran again on second disconnect')
})

test('factory: a same-tick insertBefore move keeps the host set up', async t => {
    let setups = 0
    let cleanups = 0
    define('test-factory-insert-move')
        .setup(ctx => {
            setups++
            ctx.onCleanup(() => cleanups++)
        })
    const box = document.createElement('div')
    const el = document.createElement('test-factory-insert-move')
    const other = document.createElement('p')
    box.append(el, other)
    document.body.appendChild(box)
    box.insertBefore(other, el)
    box.insertBefore(el, other)
    await Promise.resolve()
    t.equal(cleanups, 0, 'no cleanups ran')
    t.equal(setups, 1, 'setup did not run again')
    box.remove()
})

test('factory: a real removal runs cleanups once, after a microtask', async t => {
    let cleanups = 0
    define('test-factory-remove-once')
        .setup(ctx => { ctx.onCleanup(() => cleanups++) })
    const el = document.createElement('test-factory-remove-once')
    document.body.appendChild(el)
    el.remove()
    await Promise.resolve()
    t.equal(cleanups, 1, 'cleanups ran exactly once')
    await Promise.resolve()
    t.equal(cleanups, 1, 'and not again')
})

test('factory: removing a host twice in one tick cleans up once', async t => {
    let setups = 0
    let cleanups = 0
    define('test-factory-remove-twice')
        .setup(ctx => {
            setups++
            ctx.onCleanup(() => cleanups++)
        })
    const el = document.createElement('test-factory-remove-twice')
    document.body.appendChild(el)
    el.remove()
    document.body.appendChild(el)
    el.remove()
    await Promise.resolve()
    t.equal(cleanups, 1, 'cleanups ran once')
    t.equal(setups, 1, 'setup ran once')
})

test('factory: reconnecting after teardown runs setup again', async t => {
    let setups = 0
    let cleanups = 0
    define('test-factory-reconnect-after')
        .setup(ctx => {
            setups++
            ctx.onCleanup(() => cleanups++)
        })
    const el = document.createElement('test-factory-reconnect-after')
    document.body.appendChild(el)
    el.remove()
    await Promise.resolve()
    document.body.appendChild(el)
    t.equal(cleanups, 1, 'first connection was torn down')
    t.equal(setups, 2, 'setup ran again')
    el.remove()
    await Promise.resolve()
    t.equal(cleanups, 2, 'second connection torn down')
})

test('factory: reconnect preserves programmatically-set prop values', async t => {
    // Capture the signal reference during setup so we can write to it directly
    // (simulates external code setting a prop without going through attributes)
    let capturedSignal:{ value:number } | null = null
    const captured:number[] = []
    const El = factory({
        props: { count: coerceNumber },
        observedAttrNames: ['count'],
        setup: (ctx) => {
            if (capturedSignal === null) {
                capturedSignal = ctx.props.count
            }
            captured.push(ctx.props.count.value)
        },
    })
    customElements.define('test-factory-preserve', El)
    const el = document.createElement('test-factory-preserve')
    document.body.appendChild(el) // first connect: no attr → count = NaN
    capturedSignal!.value = 42 // programmatically set count to 42
    document.body.removeChild(el) // disconnect: cleanups run, signal stays 42
    await Promise.resolve()
    document.body.appendChild(el) // reconnect: no attr → signal keeps 42
    t.equal(captured[1], 42, 'reconnect: programmatically-set value preserved')
    document.body.removeChild(el)
})

/**
 * Teardown runs in a queued microtask, where a throwing cleanup would
 * reach the page as an uncaught error and fail the run. Capture the
 * tasks queued by `remove`, run them here, and return the first error.
 */
function catchTeardown (remove:() => void):Error|null {
    const queue = window.queueMicrotask
    const tasks:VoidFunction[] = []
    window.queueMicrotask = fn => { tasks.push(fn) }
    try {
        remove()
    } finally {
        window.queueMicrotask = queue
    }
    let caught:Error|null = null
    for (const fn of tasks) {
        try {
            fn()
        } catch (err) {
            caught ??= err as Error
        }
    }
    return caught
}

test('factory: cleanup errors: remaining cleanups run, first error re-throws', t => {
    let secondCleanupRan = false
    const El = factory({
        props: {},
        observedAttrNames: [],
        setup: (ctx) => {
            ctx.onCleanup(() => { throw new Error('first') })
            ctx.onCleanup(() => { secondCleanupRan = true })
        },
    })
    customElements.define('test-factory-cleanup-err', El)
    const el = document.createElement('test-factory-cleanup-err')
    document.body.appendChild(el)

    const caughtErr = catchTeardown(() => document.body.removeChild(el))
    t.ok(secondCleanupRan, 'second cleanup ran despite first throwing')
    t.ok(caughtErr !== null, 'first error was re-thrown')
    t.equal(caughtErr?.message, 'first', 'correct error re-thrown')
})

// US-005: withProps builder tests

test('withProps: p.number() hydrates number from attribute', t => {
    let capturedValue:number | undefined
    new ComponentBuilder('test-wp-number')
        .withProps((p) => ({ count: p.number() }))
        .setup((ctx) => { capturedValue = ctx.props.count.value })

    const el = document.createElement('test-wp-number')
    el.setAttribute('count', '7')
    document.body.appendChild(el)
    t.equal(capturedValue, 7, 'number prop coerced from attribute')
    document.body.removeChild(el)
})

test('withProps: p.string() hydrates string from attribute', t => {
    let capturedValue:string | undefined
    new ComponentBuilder('test-wp-string')
        .withProps((p) => ({ label: p.string() }))
        .setup((ctx) => { capturedValue = ctx.props.label.value })

    const el = document.createElement('test-wp-string')
    el.setAttribute('label', 'hello')
    document.body.appendChild(el)
    t.equal(capturedValue, 'hello', 'string prop hydrated from attribute')
    document.body.removeChild(el)
})

test('withProps: p.boolean() coerces attribute presence', t => {
    let capturedTrue:boolean | undefined
    let capturedFalse:boolean | undefined

    new ComponentBuilder('test-wp-bool-true')
        .withProps((p) => ({ active: p.boolean() }))
        .setup((ctx) => { capturedTrue = ctx.props.active.value })

    new ComponentBuilder('test-wp-bool-false')
        .withProps((p) => ({ active: p.boolean() }))
        .setup((ctx) => { capturedFalse = ctx.props.active.value })

    const elT = document.createElement('test-wp-bool-true')
    elT.setAttribute('active', '')
    document.body.appendChild(elT)
    t.equal(capturedTrue, true, 'boolean true when attribute present')
    document.body.removeChild(elT)

    const elF = document.createElement('test-wp-bool-false')
    document.body.appendChild(elF)
    t.equal(capturedFalse, false, 'boolean false when attribute absent')
    document.body.removeChild(elF)
})

test('withProps: p.json() parses attribute as JSON', t => {
    let capturedValue:{ x:number } | undefined
    new ComponentBuilder('test-wp-json')
        .withProps((p) => ({ data: p.json<{ x: number }>() }))
        .setup((ctx) => { capturedValue = ctx.props.data.value })

    const el = document.createElement('test-wp-json')
    el.setAttribute('data', '{"x":42}')
    document.body.appendChild(el)
    t.deepEqual(capturedValue, { x: 42 }, 'json prop parsed from attribute')
    document.body.removeChild(el)
})

test('withProps: p.schema() accepts a Standard Schema validator', t => {
    const numSchema:StandardSchemaV1<unknown, number> = {
        '~standard': {
            version: 1,
            vendor: 'test',
            validate: (value) => {
                const n = Number(value)
                return isNaN(n)
                    ? { issues: [{ message: 'not a number' }] }
                    : { value: n }
            },
        },
    }

    let capturedValue:number | undefined
    new ComponentBuilder('test-wp-schema')
        .withProps((p) => ({ count: p.schema(numSchema) }))
        .setup((ctx) => { capturedValue = ctx.props.count.value })

    const el = document.createElement('test-wp-schema')
    el.setAttribute('count', '99')
    document.body.appendChild(el)
    t.equal(capturedValue, 99, 'schema prop validated and coerced')
    document.body.removeChild(el)
})

test('withProps: p.prop() creates a property-only (non-observed) prop', t => {
    let capturedValue:number | undefined
    let attrChangeCount = 0

    new ComponentBuilder('test-wp-prop-only')
        .withProps((p) => ({ internal: p.prop(42) }))
        .setup((ctx) => {
            capturedValue = ctx.props.internal.value
            ctx.effect(() => {
                ctx.props.internal.value
                attrChangeCount++
            })
        })

    const el = document.createElement('test-wp-prop-only')
    document.body.appendChild(el)

    t.equal(capturedValue, 42, 'prop() uses initial value')

    // Setting an attribute with the same name should NOT update the signal
    // (attribute is not observed)
    el.setAttribute('internal', '999')
    t.equal(attrChangeCount, 1, 'signal not updated by attribute set')

    document.body.removeChild(el)
})

test('withProps: observed attributes react to attributeChangedCallback', t => {
    let runCount = 0
    new ComponentBuilder('test-wp-observed')
        .withProps((p) => ({ count: p.number() }))
        .setup((ctx) => {
            ctx.effect(() => {
                ctx.props.count.value
                runCount++
            })
        })

    const el = document.createElement('test-wp-observed')
    document.body.appendChild(el)
    t.equal(runCount, 1, 'effect ran once on connect')
    el.setAttribute('count', '1')
    t.equal(runCount, 2, 'effect re-ran after attribute change')
    document.body.removeChild(el)
})

// US-006: withRefs and withContexts builder tests

test('withRefs: r.one resolves single [data-ref] element', t => {
    let capturedRef:Element | undefined
    new ComponentBuilder('test-refs-one')
        .withRefs((r) => ({ button: r.one() }))
        .setup((ctx) => { capturedRef = ctx.refs.button })

    const el = document.createElement('test-refs-one')
    const btn = document.createElement('button')
    btn.setAttribute('data-ref', 'button')
    el.appendChild(btn)
    document.body.appendChild(el)
    t.ok(capturedRef === btn, 'r.one resolves to matching element')
    document.body.removeChild(el)
})

test('withRefs: r.all resolves multiple [data-ref] elements', t => {
    let capturedRefs:Element[] | undefined
    new ComponentBuilder('test-refs-all')
        .withRefs((r) => ({ items: r.all() }))
        .setup((ctx) => { capturedRefs = ctx.refs.items })

    const el = document.createElement('test-refs-all')
    const item1 = document.createElement('li')
    item1.setAttribute('data-ref', 'items')
    const item2 = document.createElement('li')
    item2.setAttribute('data-ref', 'items')
    el.appendChild(item1)
    el.appendChild(item2)
    document.body.appendChild(el)
    t.equal(capturedRefs?.length, 2, 'r.all resolves to array')
    t.ok(capturedRefs?.[0] === item1, 'first element matches')
    t.ok(capturedRefs?.[1] === item2, 'second element matches')
    document.body.removeChild(el)
})

test('withRefs: r.all returns empty array when no matches', t => {
    let capturedRefs:Element[] | undefined
    new ComponentBuilder('test-refs-all-empty')
        .withRefs((r) => ({ items: r.all() }))
        .setup((ctx) => { capturedRefs = ctx.refs.items })

    const el = document.createElement('test-refs-all-empty')
    document.body.appendChild(el)
    t.ok(Array.isArray(capturedRefs), 'r.all returns array')
    t.equal(capturedRefs?.length, 0, 'empty array when no matches')
    document.body.removeChild(el)
})

test('withRefs: r.one throws when ref element not found', t => {
    new ComponentBuilder('test-refs-missing')
        .withRefs((r) => ({ missing: r.one() }))
        .setup(() => {})

    const el = document.createElement('test-refs-missing')
    let caughtErr:Error | null = null
    try {
        (el as any).connectedCallback()
    } catch (err) {
        caughtErr = err as Error
    }
    t.ok(caughtErr !== null, 'throws when r.one ref not found')
})

test('withRefs: r.one(selector) resolves by CSS selector', t => {
    let capturedRef:Element | undefined
    new ComponentBuilder('test-refs-one-selector')
        .withRefs((r) => ({ code: r.one('code') }))
        .setup((ctx) => { capturedRef = ctx.refs.code })

    const el = document.createElement('test-refs-one-selector')
    const code = document.createElement('code')
    el.appendChild(code)
    document.body.appendChild(el)
    t.ok(capturedRef === code, 'r.one(selector) resolves by selector')
    document.body.removeChild(el)
})

test('withRefs: r.one(tag) resolves an element by tag name', t => {
    let capturedRef:Element | undefined
    new ComponentBuilder('test-refs-one-tag')
        .withRefs((r) => ({ save: r.one('button') }))
        .setup((ctx) => { capturedRef = ctx.refs.save })

    const el = document.createElement('test-refs-one-tag')
    const btn = document.createElement('button')
    el.appendChild(btn)
    document.body.appendChild(el)
    t.ok(capturedRef === btn, 'r.one(tag) resolves the tag element')
    document.body.removeChild(el)
})

test('withRefs: r.all(selector) resolves multiple by CSS selector', t => {
    let capturedRefs:Element[] | undefined
    new ComponentBuilder('test-refs-all-selector')
        .withRefs((r) => ({ items: r.all('li') }))
        .setup((ctx) => { capturedRefs = ctx.refs.items })

    const el = document.createElement('test-refs-all-selector')
    const item1 = document.createElement('li')
    const item2 = document.createElement('li')
    el.appendChild(item1)
    el.appendChild(item2)
    document.body.appendChild(el)
    t.equal(capturedRefs?.length, 2, 'r.all(selector) resolves to array')
    t.ok(capturedRefs?.[0] === item1, 'first selector element matches')
    t.ok(capturedRefs?.[1] === item2, 'second selector element matches')
    document.body.removeChild(el)
})

test('withContexts: context keys appear in ctx.contexts', t => {
    const ThemeCtx = createContext<string>()
    let capturedContexts:Record<string, unknown> | undefined
    new ComponentBuilder('test-ctx-keys')
        .withContexts(() => ({ theme: ThemeCtx }))
        .setup((ctx) => { capturedContexts = ctx.contexts })

    const wrapper = document.createElement('div')
    const el = document.createElement('test-ctx-keys')
    wrapper.appendChild(el)
    provide(wrapper, ThemeCtx, 'light')
    document.body.appendChild(wrapper)
    t.ok(capturedContexts !== undefined, 'contexts object present')
    t.ok('theme' in (capturedContexts ?? {}), 'context key present')
    document.body.removeChild(wrapper)
})

// US-007: setup context (ctx) tests

test('ctx.host: is the element that connected', t => {
    const seen:HTMLElement[] = []
    const El = define('test-ctx-host')
        .withProps(p => ({ index: p.number() }))
        .withEvents(e => ({ change: e() }))
        .setup(ctx => { seen.push(ctx.host) })
    const el = new El()
    document.body.appendChild(el)
    t.equal(seen.length, 1, 'setup ran once')
    t.ok(seen[0] === el, 'ctx.host is the element itself')
    el.remove()
})

test('ctx.on: listener is called and auto-removed on disconnect', async t => {
    let clickCount = 0
    const El = factory({
        props: {},
        observedAttrNames: [],
        setup: (ctx) => {
            ctx.on(ctx.host, 'click', () => { clickCount++ })
        },
    })
    customElements.define('test-ctx-on', El)
    const el = document.createElement('test-ctx-on')
    document.body.appendChild(el)
    el.click()
    t.equal(clickCount, 1, 'listener fired on click')
    document.body.removeChild(el)
    await Promise.resolve()
    el.click()
    t.equal(clickCount, 1, 'listener not called after disconnect')
})

test('ctx.emit: string form dispatches a bubbling CustomEvent with detail', t => {
    let received:CustomEvent | null = null
    let returned:boolean | null = null
    const El = factory({
        props: {},
        observedAttrNames: [],
        setup: (ctx) => {
            ctx.on(ctx.host, 'click', () => {
                returned = ctx.emit('ping', { value: 42 })
            })
        },
    })
    customElements.define('test-ctx-emit', El)
    const el = document.createElement('test-ctx-emit')
    const onPing = (ev:Event) => { received = ev as CustomEvent }
    document.body.addEventListener('ping', onPing)
    document.body.appendChild(el)

    el.click()

    t.ok(received, 'event bubbled up to document.body')
    t.equal(received!.detail.value, 42, 'detail passed through')
    t.equal(returned, true, 'returns dispatchEvent result when not canceled')

    document.body.removeEventListener('ping', onPing)
    document.body.removeChild(el)
})

test('ctx.emit: Event form dispatches as-is; returns false when canceled', t => {
    let returned:boolean | null = null
    const El = factory({
        props: {},
        observedAttrNames: [],
        setup: (ctx) => {
            ctx.on(ctx.host, 'click', () => {
                returned = ctx.emit(
                    new CustomEvent('boom', {
                        bubbles: true,
                        cancelable: true,
                    })
                )
            })
        },
    })
    customElements.define('test-ctx-emit-event', El)
    const el = document.createElement('test-ctx-emit-event')
    const onBoom = (ev:Event) => { ev.preventDefault() }
    document.body.addEventListener('boom', onBoom)
    document.body.appendChild(el)

    el.click()

    t.equal(returned, false, 'returns false when a listener calls preventDefault')

    document.body.removeEventListener('boom', onBoom)
    document.body.removeChild(el)
})

test('ctx.emit: a string-form event is cancelable by default', t => {
    let send:() => boolean = () => true
    const El = define('test-emit-cancelable')
        .setup(ctx => { send = () => ctx.emit('ask') })

    const host = new El()
    document.body.appendChild(host)
    t.equal(send(), true, 'returns true when no listener cancels')
    host.addEventListener('ask', ev => { ev.preventDefault() })
    t.equal(send(), false, 'returns false after preventDefault')
    host.remove()
})

test('ctx.emit: a declared name reaches the host and an ancestor', t => {
    let send = () => {}
    const El = define('test-emit-declared')
        .withEvents(e => ({ change: e<{ index:number }>() }))
        .setup(ctx => {
            send = () => { ctx.emit(ctx.events.change, { index: 2 }) }
        })

    const host = new El()
    const parent = document.createElement('div')
    parent.appendChild(host)
    document.body.appendChild(parent)
    const heard:[EventTarget | null, CustomEvent][] = []
    const listen = (ev:Event) => {
        heard.push([ev.currentTarget, ev as CustomEvent])
    }
    host.addEventListener('test-emit-declared:change', listen)
    parent.addEventListener('test-emit-declared:change', listen)
    send()

    t.equal(heard.length, 2, 'both listeners ran')
    t.ok(heard[0]?.[0] === host, 'the host hears it')
    t.ok(heard[1]?.[0] === parent, 'the ancestor hears it')
    const ev = heard[0]?.[1]
    t.ok(ev instanceof CustomEvent, 'it is a CustomEvent')
    t.equal(ev?.type, 'test-emit-declared:change', 'type is the name')
    t.deepEqual(ev?.detail, { index: 2 }, 'detail is the value given')
    parent.remove()
})

test('ctx.emit: a plain string gets no prefix', t => {
    let bare = () => {}
    let declared = () => {}
    const Bare = define('test-emit-plain')
        .setup(ctx => { bare = () => { ctx.emit('ping') } })
    const Declared = define('test-emit-plain-ev')
        .withEvents(e => ({ ping: e() }))
        .setup(ctx => { declared = () => { ctx.emit('ping') } })

    const hosts = [new Bare(), new Declared()]
    const heard:(EventTarget | null)[] = []
    hosts.forEach(host => {
        host.addEventListener('ping', ev => { heard.push(ev.target) })
        document.body.appendChild(host)
    })
    bare()
    t.ok(heard[0] === hosts[0], 'without withEvents')
    declared()
    t.ok(heard[1] === hosts[1], 'with withEvents, even for a declared key')
    t.equal(heard.length, 2, 'one event for each emit')
    hosts.forEach(host => host.remove())
})

test('ctx.emit: options override the defaults', t => {
    let send:(options:EventInit) => boolean = () => false
    const El = define('test-emit-options')
        .withEvents(e => ({ close: e() }))
        .setup(ctx => {
            send = options => ctx.emit(
                ctx.events.close,
                undefined,
                options
            )
        })

    const host = new El()
    const parent = document.createElement('div')
    parent.appendChild(host)
    document.body.appendChild(parent)
    let onHost = 0
    let onParent = 0
    host.addEventListener(El.events.close, ev => {
        onHost++
        ev.preventDefault()
    })
    parent.addEventListener(El.events.close, () => { onParent++ })

    t.equal(send({ cancelable: false }), true,
        'preventDefault has no effect with cancelable: false')
    t.equal(onParent, 1, 'it still bubbles')
    t.equal(send({ bubbles: false }), false,
        'it is still cancelable with bubbles: false')
    t.equal(onHost, 2, 'the host hears both')
    t.equal(onParent, 1, 'the ancestor does not hear the second')
    parent.remove()
})

test('ctx.emit: a pre-built event keeps its own flags', t => {
    const event = new Event('built')
    let send:() => boolean = () => false
    const El = define('test-emit-built')
        .setup(ctx => { send = () => ctx.emit(event) })

    const host = new El()
    document.body.appendChild(host)
    let received:Event | null = null
    host.addEventListener('built', ev => {
        received = ev
        ev.preventDefault()
    })
    t.equal(send(), true, 'a non-cancelable event is not canceled')
    t.ok(received === event, 'the same event object is dispatched')
    t.equal(event.bubbles, false, 'it does not bubble')
    host.remove()
})

test('ctx.bind: updates DOM property reactively, stops after disconnect', async t => {
    const El = factory({
        props: { label: (v:string | null) => (v ?? 'initial') },
        observedAttrNames: ['label'],
        setup: (ctx) => {
            const input = document.createElement('input')
            ctx.host.appendChild(input)
            ctx.bind(ctx.props.label, input, { prop: 'value' })
        },
    })
    customElements.define('test-ctx-bind', El)
    const el = document.createElement('test-ctx-bind')
    document.body.appendChild(el)
    const inp = el.querySelector('input') as HTMLInputElement
    t.equal(inp.value, 'initial', 'initial value bound')
    el.setAttribute('label', 'updated')
    t.equal(inp.value, 'updated', 'value updated on signal change')
    document.body.removeChild(el)
    await Promise.resolve()
    el.setAttribute('label', 'after-disconnect')
    t.equal(inp.value, 'updated', 'binding stopped after disconnect')
})

test('ctx.bind: two-way text input writes user input to signal', t => {
    const value = signal('initial')
    define('test-ctx-bind-twoway')
        .setup((ctx) => {
            const input = document.createElement('input')
            ctx.host.appendChild(input)
            ctx.bind(value, input)
        })
    const el = document.createElement('test-ctx-bind-twoway')
    document.body.appendChild(el)
    const inp = el.querySelector('input') as HTMLInputElement
    t.equal(inp.value, 'initial',
        'forward: input value set from signal')
    value.value = 'updated'
    t.equal(inp.value, 'updated',
        'forward: signal change updates input')
    inp.value = 'typed by user'
    inp.dispatchEvent(new Event('input', { bubbles: true }))
    t.equal(value.value, 'typed by user',
        'write-back: input event to signal')
    document.body.removeChild(el)
})

test('ctx.bind: checkbox auto-detects checked/change', t => {
    const checked = signal(false)
    define('test-ctx-bind-checkbox')
        .setup((ctx) => {
            const box = document.createElement('input')
            box.type = 'checkbox'
            ctx.host.appendChild(box)
            ctx.bind(checked, box)
        })
    const el = document.createElement('test-ctx-bind-checkbox')
    document.body.appendChild(el)
    const box = el.querySelector('input') as HTMLInputElement
    t.equal(box.checked, false,
        'forward: box unchecked from signal')
    checked.value = true
    t.equal(box.checked, true,
        'forward: signal change checks the box')
    box.checked = false
    box.dispatchEvent(new Event('change', { bubbles: true }))
    t.equal(checked.value, false,
        'write-back: change event updates signal')
    document.body.removeChild(el)
})

test('ctx.bind: getter one-way derives a property from a signal', t => {
    const count = signal(2)
    define('test-ctx-bind-getter')
        .setup((ctx) => {
            const span = document.createElement('span')
            ctx.host.appendChild(span)
            ctx.bind(() => String(count.value), span,
                { prop: 'textContent' })
        })
    const el = document.createElement('test-ctx-bind-getter')
    document.body.appendChild(el)
    const span = el.querySelector('span') as HTMLElement
    t.equal(span.textContent, '2', 'getter sets textContent')
    count.value = 5
    t.equal(span.textContent, '5',
        're-runs when read signal changes')
    document.body.removeChild(el)
})

test('ctx.bind: range, textarea and select defaults', t => {
    const El = define('test-ctx-bind-kinds')
        .setup(({ host, bind }) => {
            const [range, area, select] = host.children
            const n = signal(3)
            const text = signal('a')
            const choice = signal('y')
            bind(n, range)
            bind(text, area)
            bind(choice, select)
            return {
                values: ():unknown[] => [n.value, text.value, choice.value],
            }
        })
    const host = new El()
    host.innerHTML = '<input type="range" min="0" max="9">' +
        '<textarea></textarea>' +
        '<select><option>x</option><option>y</option></select>'
    document.body.appendChild(host)
    const [range, area, select] = host.children as unknown as [
        HTMLInputElement, HTMLTextAreaElement, HTMLSelectElement
    ]
    t.deepEqual([range.value, area.value, select.value], ['3', 'a', 'y'],
        'each control shows its signal')

    range.value = '5'
    area.value = 'b'
    select.value = 'x'
    for (const el of [range, area, select]) {
        el.dispatchEvent(new Event('change'))
    }
    t.deepEqual(host.values(), [3, 'a', 'x'], 'only a select reads `change`')
    for (const el of [range, area]) el.dispatchEvent(new Event('input'))
    t.deepEqual(host.values(), [5, 'b', 'x'], 'the others read `input`')
    host.remove()
})

test('ctx.bind: number input auto-detects valueAsNumber/input', t => {
    const n = signal(1)
    define('test-ctx-bind-number')
        .setup((ctx) => {
            const input = document.createElement('input')
            input.type = 'number'
            ctx.host.appendChild(input)
            ctx.bind(n, input)
        })
    const el = document.createElement('test-ctx-bind-number')
    document.body.appendChild(el)
    const inp = el.querySelector('input') as HTMLInputElement
    t.equal(inp.valueAsNumber, 1,
        'forward: valueAsNumber from signal')
    n.value = 4
    t.equal(inp.valueAsNumber, 4,
        'forward: signal change updates input')
    inp.valueAsNumber = 7
    inp.dispatchEvent(new Event('input', { bubbles: true }))
    t.equal(n.value, 7,
        'write-back: input event updates signal as number')
    document.body.removeChild(el)
})

test('ctx.peek: no subscription inside ctx.effect', t => {
    let effectRuns = 0
    const mySignal = signal(0)
    const El = factory({
        props: {},
        observedAttrNames: [],
        setup: (ctx) => {
            ctx.effect(() => {
                effectRuns++
                ctx.peek(mySignal)
            })
        },
    })
    customElements.define('test-ctx-peek', El)
    const el = document.createElement('test-ctx-peek')
    document.body.appendChild(el)
    t.equal(effectRuns, 1, 'effect ran once on connect')
    mySignal.value = 1
    t.equal(effectRuns, 1, 'effect did not re-run (peek does not subscribe)')
    document.body.removeChild(el)
})

test('ctx.consume: returns undefined for unresolved context token', t => {
    const MyCtx:ContextToken<string> = { id: Symbol('myCtx') }
    let consumed:string | undefined = 'sentinel'
    const El = factory({
        props: {},
        observedAttrNames: [],
        setup: (ctx) => {
            consumed = ctx.consume(MyCtx)
        },
    })
    customElements.define('test-ctx-consume', El)
    const el = document.createElement('test-ctx-consume')
    document.body.appendChild(el)
    t.equal(consumed, undefined, 'consume returns undefined when no provider')
    document.body.removeChild(el)
})

// US-008: define() fluent entry

test('define: setup() registers the custom element', t => {
    define('test-define-register').setup(() => {})
    t.ok(customElements.get('test-define-register'), 'element registered')
})

test('define: setup() returns the element class', t => {
    const El = define('test-define-returns').setup(() => {})
    const el = document.createElement('test-define-returns')
    t.ok(el instanceof El, 'returned class is the registered element class')
})

test('define: builder exposes TAG', t => {
    t.equal(define('test-define-tag').TAG, 'test-define-tag',
        'TAG returns the tag name')
})

test('define: TAG is available after withProps/withRefs', t => {
    const builder = define('test-define-tag-chain')
        .withProps((p) => ({ count: p.number() }))
        .withRefs((r) => ({ btn: r.one() }))
    t.equal(builder.TAG, 'test-define-tag-chain',
        'TAG propagates through the fluent chain')
})

test('define: setup() element class exposes static TAG', t => {
    const El = define('test-define-tag-class').setup(() => {})
    t.equal(El.TAG, 'test-define-tag-class',
        'registered class carries its tag name')
})

test('define: full chain registers and works', t => {
    let propVal:number | undefined
    define('test-define-chain')
        .withProps((p) => ({ count: p.number() }))
        .setup((ctx) => { propVal = ctx.props.count.value })
    const el = document.createElement('test-define-chain')
    el.setAttribute('count', '7')
    document.body.appendChild(el)
    t.equal(propVal, 7, 'prop resolved via define chain')
    document.body.removeChild(el)
})

test('withProps + withRefs + withContexts chain type-checks', t => {
    const ModeCtx = createContext<number>()
    let propVal:number | undefined
    let refEl:Element | undefined
    new ComponentBuilder('test-chain')
        .withProps((p) => ({ count: p.number() }))
        .withRefs((r) => ({ btn: r.one() }))
        .withContexts(() => ({ mode: ModeCtx }))
        .setup((ctx) => {
            propVal = ctx.props.count.value
            refEl = ctx.refs.btn
        })

    const wrapper = document.createElement('div')
    const el = document.createElement('test-chain')
    el.setAttribute('count', '5')
    const btn = document.createElement('button')
    btn.setAttribute('data-ref', 'btn')
    el.appendChild(btn)
    wrapper.appendChild(el)
    provide(wrapper, ModeCtx, 0)
    document.body.appendChild(wrapper)
    t.equal(propVal, 5, 'prop correctly typed and resolved')
    t.ok(refEl === btn, 'ref correctly resolved in full chain')
    document.body.removeChild(wrapper)
})

// Declared events

test('withEvents: the class has a name for each declared key', t => {
    const El = define('test-ev-class')
        .withEvents(e => ({
            change: e<{ index:number }>(),
            close: e(),
        }))
        .setup(() => {})

    t.deepEqual({ ...El.events }, {
        change: 'test-ev-class:change',
        close: 'test-ev-class:close',
    }, 'each key maps to <tag name>:<key>')
})

test('withEvents: host and ctx share the frozen object of the class', t => {
    let fromCtx:unknown
    const El = define('test-ev-same')
        .withEvents(e => ({ change: e() }))
        .setup(ctx => { fromCtx = ctx.events })

    const host = new El()
    document.body.appendChild(host)
    t.ok(host.events === El.events, 'host.events is the same object')
    t.ok(fromCtx === El.events, 'ctx.events is the same object')
    t.ok(Object.isFrozen(El.events), 'it is frozen')
    host.remove()
})

test('withEvents: without it, events is an empty frozen object', t => {
    let fromCtx:unknown
    const El = define('test-ev-none')
        .setup(ctx => { fromCtx = ctx.events })

    const host = new El()
    document.body.appendChild(host)
    t.deepEqual(Object.keys(El.events), [], 'has no keys')
    t.ok(Object.isFrozen(El.events), 'it is frozen')
    t.ok(host.events === El.events, 'host.events is the same object')
    t.ok(fromCtx === El.events, 'ctx.events is the same object')
    host.remove()
})

test('withEvents: a second call replaces the first', t => {
    const El = define('test-ev-twice')
        .withEvents(e => ({ first: e(), both: e() }))
        .withEvents(e => ({ both: e(), second: e() }))
        .setup(() => {})

    t.deepEqual(Object.keys(El.events), ['both', 'second'],
        'a key only in the first call is absent')
})

test('withEvents: a key keeps its case in the name', t => {
    const El = define('test-ev-case')
        .withEvents(e => ({ valueChanged: e<number>() }))
        .setup(() => {})

    t.equal(El.events.valueChanged, 'test-ev-case:valueChanged',
        'the key is used as written')
})

test('withEvents: the other links keep the declared events', t => {
    const El = define('test-ev-links')
        .withEvents(e => ({ change: e() }))
        .withProps(p => ({ n: p.number() }))
        .withRefs(r => ({ items: r.all() }))
        .withContexts(() => ({}))
        .formAssociated()
        .render(() => '')
        .setup(() => {})

    t.equal(El.events.change, 'test-ev-links:change',
        'the event is still declared')
})

// Host on and off

// A component whose `send` API method emits its declared `change`
const emitter = (tag:string) => define(tag)
    .withEvents(e => ({ change: e<number>() }))
    .setup(ctx => ({
        send: (n:number):boolean => ctx.emit(
            ctx.events.change, n, { cancelable: true }
        ),
    }))

test('host on: the handler gets the declared event', t => {
    const host = new (emitter('test-on-event'))()
    const seen:Event[] = []
    host.on(host.events.change, ev => {
        seen.push(ev)
        t.equal(ev.detail, 3, 'detail is the emitted one')
        t.ok(ev.target === host, 'target is the host')
    })
    document.body.appendChild(host)
    host.send(3)
    t.equal(seen.length, 1, 'called once')
    t.equal(seen[0]?.type, 'test-on-event:change', 'with the event')
    host.remove()
})

test('host off: the same handler is no longer called', t => {
    const host = new (emitter('test-off'))()
    let count = 0
    const handler = () => { count++ }
    host.on(host.events.change, handler)
    document.body.appendChild(host)
    host.send(1)
    host.off(host.events.change, handler)
    host.send(2)
    t.equal(count, 1, 'called before `off` only')
    host.remove()
})

test('host on: options are passed through', t => {
    const host = new (emitter('test-on-options'))()
    let once = 0
    let aborted = 0
    const ac = new AbortController()
    host.on(host.events.change, () => { once++ }, { once: true })
    host.on(host.events.change, () => { aborted++ }, { signal: ac.signal })
    document.body.appendChild(host)
    host.send(1)
    host.send(2)
    t.equal(once, 1, '`once` runs for the first emit only')
    t.equal(aborted, 2, 'the signal is not aborted yet')
    ac.abort()
    host.send(3)
    t.equal(aborted, 2, 'an aborted signal removes the listener')
    host.remove()
})

test('host off: a capture listener needs a matching option', t => {
    const host = new (emitter('test-off-capture'))()
    let count = 0
    const handler = () => { count++ }
    host.on(host.events.change, handler, { capture: true })
    document.body.appendChild(host)
    host.off(host.events.change, handler)
    host.send(1)
    t.equal(count, 1, 'kept by `off` without capture')
    host.off(host.events.change, handler, { capture: true })
    host.send(2)
    t.equal(count, 1, 'removed by `off` with capture')
    host.remove()
})

test('host on: a listener object has handleEvent called', t => {
    const host = new (emitter('test-on-object'))()
    const listener = {
        details: [] as number[],
        handleEvent (ev:CustomEvent<number>) {
            this.details.push(ev.detail)
        },
    }
    host.on(host.events.change, listener)
    document.body.appendChild(host)
    host.send(1)
    host.off(host.events.change, listener)
    host.send(2)
    t.deepEqual(listener.details, [1], 'called on the object until `off`')
    host.remove()
})

test('host on: a listener can prevent the default', t => {
    const host = new (emitter('test-on-prevent'))()
    document.body.appendChild(host)
    t.equal(host.send(1), true, 'emit returns true with no listener')
    host.on(host.events.change, ev => { ev.preventDefault() })
    t.equal(host.send(2), false, 'emit returns false')
    host.remove()
})

test('host on: the listener survives teardown and reconnect', async t => {
    let teardowns = 0
    const El = define('test-on-reconnect')
        .withEvents(e => ({ change: e() }))
        .setup(ctx => {
            ctx.onCleanup(() => { teardowns++ })
            return { send: ():boolean => ctx.emit(ctx.events.change) }
        })
    const host = new El()
    let count = 0
    host.on(host.events.change, () => { count++ })
    document.body.appendChild(host)
    host.remove()
    await Promise.resolve()
    t.equal(teardowns, 1, 'the host was torn down')
    document.body.appendChild(host)
    host.send()
    t.equal(count, 1, 'still called, once')
    host.remove()
})

test('host on: works on a component with no withEvents', t => {
    const El = define('test-on-none').setup(() => {})
    // Only the types refuse an undeclared name
    const host = new El() as unknown as {
        on:HTMLElement['addEventListener'];
        off:HTMLElement['removeEventListener'];
    } & HTMLElement
    let count = 0
    const handler = () => { count++ }
    host.on('ping', handler)
    host.dispatchEvent(new CustomEvent('ping'))
    host.off('ping', handler)
    host.dispatchEvent(new CustomEvent('ping'))
    t.equal(count, 1, 'called until `off`')
})

test('host on: an API member named on shadows it while set up', async t => {
    const El = define('test-on-shadow').setup(() => ({
        on: ():string => 'api',
    }))
    const host = new El()
    const inherited = host.on
    t.equal(typeof inherited, 'function', 'the prototype has a method')
    document.body.appendChild(host)
    t.equal(host.on(), 'api', 'the API member while set up')
    host.remove()
    await Promise.resolve()
    t.ok(host.on === inherited, 'the prototype method after teardown')
})

// Emits whatever `send` is given, and declares `change`
const wildEmitter = (tag:string) => define(tag)
    .withEvents(e => ({ change: e() }))
    .setup(ctx => ({
        send: (what:string|Event):boolean => typeof what === 'string' ?
            ctx.emit(what) :
            ctx.emit(what),
    }))

test('wildcard: hears each event emitted by name', t => {
    const host = new (wildEmitter('test-wild'))()
    const seen:[string, Event][] = []
    host.on('*', (type, event) => { seen.push([type, event]) })
    document.body.appendChild(host)
    host.send(host.events.change)
    host.send('plain')
    t.deepEqual(seen.map(([type]) => type), ['test-wild:change', 'plain'],
        'the declared name, then the undeclared one')
    t.ok(seen.every(([type, event]) => {
        return event instanceof CustomEvent && event.type === type
    }), 'each with the event of that type')
    host.remove()
})

test('wildcard: runs after the DOM listeners', t => {
    const host = new (wildEmitter('test-wild-order'))()
    const order:string[] = []
    host.on('*', () => { order.push('wildcard') })
    host.on(host.events.change, () => { order.push('on') })
    document.body.appendChild(host)
    const onBody = () => { order.push('ancestor') }
    document.body.addEventListener(host.events.change, onBody)
    host.send(host.events.change)
    document.body.removeEventListener(host.events.change, onBody)
    t.deepEqual(order, ['on', 'ancestor', 'wildcard'],
        'host and ancestor listeners first')
    host.remove()
})

test('wildcard: ignores events not emitted by name on this host', t => {
    const El = wildEmitter('test-wild-scope')
    const host = new El()
    const child = new El()
    const types:string[] = []
    const heard:string[] = []
    host.on('*', type => { types.push(type) })
    document.body.appendChild(host)
    host.appendChild(child)
    const listen = (ev:Event) => { heard.push(ev.type) }
    for (const type of ['built', 'click', 'nested']) {
        host.addEventListener(type, listen)
    }
    host.send(new CustomEvent('built'))
    host.dispatchEvent(new MouseEvent('click'))
    child.send('nested')
    t.deepEqual(heard, ['built', 'click', 'nested'],
        'a DOM listener on the host hears all three')
    t.deepEqual(types, [], 'the wildcard handler hears none')
    host.send('own')
    t.deepEqual(types, ['own'], 'and still hears its own host')
    host.remove()
})

test('wildcard: off removes one handler by identity', t => {
    const host = new (wildEmitter('test-wild-off'))()
    let first = 0
    let second = 0
    const handler = () => { first++ }
    host.off('*', handler)
    host.on('*', handler)
    host.on('*', () => { second++ })
    document.body.appendChild(host)
    host.send('ping')
    host.off('*', handler)
    host.send('ping')
    t.equal(first, 1, 'the removed handler is not called again')
    t.equal(second, 2, 'the other one is')
    host.remove()
})

test('wildcard: handlers survive teardown and reconnect', async t => {
    let teardowns = 0
    const El = define('test-wild-reconnect').setup(ctx => {
        ctx.onCleanup(() => { teardowns++ })
        return { send: ():boolean => ctx.emit('ping') }
    })
    const host = new El()
    let count = 0
    host.on('*', () => { count++ })
    document.body.appendChild(host)
    host.remove()
    await Promise.resolve()
    t.equal(teardowns, 1, 'the host was torn down')
    document.body.appendChild(host)
    host.send()
    t.equal(count, 1, 'still called, once')
    host.remove()
})

test('wildcard: handlers are per host', t => {
    const El = wildEmitter('test-wild-per-host')
    const [a, b] = [new El(), new El()]
    const seen:string[] = []
    a.on('*', () => { seen.push('a') })
    b.on('*', () => { seen.push('b') })
    document.body.append(a, b)
    b.send('ping')
    t.deepEqual(seen, ['b'], 'only the emitting host\'s handler')
    a.remove()
    b.remove()
})

test('wildcard: an error in a handler comes out of emit', t => {
    const host = new (wildEmitter('test-wild-throw'))()
    const err = new Error('from the handler')
    let later = 0
    host.on('*', () => { throw err })
    host.on('*', () => { later++ })
    document.body.appendChild(host)
    let caught:unknown
    try { host.send('ping') } catch (e) { caught = e }
    t.ok(caught === err, 'emit throws the handler\'s error')
    t.equal(later, 0, 'the remaining handlers do not run')
    host.remove()
})

test('wildcard: emitting the wildcard itself throws', t => {
    const host = new (wildEmitter('test-wild-literal'))()
    document.body.appendChild(host)
    const throws = () => {
        try { host.send('*') } catch { return true }
        return false
    }
    t.ok(throws(), 'without a wildcard handler')
    let count = 0
    host.on('*', () => { count++ })
    t.ok(throws(), 'with one')
    t.equal(count, 0, 'which is not called')
    host.remove()
})

test('wildcard: on throws until microtags/wildcard is imported', t => {
    const key = Symbol.for('microtags.wildcard')
    const g = globalThis as any
    const saved = g[key]
    const host = new (wildEmitter('test-wild-unset'))()
    let message = ''
    delete g[key]
    try {
        host.on('*', () => {})
    } catch (err) {
        message = (err as Error).message
    } finally {
        g[key] = saved
    }
    t.ok(message.includes('microtags/wildcard'), 'and names the subpath')
    let count = 0
    host.on('*', () => { count++ })
    document.body.appendChild(host)
    host.send('ping')
    t.equal(count, 1, 'the same host works once it is')
    host.remove()
})

// US-009: cross-component context tests

test('createContext: returns a token with a symbol id', t => {
    const ctx = createContext<string>()
    t.ok(typeof ctx.id === 'symbol', 'id is a symbol')
})

test('createContext: each token has a unique id', t => {
    const a = createContext<string>()
    const b = createContext<number>()
    t.ok(a.id !== b.id, 'distinct tokens have distinct ids')
})

test('provide + withContexts: value available in ctx.contexts', t => {
    const ThemeCtx = createContext<string>()
    let captured:string | undefined

    define('test-ctx009-provide')
        .withContexts(() => ({ theme: ThemeCtx }))
        .setup((ctx) => { captured = ctx.contexts.theme as string | undefined })

    const wrapper = document.createElement('div')
    const el = document.createElement('test-ctx009-provide')
    wrapper.appendChild(el)
    provide(wrapper, ThemeCtx, 'dark')
    document.body.appendChild(wrapper)

    t.equal(captured, 'dark', 'context value available in ctx.contexts')
    document.body.removeChild(wrapper)
})

test('deferred setup: setup waits until context resolves', t => {
    const CountCtx = createContext<number>()
    let setupRan = false

    define('test-ctx009-deferred')
        .withContexts(() => ({ count: CountCtx }))
        .setup(() => { setupRan = true })

    const wrapper = document.createElement('div')
    const el = document.createElement('test-ctx009-deferred')
    wrapper.appendChild(el)
    document.body.appendChild(wrapper)

    t.ok(!setupRan, 'setup not called before context provided')

    provide(wrapper, CountCtx, 42)
    t.ok(setupRan, 'setup called after context provided')

    document.body.removeChild(wrapper)
})

test('context reactivity: effect re-runs when context value changes', t => {
    const ValCtx = createContext<number>()
    let effectRuns = 0
    let lastVal:number | undefined

    define('test-ctx009-reactive')
        .withContexts(() => ({ val: ValCtx }))
        .setup((ctx) => {
            ctx.effect(() => {
                lastVal = ctx.contexts.val as number | undefined
                effectRuns++
            })
        })

    const wrapper = document.createElement('div')
    const el = document.createElement('test-ctx009-reactive')
    wrapper.appendChild(el)
    provide(wrapper, ValCtx, 1)
    document.body.appendChild(wrapper)

    t.equal(lastVal, 1, 'initial value read')
    t.equal(effectRuns, 1, 'effect ran once on setup')

    provide(wrapper, ValCtx, 2)
    t.equal(lastVal, 2, 'effect re-ran on context update')
    t.equal(effectRuns, 2, 'effect ran twice total')

    document.body.removeChild(wrapper)
})

test('ctx.consume: reads optional context value from ancestor', t => {
    const MsgCtx = createContext<string>()
    let consumed:string | undefined

    const El = factory({
        props: {},
        observedAttrNames: [],
        setup: (ctx) => {
            consumed = ctx.consume(MsgCtx)
        },
    })
    customElements.define('test-ctx009-consume', El)

    const wrapper = document.createElement('div')
    const consumer = document.createElement('test-ctx009-consume')
    wrapper.appendChild(consumer)
    provide(wrapper, MsgCtx, 'hello')
    document.body.appendChild(wrapper)

    t.equal(consumed, 'hello', 'ctx.consume reads context from ancestor')
    document.body.removeChild(wrapper)
})

// US-010: render helpers

function makeTemplate (html:string):HTMLTemplateElement {
    const tpl = document.createElement('template')
    tpl.innerHTML = html
    return tpl
}

test('render: stamps template into container', t => {
    const container = document.createElement('div')
    const tpl = makeTemplate('<span></span>')

    render(container, tpl, {
        data: { label: 'hi' },
        update: (el, item) => { el.textContent = item.label },
    })

    t.equal(container.children.length, 1, 'one child after render')
})

test('render: calling render again with same template reuses element', t => {
    const container = document.createElement('div')
    const tpl = makeTemplate('<span></span>')

    render<{ v:number }>(container, tpl, {
        data: { v: 1 },
        update: (el, item) => { (el as HTMLElement).dataset.v = String(item.v) },
    })
    const first = container.firstElementChild

    render<{ v:number }>(container, tpl, {
        data: { v: 2 },
        update: (el, item) => { (el as HTMLElement).dataset.v = String(item.v) },
    })
    const second = container.firstElementChild

    t.equal(first, second, 'same element reused across renders')
    t.equal(container.children.length, 1, 'still one child')
})

test('render: updates a new element when data is undefined', t => {
    const container = document.createElement('div')
    const tpl = makeTemplate('<li></li>')
    const updated:Element[] = []
    const options = {
        data: undefined,
        update: (el:Element) => { updated.push(el) },
    }

    render(container, tpl, options)
    t.equal(updated.length, 1, 'update runs once for the new element')
    t.equal(updated[0], container.children[0],
        'update gets the new element')

    render(container, tpl, options)
    t.equal(updated.length, 1, 'the same data skips update')
})

test('render: works with no options', t => {
    const container = document.createElement('div')
    const tpl = makeTemplate('<li></li>')
    render(container, tpl)
    t.equal(container.children.length, 1, 'one child with no options')
})

test('renderList: renders items from data array', t => {
    const container = document.createElement('ul')
    const tpl = makeTemplate('<li></li>')
    const data = [
        { id: 'a', name: 'Alice' },
        { id: 'b', name: 'Bob' },
    ]

    renderList(container, tpl, {
        data,
        key: item => item.id,
        update: (el, item) => { el.textContent = item.name },
    })

    t.equal(container.children.length, 2, 'two children for two items')
})

test('renderList: removes items no longer in data', t => {
    const container = document.createElement('ul')
    const tpl = makeTemplate('<li></li>')

    renderList(container, tpl, {
        data: [{ id: 'a' }, { id: 'b' }],
        key: item => item.id,
        update: () => {},
    })
    t.equal(container.children.length, 2, 'two children initially')

    renderList(container, tpl, {
        data: [{ id: 'a' }],
        key: item => item.id,
        update: () => {},
    })
    t.equal(container.children.length, 1, 'one child after removal')
})

test('renderList: reuses existing elements by key', t => {
    const container = document.createElement('ul')
    const tpl = makeTemplate('<li></li>')

    renderList(container, tpl, {
        data: [{ id: 'a' }],
        key: item => item.id,
        update: () => {},
    })
    const firstEl = container.firstElementChild

    renderList(container, tpl, {
        data: [{ id: 'a' }],
        key: item => item.id,
        update: () => {},
    })
    const secondEl = container.firstElementChild

    t.equal(firstEl, secondEl, 'same DOM element reused for same key')
})

// US-012: Attribute hydration and refs tests

test('attribute hydration: props initialized from attributes on connect', t => {
    let capturedStr:string | undefined
    let capturedNum:number | undefined
    let capturedBool:boolean | undefined

    define('test-us012-hydrate')
        .withProps((p) => ({
            name: p.string(),
            count: p.number(),
            active: p.boolean(),
        }))
        .setup((ctx) => {
            capturedStr = ctx.props.name.value
            capturedNum = ctx.props.count.value
            capturedBool = ctx.props.active.value
        })

    const el = document.createElement('test-us012-hydrate')
    el.setAttribute('name', 'microtags')
    el.setAttribute('count', '3')
    el.setAttribute('active', '')
    document.body.appendChild(el)

    t.equal(capturedStr, 'microtags', 'string prop hydrated from attribute')
    t.equal(capturedNum, 3, 'number prop hydrated from attribute')
    t.equal(capturedBool, true, 'boolean prop hydrated from attribute presence')

    document.body.removeChild(el)
})

test('attributeChangedCallback: updates prop signal on attribute change', t => {
    let effectRuns = 0
    let lastVal:number | undefined

    define('test-us012-attr-change')
        .withProps((p) => ({ score: p.number() }))
        .setup((ctx) => {
            ctx.effect(() => {
                lastVal = ctx.props.score.value
                effectRuns++
            })
        })

    const el = document.createElement('test-us012-attr-change')
    el.setAttribute('score', '10')
    document.body.appendChild(el)

    t.equal(lastVal, 10, 'initial value hydrated from attribute')
    t.equal(effectRuns, 1, 'effect ran once on connect')

    el.setAttribute('score', '20')
    t.equal(lastVal, 20, 'prop signal updated by attributeChangedCallback')
    t.equal(effectRuns, 2, 'effect re-ran after attribute change')

    el.setAttribute('score', '30')
    t.equal(lastVal, 30, 'second attribute change also updates signal')
    t.equal(effectRuns, 3, 'effect ran three times total')

    document.body.removeChild(el)
})

test('refs: r.one resolves single and r.all resolves multiple via define()', t => {
    let capturedOne:Element | undefined
    let capturedAll:Element[] | undefined

    define('test-us012-refs')
        .withRefs((r) => ({ header: r.one(), items: r.all() }))
        .setup((ctx) => {
            capturedOne = ctx.refs.header
            capturedAll = ctx.refs.items
        })

    const el = document.createElement('test-us012-refs')
    const hdr = document.createElement('h1')
    hdr.setAttribute('data-ref', 'header')
    const li1 = document.createElement('li')
    li1.setAttribute('data-ref', 'items')
    const li2 = document.createElement('li')
    li2.setAttribute('data-ref', 'items')
    el.appendChild(hdr)
    el.appendChild(li1)
    el.appendChild(li2)
    document.body.appendChild(el)

    t.ok(capturedOne === hdr, 'r.one resolves to matching element')
    t.ok(Array.isArray(capturedAll), 'r.all returns an array')
    t.equal(capturedAll?.length, 2, 'r.all finds both matching elements')
    t.ok(capturedAll?.[0] === li1, 'first r.all element matches')
    t.ok(capturedAll?.[1] === li2, 'second r.all element matches')

    document.body.removeChild(el)
})

// US-013: Context provide/consume and deferred-setup tests

test('context: ctx.consume reads provided value from ancestor element', t => {
    const LangCtx = createContext<string>()
    let consumed:string | undefined

    define('test-us013-consume')
        .setup((ctx) => { consumed = ctx.consume(LangCtx) })

    const wrapper = document.createElement('div')
    const el = document.createElement('test-us013-consume')
    wrapper.appendChild(el)
    provide(wrapper, LangCtx, 'en')
    document.body.appendChild(wrapper)

    t.equal(consumed, 'en', 'ctx.consume reads context value from ancestor')
    document.body.removeChild(wrapper)
})

test('context: deferred setup waits for ALL required contexts', t => {
    const ACtx = createContext<number>()
    const BCtx = createContext<string>()
    let setupRan = false

    define('test-us013-two-ctx')
        .withContexts(() => ({ a: ACtx, b: BCtx }))
        .setup(() => { setupRan = true })

    const wrapper = document.createElement('div')
    const el = document.createElement('test-us013-two-ctx')
    wrapper.appendChild(el)
    document.body.appendChild(wrapper)

    t.ok(!setupRan, 'setup not called with no contexts provided')

    provide(wrapper, ACtx, 1)
    t.ok(!setupRan, 'setup not called when only first context provided')

    provide(wrapper, BCtx, 'hello')
    t.ok(setupRan, 'setup runs only after both contexts are provided')

    document.body.removeChild(wrapper)
})

test('context: consumer effect re-runs when context value changes', t => {
    const CountCtx = createContext<number>()
    let effectRuns = 0
    let lastVal:number | undefined

    define('test-us013-reactive')
        .withContexts(() => ({ count: CountCtx }))
        .setup((ctx) => {
            ctx.effect(() => {
                lastVal = ctx.contexts.count as number | undefined
                effectRuns++
            })
        })

    const wrapper = document.createElement('div')
    const el = document.createElement('test-us013-reactive')
    wrapper.appendChild(el)
    provide(wrapper, CountCtx, 10)
    document.body.appendChild(wrapper)

    t.equal(lastVal, 10, 'initial context value read by effect')
    t.equal(effectRuns, 1, 'effect ran once on setup')

    provide(wrapper, CountCtx, 20)
    t.equal(lastVal, 20, 'effect re-ran on context value change')
    t.equal(effectRuns, 2, 'effect ran twice total')

    provide(wrapper, CountCtx, 30)
    t.equal(lastVal, 30, 'effect re-ran on second value change')
    t.equal(effectRuns, 3, 'effect ran three times total')

    document.body.removeChild(wrapper)
})

// US-014: Untracked-read and cleanup tests

test('untracked: reading inside ctx.effect does not create subscription', t => {
    const external = signal(0)
    let effectRuns = 0

    define('test-us014-untracked')
        .setup((ctx) => {
            ctx.effect(() => {
                effectRuns++
                untracked(() => external.value)
            })
        })

    const el = document.createElement('test-us014-untracked')
    document.body.appendChild(el)

    t.equal(effectRuns, 1, 'effect runs once on setup')
    external.value = 1
    t.equal(effectRuns, 1, 'effect did not re-run after untracked read')
    external.value = 2
    t.equal(effectRuns, 1, 'still no re-run on second change')

    document.body.removeChild(el)
})

test('cleanup: ctx.on listener removed on disconnect', async t => {
    let clickCount = 0

    define('test-us014-on-cleanup')
        .setup((ctx) => {
            ctx.on(ctx.host, 'click', () => { clickCount++ })
        })

    const el = document.createElement('test-us014-on-cleanup')
    document.body.appendChild(el)
    el.click()
    t.equal(clickCount, 1, 'listener fires before disconnect')
    document.body.removeChild(el)
    await Promise.resolve()
    el.click()
    t.equal(clickCount, 1, 'listener not called after disconnect')
})

test('cleanup: ctx.effect disposed on disconnect', async t => {
    const external = signal(0)
    let effectRuns = 0

    define('test-us014-effect-cleanup')
        .setup((ctx) => {
            ctx.effect(() => {
                external.value
                effectRuns++
            })
        })

    const el = document.createElement('test-us014-effect-cleanup')
    document.body.appendChild(el)
    t.equal(effectRuns, 1, 'effect ran on connect')
    external.value = 1
    t.equal(effectRuns, 2, 'effect ran after signal change')
    document.body.removeChild(el)
    await Promise.resolve()
    external.value = 2
    t.equal(effectRuns, 2, 'effect did not run after disconnect')
})

test('cleanup: ctx.bind stops updating DOM property on disconnect', async t => {
    const label = signal('initial')

    define('test-us014-bind-cleanup')
        .setup((ctx) => {
            const span = document.createElement('span')
            ctx.host.appendChild(span)
            ctx.bind(label, span, { prop: 'title' })
        })

    const el = document.createElement('test-us014-bind-cleanup')
    document.body.appendChild(el)
    const span = el.querySelector('span') as HTMLElement
    t.equal(span.title, 'initial', 'binding active on connect')
    label.value = 'updated'
    t.equal(span.title, 'updated', 'binding updates on signal change')
    document.body.removeChild(el)
    await Promise.resolve()
    label.value = 'after-disconnect'
    t.equal(span.title, 'updated', 'binding stopped after disconnect')
})

test('cleanup: ctx.onCleanup callback runs on disconnect', async t => {
    let cleanupRan = false

    define('test-us014-oncleanup')
        .setup((ctx) => {
            ctx.onCleanup(() => { cleanupRan = true })
        })

    const el = document.createElement('test-us014-oncleanup')
    document.body.appendChild(el)
    t.ok(!cleanupRan, 'cleanup not called before disconnect')
    document.body.removeChild(el)
    await Promise.resolve()
    t.ok(cleanupRan, 'cleanup called on disconnect')
})

test('cleanup: throwing cleanup - remaining run, first error re-throws', t => {
    let secondRan = false
    let thirdRan = false

    define('test-us014-throw-cleanup')
        .setup((ctx) => {
            ctx.onCleanup(() => { throw new Error('first-throws') })
            ctx.onCleanup(() => { secondRan = true })
            ctx.onCleanup(() => { thirdRan = true })
        })

    const el = document.createElement('test-us014-throw-cleanup')
    document.body.appendChild(el)

    const caught = catchTeardown(() => document.body.removeChild(el))

    t.ok(secondRan, 'second cleanup ran despite first throwing')
    t.ok(thirdRan, 'third cleanup ran despite first throwing')
    t.ok(caught !== null, 'error was re-thrown')
    t.equal(caught?.message, 'first-throws', 'correct error re-thrown')
})

test('renderList: skips update when data item is unchanged', t => {
    const container = document.createElement('ul')
    const tpl = makeTemplate('<li></li>')
    const item = { id: 'x', v: 0 }
    let updateCount = 0

    renderList(container, tpl, {
        data: [item],
        key: i => i.id,
        update: () => { updateCount++ },
    })

    renderList(container, tpl, {
        data: [item],
        key: i => i.id,
        update: () => { updateCount++ },
    })

    t.equal(updateCount, 1, 'update called only once when item is same ref')
})

test('renderList: updates a new element whose item is undefined', t => {
    const container = document.createElement('ul')
    const tpl = makeTemplate('<li></li>')
    const data = ['a', undefined]
    const updated:Element[] = []
    const options = {
        data,
        key: (_item:string|undefined, i:number) => i,
        update: (el:Element) => { updated.push(el) },
    }

    renderList(container, tpl, options)
    t.equal(updated.length, 2, 'update runs once per new element')
    t.equal(updated[1], container.children[1],
        'update gets the element of the undefined item')

    renderList(container, tpl, options)
    t.equal(updated.length, 2, 'the same items skip update')
})

// Builder .render link: browser hydration tests

test('render: inserting static render output upgrades and runs setup', t => {
    let setupRan = false
    let capturedRef:Element | undefined

    const El = define('test-render-hydrate')
        .withProps(p => ({ count: p.number() }))
        .withRefs(r => ({ display: r.one() }))
        .render(({ props, refs }) => {
            return `<span data-ref="${refs.display}">${props.count}</span>`
        })
        .setup(ctx => {
            setupRan = true
            capturedRef = ctx.refs.display
        })

    const html = El.render({ count: 7 })
    const container = document.createElement('div')
    container.innerHTML = html
    const host = container.firstElementChild as HTMLElement
    document.body.appendChild(host)

    t.ok(setupRan, 'setup ran after inserting rendered markup')
    t.ok(capturedRef instanceof HTMLElement, 'ref resolved')
    t.equal(
        (capturedRef as HTMLElement).getAttribute('data-ref'),
        'display',
        'ref resolved from rendered data-ref attribute'
    )

    document.body.removeChild(host)
})

// html templater tests

test('html: plain tag with attributes and text', t => {
    const result = String(html`<div class="box" id="main">hello</div>`)
    t.equal(typeof result, 'string', 'returns a string')
    const doc = parse(result)
    const div = doc.querySelector('div')
    t.ok(div, 'parsed to a div')
    t.equal(div!.getAttribute('class'), 'box', 'class attr')
    t.equal(div!.getAttribute('id'), 'main', 'id attr')
    t.equal(div!.textContent, 'hello', 'text content')
})

test('html: escapes interpolated strings', t => {
    const danger = '<script>"alert(\'xss\')&</script>'
    const result = String(html`<span>${danger}</span>`)
    t.ok(!result.includes('<script>'), 'no raw <script> in output')
    const doc = parse(result)
    const span = doc.querySelector('span')
    t.equal(span!.textContent, danger, 'text content equals original value')
})

test('html: raw passes through as markup', t => {
    const markup = '<em>bold</em>'
    const result = String(html`<div>${raw(markup)}</div>`)
    const doc = parse(result)
    const em = doc.querySelector('em')
    t.ok(em, 'raw markup parsed as element')
    t.equal(em!.textContent, 'bold', 'inner text')
})

test('html: element class as tag calls static render', t => {
    const El = define('html-test-comp')
        .withProps(p => ({
            count: p.number(),
            label: p.string(),
        }))
        .render(({ props }) => {
            return `<span>${props.count}</span>`
        })
        .setup(() => {})

    const result = String(html`<${El} count=${5} label="hi" class="extra" />`)
    const doc = parse(result)
    const host = doc.querySelector('html-test-comp')

    t.ok(host, 'host element present')
    t.equal(
        host!.getAttribute('count'),
        '5',
        'declared prop serialized as attribute'
    )
    t.equal(
        host!.getAttribute('class'),
        'extra',
        'undeclared prop passed as attr'
    )
    const span = host!.querySelector('span')
    t.ok(span, 'render output present inside host')
})

test('html: nested components not double-escaped', t => {
    const Inner = define('html-test-inner')
        .withProps(p => ({ text: p.string() }))
        .render(({ props }) => {
            return `<b>${props.text}</b>`
        })
        .setup(() => {})

    const Outer = define('html-test-outer')
        .render(({ children }) => {
            return `<div>${children}</div>`
        })
        .setup(() => {})

    const result = String(html`<${Outer}><${Inner} text="a&b" /></${Outer}>`)
    const doc = parse(result)
    const inner = doc.querySelector('html-test-inner')
    t.ok(inner, 'inner component rendered')
    const b = inner!.querySelector('b')
    t.ok(b, 'inner render output present')
    t.ok(b?.textContent.includes('a&b'),
        'inner child component should be expanded')
})

test('html: void elements emit no closing tag', t => {
    const result = String(html`<input type="text" />`)
    t.ok(!result.includes('</input>'), 'no closing input tag')
    const result2 = String(html`<div>hi</div>`)
    t.ok(result2.includes('</div>'), 'non-void has closing tag')
})

test('browser html: an unclosed void element with children throws',
    async t => {
        await t.throws(
            () => bhtml`<form><input type="text"><b>go</b></form>`,
            /input/,
            'error names the tag'
        )
    })

test('mount: self-closed void elements are created', t => {
    const box = document.createElement('div')
    mount(box, bhtml`<form><input type="text" /><br /><b>go</b></form>`)
    const form = box.querySelector('form')!
    t.ok(form.querySelector('input'), 'input created')
    t.ok(form.querySelector('br'), 'br created')
    t.ok(form.querySelector('b'), 'following element kept')
    t.equal(form.querySelector('input')!.childNodes.length, 0,
        'input has no children')
})

test('html: array children from map', t => {
    const items = ['a', 'b', 'c']
    const result = String(html`<ul>${
        items.map(i => html`<li>${i}</li>`)
    }</ul>`)
    const doc = parse(result)
    const lis = doc.querySelectorAll('li')
    t.equal(lis.length, 3, 'one li per item')
    t.equal(lis[0].textContent, 'a', 'first item')
    t.equal(lis[1].textContent, 'b', 'second item')
    t.equal(lis[2].textContent, 'c', 'third item')
})

test('html: inserting output upgrades defined components', t => {
    let setupRan = false
    const El = define('html-test-upgrade')
        .withProps(p => ({ n: p.number() }))
        .render(({ props }) => `<b>${props.n}</b>`)
        .setup(() => { setupRan = true })

    const result = String(html`<${El} n=${42} />`)
    const container = document.createElement('div')
    container.innerHTML = result
    const host = container.firstElementChild as HTMLElement
    document.body.appendChild(host)

    t.ok(setupRan, 'setup ran after inserting html output')
    document.body.removeChild(host)
})

test('html: String() and interpolation yield plain markup', t => {
    const result = String(html`<span>ok</span>`)
    const str = String(result)
    t.ok(
        !str.includes('_Trusted'),
        'no marker class name in stringified output'
    )
    t.ok(
        !str.includes('[object'),
        'no [object in stringified output'
    )
    const interp = `prefix ${result} suffix`
    t.ok(
        interp.startsWith('prefix <span>'),
        'interpolation yields clean markup'
    )
})

// Prop accessors on hosts

test('prop accessor: reading host.<prop> returns the current value', t => {
    const El = define('test-accessor-read')
        .withProps(p => ({ count: p.number() }))
        .setup(() => {})
    const el = new El()
    el.setAttribute('count', '3')
    document.body.appendChild(el)
    t.equal(el.count, 3, 'reads the hydrated value')
    el.setAttribute('count', '4')
    t.equal(el.count, 4, 'reads the value after an attribute change')
    document.body.removeChild(el)
})

test('prop accessor: assigning a value updates the setup signal', t => {
    const seen:number[] = []
    const El = define('test-accessor-write')
        .withProps(p => ({ count: p.number() }))
        .setup(ctx => {
            ctx.effect(() => { seen.push(ctx.props.count.value) })
        })
    const el = new El()
    el.setAttribute('count', '1')
    document.body.appendChild(el)
    el.count = 7
    t.deepEqual(seen, [1, 7], 'effect re-ran with the assigned value')
    t.equal(el.count, 7, 'reads the assigned value')
    document.body.removeChild(el)
})

test('prop accessor: assigning a signal makes the prop follow it', t => {
    const seen:string[] = []
    const El = define('test-accessor-signal')
        .withProps(p => ({ label: p.string() }))
        .setup(ctx => {
            ctx.effect(() => { seen.push(ctx.props.label.value) })
        })
    const el = new El()
    document.body.appendChild(el)
    const src = signal('a')
    ;(el as any).label = src
    t.equal(el.label, 'a', 'reads through to the signal')
    src.value = 'b'
    t.equal(el.label, 'b', 'follows later signal writes')
    t.deepEqual(seen.slice(-2), ['a', 'b'], 'setup effect tracks it')
    el.setAttribute('label', 'ignored')
    t.equal(el.label, 'b', 'attribute does not override a bound signal')
    el.label = 'plain'
    t.equal(el.label, 'plain', 'a plain value replaces the binding')
    src.value = 'c'
    t.equal(el.label, 'plain', 'old signal no longer drives the prop')
    document.body.removeChild(el)
})

test('prop accessor: a plain function is stored, not called', t => {
    let calls = 0
    const fn = () => { calls++; return 'called' }
    const seen:unknown[] = []
    const El = define('test-accessor-function')
        .withProps(p => ({ format: p.prop<() => string>(() => 'init') }))
        .setup(ctx => {
            ctx.effect(() => { seen.push(ctx.props.format.value) })
        })
    const el = new El()
    document.body.appendChild(el)
    el.format = fn
    t.equal(el.format, fn, 'the accessor reads the function back')
    t.equal(seen[seen.length - 1], fn, 'setup reads it as the prop value')
    t.equal(calls, 0, 'the function was not called')

    const early = document.createElement('test-accessor-function-pre') as any
    early.format = fn
    document.body.appendChild(early)
    let got:unknown
    define('test-accessor-function-pre')
        .withProps(p => ({ format: p.prop<() => string>(() => 'init') }))
        .setup(ctx => { got = ctx.props.format.value })
    t.equal(got, fn, 'a pre-upgrade function is stored too')
    t.equal(calls, 0, 'and not called')
    el.remove()
    early.remove()
})

test('bindProp: the host prop reads and tracks the signal', t => {
    const seen:number[] = []
    const El = define('test-bind-prop')
        .withProps(p => ({ count: p.number() }))
        .setup(ctx => {
            ctx.effect(() => { seen.push(ctx.props.count.value) })
        })
    const el = new El()
    document.body.appendChild(el)
    const base = signal(2)
    bindProp(el, 'count', computed(() => base.value * 10))
    t.equal(el.count, 20, 'reads the bound value')
    base.value = 3
    t.equal(el.count, 30, 'follows later changes')
    t.deepEqual(seen.slice(-2), [20, 30], 'setup effect tracks it')
    document.body.removeChild(el)
})

test('prop accessor: writing a bound prop in setup throws', t => {
    let write:((v:number) => void)|undefined
    const El = define('test-accessor-readonly')
        .withProps(p => ({ count: p.number() }))
        .setup(ctx => { write = v => { ctx.props.count.value = v } })
    const el = new El()
    document.body.appendChild(el)
    const src = signal(1)
    ;(el as any).count = src
    let err:unknown
    try { write!(5) } catch (e) { err = e }
    t.ok(err instanceof Error, 'the write throws')
    const msg = String((err as Error)?.message).toLowerCase()
    t.ok(msg.includes('test-accessor-readonly'), 'message names the tag')
    t.ok(msg.includes('count'), 'message names the prop')
    t.equal(src.value, 1, 'the bound signal keeps its value')
    t.equal(el.count, 1, 'the prop still reads the bound value')
    document.body.removeChild(el)
})

test('prop accessor: writing a prop bound to a computed throws', t => {
    let write:((v:number) => void)|undefined
    const El = define('test-accessor-computed')
        .withProps(p => ({ count: p.number() }))
        .setup(ctx => { write = v => { ctx.props.count.value = v } })
    const el = new El()
    document.body.appendChild(el)
    const base = signal(2)
    ;(el as any).count = computed(() => base.value * 10)
    let err:unknown
    try { write!(5) } catch (e) { err = e }
    t.ok(err instanceof Error, 'the write throws, not silently dropped')
    t.equal(el.count, 20, 'the prop still reads the computed')
    document.body.removeChild(el)
})

test('prop accessor: an unbound prop is writable by its setup', t => {
    let write:((v:number) => void)|undefined
    const El = define('test-accessor-unbound')
        .withProps(p => ({ count: p.number() }))
        .setup(ctx => { write = v => { ctx.props.count.value = v } })
    const el = new El()
    el.setAttribute('count', '1')
    document.body.appendChild(el)
    write!(9)
    t.equal(el.count, 9, 'the setup write is visible on the host')
    document.body.removeChild(el)
})

test('prop accessor: a new signal from outside replaces the binding', t => {
    const seen:number[] = []
    const El = define('test-accessor-rebind')
        .withProps(p => ({ count: p.number() }))
        .setup(ctx => {
            ctx.effect(() => { seen.push(ctx.props.count.value) })
        })
    const el = new El()
    document.body.appendChild(el)
    const a = signal(1)
    const b = signal(100)
    ;(el as any).count = a
    ;(el as any).count = b
    t.equal(el.count, 100, 'reads the new signal')
    a.value = 2
    t.equal(el.count, 100, 'the old signal no longer drives the prop')
    b.value = 101
    t.equal(seen[seen.length - 1], 101, 'setup sees the new signal')
    document.body.removeChild(el)
})

test('prop accessor: pre-upgrade assignments are picked up', t => {
    const a = document.createElement('test-accessor-pre') as any
    const b = document.createElement('test-accessor-pre') as any
    const src = signal(10)
    a.count = 5
    b.count = src
    document.body.appendChild(a)
    document.body.appendChild(b)
    const seen:number[] = []
    define('test-accessor-pre')
        .withProps(p => ({ count: p.number() }))
        .setup(ctx => {
            ctx.effect(() => { seen.push(ctx.props.count.value) })
        })
    t.equal(a.count, 5, 'plain value picked up at upgrade')
    t.equal(b.count, 10, 'signal picked up at upgrade')
    src.value = 11
    t.equal(b.count, 11, 'upgraded host follows the signal')
    t.ok(seen.includes(5) && seen.includes(11), 'setup saw both values')
    document.body.removeChild(a)
    document.body.removeChild(b)
})

// Browser templater: mount into an empty container

test('mount: creates elements, including a kept host that upgrades', t => {
    let ran = false
    const Kept = define('test-mount-kept')
        .withProps(p => ({ label: p.string() }))
        .withRefs(r => ({ text: r.one() }))
        .render(({ props }) => bhtml`<b data-ref="text">${props.label}</b>`)
        .setup(() => { ran = true })
    const box = document.createElement('div')
    document.body.appendChild(box)
    mount(box, bhtml`<section><p class="x">hi</p><${Kept} label="a" /></section>`)
    const section = box.firstElementChild!
    t.equal(section.tagName, 'SECTION', 'creates the outer element')
    t.ok(section.querySelector('p.x'), 'creates the nested element')
    const host = section.querySelector(Kept.TAG) as any
    t.ok(host instanceof Kept, 'host is upgraded')
    t.ok(host.querySelector('[data-ref="text"]'), 'host has its markup')
    t.ok(ran, 'host setup ran')
    t.equal(host.label, 'a', 'host prop is set')
    box.remove()
})

test('mount: creating a host registers render support', t => {
    // This suite also imports the server templater, which registers the
    // support module (ADR-009), so clear the registry symbol first.
    const key = Symbol.for('microtags.render')
    const g = globalThis as Record<symbol, unknown>
    const saved = g[key]
    delete g[key]
    try {
        const Kept = define('test-mount-registers')
            .withProps(p => ({ n: p.number() }))
            .render(({ props }) => bhtml`<i>${props.n}</i>`)
            .setup(() => {})
        const box = document.createElement('div')
        mount(box, bhtml`<${Kept} n=${1} />`)
        t.ok(box.querySelector(Kept.TAG + ' i'), 'host was created')
        t.equal(typeof Kept.render({ n: 2 }), 'string',
            'render works with no separate support import')
    } catch (err) {
        t.fail('threw: ' + (err as Error).message)
    } finally {
        g[key] = saved
    }
})

test('mount: markup from another package copy creates elements', t => {
    // `microtags/htm` resolves to dist, a second copy of the templater
    const box = document.createElement('div')
    document.body.appendChild(box)
    const dispose = mount(box, dhtml`<section><p class="x">hi</p></section>`)
    const section = box.firstElementChild
    t.equal(section?.tagName, 'SECTION', 'creates the outer element')
    t.ok(section?.querySelector('p.x'), 'creates the nested element')
    t.equal(box.querySelectorAll('*').length, 2, 'no escaped text in place')
    dispose()
    box.remove()
})

test('mount: another copy\'s markup nested in a template', t => {
    const box = document.createElement('div')
    document.body.appendChild(box)
    const dispose = mount(box, bhtml`<div>${dhtml`<i>a</i>`}${
        draw('<b>b</b>')
    }</div>`)
    t.ok(box.querySelector('div > i'), 'nested markup is an element')
    t.ok(box.querySelector('div > b'), 'nested raw is an element')
    dispose()
    box.remove()
})

test('String(): another copy\'s markup is not escaped', t => {
    const tpl = document.createElement('template')
    tpl.innerHTML = String(bhtml`<div>${dhtml`<i>a</i>`}</div>`)
    t.ok(tpl.content.querySelector('div > i'), 'nested markup is HTML')
})

// What JSON data can hold: the keys of a node description
function lookalike ():unknown {
    return JSON.parse('{"t":"img","p":{"alt":"x"},"c":[]}')
}

test('mount: an object with a t key creates no element', t => {
    const box = document.createElement('div')
    const dispose = mount(box, bhtml`<p>${lookalike()}</p>`)
    const p = box.querySelector('p')!
    t.equal(box.querySelector('img'), null, 'no element of that tag')
    t.equal(p.childNodes.length, 1, 'one node for the object')
    t.equal(p.firstChild?.nodeType, Node.TEXT_NODE, 'it is text')
    dispose()
})

test('mount: an object with p and c keys but no t key is one text node',
    t => {
        const box = document.createElement('div')
        const dispose = mount(box, bhtml`<p>${
            { p: null, c: [bhtml`<i></i>`, 'x'] }
        }</p>`)
        const p = box.querySelector('p')!
        t.equal(box.querySelector('i'), null, 'its children are not read')
        t.equal(p.childNodes.length, 1, 'one node for the object')
        t.equal(p.firstChild?.nodeType, Node.TEXT_NODE, 'it is text')
        dispose()
    })

test('mount: objects with the same p.key are not keyed items', t => {
    const box = document.createElement('div')
    const same = { t: 'img', p: { key: 'a' }, c: [] }
    try {
        const dispose = mount(box, bhtml`<p>${[same, same]}</p>`)
        t.equal(box.querySelector('p')!.childNodes.length, 2,
            'one text node for each')
        dispose()
    } catch (err) {
        t.fail('threw: ' + (err as Error).message)
    }
})

test('region: a later run that returns an object with a t key', t => {
    const box = document.createElement('div')
    document.body.appendChild(box)
    const data = signal<unknown>(null)
    const dispose = mount(box, bhtml`<p>${() =>
        data.value || bhtml`<img alt="x" />`}</p>`)
    t.ok(box.querySelector('img'), 'the first run made the element')
    data.value = lookalike()
    t.equal(box.querySelector('img'), null, 'the element is not kept')
    t.ok(Array.from(box.querySelector('p')!.childNodes).some(n => {
        return n.nodeType === Node.TEXT_NODE
    }), 'the object is text')
    dispose()
    box.remove()
})

test('mount: a signal component prop updates the host', t => {
    const seen:string[] = []
    const Kept = define('test-mount-sigprop')
        .withProps(p => ({ label: p.string() }))
        .render(() => bhtml`<i></i>`)
        .setup(ctx => {
            ctx.effect(() => { seen.push(ctx.props.label.value) })
        })
    const box = document.createElement('div')
    document.body.appendChild(box)
    const label = signal('one')
    mount(box, bhtml`<${Kept} label=${label} />`)
    const host = box.firstElementChild as any
    t.equal(host.label, 'one', 'reads the signal value')
    label.value = 'two'
    t.equal(host.label, 'two', 'follows the signal')
    t.equal(seen[seen.length - 1], 'two', 'setup effect saw the change')
    box.remove()
})

test('mount: a signal attribute updates; false/null/undefined remove', t => {
    const box = document.createElement('div')
    const v = signal<unknown>('a')
    const fnVal = signal(1)
    mount(box, bhtml`<p title=${v} data-n=${() => fnVal.value * 2}></p>`)
    const p = box.firstElementChild!
    t.equal(p.getAttribute('title'), 'a', 'initial value')
    v.value = 'b'
    t.equal(p.getAttribute('title'), 'b', 'updated')
    fnVal.value = 4
    t.equal(p.getAttribute('data-n'), '8', 'function attribute updates')
    for (const off of [false, null, undefined]) {
        v.value = 'back'
        v.value = off
        t.ok(!p.hasAttribute('title'), `${off} removes the attribute`)
    }
})

test('mount: on<event> listeners on a plain element and a host', t => {
    const Kept = define('test-mount-evhost')
        .render(() => bhtml`<i></i>`)
        .setup(() => {})
    const box = document.createElement('div')
    let clicks = 0
    let pings = 0
    mount(box, bhtml`<div>
        <button onclick=${() => clicks++}>x</button>
        <${Kept} onping=${() => pings++} />
    </div>`)
    box.querySelector('button')!.click()
    box.querySelector(Kept.TAG)!.dispatchEvent(new CustomEvent('ping'))
    t.equal(clicks, 1, 'plain element listener fired')
    t.equal(pings, 1, 'host listener fired')
})

// Templater: on<key> on a host whose component declared <key>

test('mount: on<key> on a host hears the declared event', t => {
    const El = define('test-onkey')
        .withEvents(e => ({ increment: e<number>() }))
        .render(() => bhtml`<i></i>`)
        .setup(ctx => {
            ctx.on(ctx.host, 'click', () => {
                ctx.emit(ctx.events.increment, 2)
            })
        })
    const box = document.createElement('div')
    document.body.appendChild(box)
    const heard:unknown[] = []
    mount(box, bhtml`<${El} onincrement=${
        (ev:CustomEvent) => { heard.push(ev.detail) }
    } />`)
    const host = box.querySelector<HTMLElement>(El.TAG)!
    host.click()
    t.deepEqual(heard, [2], 'called for the declared event')
    host.dispatchEvent(new CustomEvent('increment'))
    t.equal(heard.length, 1, 'not called for a plain event named <key>')
    box.remove()
})

test('mount: on<x> for an undeclared name hears the literal event', t => {
    const Some = define('test-onkey-other')
        .withEvents(e => ({ increment: e() }))
        .render(() => bhtml`<i></i>`)
        .setup(() => {})
    const None = define('test-onkey-none')
        .render(() => bhtml`<i></i>`)
        .setup(() => {})
    const box = document.createElement('div')
    const heard:string[] = []
    const on = (ev:Event) => { heard.push(ev.type) }
    mount(box, bhtml`<${Some} onping=${on} /><${None} onincrement=${on} />
        <button onclick=${on}>x</button>`)
    box.querySelector(Some.TAG)!.dispatchEvent(new CustomEvent('ping'))
    box.querySelector(None.TAG)!.dispatchEvent(new CustomEvent('increment'))
    box.querySelector('button')!.click()
    t.deepEqual(heard, ['ping', 'increment', 'click'],
        'other declared events, no declared events, plain element')
})

test('mount: on<x> on a class with no events static', t => {
    // as built by a copy of microtags older than `withEvents`
    const Old = define('test-onkey-old')
        .render(() => bhtml`<i></i>`)
        .setup(() => {})
    delete (Old as { events?:unknown }).events
    const box = document.createElement('div')
    let pings = 0
    mount(box, bhtml`<${Old} onping=${() => { pings++ }} />`)
    box.querySelector(Old.TAG)!.dispatchEvent(new CustomEvent('ping'))
    t.equal(pings, 1, 'hears the literal event')
})

test('mount: on<key> on a host matches the case of the key', t => {
    const El = define('test-onkey-case')
        .withEvents(e => ({ valueChanged: e() }))
        .render(() => bhtml`<i></i>`)
        .setup(() => {})
    const box = document.createElement('div')
    const heard:string[] = []
    mount(box, bhtml`<${El}
        onvalueChanged=${() => { heard.push('same case') }}
        onvaluechanged=${() => { heard.push('lower case') }} />`)
    const host = box.querySelector(El.TAG)!
    host.dispatchEvent(new CustomEvent(El.events.valueChanged))
    t.deepEqual(heard, ['same case'], 'only the same case is the key')
    host.dispatchEvent(new CustomEvent('valuechanged'))
    t.deepEqual(heard, ['same case', 'lower case'],
        'the lower-cased prop hears the literal event')
})

test('mount: an inherited name is not a declared event', t => {
    const El = define('test-onkey-inherited')
        .withEvents(e => ({ increment: e() }))
        .render(() => bhtml`<i></i>`)
        .setup(() => {})
    const box = document.createElement('div')
    let calls = 0
    mount(box, bhtml`<${El} onconstructor=${() => { calls++ }} />`)
    box.querySelector(El.TAG)!.dispatchEvent(new CustomEvent('constructor'))
    t.equal(calls, 1, 'hears the literal event')
})

test('region: on<key> on a kept host fires once per emit', t => {
    const El = define('test-onkey-region')
        .withEvents(e => ({ increment: e() }))
        .withProps(p => ({ label: p.string() }))
        .render(() => bhtml`<i></i>`)
        .setup(ctx => {
            ctx.on(ctx.host, 'click', () => {
                ctx.emit(ctx.events.increment)
            })
        })
    const box = document.createElement('div')
    document.body.appendChild(box)
    const label = signal('one')
    const heard:string[] = []
    mount(box, bhtml`<div>${() => {
        const now = label.value
        return bhtml`<${El} label=${now}
            onincrement=${() => { heard.push(now) }} />`
    }}</div>`)
    const host = box.querySelector<HTMLElement>(El.TAG)!
    label.value = 'two'
    t.equal(box.querySelector(El.TAG), host, 'host is kept')
    host.click()
    t.deepEqual(heard, ['two'], 'only the new handler, once')
    host.click()
    t.deepEqual(heard, ['two', 'two'], 'and once for the next emit')
    box.remove()
})

test('mount: dispose stops updates and listeners, keeps the DOM', t => {
    const box = document.createElement('div')
    const v = signal('a')
    let clicks = 0
    const dispose = mount(
        box,
        bhtml`<button title=${v} onclick=${() => clicks++}>x</button>`
    )
    const btn = box.firstElementChild as HTMLButtonElement
    dispose()
    v.value = 'b'
    btn.click()
    t.equal(btn.getAttribute('title'), 'a', 'attribute no longer updates')
    t.equal(clicks, 0, 'listener no longer fires')
    t.equal(box.firstElementChild, btn, 'node still in the container')
})

// A host the templater creates: its caller children are live

// A component that puts its children in its render output.
function wrapper (tag:string) {
    return define(tag)
        .render(({ children }) => `<section>${children}</section>`)
        .setup(() => {})
}

function liveBox ():HTMLElement {
    const box = document.createElement('div')
    document.body.appendChild(box)
    return box
}

test('mount: a listener on a child of a created host is called', t => {
    const Wrap = wrapper('test-kids-listener')
    const box = liveBox()
    let clicks = 0
    mount(box, bhtml`<${Wrap}><button
        onclick=${() => { clicks++ }}>go</button></${Wrap}>`)
    box.querySelector('button')!.click()
    t.equal(clicks, 1, 'called once per click')
    box.remove()
})

test('mount: a signal in a child of a created host updates it', t => {
    const Wrap = wrapper('test-kids-signal')
    const box = liveBox()
    const n = signal(1)
    mount(box, bhtml`<${Wrap}><p title=${n}>${n}</p></${Wrap}>`)
    const p = box.querySelector(`${Wrap.TAG} section > p`) as HTMLElement
    const first = p.textContent
    n.value = 2
    t.equal(p.title, '2', 'the attribute follows the signal')
    t.notEqual(p.textContent, first, 'the text changed')
    t.equal(box.querySelectorAll('p').length, 1, 'the child is there once')
    box.remove()
})

test('mount: a component in a created host follows its signal prop', t => {
    const Wrap = wrapper('test-kids-outer')
    const Inner = define('test-kids-inner')
        .withProps(p => ({ n: p.number() }))
        .render(() => '<i></i>')
        .setup(() => {})
    const box = liveBox()
    const n = signal(1)
    mount(box, bhtml`<${Wrap}><${Inner} n=${n} /></${Wrap}>`)
    const inner = box.querySelector(Inner.TAG) as InstanceType<typeof Inner>
    t.equal(inner.n, 1, 'starts with the signal value')
    n.value = 2
    t.equal(inner.n, 2, 'follows the signal')
    box.remove()
})

test('mount: children of a component in a created host are live', t => {
    const Outer = wrapper('test-kids-deep-outer')
    const Inner = wrapper('test-kids-deep-inner')
    const box = liveBox()
    let clicks = 0
    mount(box, bhtml`<${Outer}><${Inner}><button
        onclick=${() => { clicks++ }}>go</button></${Inner}></${Outer}>`)
    box.querySelector('button')!.click()
    t.equal(clicks, 1, 'the listener two hosts down is called')
    box.remove()
})

test('mount: an svg child of a created host stays svg', t => {
    const Wrap = wrapper('test-kids-svg')
    const box = liveBox()
    mount(box, bhtml`<${Wrap}><svg viewBox="0 0 1 1"><clipPath
        id="c"><path d="M0 0" /></clipPath></svg></${Wrap}>`)
    const els = Array.from(box.querySelectorAll('svg, svg *'))
    t.equal(els.length, 3, 'every element is there')
    t.ok(els.every(el => el instanceof SVGElement), 'in the svg namespace')
    box.remove()
})

test('mount: dispose stops the children of a created host', t => {
    const Wrap = wrapper('test-kids-dispose')
    const box = liveBox()
    const n = signal(1)
    let clicks = 0
    const dispose = mount(box, bhtml`<${Wrap}><button title=${n}
        onclick=${() => { clicks++ }}>${n}</button></${Wrap}>`)
    const btn = box.querySelector('button')!
    btn.click()
    n.value = 2
    t.equal(clicks, 1, 'the listener works before dispose')
    t.equal(btn.title, '2', 'the signal is followed before dispose')
    const text = btn.textContent
    dispose()
    btn.click()
    n.value = 3
    t.equal(clicks, 1, 'the listener is no longer called')
    t.equal(btn.title, '2', 'the attribute no longer updates')
    t.equal(btn.textContent, text, 'the text no longer updates')
    t.equal(box.querySelector('button'), btn, 'the DOM is kept')
    box.remove()
})

test('mount: a render function gets the same children as on the server',
    t => {
        const seen:string[] = []
        const Wrap = define('test-kids-same')
            .render(({ children }) => {
                seen.push(children)
                return `<section>${children}</section>`
            })
            .setup(() => {})
        const Inner = wrapper('test-kids-same-inner')
        const page = (tpl:typeof bhtml | typeof html) =>
            (tpl as typeof bhtml)`<${Wrap}><p class="a">x</p><${Inner}
                id="i"><b>${'<z>'}</b></${Inner}></${Wrap}>`
        String(page(html))
        const server = seen.pop()!
        seen.length = 0
        mount(document.createElement('div'), page(bhtml))
        t.ok(server.includes('<p'), 'the server passes the children')
        t.equal(seen[0], server, 'the browser passes the same string')
    })

test('mount: a render function gets the same live children as on the server',
    t => {
        const seen:string[] = []
        const Wrap = define('test-kids-same-live')
            .render(({ children }) => {
                seen.push(children)
                return `<section>${children}</section>`
            })
            .setup(() => {})
        const Inner = wrapper('test-kids-same-live-inner')
        const n = signal(1)
        const page = (tpl:typeof bhtml | typeof html) => {
            const to = tpl as typeof bhtml
            return to`<${Wrap}><b title=${n}>${n}</b>${() => false}${
                () => ['<x>', () => to`<i>${n}</i>`]
            }<${Inner}>${() => n.value + 1}</${Inner}></${Wrap}>`
        }
        String(page(html))
        const server = seen.pop()!
        seen.length = 0
        const box = liveBox()
        mount(box, page(bhtml))
        t.ok(server.includes('<b'), 'the server passes the children')
        t.equal(seen[0], server, 'the browser passes the same string')
        n.value = 2
        t.equal(box.querySelector('b')!.textContent, '2',
            'a signal in the children is followed')
        t.equal(box.querySelectorAll('b, i').length, 2,
            'each child is there once')
        t.ok(!String(page(bhtml)).includes('<!--'),
            'converting markup to a string writes no markers')
        box.remove()
    })

test('mount: a component that leaves its children out mounts', t => {
    const Drop = define('test-kids-drop')
        .render(() => '<i></i>')
        .setup(() => {})
    const box = liveBox()
    const n = signal(1)
    mount(box, bhtml`<${Drop}><p title=${n}>${n}</p></${Drop}><hr />`)
    n.value = 2
    t.ok(box.querySelector(`${Drop.TAG} > i`), 'the host has its markup')
    t.equal(box.querySelector('p'), null, 'the children are left out')
    t.ok(box.querySelector('hr'), 'what follows the host is mounted')
    box.remove()
})

// Dispose unbinds the component props that the mount bound

// A component with a `label` prop that records each value an effect in
// its setup reads. `write` writes the prop from inside setup.
function labelled (tag:string) {
    const seen:string[] = []
    let write!:(s:string) => void
    const El = define(tag)
        .withProps(p => ({ label: p.string() }))
        .render(() => '<i></i>')
        .setup(ctx => {
            ctx.effect(() => { seen.push(ctx.props.label.value) })
            write = s => { ctx.props.label.value = s }
        })
    return { El, seen, write: (s:string) => write(s) }
}

test('mount: dispose unbinds a prop of a created host', t => {
    const { El, seen } = labelled('test-unbind-created')
    const box = liveBox()
    const label = signal('one')
    const dispose = mount(box, bhtml`<${El} label=${label} />`)
    const host = box.querySelector(El.TAG) as InstanceType<typeof El>
    label.value = 'two'
    t.equal(host.label, 'two', 'the prop follows before dispose')
    dispose()
    t.equal(host.label, 'two', 'the prop keeps its last value')
    const runs = seen.length
    label.value = 'three'
    t.equal(host.label, 'two', 'a later write does not reach the prop')
    t.equal(seen.length, runs, 'the effect in setup does not run again')
    box.remove()
})

test('mount: dispose unbinds a function in a prop hole', t => {
    const { El, seen } = labelled('test-unbind-thunk')
    const box = liveBox()
    const n = signal(1)
    const dispose = mount(box, bhtml`<${El} label=${() => 'n' + n.value} />`)
    const host = box.querySelector(El.TAG) as InstanceType<typeof El>
    n.value = 2
    t.equal(host.label, 'n2', 'the prop follows before dispose')
    dispose()
    t.equal(host.label, 'n2', 'the prop keeps its last value')
    const runs = seen.length
    n.value = 3
    t.equal(host.label, 'n2', 'a later write does not reach the prop')
    t.equal(seen.length, runs, 'the effect in setup does not run again')
    box.remove()
})

test('mount: dispose unbinds a component in a created host', t => {
    const Wrap = wrapper('test-unbind-outer')
    const { El, seen } = labelled('test-unbind-inner')
    const box = liveBox()
    const label = signal('one')
    const dispose = mount(box, bhtml`<${Wrap}><${El} label=${label} /></${
        Wrap}>`)
    const host = box.querySelector(El.TAG) as InstanceType<typeof El>
    label.value = 'two'
    t.equal(host.label, 'two', 'the prop follows before dispose')
    dispose()
    t.equal(host.label, 'two', 'the prop keeps its last value')
    const runs = seen.length
    label.value = 'three'
    t.equal(host.label, 'two', 'a later write does not reach the prop')
    t.equal(seen.length, runs, 'the effect in setup does not run again')
    box.remove()
})

test('mount: after dispose a prop follows its attribute', t => {
    const { El } = labelled('test-unbind-attr')
    const box = liveBox()
    const label = signal('one')
    const dispose = mount(box, bhtml`<${El} label=${label} />`)
    const host = box.querySelector(El.TAG) as InstanceType<typeof El>
    host.setAttribute('label', 'ignored')
    t.equal(host.label, 'one', 'a bound prop ignores its attribute')
    dispose()
    host.setAttribute('label', 'attr')
    t.equal(host.label, 'attr', 'the attribute reaches the prop')
    box.remove()
})

test('mount: after dispose setup can write the prop', t => {
    const { El, write } = labelled('test-unbind-write')
    const box = liveBox()
    const label = signal('one')
    const dispose = mount(box, bhtml`<${El} label=${label} />`)
    const host = box.querySelector(El.TAG) as InstanceType<typeof El>
    let threw = false
    try { write('own') } catch { threw = true }
    t.ok(threw, 'a write throws while the prop is bound')
    dispose()
    write('own')
    t.equal(host.label, 'own', 'the write reaches the prop')
    t.equal(label.value, 'one', 'the signal is not written')
    box.remove()
})

test('mount: dispose unbinds a prop that the Host API shadows', t => {
    const El = define('test-unbind-shadow')
        .withProps(p => ({ label: p.string() }))
        .render(() => '<i></i>')
        .setup(ctx => ({
            get label () { return ctx.props.label.value },
        }))
    const box = liveBox()
    const label = signal('one')
    const dispose = mount(box, bhtml`<${El} label=${label} />`)
    const host = box.querySelector(El.TAG) as InstanceType<typeof El>
    label.value = 'two'
    dispose()
    label.value = 'three'
    t.equal(host.label, 'two', 'the prop behind the getter is unbound')
    box.remove()
})

test('mount: dispose leaves a prop that a later mount bound', t => {
    const { El } = labelled('test-unbind-later')
    const outer = liveBox()
    const box = document.createElement('div')
    outer.appendChild(box)
    const first = signal('first')
    const second = signal('second')
    const dispose = mount(box, bhtml`<${El} label=${first} />`)
    const host = box.querySelector(El.TAG) as InstanceType<typeof El>
    mount(outer, bhtml`<div><${El} label=${second} /></div>`)
    dispose()
    second.value = 'changed'
    t.equal(host.label, 'changed', 'the later binding is kept')
    outer.remove()
})

// A component whose `user` prop has no attribute to fall back on, so it is
// `undefined` when unbound without its value. An effect in setup reads
// through it, and records each value.
function profile (tag:string, kind:'inner' | 'prop-only') {
    type User = { name:string }
    const seen:string[] = []
    let fail = false
    const El = define(tag)
        .withProps(p => ({
            user: kind === 'inner' ?
                p.json<User | undefined>() :
                p.prop<User | undefined>(undefined),
            n: p.number(),
        }), { inner: kind === 'inner' ? ['user'] : [] })
        .render(() => '<i></i>')
        .setup(ctx => {
            ctx.effect(() => {
                seen.push(ctx.props.user.value!.name)
                if (!fail) return
                fail = false
                throw new Error('effect failed')
            })
        })
    return { El, seen, failNext: () => { fail = true } }
}

for (const kind of ['inner', 'prop-only'] as const) {
    for (const how of ['dispose', 'a dropped host'] as const) {
        test(`mount: ${how} keeps the last value of an ${kind} prop`, t => {
            const { El, seen } = profile(
                `test-unbind-${kind}-${how === 'dispose' ? 'off' : 'drop'}`,
                kind
            )
            const box = liveBox()
            const user = signal({ name: 'a' })
            const n = signal(1)
            const open = signal(true)
            const dispose = mount(box, bhtml`<div>${() => open.value &&
                bhtml`<${El} user=${user} n=${n} />`}</div>`)
            const host = box.querySelector(El.TAG) as InstanceType<typeof El>
            const last = { name: 'b' }
            user.value = last
            let caught:unknown
            try {
                if (how === 'dispose') dispose()
                else open.value = false
            } catch (err) {
                caught = err
            }
            t.equal(caught, undefined, 'nothing throws')
            t.equal(host.user, last, 'the prop keeps its last value')
            t.ok(seen.slice(1).every(name => name === 'b'),
                'the effect sees no other value')
            user.value = { name: 'c' }
            n.value = 2
            t.equal(host.user, last, 'the prop is unbound')
            t.equal(host.n, 1, 'so is the prop after it')
            box.remove()
        })
    }
}

test('mount: an effect that throws on dispose leaves no prop bound', t => {
    const { El, failNext } = profile('test-unbind-fail', 'inner')
    const box = liveBox()
    const user = signal({ name: 'a' })
    const n = signal(1)
    const dispose = mount(box, bhtml`<${El} user=${user} n=${n} /><${El}
        user=${user} n=${n} />`)
    const hosts = Array.from(
        box.querySelectorAll(El.TAG)
    ) as InstanceType<typeof El>[]
    const last = user.value
    failNext()
    try { dispose() } catch { /* the effect's own error */ }
    user.value = { name: 'b' }
    n.value = 2
    t.equal(hosts.length, 2, 'both hosts are there')
    t.ok(hosts.every(x => x.user === last), 'every `user` is unbound')
    t.ok(hosts.every(x => x.n === 1), 'every `n` is unbound')
    box.remove()
})

test('host prop: a value assigned to a bound prop is all effects see',
    t => {
        const { El, seen } = labelled('test-unbind-assign')
        const host = new El()
        document.body.appendChild(host)
        ;(host as any).label = signal('bound')
        const runs = seen.length
        host.label = 'plain'
        t.deepEqual(seen.slice(runs), ['plain'], 'one run, with the value')
        host.remove()
    })

test('mount: mounting twice on one container throws', t => {
    const box = document.createElement('div')
    mount(box, bhtml`<p></p>`)
    t.throws(() => mount(box, bhtml`<p></p>`), 'second mount throws')
})

test('mount: creating a component with no render link throws', t => {
    const Stripped = define('test-mount-stripped').setup(() => {})
    const box = document.createElement('div')
    try {
        mount(box, bhtml`<${Stripped} />`)
        t.fail('should throw')
    } catch (err) {
        t.ok(String(err).includes(Stripped.TAG), 'error names the tag')
    }
})

// Browser templater: reactive regions and reconciliation

test('region: a conditional adds and removes its content', t => {
    const box = document.createElement('div')
    const open = signal(false)
    mount(box, bhtml`<div>${
        () => open.value && bhtml`<p class="c">x</p>`
    }</div>`)
    t.equal(box.querySelectorAll('p.c').length, 0, 'absent when falsy')
    open.value = true
    t.equal(box.querySelectorAll('p.c').length, 1, 'added when truthy')
    open.value = false
    t.equal(box.querySelectorAll('p.c').length, 0, 'removed when falsy')
})

test('region: plain text updates without replacing neighbours', t => {
    const box = document.createElement('div')
    const n = signal(1)
    mount(box, bhtml`<p><b>a</b>${n}<i>b</i></p>`)
    const p = box.firstElementChild!
    const b = p.querySelector('b')
    const i = p.querySelector('i')
    const textNode = Array.from(p.childNodes)
        .find(x => x.nodeType === Node.TEXT_NODE)
    n.value = 2
    t.equal(p.querySelector('b'), b, 'node before is kept')
    t.equal(p.querySelector('i'), i, 'node after is kept')
    const after = Array.from(p.childNodes)
        .find(x => x.nodeType === Node.TEXT_NODE)
    t.equal(after, textNode, 'text node is patched in place')
    t.equal(after!.textContent, '2', 'text follows the signal')
})

function keyedList (box:Element, items:ReturnType<typeof signal<string[]>>) {
    mount(box, bhtml`<ul>${() => items.value.map(k =>
        bhtml`<li key=${k}>${k}</li>`
    )}</ul>`)
    return () => Array.from(box.querySelectorAll('li'))
}

test('region: reordering a keyed list moves the same nodes', t => {
    const box = document.createElement('div')
    const items = signal(['a', 'b', 'c'])
    const lis = keyedList(box, items)
    const [a, b, c] = lis()
    items.value = ['c', 'a', 'b']
    const now = lis()
    t.equal(now.length, 3, 'same number of items')
    t.equal(now[0], c, 'c moved to the front')
    t.equal(now[1], a, 'a is the same node')
    t.equal(now[2], b, 'b is the same node')
})

test('region: adding and removing keyed items touches only those', t => {
    const box = document.createElement('div')
    const items = signal(['a', 'b', 'c'])
    const lis = keyedList(box, items)
    const [a, , c] = lis()
    items.value = ['a', 'c', 'd']
    const now = lis()
    t.equal(now.length, 3, 'one removed, one added')
    t.equal(now[0], a, 'a kept')
    t.equal(now[1], c, 'c kept')
    t.equal(now[2].getAttribute('key'), 'd', 'd created')
    t.ok(!now.some(x => x.getAttribute('key') === 'b'), 'b removed')
})

test('region: a host in a keyed list keeps identity on reorder', t => {
    let setups = 0
    const Item = define('test-region-keyed-host')
        .withProps(p => ({ label: p.string() }))
        .render(() => bhtml`<span></span>`)
        .setup(() => { setups++ })
    const box = document.createElement('div')
    document.body.appendChild(box)
    const items = signal(['a', 'b'])
    mount(box, bhtml`<div>${() => items.value.map(k =>
        bhtml`<${Item} key=${k} label=${k} />`
    )}</div>`)
    const [a, b] = Array.from(box.querySelectorAll(Item.TAG))
    const before = setups
    items.value = ['b', 'a']
    const now = Array.from(box.querySelectorAll(Item.TAG))
    t.equal(now[0], b, 'b host is the same node')
    t.equal(now[1], a, 'a host is the same node')
    t.equal(setups, before, 'no host was set up again')
    box.remove()
})

test('region: without moveBefore, a reorder keeps host state', async t => {
    let setups = 0
    const states:ReturnType<typeof signal<number>>[] = []
    const Item = define('test-region-insert-move')
        .withProps(p => ({ label: p.string() }))
        .render(() => bhtml`<span></span>`)
        .setup(() => {
            setups++
            states.push(signal(states.length))
        })
    const box = document.createElement('div')
    document.body.appendChild(box)
    const items = signal(['a', 'b', 'c'])
    mount(box, bhtml`<div>${() => items.value.map(k =>
        bhtml`<${Item} key=${k} label=${k} />`
    )}</div>`)
    // force the insertBefore fallback, as in browsers with no moveBefore
    ;(box.firstElementChild as any).moveBefore = undefined
    states[0].value = 10
    items.value = ['c', 'a', 'b']
    await Promise.resolve()
    t.equal(setups, 3, 'setup ran once per host')
    t.equal(states[0].value, 10, 'state from setup survived the reorder')
    box.remove()
})

test('region: duplicate keys in one region throw naming the key', t => {
    const box = document.createElement('div')
    let caught:Error | null = null
    try {
        keyedList(box, signal(['a', 'dup-key', 'dup-key']))
    } catch (err) {
        caught = err as Error
    }
    t.ok(caught, 'mount throws')
    t.ok(caught?.message.includes('dup-key'), 'message names the key')
})

test('region: duplicate keys introduced by an update throw', t => {
    const box = document.createElement('div')
    const items = signal(['a', 'b'])
    keyedList(box, items)
    let caught:Error | null = null
    try {
        items.value = ['a', 'later-dup', 'later-dup']
    } catch (err) {
        caught = err as Error
    }
    t.ok(caught?.message.includes('later-dup'), 'message names the key')
})

function reorderWith (
    moveBefore:unknown
):{ before:HTMLLIElement[], after:HTMLLIElement[] } {
    const box = document.createElement('div')
    document.body.appendChild(box)
    const items = signal(['a', 'b', 'c'])
    const lis = keyedList(box, items)
    const ul = box.querySelector('ul')!
    Object.defineProperty(ul, 'moveBefore', {
        value: moveBefore,
        configurable: true,
    })
    const before = lis()
    items.value = ['c', 'a', 'b']
    const after = lis()
    box.remove()
    return { before, after }
}

test('region: a throwing moveBefore falls back to insertBefore', t => {
    const { before: [a, b, c], after } = reorderWith(() => {
        throw new Error('moveBefore failed')
    })
    t.equal(after.length, 3, 'same number of items')
    t.equal(after[0], c, 'c moved to the front')
    t.equal(after[1], a, 'a is second')
    t.equal(after[2], b, 'b is third')
})

test('region: a missing moveBefore falls back to insertBefore', t => {
    const { before: [a, b, c], after } = reorderWith(undefined)
    t.equal(after.length, 3, 'same number of items')
    t.equal(after[0], c, 'c moved to the front')
    t.equal(after[1], a, 'a is second')
    t.equal(after[2], b, 'b is third')
})

test('region: a template tag in upper case is patched in place', t => {
    const box = document.createElement('div')
    const n = signal(1)
    mount(box, bhtml`${() => bhtml`<P>${n.value}</P>`}`)
    const p = box.querySelector('p')
    n.value = 2
    t.ok(p, 'created')
    t.equal(box.querySelector('p'), p, 'same node')
})

test('region: unkeyed same-tag children are patched in place', t => {
    const box = document.createElement('div')
    const cls = signal('one')
    mount(box, bhtml`<div>${() => bhtml`<p class=${cls.value}>x</p>`}</div>`)
    const p = box.querySelector('p')
    cls.value = 'two'
    t.equal(box.querySelector('p'), p, 'same node')
    t.equal(p!.getAttribute('class'), 'two', 'attribute updated')
})

test('region: a kept host has its props rebound', t => {
    const Kept = define('test-region-rebind')
        .withProps(p => ({ label: p.string() }))
        .render(() => bhtml`<i></i>`)
        .setup(() => {})
    const box = document.createElement('div')
    document.body.appendChild(box)
    const label = signal('one')
    mount(box, bhtml`<div>${
        () => bhtml`<${Kept} label=${label.value} />`
    }</div>`)
    const host = box.querySelector(Kept.TAG) as any
    label.value = 'two'
    t.equal(box.querySelector(Kept.TAG), host, 'host is kept')
    t.equal(host.label, 'two', 'prop rebound to the new value')
    box.remove()
})

test('region: host markup untouched, children range updated', t => {
    const Wrap = define('test-region-wrap')
        .render(({ children }) =>
            bhtml`<b class="own">own</b>${braw(children)}`)
        .setup(() => {})
    const box = document.createElement('div')
    document.body.appendChild(box)
    const n = signal(1)
    mount(box, bhtml`<div>${() =>
        bhtml`<${Wrap}><p class="in" data-n=${n.value}>in</p></${Wrap}>`
    }</div>`)
    const host = box.querySelector(Wrap.TAG)!
    const own = host.querySelector('b.own')!
    own.setAttribute('data-touched', '')
    const inner = host.querySelector('p.in')!
    n.value = 2
    t.equal(box.querySelector(Wrap.TAG), host, 'host kept')
    t.equal(host.querySelector('b.own'), own, 'own markup node kept')
    t.ok(own.hasAttribute('data-touched'), 'own markup not reconciled')
    t.equal(host.querySelector('p.in'), inner, 'child patched in place')
    t.equal(inner.getAttribute('data-n'), '2', 'children range updated')
    box.remove()
})

test('region: a host created on a later run has live children', t => {
    const Wrap = wrapper('test-region-kids')
    const box = liveBox()
    const open = signal(false)
    const n = signal(1)
    let runs = 0
    let clicks = 0
    mount(box, bhtml`<div>${() => {
        runs++
        return open.value && bhtml`<${Wrap}><button title=${n}
            onclick=${() => { clicks++ }}>${n}</button></${Wrap}>`
    }}</div>`)
    open.value = true
    const btn = box.querySelector('button')!
    btn.click()
    n.value = 2
    t.equal(clicks, 1, 'the listener is called')
    t.equal(btn.title, '2', 'the signal is followed')
    t.equal(runs, 2, 'with no further run of the region')
    open.value = false
    btn.click()
    t.equal(clicks, 1, 'the next run stops the listener')
    box.remove()
})

test('region: a kept host given the same signal is not unbound', t => {
    const { El, seen } = labelled('test-unbind-kept')
    const box = liveBox()
    const label = signal('one')
    const n = signal(1)
    mount(box, bhtml`<div>${() =>
        bhtml`<${El} label=${label} data-n=${n.value} />`
    }</div>`)
    const host = box.querySelector(El.TAG) as InstanceType<typeof El>
    label.value = 'two'
    const runs = seen.length
    n.value = 2
    t.equal(box.querySelector(El.TAG), host, 'the host is kept')
    t.equal(seen.length, runs, 'the effect in setup does not run again')
    label.value = 'three'
    t.equal(host.label, 'three', 'the prop still follows the signal')
    box.remove()
})

test('region: a dropped host stops following its signal', t => {
    const { El, seen } = labelled('test-unbind-dropped')
    const box = liveBox()
    const label = signal('one')
    const open = signal(true)
    mount(box, bhtml`<div>${() =>
        open.value && bhtml`<p><${El} label=${label} /></p>`
    }</div>`)
    const host = box.querySelector(El.TAG) as InstanceType<typeof El>
    label.value = 'two'
    t.equal(host.label, 'two', 'the prop follows while the host is there')
    open.value = false
    t.equal(box.querySelector(El.TAG), null, 'the host is dropped')
    const runs = seen.length
    label.value = 'three'
    t.equal(host.label, 'two', 'the prop keeps its last value')
    t.equal(seen.length, runs, 'the effect in setup does not run again')
    box.remove()
})

test('region: a host in a dropped inner region is unbound', t => {
    const { El } = labelled('test-unbind-inner-region')
    const box = liveBox()
    const label = signal('one')
    const open = signal(true)
    mount(box, bhtml`<div>${() => open.value && bhtml`<p>${() =>
        bhtml`<${El} label=${label} />`
    }</p>`}</div>`)
    const host = box.querySelector(El.TAG) as InstanceType<typeof El>
    open.value = false
    label.value = 'two'
    t.equal(host.label, 'one', 'the prop keeps its last value')
    box.remove()
})

test('region: dropping a host does not subscribe the region to its signal',
    t => {
        const { El } = labelled('test-unbind-track')
        const box = liveBox()
        const label = signal('one')
        const open = signal(true)
        let runs = 0
        mount(box, bhtml`<div>${() => {
            runs++
            return open.value && bhtml`<${El} label=${label} />`
        }}</div>`)
        open.value = false
        t.equal(runs, 2, 'the region ran again')
        label.value = 'two'
        t.equal(runs, 2, 'the signal does not run the region')
        box.remove()
    })

test('region: a host is dropped when its function can no longer read',
    t => {
        const El = define('test-unbind-throws')
            .withProps(p => ({ label: p.string() }))
            .render(() => '<i></i>')
            .setup(() => {})
        const box = liveBox()
        const user = signal<{ name:string } | null>({ name: 'a' })
        mount(box, bhtml`<div>${() => user.value &&
            bhtml`<${El} label=${() => user.value!.name} />`
        }</div>`)
        const host = box.querySelector(El.TAG) as InstanceType<typeof El>
        user.value = null
        t.equal(box.querySelector(El.TAG), null, 'the host is dropped')
        user.value = { name: 'b' }
        t.notEqual(host.label, 'b', 'the old host is unbound')
        t.equal((box.querySelector(El.TAG) as typeof host).label, 'b',
            'the new host is bound')
        box.remove()
    })

test('region: dispose unbinds hosts after a run that threw', t => {
    const { El } = labelled('test-unbind-threw')
    const box = liveBox()
    const label = signal('one')
    const keys = signal(['a'])
    const dispose = mount(box, bhtml`<div>${() => keys.value.map(k =>
        bhtml`<p key=${k}><${El} label=${label} /></p>`)}</div>`)
    const host = box.querySelector(El.TAG) as InstanceType<typeof El>
    try { keys.value = ['b', 'b'] } catch { /* a duplicate key */ }
    dispose()
    label.value = 'two'
    t.equal(host.label, 'one', 'the prop keeps its last value')
    box.remove()
})

test('region: dispose stops region updates', t => {
    const box = document.createElement('div')
    const open = signal(false)
    const dispose = mount(
        box,
        bhtml`<div>${() => open.value && bhtml`<p></p>`}</div>`
    )
    dispose()
    open.value = true
    t.equal(box.querySelectorAll('p').length, 0, 'region did not update')
})

// Browser templater: form controls bind DOM properties

test('controls: a bound value is a property, not an attribute', t => {
    const box = document.createElement('div')
    const v = signal('hello')
    mount(box, bhtml`<div><input value=${v} /><textarea value=${v} />
        </div>`)
    const input = box.querySelector('input')!
    const area = box.querySelector('textarea')!
    t.equal(input.value, 'hello', 'input shows the bound value')
    t.equal(area.value, 'hello', 'textarea shows the bound value')
    t.ok(!input.hasAttribute('value'), 'no value attribute on the input')
    v.value = 'bye'
    t.equal(input.value, 'bye', 'input follows the signal')
    t.equal(area.value, 'bye', 'textarea follows the signal')
    t.ok(!input.hasAttribute('value'), 'still no value attribute')
})

test('controls: an edit survives a re-render; a new bound value wins', t => {
    const box = document.createElement('div')
    const v = signal('a')
    const other = signal(1)
    mount(box, bhtml`<div>${() => bhtml`<form data-n=${other.value}>
        <input value=${v.value} /></form>`}</div>`)
    const input = box.querySelector('input')!
    input.value = 'typed'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    other.value = 2
    t.equal(box.querySelector('input'), input, 'input is kept')
    t.equal(input.value, 'typed', 'unrelated re-render keeps the edit')
    v.value = 'b'
    t.equal(input.value, 'b', 'a changed bound value replaces the edit')
})

test('controls: a toggle survives a re-render; a new bound value wins', t => {
    const box = document.createElement('div')
    const on = signal(false)
    const other = signal(1)
    mount(box, bhtml`<div>${() => bhtml`<form data-n=${other.value}>
        <input type="checkbox" checked=${on.value} /></form>`}</div>`)
    const box1 = box.querySelector('input')!
    t.equal(box1.checked, false, 'starts unchecked')
    box1.click()
    t.equal(box1.checked, true, 'visitor checked it')
    other.value = 2
    t.equal(box.querySelector('input'), box1, 'checkbox is kept')
    t.equal(box1.checked, true, 'unrelated re-render keeps the toggle')
    on.value = true
    on.value = false
    t.equal(box1.checked, false, 'a changed bound value replaces it')
})

test('controls: a select created with a bound value selects it', t => {
    const box = document.createElement('div')
    const v = signal('b')
    mount(box, bhtml`<select value=${v}>
        <option value="a">A</option>
        <option value="b">B</option>
        <option value="c">C</option>
    </select>`)
    const select = box.querySelector('select')!
    t.equal(select.value, 'b', 'the matching option is selected')
    t.ok(select.options[1].selected, 'option b is selected')
    v.value = 'c'
    t.equal(select.value, 'c', 'select follows the signal')
})

test('controls: null bound to value is an empty string', t => {
    const box = document.createElement('div')
    const v = signal<string | null>('x')
    mount(box, bhtml`<input value=${v} />`)
    const input = box.querySelector('input')!
    v.value = null
    t.equal(input.value, '', 'null writes an empty string')
    v.value = 'y'
    v.value = undefined as unknown as null
    t.equal(input.value, '', 'undefined writes an empty string')
})

test('controls: String() still emits control values as attributes', t => {
    const m = bhtml`<form><input value=${'hi'} />
        <input type="checkbox" checked=${true} />
        <select><option value="a" selected=${true}>A</option></select>
        </form>`
    const doc = parse(String(m))
    const [text, check] = Array.from(doc.querySelectorAll('input'))
    t.equal(text.getAttribute('value'), 'hi', 'value is an attribute')
    t.ok(check.hasAttribute('checked'), 'checked is an attribute')
    t.ok(doc.querySelector('option')!.hasAttribute('selected'),
        'selected is an attribute')
})

// Browser templater: mount adopts server-rendered DOM

function adoptBox (markup:string):HTMLElement {
    const box = document.createElement('div')
    document.body.appendChild(box)
    box.innerHTML = markup
    return box
}

function allNodes (root:Node):Node[] {
    const out:Node[] = []
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ALL)
    let n:Node | null
    while ((n = w.nextNode())) out.push(n)
    return out
}

test('adopt: mounting over existing children creates no nodes', t => {
    const Kept = define('test-adopt-kept')
        .withProps(p => ({ label: p.string() }))
        .render(({ props }) => bhtml`<b data-ref="t">${props.label}</b>`)
        .setup(() => {})
    const box = adoptBox('<section><p class="x">hi</p>' +
        '<test-adopt-kept label="a"><b data-ref="t">a</b>' +
        '</test-adopt-kept><!--[-->1<!--]--></section>')
    const n = signal(1)
    const before = allNodes(box)
    mount(box, bhtml`<section><p class="x">hi</p><${Kept} label="a" />${
        n}</section>`)
    const after = allNodes(box)
    t.equal(after.length, before.length, 'node count unchanged')
    t.ok(before.every((x, i) => after[i] === x), 'every node is the same')
    box.remove()
})

test('adopt: a signal prop updates the adopted host', t => {
    const Kept = define('test-adopt-sigprop')
        .withProps(p => ({ label: p.string() }))
        .render(() => bhtml`<i></i>`)
        .setup(() => {})
    const box = adoptBox('<test-adopt-sigprop label="one"><i></i>' +
        '</test-adopt-sigprop>')
    const host = box.firstElementChild as any
    const label = signal('one')
    mount(box, bhtml`<${Kept} label=${label} />`)
    label.value = 'two'
    t.equal(box.firstElementChild, host, 'host is the same node')
    t.equal(host.label, 'two', 'host follows the signal')
    box.remove()
})

test('adopt: a bound attribute and a listener work', t => {
    const box = adoptBox('<div><button title="a">go</button></div>')
    const btn = box.querySelector('button')!
    const title = signal('a')
    let clicks = 0
    mount(box, bhtml`<div><button title=${title}
        onclick=${() => { clicks++ }}>go</button></div>`)
    title.value = 'b'
    t.equal(btn.getAttribute('title'), 'b', 'attribute is bound')
    btn.click()
    t.equal(clicks, 1, 'listener is attached')
    t.equal(box.querySelector('button'), btn, 'button is the same node')
    box.remove()
})

test('adopt: on<key> on a host hears the declared event', t => {
    const El = define('test-adopt-onkey')
        .withEvents(e => ({ increment: e() }))
        .render(() => bhtml`<i></i>`)
        .setup(ctx => {
            ctx.on(ctx.host, 'click', () => {
                ctx.emit(ctx.events.increment)
            })
        })
    const box = adoptBox('<test-adopt-onkey><i></i></test-adopt-onkey>')
    const host = box.querySelector<HTMLElement>(El.TAG)!
    let calls = 0
    mount(box, bhtml`<${El} onincrement=${() => { calls++ }} />`)
    t.equal(box.querySelector(El.TAG), host, 'host is the same node')
    host.click()
    t.equal(calls, 1, 'listener is attached')
    box.remove()
})

test('adopt: a conditional region adds and removes content', t => {
    const box = adoptBox('<div><!--[--><p class="c">x</p><!--]--></div>')
    const p = box.querySelector('p.c')
    const open = signal(true)
    mount(box, bhtml`<div>${() =>
        open.value && bhtml`<p class="c">x</p>`}</div>`)
    t.equal(box.querySelector('p.c'), p, 'content adopted')
    open.value = false
    t.equal(box.querySelector('p.c'), null, 'content removed')
    open.value = true
    t.ok(box.querySelector('p.c'), 'content added back')
})

test('adopt: an object with a t key is the text the server wrote', t => {
    const box = adoptBox('<p><!--[-->[object Object]<!--]--></p>')
    const before = allNodes(box)
    const data = signal<unknown>(lookalike())
    let dispose = () => {}
    const warns = quietly(() => {
        dispose = mount(box, bhtml`<p>${() => data.value}</p>`)
    })
    const after = allNodes(box)
    t.equal(warns.length, 0, 'no adoption warning')
    t.equal(after.length, before.length, 'no node was created')
    t.ok(after.every((n, i) => n === before[i]), 'every node is kept')
    data.value = bhtml`<b></b>`
    t.ok(box.querySelector('p > b'), 'a later run makes an element')
    data.value = lookalike()
    t.equal(box.querySelector('b'), null, 'and removes it')
    t.equal(box.querySelector('img'), null, 'with none for the object')
    dispose()
    box.remove()
})

test('adopt: a keyed list of hosts reorders with identity kept', t => {
    const Item = define('test-adopt-keyed')
        .withProps(p => ({ label: p.string() }))
        .render(() => bhtml`<span></span>`)
        .setup(() => {})
    const box = adoptBox('<ul><!--[-->' +
        '<test-adopt-keyed key="a" label="a"><span></span>' +
        '</test-adopt-keyed>' +
        '<test-adopt-keyed key="b" label="b"><span></span>' +
        '</test-adopt-keyed><!--]--></ul>')
    const [a, b] = Array.from(box.querySelectorAll(Item.TAG))
    const items = signal(['a', 'b'])
    mount(box, bhtml`<ul>${() => items.value.map(k =>
        bhtml`<${Item} key=${k} label=${k} />`)}</ul>`)
    items.value = ['b', 'a']
    const now = Array.from(box.querySelectorAll(Item.TAG))
    t.equal(now.length, 2, 'no host created')
    t.equal(now[0], b, 'b moved to the front')
    t.equal(now[1], a, 'a is the same node')
    box.remove()
})

test('adopt: a host whose render link was stripped is adopted', t => {
    const Stripped = define('test-adopt-stripped')
        .withProps(p => ({ n: p.number() }))
        .setup(() => {})
    const box = adoptBox('<test-adopt-stripped n="1"><i></i>' +
        '</test-adopt-stripped>')
    const host = box.firstElementChild as any
    const n = signal(1)
    mount(box, bhtml`<${Stripped} n=${n} />`)
    n.value = 2
    t.equal(box.firstElementChild, host, 'host kept')
    t.equal(host.n, 2, 'prop bound')
    box.remove()
})

test('adopt: a host children range is bound; no range is skipped', t => {
    const Wrap = define('test-adopt-wrap')
        .render(({ children }) => bhtml`<b>own</b>${braw(children)}`)
        .setup(() => {})
    const Drop = define('test-adopt-drop')
        .render(() => bhtml`<b>own</b>`)
        .setup(() => {})
    const box = adoptBox(
        '<test-adopt-wrap><b>own</b><!--[c--><p class="in">in</p>' +
        '<!--]--></test-adopt-wrap>' +
        '<test-adopt-drop><b>own</b></test-adopt-drop>')
    const before = box.innerHTML
    const cls = signal('in')
    mount(box, bhtml`<${Wrap}><p class=${cls}>in</p></${Wrap}><${Drop}>
        <p class=${cls}>in</p></${Drop}>`)
    t.equal(box.innerHTML, before, 'adoption changed nothing')
    cls.value = 'x'
    t.equal(box.querySelector(`${Wrap.TAG} p`)!.className, 'x',
        'content in the range is bound')
    t.equal(box.querySelectorAll('p').length, 1,
        'children of a host with no range are skipped')
    box.remove()
})

test('adopt: a region before the children leaves them bound', t => {
    const Card = define('test-adopt-region-kids')
        .render(({ children }) =>
            bhtml`<b>${() => 'own'}</b>${braw(children)}`)
        .setup(() => {})
    const box = adoptBox(
        '<test-adopt-region-kids><b><!--[-->own<!--]--></b>' +
        '<!--[c--><button>go</button><!--]-->' +
        '</test-adopt-region-kids>')
    const before = box.innerHTML
    let clicks = 0
    mount(box, bhtml`<${Card}><button
        onclick=${() => { clicks++ }}>go</button></${Card}>`)
    t.equal(box.innerHTML, before, 'adoption changed nothing')
    box.querySelector('button')!.click()
    t.equal(clicks, 1, 'listener in the children is bound')
    box.remove()
})

test('adopt: nested hosts and regions do not end the children early', t => {
    const Inner = define('test-adopt-depth-in')
        .render(({ children }) => bhtml`<i>${braw(children)}</i>`)
        .setup(() => {})
    const Outer = define('test-adopt-depth-out')
        .render(({ children }) =>
            bhtml`<${Inner}><b>own</b></${Inner}>${braw(children)}`)
        .setup(() => {})
    const inner = (kids:string) =>
        `<test-adopt-depth-in><i><!--[c-->${kids}<!--]--></i>` +
        '</test-adopt-depth-in>'
    const box = adoptBox('<div><!--[--><test-adopt-depth-out>' +
        inner('<b>own</b>') + '<!--[c-->' + inner('<p>x</p>') +
        '<button>go</button><!--[-->t<!--]--><!--]-->' +
        '</test-adopt-depth-out><!--]--></div>')
    const host = box.querySelector(Outer.TAG)!
    const btn = box.querySelector('button')!
    const count = allNodes(host).length
    const n = signal(1)
    let clicks = 0
    mount(box, bhtml`<div>${() => {
        n.value
        return bhtml`<${Outer}><${Inner}><p>x</p></${Inner}><button
            onclick=${() => { clicks++ }}>go</button>${() => 't'}</${Outer}>`
    }}</div>`)
    btn.click()
    t.equal(clicks, 1, 'outer children bound on adoption')
    n.value = 2
    t.equal(box.querySelector(Outer.TAG), host, 'host kept')
    t.equal(box.querySelector('button'), btn, 'button kept')
    t.equal(allNodes(host).length, count, 'children range morphed whole')
    btn.click()
    t.equal(clicks, 2, 'listener rebound once')
    box.remove()
})

test('adopt: a tag mismatch warns and leaves that subtree', t => {
    const box = adoptBox('<div><span title="a"></span></div>' +
        '<p title="a"></p>')
    const before = box.innerHTML
    const warns:unknown[] = []
    const warn = console.warn
    console.warn = (...a:unknown[]) => { warns.push(a) }
    const title = signal('a')
    try {
        mount(box, bhtml`<div><em title=${title}></em></div><p
            title=${title}></p>`)
    } finally {
        console.warn = warn
    }
    t.equal(warns.length, 1, 'warned once')
    t.equal(box.innerHTML, before, 'nothing changed on adoption')
    title.value = 'b'
    t.equal(box.querySelector('span')!.getAttribute('title'), 'a',
        'mismatched subtree untouched')
    t.equal(box.querySelector('p')!.getAttribute('title'), 'b',
        'sibling still bound')
    box.remove()
})

function quietly (fn:() => void):unknown[] {
    const warns:unknown[] = []
    const warn = console.warn
    console.warn = (...a:unknown[]) => { warns.push(a) }
    try {
        fn()
    } finally {
        console.warn = warn
    }
    return warns
}

test('adopt: mismatch lookahead stays inside a region range', t => {
    const box = adoptBox('<div><!--[--><i></i><!--[if IE]--><!--]-->' +
        '<b>out</b></div>')
    const before = box.innerHTML
    let inner = 0
    let outer = 0
    quietly(() => {
        mount(box, bhtml`<div>${() => bhtml`<b
            onclick=${() => { inner++ }}>in</b>`}<b
            onclick=${() => { outer++ }}>out</b></div>`)
    })
    t.equal(box.innerHTML, before, 'adoption changed nothing')
    box.querySelector('b')!.click()
    t.equal(inner, 0, 'region markup did not bind outside its range')
    t.equal(outer, 1, 'sibling after the region is bound')
    box.remove()
})

test('adopt: an extra server node costs one warning', t => {
    const box = adoptBox('<h1>x</h1><p>y</p><button>go</button>')
    const h1 = box.firstChild
    const before = box.innerHTML
    let clicks = 0
    const warns = quietly(() => {
        mount(box, bhtml`<p>y</p><button
            onclick=${() => { clicks++ }}>go</button>`)
    })
    t.ok(warns.length <= 1, 'at most one warning')
    t.equal(box.innerHTML, before, 'adoption changed nothing')
    t.equal(box.firstChild, h1, 'skipped server node is the same node')
    box.querySelector('button')!.click()
    t.equal(clicks, 1, 'later sibling is bound')
    box.remove()
})

test('adopt: a missing server node costs one warning', t => {
    const box = adoptBox('<p>y</p><button>go</button>')
    const p = box.firstChild
    const before = box.innerHTML
    let clicks = 0
    const warns = quietly(() => {
        mount(box, bhtml`<h1>x</h1><p>y</p><button
            onclick=${() => { clicks++ }}>go</button>`)
    })
    t.equal(warns.length, 1, 'one warning')
    t.equal(box.innerHTML, before, 'adoption changed nothing')
    t.equal(box.firstChild, p, 'server node is the same node')
    box.querySelector('button')!.click()
    t.equal(clicks, 1, 'later sibling is bound')
    box.remove()
})

test('adopt: a button after a multi-node raw() is bound', t => {
    const box = adoptBox('<div><b>a</b>\n<i>b</i><button>go</button></div>')
    const before = box.innerHTML
    let clicks = 0
    const warns = quietly(() => {
        mount(box, bhtml`<div>${braw('<b>a</b>\n<i>b</i>')}<button
            onclick=${() => { clicks++ }}>go</button></div>`)
    })
    t.equal(warns.length, 0, 'no adoption warning')
    t.equal(box.innerHTML, before, 'adoption changed nothing')
    box.querySelector('button')!.click()
    t.equal(clicks, 1, 'listener is attached')
    box.remove()
})

test('adopt: a text-leading raw() after text keeps the next button', t => {
    const box = adoptBox('<p>Price: &euro;5<button>go</button></p>')
    const before = box.innerHTML
    let clicks = 0
    const warns = quietly(() => {
        mount(box, bhtml`<p>Price: ${braw('&euro;5')}<button
            onclick=${() => { clicks++ }}>go</button></p>`)
    })
    t.equal(warns.length, 0, 'no adoption warning')
    t.equal(box.innerHTML, before, 'adoption changed nothing')
    box.querySelector('button')!.click()
    t.equal(clicks, 1, 'listener is attached')
    box.remove()
})

test('adopt: a bound attribute after text-and-element raw() updates', t => {
    const box = adoptBox('<p>hi <b>a</b> <i>c</i>' +
        '<span title="a"></span></p>')
    const before = box.innerHTML
    const title = signal('a')
    const warns = quietly(() => {
        mount(box, bhtml`<p>${braw('hi <b>a</b> <i>c</i>')}<span
            title=${title}></span></p>`)
    })
    t.equal(warns.length, 0, 'no adoption warning')
    t.equal(box.innerHTML, before, 'adoption changed nothing')
    title.value = 'b'
    t.equal(box.querySelector('span')!.getAttribute('title'), 'b',
        'attribute is bound')
    box.remove()
})

// Attribute mutations under `root` caused by `fn`.
function attrWrites (root:Node, fn:() => void):MutationRecord[] {
    const obs = new MutationObserver(() => {})
    obs.observe(root, { attributes: true, subtree: true })
    try {
        fn()
        return obs.takeRecords()
    } finally {
        obs.disconnect()
    }
}

test('adopt: static attributes are not written', t => {
    const Host = define('test-adopt-static')
        .withProps(p => ({ label: p.string() }))
        .render(() => bhtml`<i></i>`)
        .setup(() => {})
    const box = adoptBox('<div class="a" data-x="1"><input disabled>' +
        '<a href="/q?a=1&amp;b=2" title="t">x</a></div>' +
        '<test-adopt-static key="k" label="l" class="h"><i></i>' +
        '</test-adopt-static>')
    const writes = attrWrites(box, () => {
        mount(box, bhtml`<div class="a" data-x="1"><input
            disabled=${true} /><a href="/q?a=1&b=2" title="t">x</a></div><${
            Host} key="k" label="l" class="h" />`)
    })
    t.equal(writes.length, 0, 'no attribute mutations')
    box.remove()
})

test('adopt: a bound attribute that matches is not written', t => {
    const box = adoptBox('<p title="a" class="c"></p><b></b>')
    const title = signal('a')
    const hidden = signal(false)
    const writes = attrWrites(box, () => {
        mount(box, bhtml`<p title=${title} class=${() => 'c'}></p><b
            hidden=${hidden}></b>`)
    })
    t.equal(writes.length, 0, 'no attribute mutations')
    const later = attrWrites(box, () => { title.value = 'b' })
    t.equal(later.length, 1, 'a later change is written')
    t.equal(box.querySelector('p')!.getAttribute('title'), 'b',
        'attribute follows the signal')
    box.remove()
})

test('adopt: a bound attribute that differs is written once', t => {
    const box = adoptBox('<p title="old" hidden></p>')
    const title = signal('new')
    const hidden = signal(false)
    const p = box.querySelector('p')!
    const writes = attrWrites(box, () => {
        mount(box, bhtml`<p title=${title} hidden=${hidden}></p>`)
    })
    t.equal(writes.length, 2, 'one write per differing attribute')
    t.equal(p.getAttribute('title'), 'new', 'value written')
    t.ok(!p.hasAttribute('hidden'), 'false removes the attribute')
    title.value = 'newer'
    hidden.value = true
    t.equal(p.getAttribute('title'), 'newer', 'later changes still apply')
    t.ok(p.hasAttribute('hidden'), 'later true adds the attribute')
    box.remove()
})

test('adopt: a control whose attribute matches is not written', t => {
    const box = adoptBox('<input value="a">')
    const input = box.querySelector('input')!
    // the visitor typed before hydration
    input.value = 'typed'
    const v = signal('a')
    const writes = attrWrites(box, () => {
        mount(box, bhtml`<input value=${v} />`)
    })
    t.equal(writes.length, 0, 'no attribute mutations')
    t.equal(input.value, 'typed', 'the typed value is untouched')
    box.remove()
})

test('adopt: a control whose attribute differs gets the bound value', t => {
    const box = adoptBox('<input value="old">')
    const input = box.querySelector('input')!
    mount(box, bhtml`<input value=${signal('new')} />`)
    t.equal(input.value, 'new', 'the property holds the bound value')
    box.remove()
})

test('adopt: an edit survives a re-render; a new bound value wins', t => {
    const box = adoptBox('<form data-n="1"><input value="a"></form>')
    const input = box.querySelector('input')!
    const v = signal('a')
    const n = signal(1)
    mount(box, bhtml`<form data-n=${n}><input value=${v} /></form>`)
    input.value = 'typed'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    n.value = 2
    t.equal(input.value, 'typed', 'unrelated re-render keeps the edit')
    v.value = 'b'
    t.equal(input.value, 'b', 'a changed bound value replaces the edit')
    box.remove()
})

test('adopt: an edit in an adopted region survives a re-render', t => {
    const box = adoptBox('<div><!--[--><form data-n="1"><input value="a">' +
        '</form><!--]--></div>')
    const input = box.querySelector('input')!
    const v = signal('a')
    const n = signal(1)
    mount(box, bhtml`<div>${() => bhtml`<form data-n=${n.value}>
        <input value=${v.value} /></form>`}</div>`)
    input.value = 'typed'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    n.value = 2
    t.equal(box.querySelector('input'), input, 'input is kept')
    t.equal(input.value, 'typed', 'unrelated re-render keeps the edit')
    v.value = 'b'
    t.equal(input.value, 'b', 'a changed bound value replaces the edit')
    box.remove()
})

test('adopt: a checked checkbox bound true is not written', t => {
    const box = adoptBox('<input type="checkbox" checked>' +
        '<input type="checkbox" checked>')
    const [a, b] = box.querySelectorAll('input')
    // the visitor unchecked the first before hydration
    a.checked = false
    const writes = attrWrites(box, () => {
        mount(box, bhtml`<input type="checkbox" checked=${signal(true)} />
            <input type="checkbox" checked=${signal(false)} />`)
    })
    t.equal(writes.length, 0, 'no attribute mutations')
    t.equal(a.checked, false, 'bound true matches the server: no write')
    t.equal(b.checked, false, 'bound false unchecks it')
    box.remove()
})

test('adopt: an iframe does not reload', async t => {
    const box = adoptBox('<iframe srcdoc="<p>x</p>" title="f"></iframe>')
    const frame = box.querySelector('iframe')!
    await new Promise(resolve => frame.addEventListener('load', resolve,
        { once: true }))
    let loads = 0
    frame.addEventListener('load', () => { loads++ })
    const title = signal('f')
    mount(box, bhtml`<iframe srcdoc="<p>x</p>" title=${title}></iframe>`)
    await new Promise(resolve => setTimeout(resolve, 200))
    t.equal(loads, 0, 'no second load event')
    box.remove()
})

test('adopt: dispose unbinds a prop of the adopted host', t => {
    const { El, seen } = labelled('test-unbind-adopted')
    const box = adoptBox('<test-unbind-adopted label="one"><i></i>' +
        '</test-unbind-adopted>')
    const label = signal('one')
    const host = box.firstElementChild as InstanceType<typeof El>
    const dispose = mount(box, bhtml`<${El} label=${label} />`)
    label.value = 'two'
    t.equal(host.label, 'two', 'the prop follows before dispose')
    dispose()
    t.equal(host.label, 'two', 'the prop keeps its last value')
    const runs = seen.length
    label.value = 'three'
    t.equal(host.label, 'two', 'a later write does not reach the prop')
    t.equal(seen.length, runs, 'the effect in setup does not run again')
    box.remove()
})

test('adopt: dispose stops updates and leaves the DOM', t => {
    const box = adoptBox('<div><!--[--><!--]--></div>')
    const open = signal(false)
    const dispose = mount(box, bhtml`<div>${() =>
        open.value && bhtml`<p></p>`}</div>`)
    const div = box.firstElementChild
    dispose()
    open.value = true
    t.equal(box.querySelectorAll('p').length, 0, 'region did not update')
    t.equal(box.firstElementChild, div, 'DOM left in place')
})

test('all done', () => {
    // @ts-expect-error tests
    window.testsFinished = true
})

function parse (markup:string):Document {
    return new DOMParser().parseFromString(markup, 'text/html')
}

test('example Counter: count prop drives the badge; buttons emit', t => {
    const count = signal(12)
    const box = document.createElement('div')
    document.body.appendChild(box)
    // server-shaped markup: the counter render link is stripped in the
    // browser build, so the fixture is static HTML
    box.innerHTML = `<hydra-counter count="12">
        <div class="current"><span>
            <hydra-badge data-ref="current" class="number" label="12">
                <span class="badge-text" data-ref="text">12</span>
            </hydra-badge>
        </span></div>
        <button data-ref="dec">-</button>
        <button data-ref="inc">+</button>
    </hydra-counter>`
    t.ok(customElements.get(Counter.TAG), 'counter is defined')
    t.ok(customElements.get(Badge.TAG), 'badge is defined')
    const host = box.querySelector('hydra-counter') as
        InstanceType<typeof Counter>
    const text = box.querySelector('hydra-badge [data-ref="text"]')!
    bindProp(host, 'count', count)

    const events:string[] = []
    const { increment, decrement } = Counter.events
    host.addEventListener(increment, () => events.push('increment'))
    host.addEventListener(decrement, () => events.push('decrement'))
    // the bare names are not emitted
    host.addEventListener('increment', () => events.push('bare'))
    host.addEventListener('decrement', () => events.push('bare'))
    ;(box.querySelector('[data-ref="inc"]') as HTMLElement).click()
    ;(box.querySelector('[data-ref="dec"]') as HTMLElement).click()
    t.deepEqual(events, ['increment', 'decrement'], 'buttons emit events')
    t.equal(count.value, 12, 'counter does not change the count itself')

    count.value = 40
    t.equal(Number(text.textContent), 40, 'outside count is shown')
    box.remove()
})

test('example Badge: assigning label updates its text element', t => {
    const box = document.createElement('div')
    document.body.appendChild(box)
    const dispose = mount(box, bhtml`<${Badge} label="one" />`)
    const host = box.querySelector('hydra-badge') as
        InstanceType<typeof Badge>
    const text = host.querySelector('[data-ref="text"]')!
    host.label = 'two'
    t.equal(text.textContent, 'two', 'plain value updates the text')
    const s = signal('three')
    host.label = s as unknown as string
    t.equal(text.textContent, 'three', 'signal value updates the text')
    s.value = 'four'
    t.equal(text.textContent, 'four', 'signal change updates the text')
    dispose()
    box.remove()
})

test('example Notice: dismiss emits and does not remove the host', t => {
    const box = document.createElement('div')
    document.body.appendChild(box)
    const dispose = mount(box, bhtml`<${Notice} message="hi" />`)
    const host = box.querySelector(Notice.TAG)!
    let dismissed = 0
    host.addEventListener(Notice.events.dismiss, () => { dismissed++ })
    ;(host.querySelector('button') as HTMLElement).click()
    t.equal(dismissed, 1, 'dispatches one dismiss event')
    t.ok(host.isConnected, 'host is still connected')
    dispose()
    box.remove()
})

test('example index page: counter buttons change the count in state', t => {
    const box = document.createElement('div')
    document.body.appendChild(box)
    const state = State({ route: '/', count: 3 })
    const dispose = pageMount(box, IndexPage(state))
    const host = box.querySelector(Counter.TAG)!
    const click = (name:string) => {
        (host.querySelector(`[data-ref="${name}"]`) as HTMLElement).click()
    }

    click('inc')
    t.equal(state.count.value, 4, 'onincrement is called once')
    click('dec')
    click('dec')
    t.equal(state.count.value, 2, 'ondecrement is called once per click')
    dispose()
    box.remove()
})

test('example notice page: state opens and dismisses the notice', t => {
    const box = document.createElement('div')
    document.body.appendChild(box)
    const state = State({ route: '/notice' })
    const dispose = pageMount(box, NoticePage(state))
    const notices = () => box.querySelectorAll(Notice.TAG)
    const show = box.querySelector('#show-notice') as HTMLElement
    t.equal(notices().length, 0, 'closed by default')

    show.click()
    t.equal(state.noticeOpen.value, true, 'show opens the notice in state')
    t.equal(notices().length, 1, 'one notice host is added')

    ;(notices()[0].querySelector('button') as HTMLElement).click()
    t.equal(state.noticeOpen.value, false, 'dismiss closes it in state')
    t.equal(notices().length, 0, 'the notice host is removed')

    show.click()
    t.equal(notices().length, 1, 'it can be opened again')
    dispose()
    box.remove()
})

// Browser templater: a spread of untrusted keys

const BAD_KEY = 'x" onload="alert(1)'

function hasOnly (el:Element):boolean {
    return el.getAttribute('data-ok') === 'yes' &&
        el.getAttributeNames().every(n => n === 'data-ok')
}

test('mount: a spread skips an invalid attribute name', t => {
    const attrs = { [BAD_KEY]: 'v', 'data-ok': 'yes' }
    const box = document.createElement('div')
    try {
        mount(box, bhtml`<div ...${attrs}></div>`)
    } catch (err) {
        t.fail(`create threw: ${err}`)
    }
    t.ok(box.firstElementChild && hasOnly(box.firstElementChild),
        'create: only the valid attribute')

    const s = document.createElement('div')
    s.innerHTML = String(bhtml`<div ...${attrs}></div>`)
    t.ok(hasOnly(s.firstElementChild!), 'String(): only the valid attribute')

    const n = signal(1)
    const patched = document.createElement('div')
    try {
        mount(patched, bhtml`<section>${
            () => bhtml`<div ...${attrs} data-n=${n.value}></div>`
        }</section>`)
        n.value = 2
    } catch (err) {
        t.fail(`patch threw: ${err}`)
    }
    const div = patched.querySelector('div')!
    t.equal(div.getAttribute('data-n'), '2', 'patched')
    t.ok(!div.getAttributeNames().some(x => x !== 'data-ok' &&
        x !== 'data-n'), 'patch: no invalid attribute')

    const adopted = adoptBox('<div data-ok="yes"></div>')
    try {
        mount(adopted, bhtml`<div ...${attrs}></div>`)
    } catch (err) {
        t.fail(`adopt threw: ${err}`)
    }
    t.ok(hasOnly(adopted.firstElementChild!), 'adopt: only the valid one')
    adopted.remove()
})

test('mount: a host skips an invalid extra attribute name', t => {
    const Kept = define('test-mount-badattr')
        .render(() => bhtml`<i></i>`)
        .setup(() => {})
    const attrs = { [BAD_KEY]: 'v', 'data-ok': 'yes' }
    const box = document.createElement('div')
    document.body.appendChild(box)
    mount(box, bhtml`<${Kept} ...${attrs} />`)
    t.ok(hasOnly(box.firstElementChild!), 'host has only the valid one')
    box.remove()
})

test('mount: a signal attribute with an invalid name is never written',
    t => {
        const v = signal('a')
        const ok = signal('a')
        const box = document.createElement('div')
        try {
            mount(box, bhtml`<p ...${{ '0bad': v, [BAD_KEY]: v }}
                data-ok=${ok}></p>`)
            v.value = 'b'
            ok.value = 'yes'
        } catch (err) {
            t.fail(`threw: ${err}`)
        }
        const p = box.firstElementChild!
        t.equal(p.getAttribute('data-ok'), 'yes', 'valid signal updates')
        t.ok(hasOnly(p), 'invalid names never written')
    })

// An attribute whose name starts with `on` is never written

const ON_KEYS = { onerror: 'go()', OnClick: 'go()', ONLOAD: true, only: 'x' }

test('mount: a string on attribute is never written', t => {
    const attrs = { ...ON_KEYS, 'data-ok': 'yes' }
    const box = document.createElement('div')
    mount(box, bhtml`<div ...${attrs}></div>`)
    t.ok(hasOnly(box.firstElementChild!), 'create: only the other name')

    const n = signal(1)
    const patched = document.createElement('div')
    mount(patched, bhtml`<section>${() => n.value === 1 ?
        bhtml`<div></div>` :
        bhtml`<div ...${attrs}></div>`
    }</section>`)
    const first = patched.querySelector('div')!
    n.value = 2
    t.equal(patched.querySelector('div'), first, 'the element is kept')
    t.ok(hasOnly(first), 'patch: only the other name')
})

test('mount: a signal in an on attribute is neither written nor bound',
    t => {
        const v = signal<unknown>('go()')
        let calls = 0
        const attrs = { onclick: v, OnClick: v, 'data-ok': 'yes' }
        const box = document.createElement('div')
        mount(box, bhtml`<button ...${attrs}></button>`)
        const button = box.querySelector('button')!
        t.ok(hasOnly(button), 'create: only the other name')
        v.value = () => { calls++ }
        t.ok(hasOnly(button), 'nothing is written when the signal changes')
        button.click()
        t.equal(calls, 0, 'a function in the signal is not a listener')

        const adopted = adoptBox('<button data-ok="yes"></button>')
        mount(adopted, bhtml`<button ...${attrs}></button>`)
        v.value = 'other()'
        t.ok(hasOnly(adopted.querySelector('button')!),
            'adopt: only the other name')
        adopted.remove()
    })

test('mount: a host gets no on attribute', t => {
    let seen:Record<string, string> | undefined
    const Kept = define('test-mount-onattr')
        .render(({ attrs }) => { seen = attrs; return bhtml`<i></i>` })
        .setup(() => {})
    const attrs = {
        ...ON_KEYS,
        onfocus: signal('go()'),
        'data-ok': 'yes',
    }
    const box = document.createElement('div')
    document.body.appendChild(box)
    mount(box, bhtml`<${Kept} ...${attrs} />`)
    t.ok(hasOnly(box.firstElementChild!), 'only the other name')
    t.deepEqual(seen, { 'data-ok': 'yes' }, 'render was not given the rest')
    box.remove()
})

test('mount: a function binds a listener whatever the case of `on`', t => {
    const Kept = define('test-mount-oncase')
        .render(() => bhtml`<i></i>`)
        .setup(() => {})
    const box = document.createElement('div')
    const heard:string[] = []
    const on = { ONping: (ev:Event) => { heard.push(ev.type) } }
    mount(box, bhtml`<div><p ...${on}></p><${Kept} ...${on} /></div>`)
    for (const el of [box.querySelector('p')!, box.querySelector(Kept.TAG)!]) {
        t.equal(el.getAttributeNames().length, 0, 'no attribute')
        el.dispatchEvent(new CustomEvent('ping'))
    }
    t.deepEqual(heard, ['ping', 'ping'], 'plain element and host')
})

test('mount: a thunk still binds a declared prop named On...', t => {
    const Kept = define('test-mount-onprop')
        .withProps(p => ({ OnAir: p.string() }))
        .render(() => bhtml`<i></i>`)
        .setup(() => {})
    const v = signal('a')
    const box = document.createElement('div')
    document.body.appendChild(box)
    mount(box, bhtml`<${Kept} OnAir=${() => v.value} />`)
    const host = box.firstElementChild as InstanceType<typeof Kept>
    t.equal(host.OnAir, 'a', 'first value')
    v.value = 'b'
    t.equal(host.OnAir, 'b', 'follows the thunk')
    box.remove()
})

test('parity table: browser String() matches the expected HTML', t => {
    for (const c of parityCases) {
        t.equal(String(c.input(bhtml)), c.expected, c.name)
    }
})

test('parity table: server and browser emit the same HTML', t => {
    for (const c of parityCases) {
        t.equal(
            stripMarkers(String(c.input(html))),
            String(c.input(bhtml)),
            c.name
        )
    }
})

// Core renders an empty host with a kept render link (ADR-011)

test('empty host: rendered before refs resolve and setup runs', t => {
    let seen:Element|undefined
    const El = define('test-empty-host-render')
        .withRefs(r => ({ btn: r.one() }))
        .render(() => bhtml`<button data-ref="btn">go</button>`)
        .setup(ctx => { seen = ctx.refs.btn })
    const host = document.createElement(El.TAG)
    document.body.appendChild(host)
    const btn = host.querySelector('button')
    t.ok(btn, 'host has its rendered children')
    t.ok(seen && seen === btn, 'setup ref is the rendered element')
    host.remove()
})

test('empty host: in the document before define is rendered', t => {
    const tag = 'test-empty-host-predef'
    const box = document.createElement('div')
    box.innerHTML = `<${tag}></${tag}>`
    document.body.appendChild(box)
    let seen:Element|undefined
    define(tag)
        .withRefs(r => ({ btn: r.one() }))
        .render(() => bhtml`<button data-ref="btn">go</button>`)
        .setup(ctx => { seen = ctx.refs.btn })
    const btn = box.querySelector(tag + ' button')
    t.ok(btn, 'upgraded host has its rendered children')
    t.ok(seen && seen === btn, 'setup ref is the rendered element')
    box.remove()
})

test('empty host: render uses attribute and pre-upgrade props', t => {
    const tag = 'test-empty-host-props'
    const pre = document.createElement(tag) as any
    pre.lo = 3
    pre.setAttribute('val', 'abc')
    define(tag)
        .withProps(p => ({ val: p.string(), lo: p.number() }))
        .withRefs(r => ({ input: r.one() }))
        .render(({ props }) => bhtml`<input data-ref="input"
            value=${props.val} min=${props.lo} />`)
        .setup(() => {})
    document.body.appendChild(pre)
    const input = pre.querySelector('input') as HTMLInputElement|null
    t.equal(input?.value, 'abc', 'attribute reached the render')
    t.equal(input?.min, '3', 'property set before upgrade reached it')
    pre.remove()
})

test('empty host: whitespace-only host is rendered', t => {
    const tag = 'test-empty-host-ws'
    let seen:Element|undefined
    define(tag)
        .withRefs(r => ({ btn: r.one() }))
        .render(() => bhtml`<button data-ref="btn">go</button>`)
        .setup(ctx => { seen = ctx.refs.btn })
    const box = document.createElement('div')
    box.innerHTML = `<${tag}>\n   </${tag}>`
    document.body.appendChild(box)
    const btn = box.querySelector(tag + ' button')
    t.ok(btn, 'whitespace host has its rendered children')
    t.ok(seen && seen === btn, 'setup ref is the rendered element')
    box.remove()
})

test('empty host: a nested element connects once, under the host', t => {
    const tag = 'test-empty-host-nested'
    const parents:(Node|null)[] = []
    customElements.define('test-empty-host-kid', class extends HTMLElement {
        connectedCallback () { parents.push(this.parentNode) }
    })
    define(tag)
        .render(() => bhtml`<test-empty-host-kid></test-empty-host-kid>`)
        .setup(() => {})
    const host = document.createElement(tag)
    const space = document.createTextNode('\n   ')
    host.appendChild(space)
    document.body.appendChild(host)
    t.equal(parents.length, 1, 'nested element connected once')
    t.ok(parents[0] === host, 'its parent was the host')
    t.equal(space.parentNode, null, 'host whitespace is gone')
    host.remove()
})

test('empty host: a host with server markup is not rendered over', t => {
    const tag = 'test-empty-host-server'
    let seen:Element|undefined
    define(tag)
        .withRefs(r => ({ btn: r.one() }))
        .render(() => bhtml`<button data-ref="btn">client</button>`)
        .setup(ctx => { seen = ctx.refs.btn })
    const host = document.createElement(tag)
    const btn = document.createElement('button')
    btn.setAttribute('data-ref', 'btn')
    host.appendChild(btn)
    const box = document.createElement('div')
    document.body.appendChild(box)
    const mo = new MutationObserver(() => {})
    mo.observe(box, { childList: true, subtree: true })
    box.appendChild(host)
    const records = mo.takeRecords()
    mo.disconnect()
    t.ok(
        records.every(r => r.target === box),
        'no child mutations inside the host'
    )
    t.ok(seen === btn, 'setup ref is the original server element')
    t.ok(host.firstElementChild === btn, 'server element still in place')
    box.remove()
})

test('empty host: no render link still throws missing refs', t => {
    let ran = false
    const El = define('test-empty-host-light')
        .withRefs(r => ({ btn: r.one() }))
        .setup(() => { ran = true })
    const host = document.createElement(El.TAG)
    let caught:Error|null = null
    try {
        (host as any).connectedCallback()
    } catch (err) {
        caught = err as Error
    }
    t.ok(caught !== null, 'connect throws for an empty host')
    t.ok(!ran, 'setup did not run')
    t.equal(host.childElementCount, 0, 'host stays empty')
})

test('empty host: reconnect after teardown does not render again', async t => {
    let runs = 0
    const El = define('test-empty-host-reconnect')
        .withRefs(r => ({ btn: r.one() }))
        .render(() => bhtml`<button data-ref="btn">go</button>`)
        .setup(() => { runs++ })
    const host = document.createElement(El.TAG)
    document.body.appendChild(host)
    const btn = host.querySelector('button')
    host.remove()
    await Promise.resolve()
    document.body.appendChild(host)
    t.equal(runs, 2, 'setup ran again on reconnect')
    t.equal(host.children.length, 1, 'still one child element')
    t.ok(btn && host.firstElementChild === btn, 'same rendered node kept')
    host.remove()
})

test('empty host: waits for a provided context before rendering', t => {
    const Ctx = createContext<string>()
    let seen:Element|undefined
    const El = define('test-empty-host-ctx')
        .withRefs(r => ({ btn: r.one() }))
        .withContexts(() => ({ c: Ctx }))
        .render(() => bhtml`<button data-ref="btn">go</button>`)
        .setup(ctx => { seen = ctx.refs.btn })
    const wrapper = document.createElement('div')
    const host = document.createElement(El.TAG)
    wrapper.appendChild(host)
    document.body.appendChild(wrapper)
    t.equal(host.childNodes.length, 0, 'host stays empty while waiting')
    t.ok(!seen, 'setup has not run')
    provide(wrapper, Ctx, 'x')
    const btn = host.querySelector('button')
    t.ok(btn, 'host rendered once the context is provided')
    t.ok(seen && seen === btn, 'setup ref is the rendered element')
    wrapper.remove()
})

test('empty host: a templater host with an empty children region keeps it',
    t => {
        const items = signal<string[]>([])
        define('test-empty-host-region')
            .render(({ children }) => bhtml`${braw(children)}`)
            .setup(() => {})
        const root = document.createElement('div')
        document.body.appendChild(root)
        try {
            mount(root, bhtml`<test-empty-host-region>${() =>
                items.value.map(i => bhtml`<li key=${i}>${i}</li>`)
            }</test-empty-host-region>`)
            items.value = ['a', 'b']
        } catch (err) {
            t.fail(`threw: ${err}`)
        }
        const host = root.querySelector('test-empty-host-region')!
        t.equal(host.querySelectorAll('li').length, 2,
            'list renders after the region is filled')
        root.remove()
    })

test('empty host: a server host holding only region markers is adopted',
    t => {
        const tag = 'test-empty-host-markers'
        const box = document.createElement('div')
        box.innerHTML = `<${tag}><!--[c--><!--[--><!--]--><!--]--></${tag}>`
        document.body.appendChild(box)
        define(tag)
            .render(() => bhtml`<button>client</button>`)
            .setup(() => {})
        const host = box.querySelector(tag)!
        t.equal(host.childElementCount, 0, 'no client markup written')
        t.equal(host.childNodes.length, 4, 'region markers are kept')
        box.remove()
    })

// Host content: caller content is rendered around (amends ADR-011)

const kidsShell = (tag:string, onSetup?:(ctx:any) => void) => define(tag)
    .withRefs(r => ({ btn: r.one() }))
    .render(({ children }) => bhtml`<div class="shell">
        <button data-ref="btn">go</button>
        <span class="slot">${braw(children)}</span>
    </div>`)
    .setup(ctx => { onSetup?.(ctx) })

test('host content: rendered around caller content, setup runs', t => {
    const tag = 'test-hc-render'
    let seen:Element|undefined
    kidsShell(tag, ctx => { seen = ctx.refs.btn })
    const host = document.createElement(tag)
    host.innerHTML = '<b>Save</b>'
    document.body.appendChild(host)
    const btn = host.querySelector('button')
    t.ok(btn, 'host has its rendered markup')
    t.ok(seen && seen === btn, 'setup ref is the rendered element')
    t.equal(host.querySelector('.slot b')?.textContent, 'Save',
        'caller content is inside the slot')
    host.remove()
})

test('host content: caller nodes keep their identity', t => {
    const tag = 'test-hc-identity'
    kidsShell(tag)
    const host = document.createElement(tag)
    const a = document.createElement('i')
    const text = document.createTextNode('plain')
    host.append(a, text)
    document.body.appendChild(host)
    const slot = host.querySelector('.slot')!
    t.ok(a.parentNode === slot, 'element is the same instance')
    t.ok(text.parentNode === slot, 'text node is the same instance')
    t.equal(host.querySelectorAll('template').length, 0,
        'no placeholder is left behind')
    host.remove()
})

test('host content: server markup is adopted, not rendered', t => {
    const tag = 'test-hc-adopt'
    let runs = 0
    const El = define(tag)
        .withRefs(r => ({ btn: r.one() }))
        .render(({ children }) => bhtml`<button data-ref="btn">go</button>
            ${braw(children)}`)
        .setup(() => { runs++ })
    const tpl = document.createElement('template')
    tpl.innerHTML = El.render({}, { children: '<i>x</i>' })
    const host = tpl.content.firstElementChild!
    const nodes = Array.from(host.querySelectorAll('*'))
    document.body.appendChild(tpl.content)
    t.equal(runs, 1, 'setup ran')
    const after = Array.from(host.querySelectorAll('*'))
    t.equal(after.length, nodes.length, 'no extra nodes')
    t.ok(after.every((n, i) => n === nodes[i]), 'same nodes kept')
    host.remove()
})

test('host content: no render link still throws missing refs', t => {
    const El = define('test-hc-light')
        .withRefs(r => ({ btn: r.one() }))
        .setup(() => {})
    const host = document.createElement(El.TAG)
    host.innerHTML = '<b>Save</b>'
    let caught:Error|null = null
    try {
        (host as any).connectedCallback()
    } catch (err) {
        caught = err as Error
    }
    t.ok(caught && /missing refs: btn/.test(caught.message),
        'throws missing refs')
    t.ok(caught && caught.message.includes(host.tagName.toUpperCase()),
        'names the tag')
    t.equal(host.firstElementChild?.tagName, 'B', 'content untouched')
})

test('host content: a render ignoring children drops the content', t => {
    const tag = 'test-hc-ignore'
    define(tag)
        .withRefs(r => ({ btn: r.one() }))
        .render(() => bhtml`<button data-ref="btn">go</button>`)
        .setup(() => {})
    const host = document.createElement(tag)
    host.innerHTML = '<b>Save</b>'
    document.body.appendChild(host)
    t.ok(host.querySelector('button'), 'rendered')
    t.equal(host.querySelector('b'), null, 'caller content dropped')
    host.remove()
})

test('host content: reconnect after teardown does not render again',
    async t => {
        const tag = 'test-hc-reconnect'
        let runs = 0
        kidsShell(tag, () => { runs++ })
        const host = document.createElement(tag)
        const b = document.createElement('b')
        host.appendChild(b)
        document.body.appendChild(host)
        host.remove()
        await Promise.resolve()
        document.body.appendChild(host)
        t.equal(runs, 2, 'setup ran again')
        t.equal(host.querySelectorAll('button').length, 1, 'one shell')
        t.ok(host.querySelector('.slot b') === b, 'content kept')
        host.remove()
    })

test('host content: a nested element connects with the content inside it',
    t => {
        const tag = 'test-hc-nested'
        const seen:Node[][] = []
        customElements.define('test-hc-area', class extends HTMLElement {
            connectedCallback () {
                seen.push([...this.childNodes])
                this.replaceChildren(document.createElement('p'))
            }
        })
        define(tag)
            .withRefs(r => ({ btn: r.one() }))
            .render(({ children }) => bhtml`<button data-ref="btn">go</button>
                <test-hc-area>${braw(children)}</test-hc-area>`)
            .setup(() => {})
        const host = document.createElement(tag)
        const nodes = [
            document.createTextNode('hello '),
            document.createElement('b'),
            document.createTextNode(' there')
        ]
        host.append(...nodes)
        document.body.appendChild(host)
        t.equal(seen.length, 1, 'nested element connected once')
        t.equal(seen[0]?.length, nodes.length, 'saw every caller node')
        t.ok(nodes.every((n, i) => n === seen[0]?.[i]),
            'saw the caller nodes themselves, in order')
        host.remove()
    })

test('host content: a custom element in the content is not adopted', t => {
    const tag = 'test-hc-adopted'
    let adopted = 0
    customElements.define('test-hc-kid', class extends HTMLElement {
        adoptedCallback () { adopted++ }
    })
    kidsShell(tag)
    const host = document.createElement(tag)
    const kid = document.createElement('test-hc-kid')
    host.appendChild(kid)
    document.body.appendChild(host)
    t.ok(kid.parentNode === host.querySelector('.slot'),
        'sits where children was placed')
    t.equal(adopted, 0, 'never moved through another document')
    host.remove()
})

test('host content: a throwing render leaves the host untouched', t => {
    const tag = 'test-hc-throws'
    const boom = new Error('render failed')
    define(tag)
        .withRefs(r => ({ btn: r.one() }))
        .render(():string => { throw boom })
        .setup(() => {})
    const host = document.createElement(tag)
    const b = document.createElement('b')
    host.appendChild(b)
    let caught:unknown = null
    try {
        (host as any).connectedCallback()
    } catch (err) {
        caught = err
    }
    t.ok(caught === boom, 'connect throws the render error')
    t.equal(host.childNodes.length, 1, 'host still has one child')
    t.ok(host.firstChild === b, 'it is the original node')
})

test('host content: no r.one refs leaves a non-empty host alone', t => {
    const tag = 'test-hc-norefs'
    let seen = ''
    define(tag)
        .render(() => bhtml`<button>client</button>`)
        .setup(ctx => { seen = ctx.host.innerHTML })
    const host = document.createElement(tag)
    host.innerHTML = '<b>Save</b>'
    document.body.appendChild(host)
    t.equal(seen, '<b>Save</b>', 'content untouched at setup')
    t.equal(host.querySelector('button'), null, 'not rendered')
    host.remove()
})

// -- form-associated --

test('formAssociated: host contributes to FormData', t => {
    const form = document.createElement('form')
    const tag = 'fa-formdata-' + Math.random().toString(36).slice(2, 8)
    form.innerHTML = `<${tag} name="rating"></${tag}>`
    document.body.appendChild(form)

    define(tag)
        .formAssociated()
        .setup(ctx => {
            ctx.internals.setFormValue('5')
        })

    const data = new FormData(form)
    t.equal(data.get('rating'), '5',
        'value appears in FormData under the name attribute')
    form.remove()
})

test('formAssociated: setValidity makes host :invalid', t => {
    const form = document.createElement('form')
    const tag = 'fa-validity-' + Math.random().toString(36).slice(2, 8)
    form.innerHTML = `<${tag} name="v"></${tag}>`
    document.body.appendChild(form)

    let host:HTMLElement|undefined
    define(tag)
        .formAssociated()
        .setup(ctx => {
            host = ctx.host
            ctx.internals.setValidity(
                { valueMissing: true },
                'required'
            )
        })

    t.ok(host!.matches(':invalid'), 'host matches :invalid')
    t.equal(form.checkValidity(), false,
        'form.checkValidity returns false')

    // clear validity
    ;(host as any).constructor.prototype
    const internals = (host as any)._internals as ElementInternals
    internals.setValidity({})
    t.ok(host!.matches(':valid'), 'host matches :valid after clear')
    t.equal(form.checkValidity(), true,
        'form.checkValidity returns true after clear')
    form.remove()
})

test('formAssociated: host matches :disabled in fieldset', t => {
    const form = document.createElement('form')
    const tag = 'fa-disabled-' + Math.random().toString(36).slice(2, 8)
    form.innerHTML = `<fieldset disabled><${tag} name="d"></${tag}></fieldset>`
    document.body.appendChild(form)

    define(tag)
        .formAssociated()
        .setup(() => {})

    const host = form.querySelector(tag)!
    t.ok(host.matches(':disabled'),
        'host matches :disabled inside disabled fieldset')
    form.remove()
})

test('formAssociated: ctx.internals.form is the enclosing form', t => {
    const form = document.createElement('form')
    const tag = 'fa-form-' + Math.random().toString(36).slice(2, 8)
    form.innerHTML = `<${tag} name="f"></${tag}>`
    document.body.appendChild(form)

    let internals:ElementInternals|undefined
    define(tag)
        .formAssociated()
        .setup(ctx => {
            internals = ctx.internals
        })

    t.equal(internals!.form, form,
        'internals.form points to the enclosing form')
    form.remove()
})

test('formAssociated: internals attached once, survives reconnect', async t => {
    const form = document.createElement('form')
    const tag = 'fa-reconnect-' + Math.random().toString(36).slice(2, 8)
    form.innerHTML = `<${tag} name="r"></${tag}>`
    document.body.appendChild(form)

    let setupCount = 0
    let lastInternals:ElementInternals|undefined
    define(tag)
        .formAssociated()
        .setup(ctx => {
            setupCount++
            if (lastInternals) {
                // same object each time
                if (ctx.internals !== lastInternals) {
                    throw new Error('internals changed between setups')
                }
            }
            lastInternals = ctx.internals
            ctx.internals.setFormValue('v' + setupCount)
        })

    const host = form.querySelector(tag)!
    t.equal(setupCount, 1, 'setup ran once')

    // same-tick move: keeps setup
    const other = document.createElement('div')
    document.body.appendChild(other)
    other.appendChild(host)
    form.appendChild(host)
    t.equal(setupCount, 1, 'move did not re-run setup')

    // full teardown + reconnect
    host.remove()
    await Promise.resolve()
    form.appendChild(host)
    t.equal(setupCount, 2, 'reconnect re-ran setup')
    t.ok(lastInternals, 'internals exist')

    const data = new FormData(form)
    t.equal(data.get('r'), 'v2', 'value updated after reconnect')
    form.remove()
    other.remove()
})

test('formAssociated: composes with withProps, withRefs, withContexts, render', t => {
    const form = document.createElement('form')
    const tag = 'fa-compose-' + Math.random().toString(36).slice(2, 8)
    form.innerHTML = `<${tag} name="c" count="7"><span data-ref="out">hi</span></${tag}>`
    document.body.appendChild(form)

    let gotRef = false
    let gotProp = false
    define(tag)
        .withProps(p => ({ count: p.number() }))
        .withRefs(r => ({ out: r.one('span') }))
        .formAssociated()
        .setup(ctx => {
            gotProp = ctx.props.count.value === 7
            gotRef = ctx.refs.out instanceof HTMLSpanElement
            ctx.internals.setFormValue(String(ctx.props.count.value))
        })

    t.ok(gotProp, 'props resolved')
    t.ok(gotRef, 'refs resolved')
    const data = new FormData(form)
    t.equal(data.get('c'), '7', 'form value set from prop')
    form.remove()
})

test('formAssociated: component without it stays unchanged', t => {
    const form = document.createElement('form')
    const tag = 'fa-none-' + Math.random().toString(36).slice(2, 8)
    form.innerHTML = `<${tag} name="n"></${tag}>`
    document.body.appendChild(form)

    define(tag).setup(() => {})

    const data = new FormData(form)
    t.equal(data.get('n'), null,
        'non-form-associated host does not appear in FormData')

    const host = form.querySelector(tag)!
    t.equal(host.matches(':disabled'), false,
        'non-form-associated host does not match :disabled')
    form.remove()
})

// -- form lifecycle handlers --

test('formLifecycle: form.reset() calls reset handler', t => {
    const form = document.createElement('form')
    const tag = 'fl-reset-' + Math.random().toString(36).slice(2, 8)
    form.innerHTML = `<${tag} name="v"></${tag}>`
    document.body.appendChild(form)

    let resetCalled = false
    define(tag)
        .formAssociated()
        .setup(ctx => {
            ctx.internals.setFormValue('hello')
            ctx.form({
                reset: () => {
                    resetCalled = true
                    ctx.internals.setFormValue('default')
                },
            })
        })

    const before = new FormData(form)
    t.equal(before.get('v'), 'hello', 'value before reset')
    t.equal(resetCalled, false, 'not called before reset')
    form.reset()
    t.equal(resetCalled, true, 'reset handler called')
    const after = new FormData(form)
    t.equal(after.get('v'), 'default',
        'FormData shows default after reset')
    form.remove()
})

test('formLifecycle: fieldset disabled calls disabled handler',
    t => {
        const form = document.createElement('form')
        const tag = 'fl-dis-' +
            Math.random().toString(36).slice(2, 8)
        form.innerHTML = `<fieldset><${tag} name="d"></${tag}>`
            + '</fieldset>'
        document.body.appendChild(form)

        const calls:boolean[] = []
        define(tag)
            .formAssociated()
            .setup(ctx => {
                ctx.form({
                    disabled: (d) => { calls.push(d) },
                })
            })

        const fs = form.querySelector('fieldset')!
        fs.disabled = true
        t.deepEqual(calls, [true], 'disabled(true) called')
        fs.disabled = false
        t.deepEqual(calls, [true, false],
            'disabled(false) called')
        form.remove()
    })

test('formLifecycle: associated handler on form move', t => {
    const form = document.createElement('form')
    const tag = 'fl-assoc-' +
        Math.random().toString(36).slice(2, 8)
    const host = document.createElement(tag)
    host.setAttribute('name', 'a')
    document.body.appendChild(host)
    document.body.appendChild(form)

    const calls:(HTMLFormElement|null)[] = []
    define(tag)
        .formAssociated()
        .setup(ctx => {
            ctx.form({
                associated: (f) => { calls.push(f) },
            })
        })

    // The host is already in the DOM when defined, so the browser
    // may fire formAssociatedCallback with null during setup (not
    // in a form). Then moving it into a form fires with that form.
    form.appendChild(host)
    t.equal(calls[calls.length - 1], form,
        'associated called with form')
    document.body.appendChild(host)
    t.equal(calls[calls.length - 1], null,
        'associated called with null')
    host.remove()
    form.remove()
})

test('formLifecycle: restore callback via direct call', t => {
    const form = document.createElement('form')
    const tag = 'fl-rest-' +
        Math.random().toString(36).slice(2, 8)
    form.innerHTML = `<${tag} name="r"></${tag}>`
    document.body.appendChild(form)

    let restored:[unknown, string]|null = null
    define(tag)
        .formAssociated()
        .setup(ctx => {
            ctx.form({
                restore: (state, mode) => {
                    restored = [state, mode]
                },
            })
        })

    const host = form.querySelector(tag)! as any
    host.formStateRestoreCallback('saved', 'restore')
    t.deepEqual(restored, ['saved', 'restore'],
        'restore handler received state and mode')
    form.remove()
})

test('formLifecycle: second ctx.form() replaces first', t => {
    const form = document.createElement('form')
    const tag = 'fl-repl-' +
        Math.random().toString(36).slice(2, 8)
    form.innerHTML = `<${tag} name="rp"></${tag}>`
    document.body.appendChild(form)

    let first = 0
    let second = 0
    define(tag)
        .formAssociated()
        .setup(ctx => {
            ctx.form({ reset: () => { first++ } })
            ctx.form({ reset: () => { second++ } })
        })

    form.reset()
    t.equal(first, 0, 'first handler not called')
    t.equal(second, 1, 'second handler called')
    form.remove()
})

test('formLifecycle: handlers dropped after teardown',
    async t => {
        const form = document.createElement('form')
        const tag = 'fl-tear-' +
            Math.random().toString(36).slice(2, 8)
        form.innerHTML = `<${tag} name="td"></${tag}>`
        document.body.appendChild(form)

        let resets = 0
        define(tag)
            .formAssociated()
            .setup(ctx => {
                ctx.form({ reset: () => { resets++ } })
            })

        form.reset()
        t.equal(resets, 1, 'handler called while connected')

        const host = form.querySelector(tag)!
        host.remove()
        await Promise.resolve()

        // The host's teardown ran; calling the callback directly
        // should not call the old handler.
        ;(host as any).formResetCallback?.()
        t.equal(resets, 1, 'handler not called after teardown')
        form.remove()
    })

test('formLifecycle: restore replayed when handler registers' +
    ' late', t => {
    const form = document.createElement('form')
    const tag = 'fl-replay-' +
        Math.random().toString(36).slice(2, 8)
    form.innerHTML = `<${tag} name="rpl"></${tag}>`
    document.body.appendChild(form)

    let restored:[unknown, string]|null = null
    const host = form.querySelector(tag)! as any

    const token = createContext<number>()

    define(tag)
        .formAssociated()
        .withContexts(() => ({ c: token }))
        .setup(ctx => {
            ctx.form({
                restore: (state, mode) => {
                    restored = [state, mode]
                },
            })
        })

    // Setup has not run because the context is missing.
    host.formStateRestoreCallback('early', 'restore')
    t.equal(restored, null,
        'restore not delivered before setup')

    // Provide the context so setup runs.
    provide(form, token, 42)
    t.deepEqual(restored, ['early', 'restore'],
        'pending restore replayed')
    form.remove()
})

test('formLifecycle: early reset/disabled not replayed', t => {
    const form = document.createElement('form')
    const tag = 'fl-norepl-' +
        Math.random().toString(36).slice(2, 8)
    form.innerHTML = `<${tag} name="nr"></${tag}>`
    document.body.appendChild(form)

    const host = form.querySelector(tag)! as any
    const token = createContext<number>()

    let resets = 0
    const disabledCalls:boolean[] = []

    define(tag)
        .formAssociated()
        .withContexts(() => ({ c: token }))
        .setup(ctx => {
            ctx.form({
                reset: () => { resets++ },
                disabled: (d) => { disabledCalls.push(d) },
            })
        })

    // Setup has not run (context missing). Fire callbacks early.
    host.formResetCallback()
    host.formDisabledCallback(true)

    // Now provide the context so setup runs.
    provide(form, token, 1)

    // The early reset and disabled should NOT have been replayed.
    t.equal(resets, 0,
        'early reset not replayed')
    t.deepEqual(disabledCalls, [],
        'early disabled not replayed')
    form.remove()
})

test('formLifecycle: pending restore cleared on teardown',
    async t => {
        const form = document.createElement('form')
        const tag = 'fl-fp-clear-' +
            Math.random().toString(36).slice(2, 8)
        form.innerHTML = `<${tag} name="fp"></${tag}>`
        document.body.appendChild(form)

        const host = form.querySelector(tag)! as any
        const token = createContext<number>()
        const restores:[unknown, string][] = []

        define(tag)
            .formAssociated()
            .withContexts(() => ({ c: token }))
            .setup(ctx => {
                ctx.form({
                    restore: (state, mode) => {
                        restores.push([state, mode])
                    },
                })
            })

        // Fire restore before setup (context missing).
        host.formStateRestoreCallback('old', 'restore')
        t.deepEqual(restores, [],
            'restore not delivered before setup')

        // Disconnect before setup ever ran (context never provided).
        host.remove()
        await Promise.resolve()

        // Reconnect; now provide context so setup runs.
        form.appendChild(host)
        provide(form, token, 1)
        t.deepEqual(restores, [],
            'stale restore NOT replayed on reconnect')

        form.remove()
    })

// -- form-associated: server render and hydration --

test('formAssociated SSR: static HTML upgrade contributes to FormData', t => {
    const tag = 'fa-ssr-upgrade-' +
        Math.random().toString(36).slice(2, 8)
    const form = document.createElement('form')
    form.innerHTML =
        `<${tag} name="rating"><span>5</span></${tag}>`
    document.body.appendChild(form)

    define(tag)
        .withProps(p => ({ val: p.string() }))
        .formAssociated()
        .render(({ props }) =>
            bhtml`<span>${props.val}</span>`)
        .setup(ctx => {
            ctx.internals.setFormValue('5')
        })

    const data = new FormData(form)
    t.equal(data.get('rating'), '5',
        'upgraded host contributes to FormData')
    form.remove()
})

test('formAssociated SSR: static HTML upgrade runs reset handler', t => {
    const tag = 'fa-ssr-reset-' +
        Math.random().toString(36).slice(2, 8)
    const form = document.createElement('form')
    form.innerHTML =
        `<${tag} name="r"><span>x</span></${tag}>`
    document.body.appendChild(form)

    let resets = 0
    let currentVal = 'edited'
    define(tag)
        .withProps(p => ({ val: p.string() }))
        .formAssociated()
        .render(({ props }) =>
            bhtml`<span>${props.val}</span>`)
        .setup(ctx => {
            ctx.internals.setFormValue(currentVal)
            ctx.form({
                reset () {
                    resets++
                    currentVal = 'default'
                    ctx.internals.setFormValue('default')
                },
            })
        })

    t.equal(
        new FormData(form).get('r'), 'edited',
        'before reset, value is edited'
    )

    form.reset()
    t.equal(resets, 1, 'reset handler called once')
    t.equal(
        new FormData(form).get('r'), 'default',
        'after reset, value is default'
    )
    form.remove()
})

test('formAssociated SSR: mount adoption gets internals and FormData', t => {
    const tag = 'fa-ssr-adopt-' +
        Math.random().toString(36).slice(2, 8)

    let gotInternals:ElementInternals|undefined
    const El = define(tag)
        .withProps(p => ({ val: p.string() }))
        .formAssociated()
        .render(({ props }) =>
            bhtml`<span>${props.val}</span>`)
        .setup(ctx => {
            gotInternals = ctx.internals
            ctx.internals.setFormValue(ctx.props.val.value)
        })

    const form = document.createElement('form')
    form.innerHTML =
        `<${tag} name="adopted" val="hi">` +
        `<span>hi</span></${tag}>`
    document.body.appendChild(form)
    const host = form.querySelector(tag)!

    const val = signal('hi')
    mount(form, bhtml`<${El} name="adopted" val=${val} />`)

    t.ok(gotInternals, 'ctx.internals is present')
    t.equal(
        new FormData(form).get('adopted'), 'hi',
        'adopted host contributes to FormData'
    )

    t.equal(form.querySelector(tag), host,
        'same host node was adopted')
    form.remove()
})

test('formAssociated SSR: empty host with render link gets internals and FormData', t => {
    const tag = 'fa-ssr-empty-' +
        Math.random().toString(36).slice(2, 8)

    let gotInternals:ElementInternals|undefined
    define(tag)
        .withProps(p => ({ val: p.string() }))
        .formAssociated()
        .render(({ props }) =>
            bhtml`<span>${props.val}</span>`)
        .setup(ctx => {
            gotInternals = ctx.internals
            ctx.internals.setFormValue(ctx.props.val.value)
        })

    const form = document.createElement('form')
    form.innerHTML = `<${tag} name="empty" val="ok"></${tag}>`
    document.body.appendChild(form)

    const host = form.querySelector(tag)!
    t.ok(host.querySelector('span'),
        'empty host was filled from renderParts')
    t.ok(gotInternals,
        'ctx.internals is present on empty host')
    t.equal(
        new FormData(form).get('empty'), 'ok',
        'empty host contributes to FormData'
    )
    form.remove()
})

// `.value` signals

test('value signal: bound to a prop, a write re-runs setup effects', t => {
    const seen:number[] = []
    const El = define('test-value-bind-accessor')
        .withProps(p => ({ count: p.number() }))
        .setup(ctx => {
            ctx.effect(() => { seen.push(ctx.props.count.value) })
        })
    const el = new El()
    document.body.appendChild(el)
    const count = signal(1)
    ;(el as any).count = count
    t.equal(el.count, 1, 'the prop reads the signal')
    count.value = 2
    t.equal(el.count, 2, 'follows a write to .value')
    t.deepEqual(seen.slice(-2), [1, 2], 'the setup effect re-ran')
    el.setAttribute('count', '9')
    t.equal(el.count, 2, 'an attribute does not override the signal')
    el.count = 5
    count.value = 3
    t.equal(el.count, 5, 'a plain value replaces the binding')
    el.remove()
})

test('value signal: bindProp binds a computed', t => {
    const seen:number[] = []
    const El = define('test-value-bind-prop')
        .withProps(p => ({ count: p.number() }))
        .setup(ctx => {
            ctx.effect(() => { seen.push(ctx.props.count.value) })
        })
    const el = new El()
    document.body.appendChild(el)
    const base = signal(2)
    bindProp(el, 'count', computed(() => base.value * 10))
    t.equal(el.count, 20, 'reads the bound value')
    base.value = 3
    t.equal(el.count, 30, 'follows later changes')
    t.deepEqual(seen.slice(-2), [20, 30], 'setup effect tracks it')
    el.remove()
})

test('ctx.props: .value reads, writes and tracks', t => {
    const seen:number[] = []
    const peeked:number[] = []
    let prop!:{ value:number; peek():number }
    const El = define('test-value-ctx-props')
        .withProps(p => ({ count: p.number() }))
        .setup(ctx => {
            prop = ctx.props.count
            ctx.effect(() => { seen.push(ctx.props.count.value) })
            ctx.effect(() => { peeked.push(ctx.props.count.peek()) })
        })
    const el = new El()
    el.setAttribute('count', '1')
    document.body.appendChild(el)
    t.equal(prop.value, 1, '.value reads the current prop')
    t.ok(typeof prop !== 'function', 'a prop signal is not callable')
    el.setAttribute('count', '2')
    prop.value = 3
    t.equal(el.count, 3, 'writing .value writes an unbound prop')
    t.equal(prop.peek(), 3, 'peek reads it')
    t.deepEqual(seen, [1, 2, 3], 'the .value effect tracked each change')
    t.deepEqual(peeked, [1], 'a peeking effect does not subscribe')

    const src = signal(7)
    ;(el as any).count = src
    t.equal(prop.value, 7, '.value reads through a bound signal')
    let err:unknown
    try { prop.value = 8 } catch (e) { err = e }
    t.ok(err instanceof Error, 'writing .value of a bound prop throws')
    t.equal(src.value, 7, 'the bound signal keeps its value')
    el.remove()
})

test('value signal: ctx.bind syncs it with a control both ways', t => {
    const text = signal('a')
    const upper = computed(() => text.value.toUpperCase())
    const peeked:string[] = []
    const El = define('test-value-ctx-bind')
        .withRefs(r => ({
            input: r.one<HTMLInputElement>(),
            out: r.one<HTMLElement>(),
        }))
        .setup(ctx => {
            ctx.bind(text, ctx.refs.input)
            ctx.bind(upper, ctx.refs.out, { prop: 'textContent' })
            ctx.effect(() => {
                peeked.push(ctx.peek(text), upper.peek())
            })
        })
    const el = new El()
    el.innerHTML = '<input data-ref="input"><b data-ref="out"></b>'
    document.body.appendChild(el)
    const input = el.querySelector('input')!
    const out = el.querySelector('b')!
    t.equal(input.value, 'a', 'the control starts at the signal value')
    text.value = 'b'
    t.equal(input.value, 'b', 'a write updates the control')
    t.equal(out.textContent, 'B', 'a computed drives a one-way binding')
    input.value = 'c'
    input.dispatchEvent(new Event('input'))
    t.equal(text.value, 'c', 'input writes back to .value')
    t.deepEqual(peeked, ['a', 'A'], 'peek reads without subscribing')
    el.remove()
})

test('provided context: its signal reads and tracks through .value', t => {
    const Ctx = createContext<string>()
    const box = document.createElement('div')
    const child = document.createElement('span')
    box.appendChild(child)
    provide(box, Ctx, 'a')
    const sig = resolveContextSignal(child, Ctx)!
    const seen:string[] = []
    const stop = effect(() => { seen.push(sig.value) })
    provide(box, Ctx, 'b')
    t.deepEqual(seen, ['a', 'b'], 'the effect tracked the provider')
    t.equal(sig.peek(), 'b', 'peek reads it')
    t.ok(typeof sig !== 'function', 'the provider signal is not callable')
    stop()
})

test('templater: .value signals in holes update the DOM', t => {
    const text = signal('a')
    const title = signal('x')
    const box = document.createElement('div')
    document.body.appendChild(box)
    const dispose = mount(box, bhtml`<p title=${title}>${text}</p>`)
    const p = box.querySelector('p')!
    t.equal(p.textContent, 'a', 'child hole shows the value')
    t.equal(p.getAttribute('title'), 'x', 'attribute shows the value')
    text.value = 'b'
    title.value = 'y'
    t.equal(p.textContent, 'b', 'child hole updates')
    t.equal(p.getAttribute('title'), 'y', 'attribute updates')
    dispose()
    box.remove()
})

test('templater: a .value signal alone, or in a list, is a region', t => {
    const a = signal('a')
    const b = signal('b')
    const box = document.createElement('div')
    const dispose = mount(box, bhtml`${a}`)
    t.equal(box.textContent, 'a', 'a template that is only a signal')
    a.value = 'z'
    t.equal(box.textContent, 'z', 'updates')
    dispose()

    const other = document.createElement('div')
    const stop = mount(other, bhtml`<ul>${() => [b]}</ul>`)
    b.value = 'c'
    t.equal(other.textContent, 'c', 'a signal returned by a thunk updates')
    stop()
})

test('templater: adopting server markup binds .value signals', t => {
    const text = signal('a')
    const title = signal('x')
    const box = document.createElement('div')
    box.innerHTML = '<p title="x"><!--[-->a<!--]--></p>'
    document.body.appendChild(box)
    const p = box.querySelector('p')!
    const dispose = mount(box, bhtml`<p title=${title}>${text}</p>`)
    text.value = 'b'
    title.value = 'y'
    t.equal(box.querySelector('p'), p, 'the element is kept')
    t.equal(p.textContent, 'b', 'child hole updates')
    t.equal(p.getAttribute('title'), 'y', 'attribute updates')
    dispose()
    box.remove()
})

test('templater: a .value signal as a component prop binds it', t => {
    const El = define('test-value-templater-prop')
        .withProps(p => ({ label: p.string() }))
        .render(() => '<b></b>', { client: true })
        .setup(ctx => {
            const b = ctx.host.querySelector('b')!
            ctx.effect(() => { b.textContent = ctx.props.label.value })
        })
    const label = signal('a')
    const key = signal('k1')
    const box = document.createElement('div')
    document.body.appendChild(box)
    const dispose = mount(box, bhtml`
        <${El} label=${label} data-key=${key} />`)
    const host = box.querySelector(El.TAG)!
    t.equal(host.getAttribute('label'), 'a', 'rendered from the value')
    t.equal(host.getAttribute('data-key'), 'k1', 'extra attribute too')
    label.value = 'b'
    t.equal(host.querySelector('b')!.textContent, 'b', 'the prop follows')
    dispose()
    box.remove()
})

test('templater: String() of browser markup reads .value signals', t => {
    const s = signal('a<b')
    t.equal(
        String(bhtml`<p title=${s}>${s}</p>`),
        '<p title="a&lt;b">a&lt;b</p>'
    )
})

test('signal API: computed follows its sources through .value', t => {
    const a = signal(2)
    const double = computed(() => a.value * 2)
    t.equal(double.value, 4)
    a.value = 5
    t.equal(double.value, 10)
    t.equal(double.peek(), 10)
    let err:unknown
    try {
        ;(double as { value:number }).value = 1
    } catch (e) { err = e }
    t.ok(err instanceof TypeError, 'a computed cannot be written')
})

test('nested effects: a re-run or dispose stops the inner effect', t => {
    const outer = signal(0)
    const inner = signal(0)
    const log:string[] = []
    const stop = effect(() => {
        const o = outer.value
        effect(() => {
            const i = inner.value
            log.push(`run ${o} ${i}`)
            return () => log.push(`clean ${o} ${i}`)
        })
    })
    outer.value = 1
    log.length = 0
    inner.value = 1
    t.deepEqual(log, ['clean 1 0', 'run 1 1'],
        'only the inner effect of the latest run is live')
    stop()
    log.length = 0
    inner.value = 2
    t.deepEqual(log, [], 'disposing the outer effect stops the inner')
})

test('nested effects: ownership reaches more than one level', t => {
    const a = signal(0)
    let runs = 0
    const stop = effect(() => {
        effect(() => {
            effect(() => {
                a.value
                runs++
            })
        })
    })
    stop()
    a.value = 1
    t.equal(runs, 1, 'the innermost effect is disposed too')
})

test('nested effects: an untracked effect is not owned', t => {
    const outer = signal(0)
    const inner = signal(0)
    const seen:number[] = []
    let made:undefined|(() => void)
    const stop = effect(() => {
        outer.value
        untracked(() => {
            made ||= effect(() => { seen.push(inner.value) })
        })
    })
    outer.value = 1
    stop()
    inner.value = 1
    t.deepEqual(seen, [0, 1], 'it outlives the effect it was made in')
    made!()
})

test('region: a re-run disposes its bindings and inner regions', t => {
    const show = signal(true)
    const label = signal('a')
    let reads = 0
    const box = document.createElement('div')
    const stop = mount(box, bhtml`<div>${() => show.value ?
        bhtml`<p title=${label}>${() => { reads++; return label.value }}</p>` :
        null}</div>`)
    const p = box.querySelector('p')!
    show.value = false
    reads = 0
    label.value = 'b'
    t.equal(p.getAttribute('title'), 'a', 'no stale attribute write')
    t.equal(p.textContent, 'a', 'no stale text write')
    t.equal(reads, 0, 'the inner region did not run')
    stop()
})

test('signal API: effect runs, cleans up and disposes', t => {
    const a = signal(1)
    const log:string[] = []
    const stop = effect(() => {
        const v = a.value
        log.push(`run ${v}`)
        return () => log.push(`clean ${v}`)
    })
    a.value = 2
    stop()
    a.value = 3
    t.deepEqual(log, ['run 1', 'clean 1', 'run 2', 'clean 2'])
})

test('signal API: batch runs dependent effects once', t => {
    const a = signal(1)
    const b = signal(1)
    const sums:number[] = []
    const stop = effect(() => { sums.push(a.value + b.value) })
    const out = batch(() => {
        a.value = 2
        b.value = 3
        return 'done'
    })
    t.equal(out, 'done', 'returns what the callback returns')
    t.deepEqual(sums, [2, 5], 'one run for the two writes')
    try {
        batch(() => { throw new Error('x') })
    } catch {}
    a.value = 10
    t.deepEqual(sums, [2, 5, 13], 'a thrown batch is still closed')
    stop()
})

test('signal API: untracked and peek do not subscribe', t => {
    const a = signal(1)
    const b = signal(1)
    const c = signal(1)
    let runs = 0
    const stop = effect(() => {
        runs++
        a.value
        untracked(() => b.value)
        c.peek()
    })
    b.value = 2
    c.value = 2
    t.equal(runs, 1, 'neither read subscribed')
    a.value = 2
    t.equal(runs, 2, 'the tracked read did')
    stop()
})

// Library-shaped component, hydrated and client-rendered
// (see test/library-button.ts)

test('library button: hydrated server output keeps its nodes', t => {
    const El = libraryButton('test-lib-hydrate')
    const tpl = document.createElement('template')
    tpl.innerHTML = El.render(
        { id: 'save', 'aria-label': 'Save it', disabled: true },
        { children: 'Save' }
    )
    const host = tpl.content.firstElementChild as any
    const nodes = Array.from(host.querySelectorAll('*'))
    const text = host.querySelector('button').firstChild
    const rec = new MutationObserver(() => {})
    rec.observe(host, { attributes: true })
    document.body.appendChild(tpl.content)
    const after = Array.from(host.querySelectorAll('*'))
    t.ok(after.length === nodes.length &&
        after.every((n, i) => n === nodes[i]), 'same nodes kept')
    t.ok(host.querySelector('button').firstChild === text,
        'same text node kept')
    t.equal(rec.takeRecords().length, 0, 'no host attribute mutations')
    rec.disconnect()
    const btn = host.querySelector('button')
    t.equal(btn.id, 'save', 'inner id kept')
    t.equal(btn.getAttribute('aria-label'), 'Save it',
        'inner aria-label kept')
    t.equal(host.hasAttribute('disabled'), true, 'server attribute kept')
    host.disabled = false
    t.equal(host.hasAttribute('disabled'), false, 'attribute follows prop')
    host.focus()
    t.ok(document.activeElement === btn, 'focus() targets inner button')
    host.disabled = true
    t.equal(host.hasAttribute('disabled'), true, 'attribute follows prop')
    host.remove()
})

test('library button: client render around the caller content', t => {
    const El = libraryButton('test-lib-client')
    const host = document.createElement(El.TAG) as any
    const text = document.createTextNode('Save')
    host.appendChild(text)
    host.setAttribute('id', 'save')
    host.setAttribute('aria-label', 'Save it')
    host.setAttribute('disabled', '')
    document.body.appendChild(host)
    const btn = host.querySelector('button')
    t.ok(btn, 'inner button rendered')
    t.ok(text.parentNode === btn, 'same text node inside the button')
    t.equal(btn.id, 'save', 'id on the inner button')
    t.equal(btn.getAttribute('aria-label'), 'Save it',
        'aria-label on the inner button')
    t.equal(host.hasAttribute('id'), false, 'id is off the host')
    t.equal(host.hasAttribute('aria-label'), false,
        'aria-label is off the host')
    t.equal(host.querySelectorAll('button, [tabindex]').length, 1,
        'one tab stop')
    t.equal(host.hasAttribute('tabindex'), false, 'host has no tabindex')
    t.ok(host.hasAttribute('disabled'), 'disabled stays on the host')
    host.disabled = false
    t.equal(host.hasAttribute('disabled'), false, 'attribute follows prop')
    host.disabled = true
    t.equal(host.hasAttribute('disabled'), true, 'attribute follows prop')
    t.equal(btn.disabled, true, 'inner button follows')
    host.disabled = false
    host.focus()
    t.ok(document.activeElement === btn, 'focus() targets inner button')
    host.remove()
})

test('library button: client render from parsed markup', t => {
    const El = libraryButton('test-lib-parsed')
    const box = document.createElement('div')
    document.body.appendChild(box)
    box.innerHTML = `<${El.TAG} id="go" aria-label="Go">Save</${El.TAG}>`
    const host = box.firstElementChild as any
    const btn = host.querySelector('button')
    t.equal(btn?.textContent, 'Save', 'label inside the button')
    t.equal(btn?.id, 'go', 'id on the inner button')
    t.equal(host.hasAttribute('id'), false, 'id is off the host')
    host.setAttribute('aria-label', 'Later')
    t.equal(btn.getAttribute('aria-label'), 'Later', 'later set is placed')
    t.equal(host.hasAttribute('aria-label'), false, 'and removed')
    box.remove()
})

import './preact-browser.js'

/** A component showing its number prop, for thunk-in-prop-hole tests. */
function thunkComp (tag:string) {
    return define(tag)
        .withProps(p => ({ count: p.number() }))
        .withRefs(r => ({ out: r.one<HTMLElement>() }))
        .render(({ props }) => bhtml`<b data-ref="out">${props.count}</b>`)
        .setup(ctx => {
            const { out } = ctx.refs
            ctx.effect(() => {
                out.textContent = String(ctx.props.count.value)
            })
        })
}

test('thunk prop: a created host follows what the thunk reads', t => {
    const El = thunkComp('test-thunk-create')
    const box = adoptBox('')
    const n = signal(3)
    const stop = mount(box, bhtml`<${El} count=${() => n.value * 10} />`)
    const host = box.firstElementChild as InstanceType<typeof El>
    t.equal(host.count, 30, 'the prop holds the thunk result')
    n.value = 4
    t.equal(host.count, 40, 'the prop updates')
    t.equal(host.textContent, '40', 'the component reacted')
    stop()
    box.remove()
})

test('thunk prop: an adopted host follows what the thunk reads', t => {
    const El = thunkComp('test-thunk-adopt')
    const box = adoptBox('<test-thunk-adopt count="30">' +
        '<b data-ref="out">30</b></test-thunk-adopt>')
    const n = signal(3)
    const stop = mount(box, bhtml`<${El} count=${() => n.value * 10} />`)
    const host = box.firstElementChild as InstanceType<typeof El>
    t.equal(host.count, 30, 'the prop holds the thunk result')
    t.equal(host.textContent, '30', 'the component shows the result')
    n.value = 4
    t.equal(host.textContent, '40', 'the component reacted')
    stop()
    box.remove()
})

test('thunk prop: a host kept by a region is bound to the new thunk', t => {
    const El = thunkComp('test-thunk-patch')
    const box = adoptBox('')
    const factor = signal(10)
    const n = signal(3)
    const stop = mount(box, bhtml`<div>${() => {
        const f = factor.value
        return bhtml`<${El} count=${() => n.value * f} />`
    }}</div>`)
    const host = box.querySelector('test-thunk-patch') as
        InstanceType<typeof El>
    factor.value = 100
    t.equal(box.querySelector('test-thunk-patch'), host, 'same host')
    t.equal(host.count, 300, 'the prop holds the new thunk result')
    t.equal(host.textContent, '300', 'the component reacted')
    n.value = 5
    t.equal(host.textContent, '500', 'and keeps updating')
    stop()
    box.remove()
})

// Host API: the object `setup` returns is on the host while set up

test('host api: method, getter and setter work while set up', t => {
    const El = define('test-hapi-basic').setup(() => {
        let n = 1
        return {
            bump () { n++; return n },
            get count () { return n },
            set count (v:number) { n = v * 10 },
        }
    })
    const host = new El()
    document.body.appendChild(host)
    t.equal(host.bump(), 2, 'method runs')
    t.equal(host.count, 2, 'getter reads')
    host.count = 5
    t.equal(host.count, 50, 'setter runs')
    host.remove()
})

test('host api: members are gone after teardown', async t => {
    const El = define('test-hapi-gone')
        .withProps(p => ({ value: p.number() }))
        .setup(() => ({ value: 'api', go () { return 1 } }))
    const host = document.createElement(El.TAG) as any
    host.setAttribute('value', '7')
    t.equal(host.go, undefined, 'absent before connect')
    document.body.appendChild(host)
    t.equal(host.value, 'api', 'shadows the prop while set up')
    host.remove()
    await Promise.resolve()
    t.equal(host.go, undefined, 'method removed')
    t.equal(host.value, 7, 'prop accessor works again')
})

test('host api: ctx.props still reaches a shadowed prop', t => {
    let seen:unknown
    const El = define('test-hapi-ctxprops')
        .withProps(p => ({ value: p.number() }))
        .setup(ctx => {
            seen = ctx.props.value.value
            return { get value () { return 'api' } }
        })
    const host = document.createElement(El.TAG)
    host.setAttribute('value', '3')
    document.body.appendChild(host)
    t.equal(seen, 3, 'setup reads the prop')
    t.equal((host as any).value, 'api', 'host reads the member')
    host.remove()
})

test('host api: assigning a shadowed name calls the member setter', t => {
    let got:unknown
    const El = define('test-hapi-assign')
        .withProps(p => ({ value: p.string() }))
        .setup(() => ({
            get value () { return 'x' },
            set value (v:string) { got = v },
        }))
    const host = document.createElement(El.TAG) as any
    document.body.appendChild(host)
    host.value = 'hello'
    t.equal(got, 'hello', 'member setter received the write')
    host.remove()
})

test('host api: setup returning nothing leaves the host alone', t => {
    const El = define('test-hapi-none')
        .withProps(p => ({ n: p.number() }))
        .setup(() => {})
    const host = document.createElement(El.TAG) as any
    host.setAttribute('n', '4')
    document.body.appendChild(host)
    t.equal(host.n, 4, 'prop accessor intact')
    host.remove()
})

// Reflected and inner props (ADR-015)

test('reflect: a property write updates the host attribute', t => {
    const El = define('test-reflect-prop')
        .withProps(p => ({ size: p.number(), label: p.string() }),
            { reflect: ['size'] })
        .setup(() => {})
    const host = document.createElement(El.TAG) as InstanceType<typeof El>
    document.body.appendChild(host)
    host.size = 4
    t.equal(host.getAttribute('size'), '4', 'reflected prop writes')
    host.label = 'x'
    t.equal(host.getAttribute('label'), null, 'unlisted prop does not')
    host.remove()
})

test('reflect: a write to the prop signal from setup', t => {
    const El = define('test-reflect-setup')
        .withProps(p => ({ size: p.number() }), { reflect: ['size'] })
        .setup(ctx => { ctx.props.size.value = 7 })
    const host = document.createElement(El.TAG)
    document.body.appendChild(host)
    t.equal(host.getAttribute('size'), '7', 'setup write reflects')
    host.remove()
})

test('reflect: a bound signal is reflected', t => {
    const El = define('test-reflect-bound')
        .withProps(p => ({ size: p.number() }), { reflect: ['size'] })
        .setup(() => {})
    const host = document.createElement(El.TAG) as InstanceType<typeof El>
    document.body.appendChild(host)
    const s = signal(1)
    bindProp(host, 'size', s)
    t.equal(host.getAttribute('size'), '1', 'initial value')
    s.value = 2
    t.equal(host.getAttribute('size'), '2', 'follows the signal')
    host.remove()
})

test('reflect: a value set before connect shows once connected', t => {
    const El = define('test-reflect-pre')
        .withProps(p => ({ size: p.number() }), { reflect: ['size'] })
        .setup(() => {})
    const host = document.createElement(El.TAG) as InstanceType<typeof El>
    host.size = 9
    t.equal(host.getAttribute('size'), null, 'not written from constructor')
    document.body.appendChild(host)
    t.equal(host.getAttribute('size'), '9', 'written on connect')
    host.remove()
})

test('reflect: the absent value removes the attribute', t => {
    const El = define('test-reflect-absent')
        .withProps(p => ({
            flag: p.boolean(),
            n: p.number(),
            s: p.string(),
            b: (raw:string|null) => raw,
        }), { reflect: ['flag', 'n', 's', 'b'] })
        .setup(() => {})
    const host = document.createElement(El.TAG) as InstanceType<typeof El>
    document.body.appendChild(host)
    host.flag = true
    host.n = 3
    host.s = 'a'
    host.b = ''
    t.equal(host.getAttribute('flag'), '', 'true is an empty attribute')
    t.equal(host.getAttribute('b'), '', 'bare coercer empty string')
    t.equal(host.getAttribute('n'), '3')
    t.equal(host.getAttribute('s'), 'a')
    host.flag = false
    host.n = NaN
    host.s = ''
    host.b = null
    t.equal(host.hasAttribute('flag'), false, 'false removes')
    t.equal(host.hasAttribute('n'), false, 'NaN removes')
    t.equal(host.hasAttribute('s'), false, 'empty string removes')
    t.equal(host.hasAttribute('b'), false, 'null removes')
    host.remove()
})

test('reflect: an attribute that already means the value is kept', t => {
    const El = define('test-reflect-keep')
        .withProps(p => ({ step: p.number() }), { reflect: ['step'] })
        .setup(() => {})
    const box = document.createElement('div')
    box.innerHTML = `<${El.TAG} step="1.0"></${El.TAG}>`
    const host = box.firstElementChild as Element
    const rec = new MutationObserver(() => {})
    rec.observe(host, { attributes: true })
    document.body.appendChild(box)
    t.equal(host.getAttribute('step'), '1.0', 'left as written')
    t.equal(rec.takeRecords().length, 0, 'no mutation recorded')
    rec.disconnect()
    box.remove()
})

test('inner: the attribute is removed from the host, prop kept', t => {
    const El = define('test-inner-attr')
        .withProps(p => ({ id: p.string() }), { inner: ['id'] })
        .setup(() => {})
    const box = document.createElement('div')
    box.innerHTML = `<${El.TAG} id="a"></${El.TAG}>`
    document.body.appendChild(box)
    const host = box.firstElementChild as InstanceType<typeof El>
    t.equal(host.hasAttribute('id'), false, 'removed after upgrade')
    t.equal(host.id, 'a', 'prop keeps the value')
    host.setAttribute('id', 'b')
    t.equal(host.hasAttribute('id'), false, 'removed after setAttribute')
    t.equal(host.id, 'b', 'prop took the new value')
    host.id = ''
    t.equal(host.id, '', 'cleared through the accessor')
    box.remove()
})

test('inner: the attribute is removed while the prop is bound', t => {
    const El = define('test-inner-bound')
        .withProps(p => ({ tag: p.string() }), { inner: ['tag'] })
        .setup(() => {})
    const host = document.createElement(El.TAG) as InstanceType<typeof El>
    document.body.appendChild(host)
    const s = signal('a')
    bindProp(host, 'tag', s)
    host.setAttribute('tag', 'x')
    t.equal(host.hasAttribute('tag'), false, 'attribute removed')
    t.equal(host.tag, 'a', 'bound value is kept')
    host.remove()
})

test('reflect: a prop not listed never writes an attribute', t => {
    const El = define('test-noreflect')
        .withProps(p => ({ size: p.number(), n: p.number() }),
            { reflect: ['n'] })
        .setup(ctx => { ctx.props.size.value = 5 })
    const host = document.createElement(El.TAG) as InstanceType<typeof El>
    document.body.appendChild(host)
    host.size = 6
    bindProp(host, 'size', signal(7))
    t.equal(host.hasAttribute('size'), false, 'no attribute written')
    t.equal(host.size, 7, 'prop still follows the value')
    host.remove()
})

// Mixed-case prop names (ADR-018): an HTML page reports the change of a
// `maxLen` attribute as `maxlen`

test('mixed-case: setAttribute with the declared name', t => {
    const El = define('test-mixed-declared')
        .withProps(p => ({ maxLen: p.number() }))
        .setup(() => {})
    const box = document.createElement('div')
    box.innerHTML = `<${El.TAG} maxLen="1"></${El.TAG}>`
    document.body.appendChild(box)
    const host = box.firstElementChild as InstanceType<typeof El>
    t.equal(host.maxLen, 1, 'first read')
    host.setAttribute('maxLen', '5')
    t.equal(host.maxLen, 5, 'the change reached the prop')
    box.remove()
})

test('mixed-case: setAttribute with the lower-case name', t => {
    const El = define('test-mixed-lower')
        .withProps(p => ({ maxLen: p.number() }))
        .setup(() => {})
    const host = document.createElement(El.TAG) as InstanceType<typeof El>
    host.setAttribute('maxLen', '1')
    document.body.appendChild(host)
    host.setAttribute('maxlen', '6')
    t.equal(host.maxLen, 6, 'the change reached the prop')
    host.remove()
})

test('mixed-case: removeAttribute writes the absent value', t => {
    const El = define('test-mixed-remove')
        .withProps(p => ({ maxLen: p.number(), isOpen: p.boolean() }))
        .setup(() => {})
    const host = document.createElement(El.TAG) as InstanceType<typeof El>
    host.setAttribute('maxLen', '1')
    host.setAttribute('isOpen', '')
    document.body.appendChild(host)
    t.equal(host.isOpen, true, 'first read')
    host.removeAttribute('maxLen')
    t.ok(Number.isNaN(host.maxLen), 'number prop is absent')
    host.toggleAttribute('isOpen')
    t.equal(host.isOpen, false, 'boolean prop is absent')
    host.remove()
})

test('mixed-case: a host given the attribute once connected', t => {
    const El = define('test-mixed-late')
        .withProps(p => ({ maxLen: p.number() }))
        .setup(() => {})
    const host = document.createElement(El.TAG) as InstanceType<typeof El>
    document.body.appendChild(host)
    t.ok(Number.isNaN(host.maxLen), 'absent at connect')
    host.setAttribute('maxLen', '9')
    t.equal(host.maxLen, 9, 'coerced value')
    host.remove()
})

test('mixed-case: an effect in setup re-runs on the change', t => {
    const seen:number[] = []
    const El = define('test-mixed-effect')
        .withProps(p => ({ maxLen: p.number() }))
        .setup(ctx => {
            ctx.effect(() => { seen.push(ctx.props.maxLen.value) })
        })
    const host = document.createElement(El.TAG)
    host.setAttribute('maxLen', '1')
    document.body.appendChild(host)
    host.setAttribute('maxLen', '2')
    t.deepEqual(seen, [1, 2], 'one run per value')
    host.remove()
})

test('mixed-case: an inner prop leaves no attribute on the host', t => {
    const El = define('test-mixed-inner')
        .withProps(p => ({ innerId: p.string() }), { inner: ['innerId'] })
        .setup(() => {})
    const box = document.createElement('div')
    box.innerHTML = `<${El.TAG} innerId="a"></${El.TAG}>`
    document.body.appendChild(box)
    const host = box.firstElementChild as InstanceType<typeof El>
    t.equal(host.hasAttribute('innerId'), false, 'removed at upgrade')
    t.equal(host.innerId, 'a', 'prop has the value')
    host.setAttribute('innerId', 'b')
    t.equal(host.hasAttribute('innerId'), false, 'removed after a change')
    t.equal(host.innerId, 'b', 'prop took the new value')
    box.remove()
})

test('mixed-case: a bound prop ignores the attribute', t => {
    const El = define('test-mixed-bound')
        .withProps(p => ({ maxLen: p.number() }))
        .setup(() => {})
    const host = document.createElement(El.TAG) as InstanceType<typeof El>
    document.body.appendChild(host)
    const s = signal(3)
    bindProp(host, 'maxLen', s)
    host.setAttribute('maxLen', '8')
    t.equal(host.maxLen, 3, 'bound value is kept')
    t.equal(s.value, 3, 'the signal is not written')
    s.value = 4
    t.equal(host.maxLen, 4, 'still bound')
    host.remove()
})

test('mixed-case: a reflected prop and its attribute stay in step', t => {
    const seen:number[] = []
    const El = define('test-mixed-reflect')
        .withProps(p => ({ maxLen: p.number() }), { reflect: ['maxLen'] })
        .setup(ctx => {
            ctx.effect(() => { seen.push(ctx.props.maxLen.value) })
        })
    const host = document.createElement(El.TAG) as InstanceType<typeof El>
    host.setAttribute('maxLen', '1')
    document.body.appendChild(host)
    host.setAttribute('maxLen', '2')
    t.equal(host.maxLen, 2, 'prop follows the attribute')
    t.equal(host.getAttribute('maxLen'), '2', 'attribute is kept')
    host.maxLen = 3
    t.equal(host.getAttribute('maxLen'), '3', 'attribute follows the prop')
    t.equal(host.maxLen, 3, 'prop is kept')
    host.removeAttribute('maxLen')
    t.ok(Number.isNaN(host.maxLen), 'removal writes the absent value')
    t.equal(host.hasAttribute('maxLen'), false, 'attribute stays removed')
    t.deepEqual(seen, [1, 2, 3, NaN], 'one run per value')
    host.remove()
})
