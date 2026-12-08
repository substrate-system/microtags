// The one place the test suites get their signals from. Test bodies must
// not depend on which signal engine is behind these, so that the same
// suite can run on another one by swapping this module.
import * as alien from 'alien-signals'
import { signals } from '../src/signals/alien.js'

export const {
    signal,
    computed,
    effect,
    batch,
    untracked,
} = signals(alien)
