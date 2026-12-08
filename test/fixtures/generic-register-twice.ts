// Registers alien-signals twice and uses the second API. Run as its own
// process by test/registry.ts.
import * as alien from 'alien-signals'
import { signals } from 'microtags/signals/alien'

const first = signals(alien)
const { signal, effect } = signals(alien)
const count = signal(0)
const seen:number[] = []
effect(() => { seen.push(count.value) })
count.value = 1
const fromFirst = first.signal(2)
console.log(JSON.stringify([...seen, fromFirst.value]))
