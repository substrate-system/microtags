// Registers `@preact/signals-core`, then `@preact/signals`, which shares
// its graph. An effect from one API owns an effect from the other. Run as
// its own process by test/registry.ts.
import * as core from '@preact/signals-core'
import * as full from '@preact/signals'
import { createContext, provide } from 'microtags/generic/context'
import { signals } from 'microtags/signals/preact'

const first = signals(core)
const second = signals(full)
const count = second.signal(0)
const seen:number[] = []
const stop = first.effect(() => {
    second.effect(() => { seen.push(count.value) })
})
count.value = 1
stop()
count.value = 2
// the generic entry runs on it
provide({} as Element, createContext<number>(), 1)
console.log(JSON.stringify(seen))
