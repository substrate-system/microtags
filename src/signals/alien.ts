import type * as Alien from 'alien-signals'
import { brandSignal } from '../brand.js'
import { ENGINE, type EngineGlobal } from '../engine.js'
import type { ReadonlySignal, Signal } from '../types.js'

export type { ReadonlySignal, Signal } from '../types.js'

/** The parts of the `alien-signals` module that `signals` uses. */
export type AlienSignals = Pick<
    typeof Alien,
    'signal'|'computed'|'effect'|'effectScope'|
    'setActiveSub'|'startBatch'|'endBatch'
>

/**
 * The `.value` signal API over alien-signals. Also registers `lib` as the
 * page's signal engine, which the generic entries run on. Call it before
 * any component is defined there.
 *
 * ```ts
 * import * as alien from 'alien-signals'
 * const { signal } = signals(alien)
 * const count = signal(0)
 * count.value++
 * ```
 *
 * @param lib The `alien-signals` module.
 * @throws If Preact signals, or another copy of alien-signals, is
 * already registered.
 */
export function signals (lib:AlienSignals) {
    const untracked = <T>(fn:() => T):T => {
        const prev = lib.setActiveSub(undefined)
        try {
            return fn()
        } finally {
            lib.setActiveSub(prev)
        }
    }

    const record = (globalThis as EngineGlobal)[ENGINE] ||= {}
    if (record.preact) {
        throw new Error('microtags: two signal engines on one page. ' +
            'Preact signals is already registered.')
    }
    const ops = record.ops ||= {
        signal: lib.signal,
        effect: lib.effect,
        effectScope: lib.effectScope,
        untracked,
    }
    // another copy is another graph, which those effects never track
    if (ops.effect !== lib.effect) {
        throw new Error('microtags: two signal engines on one page. ' +
            'Another copy of alien-signals is already registered.')
    }

    return {
        /** A writable signal. */
        signal: <T>(initial:T):Signal<T> => {
            return brandSignal(lib.signal(initial), untracked) as Signal<T>
        },
        /** A read-only signal derived from the signals `fn` reads. */
        computed: <T>(fn:() => T):ReadonlySignal<T> => {
            return brandSignal(
                lib.computed(fn), untracked, true
            ) as ReadonlySignal<T>
        },
        /**
         * Run `fn` now and again when a signal it read changes. A
         * function it returns is its cleanup. Returns a dispose
         * function.
         */
        effect: lib.effect,
        /** Run `fn`, holding effects until it returns. */
        batch: <T>(fn:() => T):T => {
            lib.startBatch()
            try {
                return fn()
            } finally {
                lib.endBatch()
            }
        },
        /** Run `fn` without subscribing to what it reads. */
        untracked,
    }
}
