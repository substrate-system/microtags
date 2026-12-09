import { define } from '../src/index.js'
import { html, raw } from '../src/htm.js'
import { effect } from './engine.js'

/**
 * A component shaped like thelibrary's `substrate-button`. It uses host
 * content (the label), a reflected prop (`disabled`), inner props (`id`,
 * `aria-label`) and a Host API (`focus`). Each test passes its own tag.
 */
export const libraryButton = (tag:string) => define(tag)
    .withProps(p => ({
        disabled: p.boolean(),
        id: p.string(),
        'aria-label': p.string(),
    }), {
        reflect: ['disabled'],
        inner: ['id', 'aria-label'],
    })
    .withRefs(r => ({ btn: r.one() }))
    .render(({ props, children }) => html`<button data-ref="btn"
        id=${props.id || null}
        aria-label=${props['aria-label'] || null}
        disabled=${props.disabled}>${raw(children)}</button>`)
    .setup(ctx => {
        const btn = ctx.refs.btn as HTMLButtonElement

        // A hydrated host has no inner attributes, so its props start
        // empty while the inner button already holds the server's
        // values. Only an empty value after the first run clears.
        const sync = (name:string, get:() => string) => {
            let first = true
            effect(() => {
                const v = get()
                if (v) btn.setAttribute(name, v)
                else if (!first) btn.removeAttribute(name)
                first = false
            })
        }
        sync('id', () => ctx.props.id.value)
        sync('aria-label', () => ctx.props['aria-label'].value)
        effect(() => { btn.disabled = ctx.props.disabled.value })

        return { focus: () => btn.focus() }
    })
