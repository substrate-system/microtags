import { test } from '@substrate-system/tapzero'
import { h, hydrate, render } from 'preact'
import { define } from '../src/index.js'
import { html, raw } from '../src/htm.js'
import { signal } from './engine.js'
import { toPreact } from '../src/preact.browser.js'

// Browser tests for the `microtags/preact` browser build. Hydrate
// fixtures are the component's `render` static output, placed with
// `innerHTML` (`test/index.ts` imports the server templater, so render
// support is registered).

const inner = (count:number, label:string) => html`
    <input class="field" data-ref="field" value=${label} />
    <output data-ref="out">${String(count)}</output>
    <button data-ref="bump">+</button>`

/**
 * The full variant: it keeps its render link. Like a real component,
 * its setup only reads its refs (collected before setup) and never
 * renders markup itself.
 */
const PEl = define('preact-browser-el')
    .withProps(p => ({ count: p.number(), label: p.string() }))
    .withRefs(r => ({
        field: r.one<HTMLInputElement>(),
        out: r.one<HTMLOutputElement>(),
        bump: r.one<HTMLButtonElement>(),
    }))
    .withEvents(e => ({ bump: e() }))
    .render(({ props }) => inner(props.count, props.label))
    .setup(ctx => {
        const { out, bump } = ctx.refs
        ctx.effect(() => { out.textContent = String(ctx.props.count.value) })
        ctx.on(bump, 'click', () => {
            ctx.emit(ctx.events.bump)
        })
    })

const PC = toPreact(PEl, { events: { onBump: PEl.events.bump } })

function container ():HTMLElement {
    const div = document.createElement('div')
    document.body.appendChild(div)
    return div
}

/** A container holding the server render of the component. */
function serverRendered (count:number, label:string):HTMLElement {
    const div = container()
    div.innerHTML = PEl.render({ count, label })
    return div
}

test('preact browser: hydrate keeps the inner nodes', t => {
    const div = serverRendered(1, 'a')
    const input = div.querySelector('input')!
    hydrate(h(PC, { count: 1, label: 'a' }), div)
    t.equal(div.querySelector('input'), input, 'same inner node')
    t.ok(input.isConnected, 'inner node is still connected')
    render(null, div)
    div.remove()
})

test('preact browser: re-render after hydrate sets the prop', t => {
    const div = serverRendered(1, 'a')
    const input = div.querySelector('input')!
    hydrate(h(PC, { count: 1, label: 'a' }), div)
    render(h(PC, { count: 5, label: 'a' }), div)
    const el = div.firstElementChild as InstanceType<typeof PEl>
    t.equal(div.querySelector('input'), input, 'same inner node')
    t.equal(el.count, 5, 'the property returns the new value')
    t.equal(div.querySelector('output')!.textContent, '5',
        'the element reacted to the new value')
    render(null, div)
    div.remove()
})

test('preact browser: a value typed before hydrate survives', t => {
    const div = serverRendered(1, 'a')
    const input = div.querySelector('input')!
    input.value = 'typed'
    hydrate(h(PC, { count: 1, label: 'a' }), div)
    t.equal(div.querySelector('input')!.value, 'typed', 'value kept')
    render(null, div)
    div.remove()
})

test('preact browser: client-only render', t => {
    const div = container()
    render(h(PC, { count: 2, label: 'b' }), div)
    const input = div.querySelector('input')
    t.ok(input, 'the element rendered its inner markup')
    t.equal(input?.value, 'b', 'from the declared props')
    t.equal(div.querySelector('output')?.textContent, '2', 'count shown')
    render(h(PC, { count: 3, label: 'b' }), div)
    t.equal(div.querySelector('input'), input, 'same inner node')
    t.equal(div.querySelector('output')?.textContent, '3', 'count updated')
    render(null, div)
    div.remove()
})

test('preact browser: a mapped callback is called on the event', t => {
    let calls = 0
    const onBump = () => { calls++ }

    const hydrated = serverRendered(1, 'a')
    hydrate(h(PC, { count: 1, label: 'a', onBump }), hydrated)
    hydrated.querySelector('button')!.click()
    t.equal(calls, 1, 'called after hydrate')
    render(null, hydrated)
    hydrated.remove()

    const client = container()
    render(h(PC, { count: 1, label: 'a', onBump }), client)
    client.querySelector('button')!.click()
    t.equal(calls, 2, 'called after a client-only render')
    render(null, client)
    client.remove()
})

// -- form-associated: toPreact in a form --

const FAEl = define('preact-fa-el')
    .withProps(p => ({ val: p.string() }))
    .formAssociated()
    .render(({ props }) => html`<span>${props.val}</span>`)
    .setup(ctx => {
        ctx.internals.setFormValue(ctx.props.val.value)
    })

const FAC = toPreact(FAEl)

test('preact browser: form-associated toPreact contributes to FormData', t => {
    const form = document.createElement('form')
    document.body.appendChild(form)
    render(h(FAC, { val: 'hello' }), form)
    const host = form.querySelector('preact-fa-el')!
    host.setAttribute('name', 'fa-preact')
    t.ok(host, 'the form-associated host was created')
    const data = new FormData(form)
    t.equal(data.get('fa-preact'), 'hello',
        'form-associated host contributes to FormData')
    render(null, form)
    form.remove()
})

test('preact browser: a vnode child throws, naming the tag', t => {
    const div = container()
    let err:Error|null = null
    try {
        render(h(PC as any, { count: 1 }, h('span', null, 'kid')), div)
    } catch (e) {
        err = e as Error
    }
    t.ok(err?.message.includes('preact-browser-el'), 'names the tag')
    div.remove()
})

/** A component that puts its text children in a `label` ref. */
const KEl = define('preact-browser-kid')
    .withProps(p => ({ n: p.number() }))
    .withRefs(r => ({ text: r.one<HTMLElement>() }))
    .render(({ children }) => html`<b data-ref="text">${raw(children)}</b>`)
    .setup(() => {})

const KC = toPreact(KEl)

test('preact browser: client-only render fills the host with text', t => {
    const div = container()
    render(h(KC as any, { n: 1 }, 'Save <', 1), div)
    const b = div.querySelector('b')!
    t.equal(b.textContent, 'Save <1', 'the text is in the host')
    t.equal(b.children.length, 0, 'as text, not markup')
    render(null, div)
    div.remove()
})

test('preact browser: hydrate keeps the text node', t => {
    const div = container()
    div.innerHTML = '<preact-browser-kid n="1">' +
        '<b data-ref="text">Save</b></preact-browser-kid>'
    const node = div.querySelector('b')!.firstChild
    hydrate(h(KC as any, { n: 1 }, 'Save'), div)
    t.equal(div.querySelector('b')!.firstChild, node, 'same text node')
    t.equal(div.querySelector('b')!.textContent, 'Save', 'text kept')
    render(null, div)
    div.remove()
})

test('preact browser: re-render with the same text keeps the host', t => {
    const div = container()
    render(h(KC as any, { n: 1 }, 'Save ', 1), div)
    const node = div.querySelector('b')!.firstChild
    render(h(KC as any, { n: 2 }, 'Save ', 1), div)
    render(h(KC as any, { n: 3 }, 'Save 1'), div)
    t.equal(div.querySelector('b')!.firstChild, node, 'same text node')
    t.equal(div.querySelector('b')!.textContent, 'Save 1', 'text kept')
    render(null, div)
    div.remove()
})

test('preact browser: re-render with different text throws', t => {
    const div = container()
    render(h(KC as any, { n: 1 }, 'Save'), div)
    let err:Error|null = null
    try {
        render(h(KC as any, { n: 1 }, 'Saved'), div)
    } catch (e) {
        err = e as Error
    }
    t.ok(err?.message.includes('preact-browser-kid'), 'names the tag')
    t.equal(div.querySelector('b')!.textContent, 'Save', 'host untouched')
    render(null, div)
    div.remove()
})

/** A prop-only declared prop: never serialized, never an attribute. */
const PListEl = define('preact-browser-list')
    .withProps(p => ({ items: p.prop<string[]>([]) }))
    .render(() => html`<ul></ul>`)
    .setup(ctx => {
        const ul = ctx.host.querySelector('ul')!
        ctx.effect(() => {
            ul.textContent = ctx.props.items.value.join(',')
        })
    })

const PList = toPreact(PListEl)

test('preact browser: hydrate assigns a prop-only declared prop', t => {
    const div = container()
    div.innerHTML = PListEl.render({ items: ['a', 'b'] })
    const list = ['a', 'b']
    hydrate(h(PList, { items: list }), div)
    const el = div.firstElementChild as InstanceType<typeof PListEl>
    t.equal(el.items, list, 'the property holds the passed value')
    t.equal(div.querySelector('ul')!.textContent, 'a,b',
        'the element reacted to it')
    render(h(PList, { items: list }), div)
    t.equal(el.items, list, 'a re-render with the same value keeps it')
    const next = ['c']
    render(h(PList, { items: next }), div)
    t.equal(el.items, next, 'a new value is assigned')
    render(null, div)
    div.remove()
})

/** A declared prop whose value is itself a function. */
const PFormatEl = define('preact-browser-format')
    .withProps(p => ({
        format: p.prop<(n:number) => string>(n => `default ${n}`),
    }))
    .render(() => html`<i></i>`)
    .setup(ctx => {
        const out = ctx.host.querySelector('i')!
        ctx.effect(() => {
            out.textContent = ctx.props.format.value(1)
        })
    })

const PFormat = toPreact(PFormatEl)

test('preact browser: hydrate assigns a function-valued prop', t => {
    const div = container()
    div.innerHTML = PFormatEl.render({ format: String })
    const format = (n:number) => `passed ${n}`
    hydrate(h(PFormat, { format }), div)
    const el = div.firstElementChild as InstanceType<typeof PFormatEl>
    t.equal(el.format, format, 'the property holds the function')
    t.equal(div.querySelector('i')!.textContent, 'passed 1',
        'the element reacted to it')
    render(null, div)
    div.remove()
})

/**
 * A function-valued prop that Preact does not assign itself: it takes an
 * `on*` name for an event listener, so only the adapter can set it.
 */
const POnEl = define('preact-browser-on')
    .withProps(p => ({
        onFormat: p.prop<(n:number) => string>(n => `default ${n}`),
    }))
    .render(() => html`<i></i>`)
    .setup(ctx => {
        const out = ctx.host.querySelector('i')!
        ctx.effect(() => {
            out.textContent = ctx.props.onFormat.value(1)
        })
    })

const POn = toPreact(POnEl)

test('preact browser: hydrate assigns an on-named function prop', t => {
    const div = container()
    div.innerHTML = POnEl.render({ onFormat: String })
    const first = (n:number) => `first ${n}`
    hydrate(h(POn, { onFormat: first }), div)
    const el = div.firstElementChild as InstanceType<typeof POnEl>
    t.equal(el.onFormat, first, 'the property holds the function')
    t.equal(div.querySelector('i')!.textContent, 'first 1',
        'the element reacted to it')
    const next = (n:number) => `next ${n}`
    render(h(POn, { onFormat: next }), div)
    t.equal(el.onFormat, next, 'a new function is assigned')
    render(null, div)
    div.remove()
})

/** Records each run of its prop effect, and exposes the prop. */
let boundRuns:number[] = []
let boundProp:{ value:number }

const BoundEl = define('preact-browser-bound')
    .withProps(p => ({ count: p.number() }))
    .render(() => html`<i></i>`)
    .setup(ctx => {
        boundProp = ctx.props.count
        ctx.effect(() => { boundRuns.push(ctx.props.count.value) })
    })

const Bound = toPreact(BoundEl)

/** True when writing the component's own prop signal throws. */
function isReadOnly (prop:{ value:number }):boolean {
    try {
        prop.value = prop.value + 100
        return false
    } catch (_e) {
        return true
    }
}

test('preact browser: a signal passed as a prop is bound', t => {
    const div = container()
    boundRuns = []
    const count = signal(1)
    render(h(Bound, { count }), div)
    count.value = 4
    count.value = 5
    t.deepEqual(boundRuns, [1, 4, 5], 'the effect ran once per write')
    t.ok(isReadOnly(boundProp), 'the prop is still bound after writes')

    render(h(Bound, { count }), div)
    t.deepEqual(boundRuns, [1, 4, 5], 'a re-render does not re-run it')
    render(null, div)
    div.remove()
})

test('preact browser: a signal prop is bound after hydrate', t => {
    const div = container()
    div.innerHTML = BoundEl.render({ count: 1 })
    boundRuns = []
    const count = signal(1)
    hydrate(h(Bound, { count }), div)
    count.value = 2
    count.value = 3
    t.deepEqual(boundRuns, [1, 2, 3], 'the effect ran once per write')
    t.ok(isReadOnly(boundProp), 'the prop is still bound after writes')
    render(null, div)
    div.remove()
})

test('preact browser: a plain value replaces a signal prop', t => {
    const div = container()
    boundRuns = []
    const count = signal(1)
    render(h(Bound, { count }), div)
    count.value = 2
    render(h(Bound, { count: 1 }), div)
    count.value = 9
    const el = div.firstElementChild as InstanceType<typeof BoundEl>
    t.equal(el.count, 1, 'the host holds the plain value')
    render(null, div)
    div.remove()
})

test('preact browser: client-only render reads a signal prop', t => {
    const div = container()
    const RowsEl = define('preact-browser-rows')
        .withProps(p => ({ rows: p.prop<string[]>([]) }))
        .render(({ props }) => html`<b>${props.rows.join('+')}</b>`)
        .setup(() => {})
    const rows = signal(['a', 'b'])
    render(h(toPreact(RowsEl), { rows }), div)
    t.equal(div.querySelector('b')?.textContent, 'a+b',
        'the render function got the signal value')
    render(null, div)
    div.remove()
})
