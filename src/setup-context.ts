import { effect, read } from './reactivity.js'
import { resolveContextSignal } from './context.js'
import type {
    SetupContext,
    Signal,
    PropsSignals,
    PropDef,
    ContextToken,
    BindOptions,
    FormLifecycleHandlers,
    ReadonlySignal,
} from './types.js'

/**
 * Build the ctx object passed to a component's setup() callback.
 * The cleanups array is mutated in place so factory.ts can drain it
 * on disconnect without copying.
 */
export function makeSetupContext<
    Props extends Record<string, PropDef> = Record<string, PropDef>,
> (
    host:HTMLElement,
    props:PropsSignals<Props>,
    refs:Record<string, Element | Element[]>,
    contexts:Record<string, unknown>,
    cleanups:(() => void)[],
    events?:Readonly<Record<string, string>>,
    internals?:ElementInternals
):SetupContext<Props, any, any, any> {
    const ctx:SetupContext<Props, any, any, any> = {
        host: host as SetupContext<Props, any, any, any>['host'],
        props,
        refs,
        contexts,
        events: events!,

        peek: sig => sig.peek(),

        on (target, type, handler, options?) {
            target.addEventListener(
                type as string,
                handler as EventListener,
                options
            )
            cleanups.push(() => {
                target.removeEventListener(
                    type as string,
                    handler as EventListener,
                    options
                )
            })
        },

        emit (
            nameOrEvent:Event|string,
            detail?:unknown,
            options?:Omit<CustomEventInit, 'detail'>
        ):boolean {
            if (nameOrEvent instanceof Event) {
                return host.dispatchEvent(nameOrEvent)
            }
            // would run each wildcard handler twice
            if (nameOrEvent === '*') {
                throw new Error('microtags: cannot emit "*"')
            }
            const event = new CustomEvent(nameOrEvent, {
                bubbles: true,
                cancelable: true,
                ...options,
                detail,
            })
            const ok = host.dispatchEvent(event)
            // wildcard handlers, after the DOM listeners
            ;(host as any)._w?.emit(nameOrEvent, event)
            return ok
        },

        effect (fn) {
            cleanups.push(effect(fn))
        },

        bind<T> (
            source:Signal<T>|ReadonlySignal<T>|(() => T),
            control:Element,
            opts?:BindOptions
        ) {
            const type = control instanceof HTMLInputElement ?
                control.type :
                control instanceof HTMLTextAreaElement
            const prop = type === 'checkbox' ?
                'checked' :
                type === 'number' || type === 'range' ?
                    'valueAsNumber' :
                    'value'
            const autoEvent = type && type !== 'checkbox' ? 'input' : 'change'

            const boundProp = opts?.prop ?? prop
            const event = opts ? opts.event : autoEvent
            const el = control as unknown as Record<string, unknown>

            if (event) {
                ctx.on(control, event, () => {
                    (source as Signal<unknown>).value = el[boundProp]
                })
            }

            cleanups.push(effect(() => {
                el[boundProp] = read(source)
            }))
        },

        onCleanup (fn) {
            cleanups.push(fn)
        },

        consume<T> (token:ContextToken<T>):T | undefined {
            const sig = resolveContextSignal(host, token)
            return sig?.value
        },
    }
    if (internals) {
        const el = host as any
        ;(ctx as any).internals = internals
        ;(ctx as any).form = (h:FormLifecycleHandlers) => {
            el._fh = h
            if (el._fp && h.restore) {
                const [s, m] = el._fp
                el._fp = undefined
                h.restore(s as FormData|string|null, m)
            }
        }
    }
    return ctx
}
