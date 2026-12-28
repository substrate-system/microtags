// `microtags/bundle`: everything a no-build page needs, in one
// file, so there is one copy of alien-signals and one reactive graph.
import {
    signal as alienSignal,
    computed as alienComputed,
    effect as alienEffect,
    effectScope,
    setActiveSub,
    startBatch,
    endBatch,
} from 'alien-signals'
import { signals } from '../signals/alien.js'

export * from '../index.js'
export * from '../context.js'
export * from '../render.js'
export * from '../htm.browser.js'

// For its side effect: `host.on('*')` works with no extra import. Last
// because that order compresses best.
import '../wildcard.js'

// Named imports, not the namespace, so unused library code is dropped.
export const { signal, computed, effect, batch, untracked } = signals({
    signal: alienSignal,
    computed: alienComputed,
    effect: alienEffect,
    effectScope,
    setActiveSub,
    startBatch,
    endBatch,
})
