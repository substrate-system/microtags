/**
 * The example's signal API, shared by both sides. `alien-signals` is
 * imported only to hand it to `signals`.
 */
import * as alien from 'alien-signals'
import { signals } from 'microtags/signals/alien'

export const { signal, computed } = signals(alien)
