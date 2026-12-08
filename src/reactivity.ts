// The one internal reactivity module: core, context and the browser
// templater reach the signals library through here.
import {
    signal,
    computed,
    effect,
    effectScope,
    setActiveSub,
    startBatch,
    endBatch,
} from 'alien-signals'
import { brandSignal } from './brand.js'
import { ENGINE, type Callable, type EngineGlobal } from './engine.js'
import type { Signal } from './types.js'

// Re-export alien-signals primitives under stable names for internal use.
export { signal, computed, effect, effectScope }
export { isSignal, read } from './brand.js'
export type { Callable } from './engine.js'

// Record that alien-signals is built in, unless the page already runs on
// Preact signals, which this entry's effects would never track.
if (((globalThis as EngineGlobal)[ENGINE] ||= {}).preact) {
    throw new Error('microtags: two signal engines')
}

/**
 * Run fn without tracking any signals it reads.
 * Suspends the current subscriber via setActiveSub(undefined),
 * restoring it in a finally block so nested effects are unaffected.
 */
export function untracked<T> (fn:() => T):T {
    const prev = setActiveSub(undefined)
    try {
        return fn()
    } finally {
        setActiveSub(prev)
    }
}

/** Run fn, holding effects until it returns. */
export function batch<T> (fn:() => T):T {
    startBatch()
    try {
        return fn()
    } finally {
        endBatch()
    }
}

/** Wrap a callable in the `.value` shape handed to user code. */
export const asSignal = <T>(s:Callable<T>):Signal<T> => {
    return brandSignal(s, untracked) as Signal<T>
}
