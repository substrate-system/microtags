// The `.value` signal shape. This module imports no signals library, so
// the server templater and `signals(lib)` can use it with any of them.
import type { ReadonlySignal } from './types.js'

// Registry symbols, so detection works across package copies.
const SIGNAL = Symbol.for('microtags.signal')

/** True for a microtags signal or a Preact signal. */
export const isSignal = (v:unknown):v is ReadonlySignal<unknown> => {
    const b = (v as { brand?:unknown } | null | undefined)?.brand
    return b === SIGNAL || b === Symbol.for('preact-signals')
}

/** Read a signal, or call a thunk. */
export const read = (v:unknown):unknown => {
    return isSignal(v) ? v.value : (v as () => unknown)()
}

/**
 * A thunk in the shape a prop accessor binds: `brand` and `value`,
 * which is all a host reads from a bound signal.
 */
export const thunkSignal = (fn:() => unknown) => ({
    brand: SIGNAL,
    get value () { return fn() },
})

/**
 * Make a `.value` signal object backed by the alien-signals callable
 * `s`.
 *
 * @param s Reads with no arguments, writes with one.
 * @param untracked The engine's untracked runner, for `peek`.
 * @param readonly Leave `.value` without a setter (a computed).
 */
export const brandSignal = (
    s:(...args:any[]) => unknown,
    untracked:(fn:() => unknown) => unknown,
    readonly?:boolean
):object => Object.defineProperties({}, {
    brand: { value: SIGNAL },
    peek: { value: () => untracked(s) },
    value: {
        get: () => s(),
        set: readonly ? undefined : (v:unknown) => { s(v) },
    },
})
