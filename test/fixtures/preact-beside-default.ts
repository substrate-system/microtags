// A default entry loads, then the page registers Preact signals. Run as
// its own process by test/registry.ts.
import { define } from 'microtags'
import * as preact from '@preact/signals-core'
import { signals } from 'microtags/signals/preact'

define('beside-default').setup(() => {})

try {
    signals(preact)
    console.log('no error')
} catch (err) {
    console.log('threw: ' + (err as Error).message)
}
