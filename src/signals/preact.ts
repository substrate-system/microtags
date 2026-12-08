import type * as Preact from '@preact/signals-core'
import {
    ENGINE,
    type Callable,
    type Engine,
    type EngineGlobal,
} from '../engine.js'

export type { ReadonlySignal, Signal } from '../types.js'

/** The parts of the Preact signals module that `signals` uses. */
export type PreactSignals = Pick<
    typeof Preact,
    'signal'|'computed'|'effect'|'batch'|'untracked'
>

type Off = () => void

const drop = (children:Off[]) => {
    for (const off of children.splice(0)) off()
}

/**
 * The engine over Preact signals. Preact effects do not own the effects
 * created inside them, so this tracks ownership: an effect or scope
 * made during another's run is disposed when that one re-runs or is
 * disposed.
 */
const engine = (lib:PreactSignals):Engine => {
    // Collects the dispose functions made by the run in progress.
    let owner:Off[]|undefined

    const own = <T>(children:Off[]|undefined, fn:() => T):T => {
        const prev = owner
        owner = children
        try {
            return fn()
        } finally {
            owner = prev
        }
    }

    return {
        signal: <T>(value:T):Callable<T> => {
            const s = lib.signal(value)
            return ((...args:T[]) => {
                if (!args.length) return s.value
                s.value = args[0]
            }) as Callable<T>
        },

        effect (fn:() => unknown) {
            const children:Off[] = []
            let dispose:Off
            try {
                dispose = lib.effect(function () {
                    // left over only from a run that threw
                    drop(children)
                    const cleanup = own(children, () => fn.call(this))
                    return () => {
                        drop(children)
                        if (typeof cleanup === 'function') {
                            own(undefined, cleanup as Off)
                        }
                    }
                })
            } catch (err) {
                // Preact disposes an effect whose first run throws
                drop(children)
                throw err
            }
            const stop = () => {
                dispose()
                drop(children)
            }
            owner?.push(stop)
            return stop
        },

        effectScope (fn) {
            const children:Off[] = []
            const stop = () => drop(children)
            own(children, () => lib.untracked(fn))
            owner?.push(stop)
            return stop
        },

        untracked: fn => own(undefined, () => lib.untracked(fn)),
    }
}

/**
 * Registers Preact signals as the page's signal engine, which the
 * generic entries run on, and returns the signal API. Call it before any
 * component is defined there.
 *
 * ```ts
 * import * as preact from '@preact/signals'
 * const { signal } = signals(preact)
 * const count = signal(0)
 * count.value++
 * ```
 *
 * `signal`, `computed` and `batch` are Preact's own. Use the returned
 * `effect` rather than Preact's, so that an effect created inside
 * another is disposed with it.
 *
 * @param lib The `@preact/signals` or `@preact/signals-core` module.
 * @throws If the page already runs on another signal engine, including
 * the alien-signals built into the default entries.
 */
export function signals (lib:PreactSignals) {
    // `lib.effect` identifies the library's reactive graph
    const record = (globalThis as EngineGlobal)[ENGINE] ||= {
        preact: lib.effect,
    }
    if (record.preact !== lib.effect) {
        throw new Error('microtags: two signal engines on one page. ' +
            'Use the generic entries with signals(preact) only.')
    }
    const { effect, untracked } = record.ops ||= engine(lib)

    return {
        /** A writable signal. */
        signal: lib.signal,
        /** A read-only signal derived from the signals `fn` reads. */
        computed: lib.computed,
        /**
         * Run `fn` now and again when a signal it read changes. A
         * function it returns is its cleanup. Returns a dispose
         * function.
         */
        effect,
        /** Run `fn`, holding effects until it returns. */
        batch: lib.batch,
        /** Run `fn` without subscribing to what it reads. */
        untracked,
    }
}
