// Page-side checks for a page that does not allow the `microtags`
// policy: every client render fails with an error that says why.
import { define } from 'microtags'
import { html, mount, raw } from 'microtags/htm'
import 'microtags/render-support'
import { check, finish } from './cases.js'

const namesBoth = (err:unknown) => {
    const { message } = err as Error
    return message.includes('microtags') &&
        message.includes('trusted-types')
}

// Errors thrown by a host's `connectedCallback` reach no caller.
const uncaught:unknown[] = []
window.addEventListener('error', e => uncaught.push(e.error))

const emptyHost = document.querySelector('env-empty')!
check('empty host reports an uncaught error', emptyHost, () => {
    uncaught.length = 0
    define('env-empty').render(() => '<p>text</p>').setup(() => {})
    return uncaught.length === 1 && namesBoth(uncaught[0]) &&
        emptyHost.childNodes.length === 0
})

const contentHost = document.querySelector('env-content')!
check('host content keeps the caller\'s nodes', contentHost, () => {
    uncaught.length = 0
    const before = [...contentHost.childNodes]
    define('env-content')
        .withRefs(r => ({ btn: r.one() }))
        .render(({ children }) =>
            `<button data-ref="btn">${children}</button>`)
        .setup(() => {})
    const after = [...contentHost.childNodes]
    return uncaught.length === 1 && namesBoth(uncaught[0]) &&
        before.length > 0 && after.length === before.length &&
        after.every((n, i) => n === before[i])
})

const container = document.querySelector('#mount')!
check('mount throws to its caller', container, () => {
    const Inner = define('env-mounted')
        .render(() => '<p>text</p>')
        .setup(() => {})
    try {
        mount(container, html`<${Inner} />`)
    } catch (err) {
        return namesBoth(err)
    }
    return false
})

// Adopting a `raw` value parses it, to know how many nodes it spans.
const adopted = document.querySelector('#adopt')!
check('mount over server markup throws for raw', adopted, () => {
    const before = [...adopted.querySelectorAll('*')]
    let error:unknown
    try {
        mount(adopted, html`<p>${raw('<b>x</b>')}</p>`)
    } catch (err) {
        error = err
    }
    const after = [...adopted.querySelectorAll('*')]
    return !!error && namesBoth(error) &&
        before.length === 2 && after.length === 2 &&
        after.every((el, i) => el === before[i])
})

finish()
