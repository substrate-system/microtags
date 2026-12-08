// `test/engine.ts` for the Preact engine: `npm run test:preact` swaps this
// in, so the same test bodies run on `@preact/signals`.
import * as preact from '@preact/signals'
import { signals } from '../src/signals/preact.js'

export const {
    signal,
    computed,
    effect,
    batch,
    untracked,
} = signals(preact)
