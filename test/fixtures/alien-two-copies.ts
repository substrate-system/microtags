// Registers two copies of alien-signals: `import` takes its ESM build and
// `require` its CJS build, so each has its own graph. Run as its own
// process by test/registry.ts.
import * as alien from 'alien-signals'
import { signals } from 'microtags/signals/alien'

declare const require:(id:string) => typeof alien
const copy = require('alien-signals')

signals(alien)
if (copy.effect === alien.effect) {
    console.log('one copy, so the case is not set up')
} else {
    try {
        signals(copy)
        console.log('no error')
    } catch (err) {
        console.log('threw: ' + (err as Error).message)
    }
}
