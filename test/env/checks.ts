// Page-side checks, bundled by `run.ts` into one classic script and run
// on every page with the default fixture. Imports resolve to `dist/`. No
// Node globals here.
import { define } from 'microtags'
import { html, mount, raw } from 'microtags/htm'
// The components are not run through the build transform, which would
// add this import for a kept render link.
import 'microtags/render-support'
import { signal } from '../engine.js'
import { check, finish } from './cases.js'

// Fine as HTML, not well-formed XML: a void element, a boolean
// attribute with no value, a bare `&` and an HTML-only entity.
const HTML_ONLY = 'a & b<br><input disabled>c&nbsp;d'

const emptyHost = document.querySelector('env-empty')!
check('empty host is rendered', emptyHost, () => {
    define('env-empty')
        .render(() => `<p>${HTML_ONLY}</p>`)
        .setup(() => {})
    return emptyHost.childNodes.length > 0
})

const contentHost = document.querySelector('env-content')!
check('host content is rendered around', contentHost, () => {
    const caller = contentHost.querySelector('#caller')!
    define('env-content')
        .withRefs(r => ({ btn: r.one() }))
        .render(({ children }) =>
            `<button data-ref="btn">${children}</button>${HTML_ONLY}`)
        .setup(() => {})
    const btn = contentHost.querySelector('[data-ref="btn"]')
    return !!btn && caller.parentNode === btn
})

const container = document.querySelector('#mount')!
check('html template is mounted', container, () => {
    const Inner = define('env-mounted')
        .render(() => `<p>${HTML_ONLY}</p>`)
        .setup(() => {})
    mount(container, html`<${Inner} />${raw(`<i>raw</i>${HTML_ONLY}`)}`)
    const host = container.querySelector('env-mounted')
    return !!host && host.childNodes.length > 0 &&
        host.nextSibling?.nodeName.toLowerCase() === 'i' &&
        !!container.querySelector(':scope > br')
})

const region = document.querySelector('#region')!
check('a region re-run keeps its nodes', region, () => {
    const n = signal(1)
    mount(region, html`${() => html`<p title=${n.value}>
        <b>${n.value}</b>
    </p>`}`)
    const p = region.querySelector('p')
    const b = region.querySelector('b')
    n.value = 2
    return !!p && region.querySelector('p') === p &&
        region.querySelector('b') === b &&
        p.title === '2' && b?.textContent === '2'
})

const adopted = document.querySelector('#adopt')!
check('mount adopts server markup', adopted, () => {
    const Host = define('env-adopted')
        .render(({ children }) => `<u>${children}</u>`, { client: true })
        .setup(() => {})
    const n = signal(1)
    const before = Array.from(adopted.querySelectorAll('*'))
    const warnings:unknown[] = []
    const { warn } = console
    console.warn = (...args) => { warnings.push(args) }
    try {
        mount(adopted, html`<p>${() => html`<b>${n.value}</b>`}</p>
            <${Host}><i>${n}</i></${Host}>`)
    } finally {
        console.warn = warn
    }
    n.value = 2
    const after = Array.from(adopted.querySelectorAll('*'))
    return warnings.length === 0 &&
        before.length === 5 && after.length === 5 &&
        after.every((el, i) => el === before[i]) &&
        adopted.querySelector('b')!.textContent === '2' &&
        adopted.querySelector('i')!.textContent === '2'
})

const control = document.querySelector('#control')!
check('a new bound value wins over a typed one', control, () => {
    const v = signal('first')
    mount(control, html`<input value=${v} />`)
    const input = control.querySelector('input')!
    // writing the property, as typing does, detaches it from the
    // attribute
    input.value = 'typed'
    v.value = 'second'
    return input.value === 'second' && !input.hasAttribute('value')
})

const chosen = document.querySelector('#chosen')!
check('a bound checkbox and option are on', chosen, () => {
    mount(chosen, html`<input type="checkbox" checked=${true} />
        <select><option>a</option><option selected=${true}>b</option></select>`)
    return chosen.querySelector('input')!.checked &&
        chosen.querySelector('select')!.selectedIndex === 1
})

const created = document.querySelector('#created')!
check('the children of a created host are live', created, () => {
    const Host = define('env-created')
        .render(({ children }) => `<u>${children}</u>`)
        .setup(() => {})
    const n = signal(1)
    let clicks = 0
    mount(created, html`<${Host}><button title=${n}
        onclick=${() => { clicks++ }}>${n}</button></${Host}>`)
    const btn = created.querySelector('button')!
    btn.click()
    n.value = 2
    return clicks === 1 && btn.title === '2' &&
        btn.textContent === '2' && btn.isConnected
})

const mixedProp = document.querySelector('#mixed-prop')!
check('a mixed-case prop is read from rendered output', mixedProp, () => {
    const Inner = define('env-inner')
        .withProps(p => ({ maxLen: p.number() }), { reflect: ['maxLen'] })
        .setup(() => {})
    const Outer = define('env-outer')
        .render(() => '<env-inner maxLen="7"></env-inner>')
        .setup(() => {})
    mount(mixedProp, html`<${Outer} />`)
    const inner = mixedProp.querySelector('env-inner')
    if (!(inner instanceof Inner)) return false
    const first = inner.maxLen
    inner.maxLen = 8
    return first === 7 && inner.attributes.length === 1 &&
        inner.attributes[0].value === '8'
})

// Markup of the page itself, so an XHTML page keeps the name's case.
const authored = document.querySelector('env-authored')!
check('a mixed-case prop is read from the page', authored, () => {
    const Host = define('env-authored')
        .withProps(p => ({ maxLen: p.number() }), { reflect: ['maxLen'] })
        .setup(() => {})
    const host:Element = authored
    if (!(host instanceof Host)) return false
    const first = host.maxLen
    host.maxLen = 8
    return first === 7 && host.attributes.length === 1 &&
        host.attributes[0].value === '8'
})

const changed = document.querySelector('env-changed')!
check('a mixed-case prop follows its page attribute', changed, () => {
    const Host = define('env-changed')
        .withProps(p => ({ maxLen: p.number() }))
        .setup(() => {})
    const host:Element = changed
    if (!(host instanceof Host)) return false
    const first = host.maxLen
    host.setAttribute('maxLen', '5')
    const second = host.maxLen
    host.removeAttribute('maxLen')
    return first === 7 && second === 5 && Number.isNaN(host.maxLen)
})

// Rendered output holds the name in lower case on every page, so these
// two change it under that name. The declared one would give an XHTML
// host a second attribute.
const mixedChanged = document.querySelector('#mixed-changed')!
check('a mixed-case prop follows a rendered attribute', mixedChanged, () => {
    const Inner = define('env-changed-inner')
        .withProps(p => ({ maxLen: p.number() }))
        .setup(() => {})
    const Outer = define('env-changed-outer')
        .render(() => '<env-changed-inner maxLen="7"></env-changed-inner>')
        .setup(() => {})
    mount(mixedChanged, html`<${Outer} />`)
    const host = mixedChanged.querySelector('env-changed-inner')
    if (!(host instanceof Inner)) return false
    const first = host.maxLen
    host.setAttribute('maxlen', '5')
    const second = host.maxLen
    host.removeAttribute('maxlen')
    const absent = host.maxLen
    host.setAttribute('maxlen', '6')
    return first === 7 && second === 5 && Number.isNaN(absent) &&
        host.maxLen === 6
})

const mixedInner = document.querySelector('#mixed-inner')!
check('a mixed-case inner prop leaves a rendered host', mixedInner, () => {
    const Inner = define('env-inner-prop')
        .withProps(p => ({ innerId: p.string() }), { inner: ['innerId'] })
        .setup(() => {})
    const Outer = define('env-inner-prop-outer')
        .render(() => '<env-inner-prop innerId="a"></env-inner-prop>')
        .setup(() => {})
    mount(mixedInner, html`<${Outer} />`)
    const host = mixedInner.querySelector('env-inner-prop')
    if (!(host instanceof Inner)) return false
    const first = host.innerId
    const left = host.attributes.length
    host.setAttribute('innerid', 'b')
    return first === 'a' && left === 0 &&
        host.innerId === 'b' && host.attributes.length === 0
})

const mixedAttr = document.querySelector('#mixed-attr')!
check('mixed-case attributes of a template work', mixedAttr, () => {
    const max = signal(3)
    const region = signal(0)
    mount(mixedAttr, html`<input readOnly=${true} tabIndex="3"
        maxLength=${max} />${() => html`<input tabIndex=${region} />`}`)
    const [first, second] = mixedAttr.querySelectorAll('input')
    const { readOnly, tabIndex, maxLength } = first
    max.value = 4
    region.value = 5
    return readOnly && tabIndex === 3 && maxLength === 3 &&
        first.maxLength === 4 && second.tabIndex === 5
})

// An SVG element's names keep their case in every kind of document.
const svg = document.querySelector('#mixed-svg')!
check('an adopted svg keeps its attribute case', svg, () => {
    const box = signal('0 0 1 1')
    mount(svg, html`<svg viewBox=${box}></svg>`)
    box.value = '0 0 2 2'
    const attrs = Array.from(
        svg.querySelector('svg')!.attributes,
        a => [a.name, a.value]
    ).filter(([k]) => k !== 'xmlns')
    return attrs.length === 1 &&
        attrs[0][0] === 'viewBox' && attrs[0][1] === '0 0 2 2'
})

finish()
