// Registers alien-signals, then Preact signals. Run as its own process by
// test/registry.ts.
import * as alien from 'alien-signals'
import * as preact from '@preact/signals-core'
import { signals as alienSignals } from 'microtags/signals/alien'
import { signals as preactSignals } from 'microtags/signals/preact'

alienSignals(alien)
try {
    preactSignals(preact)
    console.log('no error')
} catch (err) {
    console.log('threw: ' + (err as Error).message)
}
