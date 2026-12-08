// Registers Preact signals, then loads a default entry. The import is
// dynamic so that it runs after the call. Run as its own process by
// test/registry.ts.
import * as preact from '@preact/signals-core'
import { signals } from 'microtags/signals/preact'

signals(preact)
import('microtags').then(
    () => { console.log('no error') },
    err => { console.log('threw: ' + (err as Error).message) }
)
