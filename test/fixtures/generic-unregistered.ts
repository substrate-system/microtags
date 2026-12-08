// Uses a generic entry with no engine registered. Run as its own process
// by test/registry.ts, since the registry is page-wide.
import { createContext, provide } from 'microtags/generic/context'

try {
    provide({} as Element, createContext<number>(), 1)
    console.log('no error')
} catch (err) {
    console.log('threw: ' + (err as Error).message)
}
