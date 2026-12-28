// `microtags/bundle/preact`: everything a no-build page needs, in one file,
// so there is one copy of Preact signals and one reactive graph. The
// build swaps `reactivity.js` for the generic one (`scripts/generic.ts`).
import {
    signal as preactSignal,
    computed as preactComputed,
    effect as preactEffect,
    batch as preactBatch,
    untracked as preactUntracked,
} from '@preact/signals-core'
import { signals } from '../signals/preact.js'

export * from '../index.js'
export * from '../context.js'
export * from '../render.js'
export * from '../htm.browser.js'

// For its side effect: `host.on('*')` works with no extra import. Last
// because that order compresses best.
import '../wildcard.js'

// Named imports, not the namespace, so unused library code is dropped.
export const { signal, computed, effect, batch, untracked } = signals({
    signal: preactSignal,
    computed: preactComputed,
    effect: preactEffect,
    batch: preactBatch,
    untracked: preactUntracked,
})
