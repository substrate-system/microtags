// Wildcard support for `host.on('*', handler)`. Importing this module
// registers an emitter factory under a registry symbol on `globalThis`,
// where a host's `on` finds it. Core never imports this module or `mitt`,
// so a page that does not import it does not pay for it. See ADR-020.
import mitt from 'mitt'

/**
 * Store the factory a host makes its wildcard emitter with. What it
 * returns (`on`, `off` and `emit`, as `mitt` has them) is a contract
 * between package copies; changing it needs a new symbol key.
 */
export function register ():void {
    (globalThis as any)[Symbol.for('microtags.wildcard')] = mitt
}

register()
