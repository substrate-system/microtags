import type { Serialized, Signal } from 'microtags'
import { signal } from './signals.js'

export interface AppState {
    route:Signal<string>;
    count:Signal<number>;
    noticeOpen:Signal<boolean>;
    labels:Signal<string[]>;
    heading:Signal<string>;
    badgeLabel:Signal<string>;
}

export const DEFAULT_COUNT = 5

/** Id of the JSON script that carries the state to the browser. */
export const STATE_ID = 'microtags-state'

/**
 * Build the app state. Missing keys get defaults. Write to the signals
 * only through the static functions below.
 */
export function State (input:Partial<Serialized<AppState>> = {}):AppState {
    return {
        route: signal(input.route ?? '/'),
        count: signal(input.count ?? DEFAULT_COUNT),
        noticeOpen: signal(input.noticeOpen ?? false),
        labels: signal(input.labels ?? ['alpha', 'beta', 'gamma']),
        heading: signal(input.heading ?? 'Counter with nested badge'),
        badgeLabel: signal(input.badgeLabel ?? 'nested'),
    }
}

State.increase = function (state:AppState):void {
    state.count.value++
}

State.decrease = function (state:AppState):void {
    state.count.value--
}

State.openNotice = function (state:AppState):void {
    state.noticeOpen.value = true
}

State.dismissNotice = function (state:AppState):void {
    state.noticeOpen.value = false
}

State.addLabel = function (state:AppState, label:string):void {
    state.labels.value = [...state.labels.value, label]
}

State.removeLabel = function (state:AppState, label:string):void {
    state.labels.value = state.labels.value.filter(l => {
        return l !== label
    })
}

/** The plain JSON form of the state. */
export function serialize (state:AppState):Serialized<AppState> {
    return {
        route: state.route.value,
        count: state.count.value,
        noticeOpen: state.noticeOpen.value,
        labels: state.labels.value,
        heading: state.heading.value,
        badgeLabel: state.badgeLabel.value,
    }
}
