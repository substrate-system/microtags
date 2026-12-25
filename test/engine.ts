// The one place the test suites get their signals from. Test bodies must
// not depend on which signal engine is behind these, so that the same
// suite can run on another one by swapping this module.
import {
    signal as alienSignal,
    computed as alienComputed,
    effect as alienEffect,
    effectScope,
    setActiveSub,
    startBatch,
    endBatch,
} from 'alien-signals'
import { signals } from '../src/signals/alien.js'

// Named imports, not the namespace: esbuild's helper for a namespace also
// walks inherited keys, and throws on a page that has one.
export const {
    signal,
    computed,
    effect,
    batch,
    untracked,
} = signals({
    signal: alienSignal,
    computed: alienComputed,
    effect: alienEffect,
    effectScope,
    setActiveSub,
    startBatch,
    endBatch,
})
