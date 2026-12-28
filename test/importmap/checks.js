// The checks both import-map pages run. Each page passes in the one
// bundle it loaded, so the same body covers both signal engines.
export async function check (bundle) {
    const {
        define,
        bindProp,
        createContext,
        provide,
        resolveContextSignal,
        render,
        renderList,
        html,
        mount,
        signal,
        computed,
        effect,
        batch,
        untracked,
    } = bundle

    const results = []
    const ok = (name, cond) => results.push({ name, ok: !!cond })

    const nextFrame = () =>
        new Promise(resolve => window.requestAnimationFrame(() => resolve()))

    try {
        ok('the bundle resolves its exports', [
            define, bindProp, createContext, provide,
            resolveContextSignal, render, renderList, html, mount,
            signal, computed, effect, batch, untracked,
        ].every(fn => typeof fn === 'function'))

        // Drive a real component through the imported module.
        let effectRuns = 0
        let lastSeen = null
        let resolvedDisplay = null

        define('imt-widget')
            .withProps(p => ({ start: p.number() }))
            .withRefs(r => ({ display: r.one() }))
            .setup(ctx => {
                resolvedDisplay = ctx.refs.display
                ctx.effect(() => {
                    effectRuns++
                    lastSeen = ctx.props.start.value
                })
            })

        await window.customElements.whenDefined('imt-widget')
        await nextFrame()

        const el = document.querySelector('imt-widget')
        const Ctor = window.customElements.get('imt-widget')
        ok('custom element registered', !!Ctor)
        ok('existing element upgraded', el instanceof Ctor)
        ok('setup ran and effect is wired', effectRuns >= 1)
        ok('attribute coerced to a number via the prop signal',
            lastSeen === 5)
        ok('data-ref resolved to the child element',
            resolvedDisplay ===
                el.querySelector('[data-ref="display"]'))

        // Reactivity: changing the observed attribute re-runs effects.
        const runsBefore = effectRuns
        el.setAttribute('start', '10')
        await nextFrame()
        ok('effect re-ran after the prop changed',
            effectRuns > runsBefore)
        ok('effect observed the updated value', lastSeen === 10)

        // The render helpers do real DOM work.
        const container = document.createElement('div')
        const tpl = document.createElement('template')
        tpl.innerHTML = '<p></p>'
        render(container, tpl, {
            data: { id: 1 },
            update: node => { node.dataset.rendered = 'yes' },
        })
        ok('render() cloned the template into the container',
            container.childElementCount === 1 &&
            container.firstElementChild.dataset.rendered === 'yes')

        // context
        const token = createContext()
        const host = document.createElement('div')
        const child = document.createElement('span')
        host.appendChild(child)
        provide(host, token, 'dark')
        const sig = resolveContextSignal(child, token)
        ok('context provide/resolve works',
            sig.value === 'dark')
        ok('context signal peeks its value', sig.peek() === 'dark')

        // One graph: a signal from the bundle's signal API
        // drives a component prop, a templater region and (for
        // provided context) an effect from the same API.
        const count = signal(1)
        const doubled = computed(() => count.value * 2)
        bindProp(el, 'start', count)
        ok('bound prop reads the signal', lastSeen === 1)
        const page = document.createElement('div')
        document.body.appendChild(page)
        mount(page, html`<p>${() => 'n=' + doubled.value}</p>`)
        const text = () => page.querySelector('p').textContent
        ok('templater region rendered the signal', text() === 'n=2')
        count.value = 7
        ok('signal write re-ran the component effect',
            lastSeen === 7)
        ok('signal write updated the templater region',
            text() === 'n=14')

        let theme = null
        effect(() => { theme = sig.value })
        provide(host, token, 'light')
        ok('effect tracks a provided context signal',
            theme === 'light')

        // The rest of the signal API is bound to the bundled library.
        const a = signal(0)
        const seen = []
        effect(() => { seen.push(a.value) })
        batch(() => {
            a.value = 1
            a.value = 2
            ok('batch holds effect runs until it returns',
                seen.join() === '0')
        })
        ok('batch runs the effect once, with the last value',
            seen.join() === '0,2')

        const quiet = signal(0)
        let quietRuns = 0
        effect(() => {
            quietRuns++
            untracked(() => quiet.value)
        })
        quiet.value = 1
        ok('an untracked read does not subscribe the effect',
            quietRuns === 1)

        const outer = signal(0)
        const inner = signal(0)
        let innerRuns = 0
        const stop = effect(() => {
            const _o = outer.value
            effect(() => {
                const _i = inner.value
                innerRuns++
            })
        })
        outer.value = 1
        innerRuns = 0
        inner.value = 1
        ok('an outer re-run disposes the effect made in its last run',
            innerRuns === 1)
        stop()
        innerRuns = 0
        inner.value = 2
        ok('disposing the outer effect disposes the inner one',
            innerRuns === 0)

        // Declared events and the wildcard need only this bundle.
        const Bell = define('imt-bell')
            .withEvents(e => ({ ring: e() }))
            .setup(ctx => ({
                ring: () => ctx.emit(ctx.events.ring, 3),
            }))
        const bell = document.createElement('imt-bell')
        document.body.appendChild(bell)

        const wild = []
        const onAny = (type, event) => { wild.push({ type, event }) }
        bell.on('*', onAny)
        bell.ring()
        ok('a wildcard handler gets the name and the event',
            wild.length === 1 &&
            wild[0].type === 'imt-bell:ring' &&
            wild[0].event instanceof window.CustomEvent &&
            wild[0].event.type === 'imt-bell:ring' &&
            wild[0].event.detail === 3)

        bell.off('*', onAny)
        bell.ring()
        ok('a removed wildcard handler is not called again',
            wild.length === 1)

        ok('the class has the declared event names',
            Bell.events.ring === 'imt-bell:ring')
        const heard = []
        bell.on(bell.events.ring, event => { heard.push(event.detail) })
        bell.ring()
        ok('a host listener hears the declared event',
            heard.join() === '3')

        const scripts = performance.getEntriesByType('resource')
            .filter(e => e.name.includes('/dist/'))
        ok('the page loaded one microtags file', scripts.length === 1)
    } catch (err) {
        results.push({
            name: 'uncaught error: ' + ((err && err.message) || err),
            ok: false,
        })
    }

    window.__IMPORTMAP_RESULTS__ = results
    window.testsFinished = true
}
