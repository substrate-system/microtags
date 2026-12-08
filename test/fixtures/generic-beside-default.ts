// A default entry loads first, then the same page registers alien-signals
// and uses a generic entry. Run as its own process by test/registry.ts.
import { define } from 'microtags'
import { createContext, provide } from 'microtags/generic/context'
import * as alien from 'alien-signals'
import { signals } from 'microtags/signals/alien'

define('beside-default').setup(() => {})

signals(alien)
provide({} as Element, createContext<number>(), 1)
console.log('ok')
