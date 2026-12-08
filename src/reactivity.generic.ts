// The reactivity module of the generic entries. The build swaps it in for
// `reactivity.ts`; it runs on the engine registered by `signals(lib)`.
// It must export everything core, context and the templater import.
import { brandSignal } from './brand.js'
import { ENGINE, type Callable, type EngineGlobal } from './engine.js'
import type { Signal } from './types.js'

export { isSignal, read } from './brand.js'
export type { Callable } from './engine.js'

const engine = () => {
    const ops = (globalThis as EngineGlobal)[ENGINE]?.ops
    if (!ops) {
        throw new Error('microtags: no signal engine. Call signals(lib) ' +
            'from microtags/signals/alien or microtags/signals/preact ' +
            'before components are defined.')
    }
    return ops
}

export const signal = <T>(value:T):Callable<T> => engine().signal(value)

export const effect = (fn:() => void) => engine().effect(fn)

export const effectScope = (fn:() => void) => engine().effectScope(fn)

export const untracked = <T>(fn:() => T):T => engine().untracked(fn)

/** Wrap a callable in the `.value` shape handed to user code. */
export const asSignal = <T>(s:Callable<T>):Signal<T> => {
    return brandSignal(s, untracked) as Signal<T>
}
