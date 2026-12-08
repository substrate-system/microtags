/**
 * The example's signal API. `alien-signals` is imported only to hand it
 * to `signals`, which apps import from `microtags/signals/alien`.
 */
import * as alien from 'alien-signals'
import { signals } from '../src/signals/alien.js'

export const { signal, batch } = signals(alien)
