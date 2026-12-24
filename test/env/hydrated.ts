// Page-side checks for server markup that needs no client render: hosts
// that keep their render link, but whose content is in place and whose
// refs resolve, and a template mounted over the markup it produced.
import { define } from 'microtags'
import { html, mount } from 'microtags/htm'
import 'microtags/render-support'
import { signal } from '../engine.js'
import { check, finish } from './cases.js'

const plain = document.querySelector('env-plain')!
check('a host with content sets up', plain, () => {
    const before = plain.firstChild
    let ran = false
    define('env-plain')
        .render(() => '<p>text</p>')
        .setup(() => { ran = true })
    return ran && plain.firstChild === before
})

const withRefs = document.querySelector('env-refs')!
check('a host whose refs resolve sets up', withRefs, () => {
    const btn = withRefs.querySelector('button')
    let ref:Element|undefined
    define('env-refs')
        .withRefs(r => ({ btn: r.one() }))
        .render(({ children }) =>
            `<button data-ref="btn">${children}</button>`)
        .setup(ctx => { ref = ctx.refs.btn })
    return !!btn && ref === btn && withRefs.contains(btn)
})

const adopted = document.querySelector('#adopt')!
check('mount binds server markup', adopted, () => {
    const n = signal(1)
    const p = adopted.querySelector('p')!
    mount(adopted, html`<p title=${n}>${n}</p>`)
    n.value = 2
    return adopted.querySelector('p') === p &&
        p.title === '2' && p.textContent === '2'
})

finish()
