// The signal engine registry. The key and the record shape are a contract
// between package copies; changing either needs a new key.

export const ENGINE = Symbol.for('microtags.engine')

/** An engine signal: reads with no arguments, writes with one. */
export type Callable<T> = {
    ():T
    (value:T):void
}

/** The operations the generic entries need from a signals library. */
export interface Engine {
    signal:<T>(value:T) => Callable<T>
    /** Run an effect owning the effects it creates. Returns dispose. */
    effect:(fn:() => void) => () => void
    /** Own the effects `fn` creates. Returns dispose. */
    effectScope:(fn:() => void) => () => void
    untracked:<T>(fn:() => T) => T
}

/**
 * What the registry holds. A default entry writes an empty record, which
 * means alien-signals; another engine must mark its record as its own,
 * and a default entry that finds the mark throws.
 */
export interface EngineRecord {
    /** Absent when only a default entry, with its own copy, loaded. */
    ops?:Engine
    /** Set by the Preact engine: its library's `effect`. */
    preact?:unknown
}

export type EngineGlobal = { [ENGINE]?:EngineRecord }
