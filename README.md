# microtags

[![tests](https://img.shields.io/github/actions/workflow/status/nichoth/microtags/nodejs.yml?style=flat-square)](https://github.com/nichoth/microtags/actions/workflows/nodejs.yml)
[![types](https://img.shields.io/npm/types/microtags?style=flat-square)](README.md)
[![module](https://img.shields.io/badge/module-ESM%2FCJS-blue?style=flat-square)](README.md)
[![semantic versioning](https://img.shields.io/badge/semver-2.0.0-blue?logo=semver&style=flat-square)](https://semver.org/)
[![Common Changelog](https://nichoth.github.io/badge/common-changelog.svg)](./CHANGELOG.md)
[![install size](https://flat.badgen.net/packagephobia/install/microtags?cache-control=no-cache)](https://packagephobia.com/result?p=microtags)
[![gzip size](https://img.shields.io/bundlephobia/minzip/microtags?style=flat-square)](https://bundlephobia.com/package/microtags)
[![license](https://img.shields.io/badge/license-Big_Time-blue?style=flat-square)](LICENSE)

Web component helper with reactive props, automatic cleanup, and
[no Shadow DOM](https://gomakethings.com/the-shadow-dom-is-an-antipattern/).
Reactive via [`alien-signals`](https://github.com/stackblitz/alien-signals)
or [Preact signals](#signals), inspired by [`nanotags`](https://github.com/psd-coder/nanotags).

This package adds some provisions for serverside rendering.

| Entry | Size (min + brotli) |
|-------|---------------------|
| `microtags` | <!-- size -->5.04 KB<!-- /size --> |
| `microtags/htm` | <!-- size:htm -->2.05 KB<!-- /size:htm --> |
| `microtags/wildcard` | <!-- size:wildcard -->0.24 KB<!-- /size:wildcard --> |
| `microtags/preact` | <!-- size:preact -->0.92 KB<!-- /size:preact --> |
| `microtags/bundle` (everything) | <!-- size:bundle -->9.63 KB<!-- /size:bundle --> |
| `microtags/bundle/preact` (everything) | <!-- size:bundle-preact -->9.70 KB<!-- /size:bundle-preact --> |

<details><summary><h2>Contents</h2></summary>

<!-- toc -->

- [Install](#install)
  * [Import map](#import-map)
- [Signals](#signals)
  * [Default entries](#default-entries)
  * [Generic entries](#generic-entries)
- [Get Started](#get-started)
  * [1. Call `.define`](#1-call-define)
  * [2. Call the `.with*` Methods](#2-call-the-with-methods)
  * [3. Call `.setup`](#3-call-setup)
- [Hydration Example](#hydration-example)
- [Validation](#validation)
  * [Prop validation](#prop-validation)
    + [`p.schema` vs Standard Schema](#pschema-vs-standard-schema)
  * [Client-side validation](#client-side-validation)
- [Serverside Example](#serverside-example)
  * [`.TAG`](#tag)
  * [`.refs`](#refs)
  * [`.events`](#events)
- [Hydration](#hydration)
- [API](#api)
  * [`define`](#define)
    + [`ComponentBuilder`](#componentbuilder)
  * [`builder.withProps`](#builderwithprops)
    + [Reflected and inner props](#reflected-and-inner-props)
    + [`p.json`](#pjson)
    + [`p.schema`](#pschema)
  * [`builder.withRefs(fn)`](#builderwithrefsfn)
  * [`builder.withEvents(fn)`](#builderwitheventsfn)
    + [Host `on` and `off`](#host-on-and-off)
    + [Wildcard listeners](#wildcard-listeners)
    + [Event keys](#event-keys)
  * [`builder.withContexts`](#builderwithcontexts)
    + [`.withContexts` Example](#withcontexts-example)
  * [`builder.formAssociated()`](#builderformassociated)
    + [`ctx.form(handlers)`](#ctxformhandlers)
  * [`builder.render(fn, options?)`](#builderrenderfn-options)
  * [`builder.setup(ctx)`](#buildersetupctx)
    + [`ctx`](#ctx)
      - [`ctx` Methods](#ctx-methods)
      - [`ctx.bind`](#ctxbind)
  * [`bindProp`](#bindprop)
- [Missing refs](#missing-refs)
  * [Empty hosts](#empty-hosts)
  * [Host content](#host-content)
  * [Checking refs in tests](#checking-refs-in-tests)
- [Typed Events](#typed-events)
- [Templates](#templates)
- [Content Security Policy](#content-security-policy)
- [XHTML Pages](#xhtml-pages)
- [Named Elements and Inherited Keys](#named-elements-and-inherited-keys)
- [Subpath Exports](#subpath-exports)
  * [`microtags/context`](#microtagscontext)
  * [`microtags/render`](#microtagsrender)
    + [`renderList`](#renderlist)
      - [`renderList` Example](#renderlist-example)
    + [`render`](#render)
      - [`render` Example](#render-example)
  * [`microtags/util`](#microtagsutil)
    + [Coercion](#coercion)
    + [`runAll`](#runall)
    + [`toAttributes`](#toattributes)
  * [`microtags/htm`](#microtagshtm)
    + [What escaping does not cover](#what-escaping-does-not-cover)
  * [`microtags/render-support`](#microtagsrender-support)
  * [`microtags/wildcard`](#microtagswildcard)
  * [`microtags/preact`](#microtagspreact)
    + [`events` argument](#events-argument)
    + [Hydration with Preact](#hydration-with-preact)
    + [Clientside rendering with Preact](#clientside-rendering-with-preact)
    + [Preact signals as props](#preact-signals-as-props)
  * [`microtags/build`](#microtagsbuild)
  * [`microtags/esbuild`](#microtagsesbuild)
  * [`microtags/vite`](#microtagsvite)
  * [`microbuild`](#microbuild)
  * [`client:true` vs `--keep`](#clienttrue-vs---keep)
- [Differences from `nanotags`](#differences-from-nanotags)
  * [Reactivity primitive](#reactivity-primitive)
  * [Effects + Subscriptions](#effects--subscriptions)
  * [Refs: `r.all` instead of `r.many`](#refs-rall-instead-of-rmany)
  * [Context API](#context-api)
  * [Props](#props)
  * [Not ported](#not-ported)
  * [Additions / New Features](#additions--new-features)

<!-- tocstop -->

</details>

## Install

```sh
npm i -S microtags
```

### Import map

No build step needed. Load one file for your
[signal engine](#signals). Each is a minified ES module holding the
signals library, core, `context`, the `render` helpers, the browser
`htm` templater, the signal API and
[wildcard listener](#wildcard-listeners) support.

```html
<script type="importmap">
{
    "imports": {
        "microtags/bundle": "https://cdn.jsdelivr.net/npm/microtags/dist/bundle/index.min.js"
    }
}
</script>

<script type="module">
    import { define, html, mount, signal } from 'microtags/bundle'
</script>
```

For Preact signals, map and import `microtags/bundle/preact`
(`dist/bundle/preact.min.js`) the same way.

Create signals with the `signal`, `computed`, `effect`, `batch` and
`untracked` exported by the file you loaded; no setup call is needed. A
signal from another copy of the library does not update components. In
particular, if the page also loads `@preact/signals` from a CDN, that is
a second copy: use the signal API from `microtags/bundle/preact`.

`microtags/min/alien` (`dist/min/alien.min.js`) and
`microtags/min/preact` (`dist/min/preact.min.js`) are minified builds of
`microtags/signals/alien` and `microtags/signals/preact`. They export
only `signals(lib)`; the page supplies the library and the rest of
microtags.

## Signals

A signal is read and written via property `.value`. Method `peek()` reads it
without subscribing the running effect.

```ts
count.value        // read
count.value = 1    // write
count.peek()       // read without subscribing
```

A page runs on one **signal engine**, alien-signals or Preact signals.
Component code is the same on both.

### Default entries

`microtags`, `microtags/context` and `microtags/htm` have alien-signals
built in and need no setup. To create your own signals, hand the library
to `signals`:

```ts
// signals.ts
import * as alien from 'alien-signals'
import { signals } from 'microtags/signals/alien'

export const {
    signal,
    computed,
    effect,
    batch,
    untracked,
} = signals(alien)
```

Pass the same `alien-signals` install that microtags uses. A raw
`alien-signals` signal (a function) is not a microtags signal.

### Generic entries

`microtags/generic`, `microtags/generic/context` and
`microtags/generic/htm` have no signals library built in. They run on the
one you register, for example Preact signals:

```ts
// signals.ts
import * as preact from '@preact/signals'  // or '@preact/signals-core'
import { signals } from 'microtags/signals/preact'

export const {
    signal,
    computed,
    effect,
    batch,
    untracked,
} = signals(preact)
```

```ts
// app.ts -- register before any component module is imported
import './signals.js'
import './components.js'  // these import from 'microtags/generic'
```

Components upgrade as soon as they are defined, and imports are hoisted,
so the `signals(lib)` call belongs in its own module, imported first.

On Preact signals, use the `effect` returned by `signals(lib)` rather
than Preact's own: an effect created inside it is disposed when the outer
one re-runs or is disposed.

`signals(alien)` from `microtags/signals/alien` registers alien-signals
for the generic entries too.

The [build transform](#microtagsbuild) strips render links from
`define` imported from `microtags` or `microtags/generic`, so a
component on either engine leaves its server render out of the client
bundle.


## Get Started

### 1. Call `.define`

```ts
import { define } from 'microtags'

const myCounter = define('my-counter')
```

---

### 2. Call the `.with*` Methods

Methods `withProps`, `withRefs`, and `withContexts` are optional and can appear
in any order. `.setup` ends the chain. It calls `customElements.define` under
the hood and returns a typed constructor.

```ts
myCounter
    .withProps(p => ({
        start: p.number(),  // the starting count (an attribute)
    }))
    .withRefs(r => ({  // keys in this object are the `data-ref` names in HTML
        display: r.one<HTMLDivElement>(),  // typed as HTMLDivElement,
        inc: r.one(),  // depends on a child in HTML with `data-ref="inc"`
        dec: r.one(),  // depends on a child in HTML with `data-ref="dec"`
        copy: r.one(),  // the <copy-btn> element, via `data-ref="copy"`
    }))
```

### 3. Call `.setup`

Method `.setup` is the terminal step in the method chain. It takes a function
that gets called with a `context` object. This is where "hydration" happens.

```ts
import * as alien from 'alien-signals'
import { signals } from 'microtags/signals/alien'

const { signal } = signals(alien)  // see "Signals" above

myCounter
    .setup(ctx => {
        const count = signal(ctx.props.start.value)
        // `ctx.refs` should be HTML elements with a matching `data-ref`
        const display = ctx.refs.display

        // whenever `count` changes
        ctx.effect(() => {
            display.textContent = `Count: ${count.value}`
            display.style.color = count.value < 0 ? 'red' : 'inherit'
        })

        // Reflect the live count onto the copy button's `value` attribute.
        // Because `value` is attribute-backed, this flows into <copy-btn>'s
        // own signal, so it always copies the current count.
        ctx.effect(() => {
            const copy = ctx.refs.copy
            copy.setAttribute('value', String(count.value))
        })

        /**
         * Listen for clicks.
         */
        ctx.on(ctx.refs.inc, 'click', () => {
            count.value++
        })

        ctx.on(ctx.refs.dec, 'click', () => {
            count.value--
        })
    })
```


## Hydration Example

This example expects the full HTML to already be in the DOM.
Defining the components "hydrates" the page (adds behavior).

If you want to client-side render the components, that is possible too.
You would update the DOM inside `.setup`.

>
> [!NOTE]  
> The server should know how to create the markup that components depend
> on here. See [the serverside example](#serverside-example).
>


```ts
import { define } from 'microtags'
import { signal } from './signals.js'  // see "Signals" above

/**
 *  - attribute-backed prop (`start`)
 *  - data-ref elements -- each needs a data-ref attribute, eg data-ref="inc"
 *  - ctx.effect, ctx.on
 */
export const myCounter = define('my-counter')
    .withProps(p => ({
        start: p.number(),
    }))
    .withRefs(r => ({  // the keys in this object are the ref names
        display: r.one<HTMLDivElement>(),  // typed as HTMLDivElement
        inc: r.one(),  // defaults to HTMLElement
        dec: r.one(),
        copy: r.one(),
    }))
    .setup(ctx => {
        // all event <-> state logic here
        const count = signal(ctx.props.start.value)
        const display = ctx.refs.display

        ctx.effect(() => {
            display.textContent = `Count: ${count.value}`
            display.style.color = count.value < 0 ? 'red' : 'inherit'
        })

        // Reflect the live count onto the copy button's `value` attribute.
        // Because `value` is attribute-backed, this flows into <copy-btn>'s
        // own signal, so it always copies the current count.
        ctx.effect(() => {
            const copy = ctx.refs.copy
            copy.setAttribute('value', String(count.value))
        })

        ctx.on(ctx.refs.inc, 'click', () => {
            count.value++
        })

        ctx.on(ctx.refs.dec, 'click', () => {
            count.value--
        })
    })
```

```html
<my-counter start="5">
    <div data-ref="display"></div>
    <button data-ref="dec">-</button>
    <button data-ref="inc">+</button>
</my-counter>
```

## Validation

There are two separate things people call "validation":

1. **Prop validation** checks the attributes passed into a component.
   Pass a [Standard Schema](https://standardschema.dev)
   (Zod, Valibot, ArkType) to [`p.schema`](#withprops), and it coerces the
   attribute value and falls back to `undefined` when the value doesn't coerce.
2. **Form input validation** -- aka client-side validation -- checks live user
   input in a form, for example a value that changes on every keystroke.
   There is no dedicated API for this. Validate the schema directly
   inside `.setup()` and hold the result as a signal.

### Prop validation

Pass a [Standard Schema](https://standardschema.dev) validator to `p.schema`.
The validator runs against the raw attribute and its output becomes the
signal's value; anything it rejects falls back to `undefined`.

```ts
import { z } from 'zod'
import { define } from 'microtags'

// Any Standard Schema validator works (Zod, Valibot, ArkType). microtags
// only sees the shared `~standard` interface, so it has no validation
// library of its own and no dependency on the one you pick.
const Variant = z.enum(['info', 'success', 'warning', 'danger'])

define('status-badge')
    .withProps(p => ({
        // Validates the raw `variant` attribute. A value outside the
        // four options falls back to `undefined`.
        variant: p.schema(Variant),
    }))
    .setup(ctx => {
        ctx.effect(() => {
            const variant = ctx.props.variant.value ?? 'info'
            ctx.host.className = `badge badge-${variant}`
        })
    })
```

```html
<status-badge variant="success">Saved</status-badge>

<!-- "purple" is not in the enum, so ctx.props.variant.value is undefined -->
<status-badge variant="purple">Unknown</status-badge>
```

#### `p.schema` vs Standard Schema

[Standard Schema](https://standardschema.dev) is a small shared interface
that Zod, Valibot and ArkType all implement. `p.schema` validates through that
interface, so microtags ships no validator of its own.

A schema prop is attribute-backed and observed, exactly like `p.string()` or
`p.number()`: editing the attribute re-runs the validator and pushes the result
to `ctx.props`.

The validator's input is the raw attribute string, or `null` when the attribute
is absent. Because the input is always a string, schemas for non-string values
must coerce. Use `z.coerce.number()`, not `z.number()`:

```ts
.withProps(p => ({
    // "5" -> 5; "0" and the absent attribute both fall back to undefined
    quantity: p.schema(z.coerce.number().int().min(1)),
}))
```

**On success the signal holds the validator's output value**; on failure it
falls back to `undefined`. The inferred signal type is the schema's output,
so guard for the `undefined` case, or fold a default into the schema so it
never fails:


```ts
{
    // always 'info' | 'success' | 'warning' | 'danger', never undefined
    variant: p.schema(Variant.catch('info')),
}
```

Only synchronous schemas are supported; an async schema throws when the
attribute is validated.

-------------------------------------------------------

### Client-side validation

There is no special API here. Validate input inside `.setup`, 

See [example/subscribe-form.ts](./example/subscribe-form.ts).

```ts
// form input (client-side) validation
import { signal, batch } from './signals.js'
import { z } from 'zod'
import { define } from 'microtags'

const Email = z.email('Please enter a valid email address.')

define('subscribe-form')
    .withRefs(r => ({
        form: r.one('form'),
        input: r.one('input'),
        submit: r.one('button'),
        error: r.one('.error'),
        status: r.one('.status'),
    }))
    .setup(ctx => {
        const value = signal('')
        const touched = signal<boolean>(false)

        // capture the live value (clears the field on reset)
        ctx.bind(value, ctx.refs.input)

        // only reveal errors after the first blur
        ctx.on(ctx.refs.input, 'blur', () => { touched.value = true })

        // ctx.effect is disposed with the component
        ctx.effect(() => {
            // subscribe to `value` and `touched`
            const result = Email.safeParse(value.value)
            const message = (result.success ?
                '' :
                result.error.issues[0].message)
            const showError = touched.value && !result.success

            ctx.refs.submit.disabled = !result.success
            ctx.refs.input.setAttribute('aria-invalid', String(showError))
            ctx.refs.error.textContent = showError ? message : ''
        })

        ctx.on(ctx.refs.form, 'submit', ev => {
            // subscribe to DOM events
            ev.preventDefault()
            if (!Email.safeParse(value.value).success) return
            ctx.refs.status.textContent = 'Thanks for subscribing!'
            batch(() => {
                value.value = ''
                touched.value = false
            })
        })
    })
```

The error stays hidden until the field is blurred once, then updates live,
and the submit button is disabled until valid. See `example/subscribe-form.ts`.


---------------------------------------------------------------


## Serverside Example

See [./example/ssr.ts](./example/ssr.ts) for an example of rendering an HTML
string and then "hydrating" the page on the client.

> [!NOTE]  
> The server must know how to render the HTML that the components depend on.

### `.TAG`

Each tag name is exposed as a property `.TAG`. You can import the web
components in Node, even though Node does not have browser APIs.

```ts
import { MyCounter, CountBtn, CopyBtn } from './index.js'

// this runs in Node

export function render ():string {
    return `<div>
        <${MyCounter.TAG} start="${START}">
            <div data-ref="${MyCounter.refs.display}"
                role="status"
                class="count"
            >${START}</div>

            <div class="controls">
                <${CountBtn.TAG}
                    class="dec"
                    data-ref="${MyCounter.refs.dec}"
                    aria-label="Decrement"
                >
                    <button>-</button>
                </${CountBtn.TAG}>

                <${CopyBtn.TAG}
                    class="copy"
                    data-ref="${MyCounter.refs.copy}"
                ></${CopyBtn.TAG}>

                <${CountBtn.TAG}
                    class="inc"
                    data-ref="${MyCounter.refs.inc}"
                    aria-label="Increment"
                >
                    <button>+</button>
                </${CountBtn.TAG}>
            </div>
        </${MyCounter.TAG}>
    </div>`
}
```

> [!IMPORTANT]
> Custom elements must always have a closing tag, even when empty, like
> `<copy-btn></copy-btn>` above. HTML has no self-closing custom
> elements. The browser parses `<copy-btn />` as an open tag and treats
> everything after it as its children.

### `.refs`

Web components created with `microtags` have a property `.refs`. It is an
object of ref names you passed in. Use it to create `data-ref` attributes.

```ts
import { MyCounter } from '../example.js'

export function render () {
    return `
        <div
            data-ref="${MyCounter.refs.display}"
            role="status"
            class="count"
        >${START}</div>
    `
}
```

### `.events`

The names of the events declared with
[`withEvents`](#builderwitheventsfn), such as `Tabs.events.change`. Use it
to listen for a component's events without writing out the name.

---------------------------------------------------------------------

## Hydration

In the [preceding serverside example](#serverside-example), the
server must know how to render the HTML that the client components depend on.
That means we have an unspecified dependency between HTML and JS.
Hydration is one way to render the correct HTML.

You can write a `.render` method, and then use a build tool
to strip the `.render` method from the JS sent to the client. That way
the clientside bundle stays small, but on the server, every component can
render itself, and the components shipped to the client deal with behavior only.

See [`example-hydration/`](./example-hydration/) for a working example that
uses Vite, and more docs.


---------------------------------------------------------------


## API

### `define`

Function `define(tagName)` returns a [`ComponentBuilder`](#componentbuilder).

```js
function define (tagName:string):ComponentBuilder
```


#### `ComponentBuilder`

The object returned by [`define`](#define). Includes methods:

| Method | Returns | Description |
|--------|---------|-------------|
| `.TAG` | `string` | The tag name passed to `define`. See [`.TAG`](#tag). |
| `.withProps(fn, options?)` | `ComponentBuilder` | Declare reactive attributes, with optional `reflect` and `inner` lists. See [Props](#props). |
| `.withRefs(fn)` | `ComponentBuilder` | Declare DOM refs resolved once the element connects. See [Refs](#refs-1). |
| `.withContexts(fn)` | `ComponentBuilder` | Consume context values published by an ancestor. See [`withContexts`](#withcontexts). |
| `.withEvents(fn)` | `ComponentBuilder` | Declare the events the component emits. See [`withEvents`](#builderwitheventsfn). |
| `.formAssociated()` | `ComponentBuilder` | Make hosts form-associated custom elements. See [`.formAssociated`](#builderformassociated). |
| `.render(fn, opts?)` | `ComponentBuilder` | Attach a server-render function. See [`.render`](#builderrenderfn-options) below. Not to be confused with the DOM helper [`microtags/render`](#microtagsrender). |
| `.setup(fn)` | `MicrotagElementClass` | Registers the custom element and returns its class. See [`setup`](#setup) below. |

Methods `withProps`, `withRefs`, `withContexts`, `withEvents` and
`formAssociated` each return a new builder, so they chain in any order;
`setup` ends the chain by registering the element.

---------------------------------------------------------

### `builder.withProps`

Declare reactive attributes via `withProps`. Each prop becomes:

* An observed HTML attribute (auto-synced via `attributeChangedCallback`)
* A signal at `ctx.props.propName`
* Four built-in coercers turn raw attribute strings into typed values:

| Coercer | Attribute present | Attribute absent |
|---------|-------------------|------------------|
| `p.string()` | the raw string | `""` |
| `p.number()` | `Number(val)`, so `NaN` if not numeric | `NaN` |
| `p.boolean()` | `true`, whatever the value, including `""` and `"false"` | `false` |
| `p.json<T>()` | `JSON.parse(val)`, or `undefined` if it does not parse | `undefined` |

`p.boolean()` follows HTML boolean-attribute semantics: presence means
`true`, like `disabled` or `checked`. To turn a boolean prop off, remove the
attribute rather than setting it to `"false"`.

```ts
.withProps(p => ({
    count:   p.number(),           // attribute -> number  (NaN when absent)
    label:   p.string(),           // attribute -> string  ('' when absent)
    active:  p.boolean(),          // attribute -> boolean (true if present)
    data:    p.json<MyType>(),     // attribute -> JSON.parse or undefined
    schema:  p.schema(zodSchema),  // Standard Schema (Zod, Valibot, ArkType)
    value:   p.prop(0),            // property-only, not an observed attribute
}))
```

Inside `.setup()`, every prop is a [signal](#signals):

```ts
ctx.props.count.value       // read
ctx.props.count.value = 42  // write
```


#### Reflected and inner props

`withProps` takes an optional second argument, `{ reflect, inner }`, two
lists of declared prop names. A name must be a declared prop with an
attribute (not `p.prop()`), and may not be in both lists; each is a type
error.

```ts
.withProps(p => ({
    disabled: p.boolean(),
    label:    p.string(),
}), { reflect: ['disabled'], inner: ['label'] })
```

A reflected prop keeps the host attribute in step with its value while the
host is set up, however it was written: the property accessor, the prop
signal in `setup`, a bound signal, or a value set before connect (written
when the host connects). The prop's absent value (what its coercer returns
for `null`: `false`, `NaN`, `''`) removes the attribute, `true` writes an
empty attribute, and anything else writes `String(value)`. An attribute
that already coerces to the value is left as written (`step="1.0"` stays).
JSON and schema props can be listed, but only reflect usefully when the
value is a string, number or boolean. A prop not listed never writes its
attribute. Declaring a prop named after a native property such as `title`
replaces the native accessor; listing it in `reflect` restores the
attribute.

An inner prop is read from a host attribute but belongs inside the host.
The `render` and `renderParts` statics leave it off the host tag, and the
render function still gets it in `props`. In the browser, core coerces the
attribute into the prop and then removes it from the host, so it keeps its
value; a later `setAttribute` does the same. Clear it by writing its absent
value through the property accessor. An inner prop named `id` replaces the
native accessor, so `host.id` reads the prop and the host has no `id`
attribute. Core does not place the value inside the host: the render
function does that for the first render, and `setup` keeps it current with
an effect. On a hydrated host the attribute is absent, so the prop starts
at its absent value while the inner element already has the server's
value. Do not clear the inner element on an absent value at first run:

```ts
ctx.effect(() => {
    const v = ctx.props.label.value
    if (v !== '' || !first) input.setAttribute('aria-label', v)
    first = false
})
```


#### `p.json`

`p.json<T>()` -- a prop whose attribute value is parsed with
`JSON.parse`. The type parameter `T` annotates the parsed result; it is a
type only, so the value is not validated at runtime. The resulting signal is
typed `T | undefined`.

```ts
.withProps(p => ({
    user: p.json<{ id:number; name:string }>(),
}))
```

```html
<my-el user='{"id":1,"name":"Alice"}'></my-el>
```

Like the string/number/boolean validators it is attribute-backed and
observed, so editing the attribute re-parses and pushes the new value to
`ctx.props.user`. It falls back to `undefined` in two cases: when the
attribute is absent, and when the value is not valid JSON. Parse errors are
swallowed rather than thrown.


```ts
// check for `undefined` case
ctx.effect(() => {
    const user = ctx.props.user.value
    if (!user) return
    ctx.refs.name.textContent = user.name
})
```

#### `p.schema`

For input you want validated rather than only parsed, pass a Standard Schema
to [`p.schema`](#withprops) instead.


---------------------------------------------------------


### `builder.withRefs(fn)`

Takes a function that gets called with a helpful query selector, `r`.

Call `r.one()` / `r.all()` with no argument to match `[data-ref="<key>"]`,
where `key` is the key name you passed in. Or pass a CSS selector to query by
it instead. Queries are resolved relative to the host element, during
[the `connectedCallback`](https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_custom_elements#custom_element_lifecycle_callbacks).

All refs returned from this callback are typed as much as possible, and exposed
on the `context` object passed to the `.setup` function.

If the host is empty when it connects (no element children, no
comments, and no text other than whitespace) and its class kept its
[render link](#builderrenderfn-options), the host's inner HTML is
rendered from its current props first, once, then refs are resolved
and `.setup` runs. A client-rendered host looks the same to `.setup` as
a server-rendered one. See [Missing refs](#missing-refs) for an empty host whose render
link was stripped.


```ts
class ComponentBuilder {
    withRefs<R extends Record<string, RefDef>> (
        fn:(r:RefsDSL) => R
    ):ComponentBuilder<Props, R, CtxDefs>
}
```


Takes a function that gets called with a [`RefsDSL`](./src/builders.ts#L54)
object. It should return an object of child elements that you want to keep
references to.

The `data-ref` attribute is a fallback. It's used when you don't pass a
selector to `r.one()`. If you pass explicit CSS selectors to `withRefs`,
e.g. `{ copy: r.one('button') }`, then the HTML does not require a `data-ref`
attribute.


```ts
.withRefs(r => ({
    button: r.one(),   // resolves [data-ref="button"] (throws if missing)
    items:  r.all(),   // resolves all [data-ref="items"] (empty array if none)
}))
```

If there are no `data-ref` attribtues in the HTML, use CSS query selectors.

```ts
.withRefs(r => ({
    code:  r.one('code'),    // host.querySelector('code')
    items: r.all('li'),      // host.querySelectorAll('li')
}))
```


---------------------------------------------------------------------


### `builder.withEvents(fn)`

Declare the events a component emits. The callback gets a function, `e`,
and returns a record with one key per event. Pass the type of the event's
`detail` as `e<Detail>()`; `e()` declares an event with no detail. The DOM
turns an emitted `undefined` detail into `null`, so that is what a listener
receives, and what its `detail` type says.

```ts
const Tabs = define('x-tabs')
    .withEvents(e => ({
        change: e<{ index:number }>(),
        close: e(),
    }))
    .setup(ctx => {
        ctx.emit(ctx.events.change, { index: 2 })
    })

Tabs.events.change    // 'x-tabs:change'
```

Each event is named `<tag name>:<key>`, so it is not mistaken for a native
event or for another component's. Read the name from `events` instead of
writing it out. The same frozen object is in three places:

- `Tabs.events`, on the class. It works in Node too.
- `host.events`, on every element of that class.
- `ctx.events`, in setup.

A component with no `withEvents` has an empty `events` object.

`ctx.emit` adds no prefix: it dispatches the name it is given. A declared
name is an ordinary event name, so it works with `addEventListener`:

```ts
document.body.addEventListener(Tabs.events.change, ev => {
    // ...
})
```

#### Host `on` and `off`

Every host has `on(name, handler, options?)` and `off`, which call
`addEventListener` and `removeEventListener` with the same arguments. The
types refuse a plain string and a name whose `detail` type the host does not
declare, and the handler's event is typed:

```ts
const tabs = new Tabs()

const onChange = (ev:EventOf<typeof Tabs, 'change'>) => {
    ev.detail.index     // number
    ev.currentTarget    // the host
}

tabs.on(tabs.events.change, onChange)
tabs.off(tabs.events.change, onChange)

tabs.on('change', onChange)    // type error: not a declared name
```

A name's type holds only its `detail` type, not the component it came from.
So a name from another component compiles when its `detail` type matches one of
the host's events, and the listener then waits for that other component's
event. Read the name from the host's own `events`, or from its class.

The handler can be a function or an object with a `handleEvent` method, and
it receives the event, so it can call `ev.preventDefault()`.

Use `ev.currentTarget` to reach the host you called `on` on. It is the host
only while the handler runs: the DOM sets it to `null` afterwards, so code that
continues after an `await` must read it first:

```ts
tabs.on(tabs.events.change, async ev => {
    const host = ev.currentTarget
    await save(ev.detail.index)
    host.focus()    // ev.currentTarget is null by now
})
```

`ev.target` is the element that emitted the event. It is a host of the same
component, the listening one or a same-tag descendant, unless other code
dispatches that event name from elsewhere.

The listener belongs to the caller. It stays when the host disconnects,
until you call `off`. In a component's `setup`, use
[`ctx.on`](#ctx-methods) to listen on another host and have the listener
removed for you.

`on`, `off` and `events` exist on a host only once its class is defined.
Before that, read the name from the class and use `addEventListener`:

```ts
el.addEventListener(Tabs.events.change, ev => {
    // ...
})
```

Those three names are taken, so [`withProps`](#builderwithprops) refuses them
as prop names in its types. A [host API](#buildersetupctx) member with one of
the names shadows it while the host is set up.

#### Wildcard listeners

Import [`microtags/wildcard`](#microtagswildcard) to hear every event one host
emits by name:

```ts
import 'microtags/wildcard'

const log = (type:string, event:CustomEvent) => {
    // type === event.type, e.g. 'x-tabs:change'
}

tabs.on('*', log)
tabs.off('*', log)
```

The handler runs for each `ctx.emit(name, ...)` of that host, whether or not
the name was declared, and after the DOM listeners. It does not run for:

* native events
* an `Event` object passed to `ctx.emit`
* events that bubble up from a descendant, even one with the same tag

Like other `on` listeners, it stays when the host disconnects. It takes no
`options`. An error thrown in a wildcard handler stops the remaining ones and
comes out of `ctx.emit`.

Without the import, `on('*')` throws. The [no-build bundles](#import-map)
have it built in, so they need no import. `ctx.emit('*')` always throws.

#### Event keys

The key is used exactly as written. Prefer lower-case keys, so that a
listener prop in the templater reads `onincrement`.

In the [browser templater](#microtagshtm), `on<key>` on a host listens for
the declared event. A key that is also a native event name, such as `click` or
`change`, therefore takes that prop away from the native event on the
component's hosts: once `click` is declared, `onclick` no longer hears
native clicks there. Use `addEventListener` to hear the native event.

Calling `withEvents` again replaces the first set of events.

```ts
class ComponentBuilder {
    withEvents<E extends Record<string, EventName<unknown>>> (
        fn:(e:EventsDSL) => E
    ):ComponentBuilder<Props, RefDefs, CtxDefs, FormAssoc, E>
}
```


---------------------------------------------------------------------


### `builder.withContexts`

Context is for the case where a parent component defines some state, e.g. a
`theme`, and the top-level (application) knows nothing about the theme, but the
application *does* determine what children the parent renders
(the app passes in children), and the children need to know the theme.

```ts
class ComponentBuilder {
    withContexts<C extends Record<string, ContextToken<unknown>>> (
        fn:(c:ContextDSL) => C
    ):ComponentBuilder<Props, RefDefs, C>
}
```

#### `.withContexts` Example

```html
<!-- The application composes this markup. -->
<theme-provider>
    <some-child></some-child>
    <another-child></another-child>
</theme-provider>
```

In that case, there is no way for the "parent" component to pass the theme to
the children. The root level (application) doesn't know what the theme is.

Context gives us a way to model this. The context-provider
publishes the value, and any descendants opt in with
`withContexts`.

>
> [!IMPORTANT]  
> Context is only relevant on the client-side.
> Context gives you nothing for first paint or the no-JS case.
>

```ts
import { define } from 'microtags'
import { createContext, provide } from 'microtags/context'

const ThemeToken = createContext<string>()

// Parent: owns the theme and publishes it to its descendants. It does
// not reference the children below. The application composes those in.
define('theme-provider')
    .setup(ctx => {
        const rmContext = provide(ctx.host, ThemeToken, 'dark')
        ctx.onCleanup(rmContext)
    })

// Child: opts in to the theme and reads whichever provider it is
// composed into. It never receives the value as a prop.
define('themed-card')
    .withContexts(() => ({
        theme: ThemeToken,
    }))
    .setup(ctx => {
        ctx.effect(() => {
            ctx.host.dataset.theme = ctx.contexts.theme
        })
    })
```

```html
<theme-provider>
    <themed-card>Card content</themed-card>
</theme-provider>
```


---------------------------------------------------------


### `builder.formAssociated()`

The host element gets an
[`ElementInternals` object](https://developer.mozilla.org/en-US/docs/Web/API/ElementInternals),
available in setup as `ctx.internals`. With it the component can
call `setFormValue`, `setValidity`, set ARIA defaults, and participate in the
containing form.

```ts
class ComponentBuilder {
    formAssociated ():ComponentBuilder<Props, RefDefs, CtxDefs, true>
}
```

A __form-associated host__:

- contributes a value to `FormData` under its `name` attribute
- takes part in constraint validation (`:valid` / `:invalid`)
- follows `disabled` from an ancestor `<fieldset>`
- exposes `ctx.internals.form` as the enclosing form

```ts
const RatingInput = define('rating-input')
    .withProps(p => ({ value: p.number() }))
    .formAssociated()
    .setup(ctx => {
        ctx.internals.role = 'slider'
        ctx.effect(() => {
            ctx.internals.setFormValue(
                String(ctx.props.value.value)
            )
        })
    })
```

#### `ctx.form(handlers)`

Register handlers for the form lifecycle callbacks. All four are
optional:

```ts
ctx.form({
    reset () { /* form was reset */ },
    disabled (isDisabled) { /* fieldset toggled */ },
    restore (state, mode) { /* autocomplete / back-forward */ },
    associated (form) { /* moved into or out of a form */ },
})
```

Calling `ctx.form()` again replaces the earlier handlers. Handlers
are dropped when the host tears down. A `restore` callback that fires
before setup has registered a handler is replayed once the handler is
set; `reset`, `disabled` and `associated` are not replayed because
their state is readable at setup time (`host.matches(':disabled')`,
`ctx.internals.form`).

Components that do not call `.formAssociated()` behave exactly as
before and do not appear in `FormData`.

---------------------------------------------------------

### `builder.render(fn, options?)`

Attach a render function that produces the component's inner HTML as a
string. The render function receives a context with `props` (plain
resolved values, not signals), `refs`, `TAG`, `children` (inner HTML
from the caller), and `attrs` (extra attributes from the caller).

```ts
define('my-counter')
    .withProps(p => ({
        start: p.number(),
    }))
    .withRefs(r => ({
        display: r.one<HTMLDivElement>(),
        inc: r.one(),
        dec: r.one(),
    }))
    .render(({ props, refs }) => {
        return `
            <div data-ref="${refs.display}">
                ${props.start}
            </div>
            <button data-ref="${refs.dec}">-</button>
            <button data-ref="${refs.inc}">+</button>
        `
    })
    .setup(ctx => {
        // hydration code only
    })
```

The returned element class gains three statics: `render(props,
options?)` which returns complete host markup, `renderParts(props,
options?)` which returns the same render as parts, and `props`, the list
of declared prop names. `options` accepts `children` (a string of inner
HTML) and `attrs` (an object of extra attributes, all strings).

`renderParts` returns `{ tag, attrs, html }`: the host tag name, the
host attributes as serialized (not yet escaped) strings, and the inner
HTML. `attrs` lists the declared props first, then the extra `attrs`,
skipping prop-only props, null or false values, and extra names that are
not valid attribute names or that start with `on`, in any letter case.
The exception is a JSON prop whose value is `null`: it is listed with the
value `null`, so the browser reads it as `null` and not as `undefined`. A
true boolean is the empty string. Use it to
build the host with another renderer, such as a UI framework, while
`render` stays the string form:

```ts
import 'microtags/render-support'
import type { RenderParts } from 'microtags'

const { tag, attrs, html }:RenderParts = MyCounter.renderParts({
    start: 5,
})
// tag: 'my-counter', attrs: { start: '5' }, html: '<div ...'
```

`props` are the names declared in `.withProps`. They are serialized onto
the host tag with the prop's serializer, so `.setup` can coerce them back
on the client. `attrs` are any other attributes the caller put on the
tag, such as `class`, `id`, or `aria-*`. They are written to the host tag
as-is, and are available to the render function so it can forward them
inside. See [Hydration](#hydration) for an example.

The static `render` (and `renderParts`) needs the server render
support module, which builds the host tag and serializes props. The `microtags/htm`
templater loads it, on the server and in the browser. Code that calls
a component's `render` static directly, without the templater, must
import [`microtags/render-support`](#microtagsrender-support) once.
Without it, `render` and `renderParts` throw an error naming that
module.

```ts
import 'microtags/render-support'
import { MyCounter } from './components.js'

const markup = MyCounter.render({ start: 5 })
```

In the browser, a class that kept its render link also renders an
empty host itself: when the host connects with no element children,
no comments and no text other than whitespace, core writes the `html` of
`renderParts` (built from the host's current props) as its inner HTML,
once, before refs resolve and `.setup` runs. See
[Empty hosts](#empty-hosts).

> [!IMPORTANT]
> This is a breaking change in 0.0.x. Before it, `render` worked with
> no extra import.

Pass `{ client: true }` to keep the render function in the client
bundle after [`microbuild`](#microbuild) strips it:

```ts
.render(renderFn, { client: true })
```

See [`client:true` vs `--keep`](#clienttrue-vs---keep) for when to
use each.

> [!NOTE]
> `.render` on the builder is unrelated to
> [`microtags/render`](#microtagsrender), which is a DOM reconciler
> for lists and single items.

---------------------------------------------------------


### `builder.setup(ctx)`

Registers the custom element via `customElements.define` and returns the
element class. The returned class exposes `.TAG`, `.refs` and `.events` as
static members, for use in [serverside rendering](#serverside-example).

```ts
class ComponentBuilder {
    setup (
        fn:(ctx:SetupContext<
            Props,
            RefsMap<RefDefs>,
            ContextsMap<CtxDefs>,
            Events
        >) => Api|void
    ):MicrotagElementClass<Props, RefDefs, Api, Events>
}
```

If the callback returns an object, that object is the host's API: its own
property descriptors (methods, getters, setters) are copied onto the host
instance while it is set up, and removed at teardown. Types are inferred
from the return value.

```ts
const Counter = define('my-counter')
    .withProps(p => ({ value: p.number() }))
    .setup(ctx => {
        return {
            stepUp () { ctx.props.value.value++ },
            get value () { return ctx.props.value.value },
        }
    })

const el = new Counter()
el.stepUp()
```

Members exist only while the host is set up. Before connect and after
teardown the name falls back to the prototype: a prop accessor, a native
member, or nothing. A member with the name of a declared prop or a native
member shadows it while set up; inside `setup` the prop is still reached
through `ctx.props`. Assigning a shadowed prop name (from the Preact adapter
or the templater, say) calls the member's setter. The empty-host render reads
props before `setup` runs, so it always reads the prop accessors.

The callback function runs once per element instance, and is called with the
following `context` object.

Teardown waits a microtask. When the element is removed, its cleanups
(listeners, effects, bindings, `onCleanup` callbacks) run on the next
microtask, and only if it is still disconnected then. So an element that is
removed and re-inserted in the same tick (a move) keeps its setup and
state, even in browsers without `moveBefore`. After a real removal, cleanup has
happened once `await Promise.resolve()` returns. If the element is inserted
again later, setup runs again.


#### `ctx`

The argument passed to the callback given to `setup`.

```ts
ctx:SetupContext<Props, RefsMap<RefDefs>, ContextsMap<CtxDefs>, Events>
```

##### `ctx` Methods

| Method | Returns | Description |
|--------|---------|-------------|
| `.host` | `HTMLElement` | Not a method: the host element, typed with the declared props, `on`, `off` and `events`. Members of the [Host API](#buildersetupctx) that `setup` returns are not on its type. |
| `.events` | `object` | Not a method: the names of the declared events, the same object as the class's `.events`. See [`withEvents`](#builderwitheventsfn). |
| `.peek(signal)` | `T` | Read a signal's current value without subscribing, even inside `ctx.effect`. |
| `.on(target, type, handler, options?)` | `void` | Add a DOM event listener, auto-removed on teardown (a microtask after disconnect). A declared name as `type` types the handler's event. |
| `.emit(event)` / `.emit(name, detail?, options?)` | `boolean` | Dispatch a pre-built `Event` as-is, or construct and dispatch a `CustomEvent` from a name. It bubbles and is cancelable unless `options` say otherwise. The `detail` of a name from `ctx.events` is checked against its declared type; any other string takes any `detail`. Returns `dispatchEvent`'s result: `false` if a listener called `preventDefault()` on a cancelable event. Throws for the name `'*'`. |
| `.effect(fn)` | `void` | Run an effect that auto-tracks the signals it reads. Auto-disposed on teardown. |
| `.bind(signal, element, options?)` | `void` | Bind a signal to a DOM element property, auto-cleaned on teardown. |
| `.onCleanup(fn)` | `void` | Register custom teardown, run a microtask after disconnect. |
| `.consume(token)` | `T \| undefined` | Read an optional context value published by an ancestor. See [`withContexts`](#withcontexts). |

See [Typed Events](#typed-events) for more about `.on` and `.emit`.

##### `ctx.bind`

The `.bind` method treats the signal as the source of truth. The element
property is set from the signal.
With no `options`, the control's element property and write-back event are
auto-detected from its type:

```ts
{
    bind<T> (
        source:Signal<T>,
        control:Element,
        opts?:BindOptions
    )
}
```

| Control | `prop` | write-back `event` |
|---------|--------|---------------------|
| `<input type="checkbox">` | `checked` | `change` |
| `<input type="number">` / `type="range"` | `valueAsNumber` | `input` |
| Other `<input>` types / `<textarea>` | `value` | `input` |
| Anything else, e.g. `<select>` | `value` | `change` |

Passing `options` overrides the auto-detected `prop`, and replaces the
write-back `event` -- omit `options.event` for a one-way binding. A computed or
a getter (`() => T`) is also accepted as the `signal` argument, for binding a
derived value one-way (pass it with `options` and omit `event`).

```ts
// two-way, auto-detected (checkbox -> `checked` / `change`)
ctx.bind(checked, ctx.refs.toggle)

// one-way: push a derived value into a read-only display
ctx.bind(() => `${count.value} items`, ctx.refs.label, { prop: 'textContent' })
```

---

### `bindProp`

Bind a signal (or computed) to a declared prop of another host, so the
prop reads through to it. This is the same as assigning the signal to
the host's prop accessor, but typed: the signal's value type must match
the prop's type, and only declared props are accepted.

```ts
function bindProp (
    host:HTMLElement,
    name:string,  // a declared prop of `host`
    source:ReadonlySignal<T>  // T is the prop's type
):void
```

```ts
import { define, bindProp } from 'microtags'
import { computed } from './signals.js'

// in a parent's setup, drive a nested host's `label` prop
const label = computed(() => String(ctx.props.count.value))
bindProp(ctx.refs.badge, 'label', label)
```

While bound, the prop is read-only inside the nested component, and the
host's HTML attribute is no longer updated. Assigning a plain value to
the accessor removes the binding.

---


## Missing refs

Any calls to `r.one` in `.withRefs` will throw if there is not a matching
child element.

```
Error: MY-COMPONENT: missing refs: button, save
```

The tag name is upper case (it comes from `host.tagName`), and the
message lists every required ref that was not found.

Call to `r.all()` are **never reported**. A missing match resolves to an
empty array, not an error.

This check happens right before the custom element runs your `.setup` function.

### Empty hosts

A page can ask for a client render by inserting an empty host, with
`document.createElement`, `innerHTML`, or hand-written HTML such as
`<my-counter start="5"></my-counter>`. "Empty" means no element
children, no comments and no text other than whitespace. If the component's class
kept its render link (`{ client: true }` or `--keep`, see
[`client:true` vs `--keep`](#clienttrue-vs---keep)), the host's inner
HTML is rendered from its current prop values (attributes, properties
set before upgrade, and bound signals), then refs resolve and `.setup`
runs. This happens once per host.

### Host content

A host the page filled itself, such as
`<my-button>Save</my-button>`, is rendered around that content when
the render link was kept and at least one `r.one` ref does not resolve.
The render function receives the content as `children`, and the
caller's original nodes (not copies) are moved to where it put them. The
output is attached to the host with those nodes already in place, so a
custom element that wraps `children` finds them inside it when it
connects. A render function that ignores `children` drops the content.

```ts
define('my-button')
    .withRefs(r => ({ btn: r.one() }))
    .render(({ children }) => html`<button data-ref="btn">
        ${raw(children)}
    </button>`, { client: true })
    .setup(() => {})
```

A host whose `r.one` refs all resolve is server markup and is left
alone; that is how hydration is told apart from a client render. A
component with no `r.one` refs never takes this path, so its non-empty
host is always treated as server markup. With the render link
stripped, nothing is rendered and the missing-refs error is thrown.
Broken server markup on a class that kept its render link is rendered
over rather than reported. See
[ADR-014](./docs/adr/ADR-014-host-content.md).

If the render link was stripped, nothing is rendered, and any `r.one`
ref throws the missing-refs error above. A component without its
render link expects server markup, so an empty host is a usage error.
If the render link was kept but
[`microtags/render-support`](#microtagsrender-support) is not loaded,
the error names that module instead. See
[ADR-011](./docs/adr/ADR-011-core-renders-empty-host.md) for the
ordering and the size trade-off.

For a component with no contexts, refs are resolved at the moment the element
connects to the DOM. For a component that declares
[`withContexts`](#withcontexts), ref collection is deferred along
with `setup` until every required context resolves.


### Checking refs in tests

A missing `r.one` ref throws while the component connects. When the browser
runs a lifecycle callback (which is what `appendChild` triggers), it reports
the exception to the global `error` event rather than propagating it to the
caller, so a try / catch around `appendChild` sees nothing.

You need to listen for the global `error` event. When every
`data-ref` the component declares is present, nothing is reported.

```ts
import { test } from '@substrate-system/tapzero'
import './my-counter.js'  // the component from the example above

test('all refs resolve', t => {
    let err:Error|null = null
    const onError = (ev:ErrorEvent) => { err = ev.error }
    window.addEventListener('error', onError)

    const el = document.createElement('my-counter')
    el.innerHTML = `
        <div data-ref="display"></div>
        <button data-ref="dec">-</button>
        <button data-ref="inc">+</button>`
    document.body.appendChild(el)

    t.ok(err === null, 'no missing refs')

    window.removeEventListener('error', onError)
    document.body.removeChild(el)
})
```


## Typed Events

Declare a component's events with [`withEvents`](#builderwitheventsfn), and
their names carry the type of each event's `detail`. There is nothing else to
declare.

```ts
import { define, type EventOf } from 'microtags'

const Tabs = define('x-tabs')
    .withEvents(e => ({ change: e<{ index:number }>() }))
    .setup(ctx => {
        ctx.emit(ctx.events.change, { index: 2 })
    })
```

A handler written in place gets its event type from the name, both in a
page and in another component's `setup`:

```ts
// in a page
tabs.on(tabs.events.change, ev => {
    ev.detail.index     // number
    ev.currentTarget    // the Tabs host
})

// in another component; removed on disconnect
define('x-panel')
    .withRefs(r => ({ tabs: r.one('x-tabs') }))
    .setup(ctx => {
        ctx.on(ctx.refs.tabs, Tabs.events.change, ev => {
            ev.detail.index    // number
        })
    })
```

In a handler given to a host's `on`, `ev.currentTarget` is that host, but only
while the handler runs. The DOM sets it to `null` afterwards, so read it before
an `await`. `ev.target` is the element that emitted the event: a host of the
same component, the listening one or a same-tag descendant, unless other code
dispatches that event name from elsewhere.

`ctx.on` narrows neither `ev.target` nor `ev.currentTarget`, because the
listener may be on any target, such as an ancestor of the host. So it refuses
a handler typed with `EventOf`, below; type that one as `CustomEvent<Detail>`,
with `null` in place of an `undefined` in the declared detail. For
`e<number | undefined>()` that is `CustomEvent<number | null>`.

For a handler declared on its own, `EventOf<typeof El, key>` is the event
that `on` hands it:

```ts
const onChange = (ev:EventOf<typeof Tabs, 'change'>) => {
    ev.detail.index    // number
}

tabs.on(Tabs.events.change, onChange)
```

For an event that is not declared with `withEvents`,
`TypedEvent<Target, Detail>` narrows `CustomEvent` to a specific `target` and
`detail`.

## Templates

[`render` and `renderList`](#microtagsrender) both take a `<template>`
element as their second argument. A
[`<template>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/template)
is a native HTML element that holds markup the browser parses but does not
render. Its contents are inert. Nothing inside paints, scripts do not run,
images and other resources do not load, and the nodes stay out of the
document until you clone them.

See [./example/ssr.ts, line 89](./example/ssr.ts#L89).

You write the markup for an item inside the template, and the
reconciler stamps out a copy per item by cloning `template.content`. The
template's first element child is the unit that gets cloned, so give each
template a single root element.

```html
<item-list>
    <ul></ul>
    <template>
        <li>
            <span class="name"></span>
            <span class="count"></span>
        </li>
    </template>
</item-list>
```

The component resolves the list and the template as refs, then calls
`renderList` from inside an effect so the list re-renders whenever the
data signal changes.

```ts
import { define } from 'microtags'
import { signal } from './signals.js'
import { renderList } from 'microtags/render'

type Item = { id:string; name:string; count:number }

define('item-list')
    .withRefs(r => ({
        list: r.one('ul'),
        row: r.one('template'),  // typed as HTMLTemplateElement
    }))
    .setup(ctx => {
        const items = signal<Item[]>([
            { id: 'a', name: 'Alice', count: 1 },
            { id: 'b', name: 'Bob', count: 2 },
        ])

        // Re-runs when items changes; only changed rows are touched.
        ctx.effect(() => {
            renderList(ctx.refs.list, ctx.refs.row, {
                data: items.value,
                key: item => item.id,
                update: (el, item) => {
                    el.querySelector('.name')!.textContent = item.name
                    el.querySelector('.count')!.textContent =
                        String(item.count)
                },
            })
        })
    })
```

Because the template lives in your HTML instead of a JavaScript string, each
render clones real DOM nodes rather than re-parsing HTML, and the `update`
callback function mutates the DOM through properties like `textContent`.
Nothing concatenates strings into markup, so there is no string-injection
XSS vector.


## Content Security Policy

Components and templates render in the browser on a page that enforces
[Trusted Types](https://developer.mozilla.org/en-US/docs/Web/API/Trusted_Types_API).
With only `require-trusted-types-for 'script'` there is nothing to set
up. If the page also lists the policy names it allows, add `microtags`:

```
Content-Security-Policy: require-trusted-types-for 'script'; trusted-types microtags
```

If the list leaves `microtags` out, a component or template that has to
render in the browser throws an error that starts with
`trusted-types microtags:`, followed by the browser's own message, and
nothing is rendered. A host's error is uncaught and shows in the
console; an error from `mount` reaches its caller. To fix it, add
`microtags` to the `trusted-types` directive of the page's policy.

The policy is created the first time microtags parses HTML, so a page
that only hydrates server markup does not need it, with one exception:
a template that holds a `raw()` value. `mount` parses that value to find
the nodes it covers in the server markup, so such a page has to allow
`microtags` too.

The policy returns its input unchanged and does not sanitize: escaping
is the job of the [`html` templater](#microtagshtm) and of your render
functions.

A page that loads two copies of microtags creates the policy twice. If
that page lists policy names, it also needs `'allow-duplicates'`:

```
trusted-types microtags 'allow-duplicates'
```

This does not cover a clientside mount through
[`microtags/preact`](#microtagspreact), where Preact writes the HTML
itself. See [ADR-018](./docs/adr/ADR-018-trusted-types-policy.md).

## XHTML Pages

Components and templates also render on a page served as
`application/xhtml+xml`, with nothing to set up. Render functions still
return HTML, not XML: `<br>`, a boolean attribute with no value, a bare
`&` and `&nbsp;` all work. Write tag names in lower case in `html`
templates, since an XHTML page does not change their case.

Mixed-case prop and attribute names, such as `maxLen` or `readOnly`,
work in render functions and `html` templates as they do on an HTML
page. In the markup of the page itself, server-rendered markup
included, the browser reads XML and keeps their case. A component finds
its declared props there either way, and a later change to the attribute
reaches the prop under either name, `maxLen` or `maxlen`. A built-in
attribute has to be lower case: `readonly`, not `readOnly`.

## Named Elements and Inherited Keys

Markup and scripts that you do not control can change what a component
finds on its page. Two such changes do not affect a render, and there is
nothing to set up:

- **Named elements do not hide `document` from microtags.** An element
  such as `<img name="importNode">` replaces `document.importNode` with
  that image. microtags does not read those members from the page's
  `document`, so an element that shadows one does not change a render.
- **Inherited keys are never props.** Some old libraries leave
  enumerable keys on `Object.prototype`. Such a key is not treated as a
  declared prop and is not written on a host tag, whatever its value,
  `null` included.

Two kinds of named element can still stop a render:

- A control inside a `<form>`, when the form is a `mount` container or
  part of a template. The control shadows a member of that form:
  `<input name="setAttribute">` replaces the form's `setAttribute`.
- An element named after a global that the browser does not have. In a
  browser without Trusted Types, a `name` or `id` of `trustedTypes`
  makes every client render throw.

Two kinds of inherited key are not supported. A page with an enumerable
key of either kind on `Object.prototype` can throw or render wrongly:

- `value`, `writable`, `get` or `set`. Every property descriptor written
  as an object literal inherits these, in microtags and in most other
  libraries.
- The name of an option that microtags reads from a plain object, such as
  `key` in an `html` template, or `reflect` and `inner` in `withProps`.
  This covers any option name, not only these three.

On a page with inherited keys, how you import the signals library matters
too. Passing a namespace import to `signals()`, as in
`import * as alien from 'alien-signals'`, makes esbuild add a helper to
your bundle that loops over inherited keys as well. The helper throws
before microtags runs. Named imports avoid it:

```ts
// signals.ts
import {
    signal as alienSignal,
    computed as alienComputed,
    effect as alienEffect,
    effectScope,
    setActiveSub,
    startBatch,
    endBatch,
} from 'alien-signals'
import { signals } from 'microtags/signals/alien'

export const {
    signal,
    computed,
    effect,
    batch,
    untracked,
} = signals({
    signal: alienSignal,
    computed: alienComputed,
    effect: alienEffect,
    effectScope,
    setActiveSub,
    startBatch,
    endBatch,
})
```

The CommonJS files that `require` loads work with a key that is already
there, as the ES modules do. The build tool entries, `microtags/build`,
`microtags/esbuild` and `microtags/vite`, do not: they load TypeScript,
which throws in the same way.

The rule for inherited keys does not cover
[`microtags/preact`](#microtagspreact), since Preact itself treats an
inherited key as a prop of every element.
[ADR-019](./docs/adr/ADR-019-supported-page-boundary.md) has the full
list of names and the reasons.


## Subpath Exports

### `microtags/context`

Cross-component context backed by signals. A provider shares a value
with everything nested inside it; a consumer reads the value from its nearest
provider ancestor and reacts when it changes.

`provide` seeds a signal the first time it runs and updates that same signal
on later calls, so re-providing inside an effect pushes changes to consumers.

```ts
import { define } from 'microtags'
import { signal } from './signals.js'
import { createContext, provide } from 'microtags/context'

const ThemeToken = createContext<string>()

// Provider: owns the theme and shares it with its descendants.
define('theme-provider')
    .withRefs(r => ({
        toggle: r.one('button'),
    }))
    .setup(ctx => {
        const theme = signal('light')

        // Share with descendants; remove the entry on disconnect.
        const cleanUp = provide(ctx.host, ThemeToken, theme.peek())
        ctx.onCleanup(cleanUp)

        // Re-provide on change. provide() updates the existing signal,
        // so consumers that read this value re-run.
        ctx.effect(() => {
            provide(ctx.host, ThemeToken, theme.value)
        })

        ctx.on(ctx.refs.toggle, 'click', () => {
            theme.value = theme.value === 'light' ?
                'dark' :
                'light'
        })
    })

// Consumer: reads the nearest provider's theme, reactively.
define('themed-card')
    .withContexts(() => ({
        theme: ThemeToken,
    }))
    .setup(ctx => {
        // Reading ctx.contexts.theme inside an effect subscribes to it,
        // so this re-runs whenever the provider toggles the value.
        ctx.effect(() => {
            ctx.host.dataset.theme = ctx.contexts.theme
        })
    })
```

```html
<theme-provider>
    <button>Toggle theme</button>
    <themed-card>Card A</themed-card>
    <themed-card>Card B</themed-card>
</theme-provider>
```

Both cards resolve to the same nearest `<theme-provider>`, so one click
updates both. `resolveContextSignal(element, token)` is the low-level lookup
those reads use under the hood; reach for it only when you need the provider
signal imperatively.

---

### `microtags/render`

```ts
import { render, renderList } from 'microtags/render'
```

A keyed reconciler for rendering lists and single items from a
`<template>`, with no virtual DOM and no diffing library.

Microtags' state is reactive. When a signal changes, you want the DOM to follow.
A way to do that for a list is to rebuild the markup on every change,
e.g. `container.innerHTML = items.map(toHTML).join('')`.

But rebuilding the markup on every change
**throws away and recreates every node on every update**, losing any DOM
state, like focus, text selection, scroll position, and the internal state of
elements like `<video>`, `<details>`, and `<iframe>`. It also re-parses HTML on
every pass, which creates a vector for string-concatenation XSS.

**This library exports a `renderList` and a `render` function**.
They diff against the live DOM. See
[example/render-demo.ts](./example/render-demo.ts) for a working example.

#### `renderList`

Each item is matched to an existing element by its `key` attribute, so nodes
are reused across renders rather than being recreated. Nodes whose keys
disappear from the data are removed, surviving nodes are moved into place
with the fewest DOM operations, and your `update` callback runs only for
items whose value actually changed (compared by identity). Focus state and other
DOM state survives a re-render, and changing one row touches only that row.

```ts
function renderList<T, E extends Element = Element> (
    container:Element,
    template:HTMLTemplateElement,
    options:{
        data:readonly T[];
        key:(item:T, index:number) => string|number;
        update:(el:E, item:T) => void;
    }
):void
```

##### `renderList` Example

The markup is the list container plus a `<template>` for one row:

```html
<ul></ul>
<template>
    <li>
        <span class="name"></span>
    </li>
</template>
```

Call `renderList` from inside an effect so it re-runs whenever the data
signal changes:

```ts
ctx.effect(() => {
    renderList(ctx.refs.list, ctx.refs.row, {
        data: items.value,
        key: item => item.id,
        update: (el, item) => {
            el.querySelector('.name')!.textContent = item.name
        },
    })
})
```

#### `render`

`render` is the same machinery for a single item. It keys on the template, so
repeated calls update the same element in place instead of replacing it.

```ts
function render<T, E extends Element = Element> (
    container:Element,
    template:HTMLTemplateElement,
    options?:{
        data?:T;
        update?:(el:E, item:T) => void;
    }
):void
```

##### `render` Example

The markup is a container plus a single-item `<template>`:

```html
<div class="item"></div>
<template>
    <div>
        <span></span>
    </div>
</template>
```

```ts
import { render } from 'microtags/render'

// Render a single item into the container from the <template>.
render(container, template, {
    data: item,
    update: (el, item) => {
        el.querySelector('span')!.textContent = item.name
    },
})
```

For a runnable version, see `example/render-demo.ts`. It keeps an editable
`<input>` in every row and a single item panel rendered with `render`, then
re-renders on a timer and reorders on demand to show that focus, caret, and
typed text survive: keyed nodes are reused and at most moved, never rebuilt.

---

### `microtags/util`

Helpers for reading raw attribute strings and running cleanup
functions. `withProps` uses these internally to coerce attribute values.
They are exported for when you need to read an attribute outside of the
prop layer.

```ts
import {
    coerceNumber,
    coerceString,
    coerceBoolean,
    coerceJson,
    runAll,
    toAttributes
} from 'microtags/util'
```

#### Coercion

Each coercion helper takes the raw `getAttribute` result -- a `string` or
`null` -- and returns a typed value. None of them throw.

```ts
function coerceNumber (raw:string | null):number
function coerceString (raw:string | null):string
function coerceBoolean (raw:string | null):boolean
function coerceJson<T = unknown> (raw:string | null):T | undefined
```

- `coerceNumber` -- `Number(raw)`, or `NaN` when the attribute is absent
  or cannot be parsed.
- `coerceString` -- the value as-is; a missing attribute (`null`) becomes
  the empty string `''`.
- `coerceBoolean` -- presence-based, matching the HTML boolean-attribute
  convention: absent (`null`) is `false`, present is `true`, including the
  empty string from `disabled=""`.
- `coerceJson` -- `JSON.parse(raw)`, or `undefined` when the attribute is
  absent or not valid JSON. Pass a type parameter to annotate the result.

#### `runAll`

Runs every function in the array, even if some throw. After all have run
it re-throws the first error encountered, so one failing teardown cannot
skip the rest. A `Cleanup` is a no-argument teardown function, `() => void`.

```ts
function runAll (fns:Cleanup[]):void
```

#### `toAttributes`

Transform an object into an HTML attributes string. The object should be
like `{ attributeName: value }`. Handles boolean values by adding a string, eg
`{ disabled: true }` = `<button disabled>`. Arrays are converted to a list in
quotes, eg `{ class: ['abc', 'def'] }` = `<div class="abc def">`

Every value is escaped (`<`, `>`, `&`, `"`, `'`), so pass it unescaped. A
name that is not a valid attribute name is skipped, and so is a name that
starts with `on`, in any letter case. This includes `onclick`, and also a
name such as `only`.

```ts
type Attrs = Record<
    string,
    undefined|null|string|number|boolean|(string|number)[]
>

/**
 * Transform an object into an HTML attributes string. The object should be
 * like `{ attributeName: value }`. Values are escaped. A name that is not
 * a valid attribute name, or that starts with `on` in any letter case, is
 * skipped.
 *
 * @param {Attrs} attrs An object for the attributes.
 * @returns {string} A string suitable for use as HTML attributes.
 */
function toAttributes (attrs:Attrs):string
```

### `microtags/htm`

A tagged-template string renderer that will expand any microtags
instances if finds. Exports `html`, `h`, `raw`, and the `Markup` type.
`html`, `h`, and `raw` return `Markup`, not a string. Convert it with
`String(m)` where a string is required, for example `innerHTML`. In the
browser the same import resolves to a build that also exports `mount`;
see [ADR-007](./docs/adr/ADR-007-client-templater.md).

```ts
import { html, raw } from 'microtags/htm'
import { MyCounter } from './components.js'

const page = html`<div>
    <${MyCounter} start=${5}>
        <p>Extra children</p>
    </${MyCounter}>
    ${raw('<b>trusted markup</b>')}
</div>`
```

When `html` meets a microtags element class, it splits props from
passthrough attributes using the class's static `props` list, joins
children into one string, and calls the static `render`. Plain string
tag names emit ordinary HTML.

`h(type, props, ...children)` is the function `html` is built on. Call it
directly to build markup without a template. A string child is text, so
it is escaped. To write a string of HTML as markup, wrap it in `raw()`:

```ts
h('p', null, '<em>x</em>')       // <p>&lt;em&gt;x&lt;/em&gt;</p>
h('p', null, raw('<em>x</em>'))  // <p><em>x</em></p>
```

The server build throws for a tag name that does not start with an ASCII
letter, or that holds whitespace, `/` or `>`, and the error names the tag.
In the browser, `mount` throws for a name that would reshape the tag, with
the browser's own message.

**Escaping.** Every interpolated string is escaped (`<`, `>`, `&`, `"`,
`'`). In child position, any other value that is not markup, such as a
number, is turned into a string and escaped the same way. `null`,
`undefined` and `false` write nothing. The output of `html`, `h`, `raw()`
and components is trusted and never re-escaped. Static template text is
trusted.

**Arrays.** Array children (from `.map()`) are flattened automatically,
at any depth. Each string in them is escaped, and so is each string in an
array that a signal or function returns.

**Objects.** A plain object in a hole is text, on the server and in the
browser, whatever keys it has. Data from JSON never becomes an element:
only `html`, `h` and `raw()` make markup.

**Void elements.** Write void tags in the self-closing form, like
`<br />`, `<img src="x" />`, and `<input value=${v} />`. The output has
no closing tag and no trailing slash, eg `<br>`. The `htm` parser does
not know which tags are void, so an unclosed `<br>` would be treated
as an open tag and swallow the content after it. Instead of dropping
that content, the templater throws, on the server and in the browser,
and the error names the tag and its self-closing form.

**Custom elements.** A component tag always gets a closing tag in the
output, eg `<my-counter start="5">...</my-counter>`, because HTML has no
self-closing custom elements. In a template, close a component with
`</${MyComponent}>` or with the `htm` shorthand `<//>`, which closes
the nearest open tag without repeating its name.

**Signals and functions in holes.** A signal, or a function (a thunk),
may sit in a child, attribute or component prop hole. The server reads it
once. In the browser, `mount` updates the DOM, or the component's prop,
when what it reads changes. A prop bound this way is read-only inside the
component. An `on*` function is an event listener. To pass a function as
the value of a component prop, return it from a thunk, `${() => format}`.

**Disposing a mount.** `mount` returns a function that stops the updates
and removes the listeners, and leaves the DOM in place:

```ts
const dispose = mount(el, html`<${MyCounter} start=${count} />`)
dispose()
```

It also unbinds every component prop that the mount bound to a signal or a
function. The prop keeps its last value and is an unbound prop from then
on: it follows its attribute, and the component can write it. As it is
unbound, effects that read the prop run again, with that last value. If one
throws, the other props are still unbound, and then dispose throws its
error. A component that a signal or function in child position stops
returning is unbound in the same way.

The mount knows only the bindings it made. If other code binds a signal to
the same prop after the mount, by assigning to the prop or with
[`bindProp`](#bindprop), dispose replaces that binding with the current
value.

**Declared events.** On a component that declared its events with
[`withEvents`](#builderwitheventsfn), `on<key>` listens for the declared
event:

```ts
const Counter = define('x-counter')
    .withEvents(e => ({ increment: e() }))
    .render(() => html`<button>Add</button>`)
    .setup(ctx => {
        ctx.on(ctx.host, 'click', () => {
            ctx.emit(ctx.events.increment)
        })
    })

// listens for 'x-counter:increment'
mount(el, html`<${Counter} onincrement=${() => { count.value++ }} />`)
```

The rest of the prop name must be the key exactly, including its case: a
key `valueChanged` needs `onvalueChanged`. For any other name, and on a
plain element, `on<name>` listens for the event called `<name>`. A
component that declares `click` therefore takes `onclick` away from the
native click on its hosts; use `addEventListener` there to hear the
native event. The server drops all of these props.

#### What escaping does not cover

Escaping keeps an interpolated string from becoming markup. It does not
make every value safe in every place it can go.

**URL schemes.** Attribute escaping keeps a value inside its quotes,
but `href=${url}` with `url` set to `javascript:alert(1)` is still a
working link. The same goes for `src`, `action`, `formaction`, and
other attributes that take a URL. Check the scheme yourself (for
example, allow only `http:`, `https:` and `mailto:`) before a URL from
user data reaches the template.

**`<script>` and `<style>`.** HTML escaping is the wrong encoding inside
these elements. The browser does not decode entities there, so an
escaped value comes out mangled, and HTML escaping does not stop a
value from breaking out of a JavaScript string or a CSS rule. Do not
interpolate user data into them. To pass data to a script, serialize it
as JSON in a `<script type="application/json">` and escape `<` in the
JSON, the way the hydration example's state script does.

**`raw`.** `raw()` skips escaping by construction. Pass it only markup
you wrote or trust, never user data.

**Attribute names.** Escaping covers values, not names. A name must
start with a letter, `_` or `:`, followed by letters, digits, `-`,
`_`, `:` or `.`. Any other name, for example a key from a spread of
user data such as `x" onload="...`, is skipped without an error, on the
server, in the browser, and on a component's host tag. Valid keys in the
same spread are still written.

A name that starts with `on`, in any letter case, is never written as an
attribute. It binds a listener when its value is a function, and any other
value, a signal included, is skipped without an error. So a spread of user
data cannot write an event handler such as `onerror`. The templater cannot
tell a spread key from a typed one, so an `onclick="go()"` typed in the
template is skipped too, and so is a name such as `only`. The declared
props of a component are not affected.

**Void elements.** A void element with children throws instead of
rendering, on the server and in the browser. Write void tags in the
self-closing form, `<input />`, so an unclosed tag cannot swallow the
markup after it.

---

### `microtags/render-support`

The host-tag builder, prop serializers and attribute escaping that a
component's static `render` and `renderParts` use. Import it for its
side effect:

```ts
import 'microtags/render-support'
```

It is separate from core so that a client bundle with every
`.render` link stripped leaves this code out. The `microtags/htm`
templater imports it already, and the [`microtags/build`](#microtagsbuild)
transform adds it to any module where it keeps a `.render` link, so
only code that calls a `render` or `renderParts` static without
either needs this import. See
[ADR-009](./docs/adr/ADR-009-server-render-support-through-render-link.md).

---

### `microtags/wildcard`

Support for [`host.on('*', handler)`](#wildcard-listeners). Import it once on
the page, for its side effect, before the first `on('*')`:

```ts
import 'microtags/wildcard'
```

It is separate from core so that a page without wildcard listeners does not
download [`mitt`](https://github.com/developit/mitt), which holds the handlers.
The same import works with `microtags` and `microtags/generic`. The
[no-build bundles](#import-map) already include it. See
[ADR-020](./docs/adr/ADR-020-declared-events.md).

---

### `microtags/preact`

Use a microtags component inside a Preact app, rendered on the server
and hydrated in the browser, or rendered clientside-only.
`toPreact(El, { events })` takes an element class and returns a Preact component
that renders the host tag. Preact owns the host and its attributes, and the
element owns the host's children. See
[ADR-010](./docs/adr/ADR-010-preact-adapter-ownership-split.md).

The component takes the element's declared props (typed from the class),
one callback prop per entry in `events`, and `class`, `id`,
`aria-*` and `data-*` props, which pass through to the host. A declared
prop takes a value or a [signal](#signals) of it.

**Server render, then hydrate.** On the server, the adapter fills the
host with the component's own markup, so `renderToString` gives the
same HTML as the component's `render` static. Server code must import
a variant of the component that keeps its `.render` link; a class with
no render link throws an error naming its tag.

```ts
import { toPreact } from 'microtags/preact'
import { NumberInput } from './number-input.js'  // the microtags web component

// callback prop name -> DOM event name
export const PreactNumberInput = toPreact(NumberInput, {
    // declared with `withEvents`; the name is 'number-input:change'
    events: { onChange: NumberInput.events.change },
})
```

#### `events` argument

The `events` option maps a Preact-style callback prop to the DOM event the web
component emits. Preact code doesn't usually listen for custom DOM events,
and a name with a colon and a hyphen doesn't work well as a JSX prop.
So the adapter gives you a normal-looking callback prop instead.

Read the name of an event declared with
[`withEvents`](#builderwitheventsfn) from the class, as above. The `events`
static is there on the server too. Any other DOM event name works as a
plain string.

```ts
// server
import { h } from 'preact'
import { renderToString } from 'preact-render-to-string'

const body = renderToString(h(App, null))
```

#### Hydration with Preact

```ts
// browser
import { h, hydrate } from 'preact'

hydrate(h(App, null), document.getElementById('root')!)
```

In `App`, use the component like any other:

```ts
h(PreactNumberInput, {
    min: 1,
    class: 'qty',
    onChange: (ev:CustomEvent) => setQty(ev.detail),
})
```

In the browser, the host gets a `dangerouslySetInnerHTML` that never
changes once the host is in the document. While hydrating, Preact
leaves that element's children alone, so the element adopts the server
markup. Later renders never write `innerHTML` either. Declared props
reach the element as properties, including after `hydrate`, where
Preact itself sets no data props: the adapter assigns them once the host is
committed, so a prop-only value or an object arrives too.

#### Clientside rendering with Preact

With no server markup, call Preact's `render` function.
On that first render the adapter fills the host with the component's
inner HTML from its `renderParts` static, before the element connects,
so the element finds its markup and refs. This needs the variant of
the component that keeps its render link, with
[`microtags/render-support`](#microtagsrender-support) loaded (the
build transform imports it for a kept render link). A component whose
render link was stripped mounts as an empty host, and core does not
render it, so an `r.one` ref throws the
[missing-refs error](#empty-hosts).

```ts
import { h, render } from 'preact'

render(h(PreactNumberInput, { min: 1 }), document.body)
```

**Two builds.** The import resolves by export condition, the same way
as [`microtags/htm`](#microtagshtm). The `browser` condition selects a
build that contains no render code. The default build, for Node and
SSR, imports [`microtags/render-support`](#microtagsrender-support).

**Peer dependency.** `preact` is an optional peer dependency. Install
it yourself. Only `microtags/preact` imports it.

**Text children.** `<Button>Save {n}</Button>` works. A child is a
string, a number, or an array of them; `null`, `undefined` and booleans
render nothing. The adapter joins the text, escapes `&`, `<` and `>`,
and passes it to the render function as `children`, on the server and
on a clientside mount. While hydrating, the text is already in the
server markup and stays. The text is fixed once the host is committed:
a later render with different text throws, naming the tag. For a label
that changes, use a declared prop. A vnode child is a type error, and
the adapter throws. See
[ADR-017](./docs/adr/ADR-017-preact-text-children.md).

**Props before definition.** If the element is not defined yet when
Preact first sets a prop, the element has no property by that name, so
Preact sets an attribute instead. The component reads its declared
props from attributes when it connects, so a value that survives
conversion to an attribute string still arrives. The adapter does not work around this.

**Other host renderers.** The adapter is built on the
[`renderParts`](#builderrenderfn-options) static, which returns the
host tag, its serialized attributes and its inner HTML separately. An
adapter for another framework can build on the same parts.

#### Preact signals as props

To drive a component with the app's own `@preact/signals`, run
microtags on the Preact [signal engine](#generic-entries): register it
with `signals(preact)` first, and import `define` in the component
module from `microtags/generic`. Then pass a signal straight to a
declared prop. The component's effects re-run when the app writes it.
A client-only `render`, as below, needs the component's render link
and [`microtags/render-support`](#microtagsrender-support). When the
build transform runs on the component, give its `.render()`
`{ client: true }` so the link is kept; the transform then adds the
support import. Without the transform, import it by hand. A `hydrate` over
server markup does not.

```ts
import './signals.js'  // calls signals(preact), see "Generic entries"
import 'microtags/render-support'  // the client-only render needs it
import { h, render } from 'preact'
import { signal } from '@preact/signals'
import { PreactNumberInput } from './preact-number-input.js'

const min = signal(1)
render(h(PreactNumberInput, { min }), document.body)
min.value = 5  // the component sees 5
```

On the default entries, which run on alien-signals, a Preact signal in
a prop is read once and does not update the component.

---

### `microtags/build`

Node-only. Strips [`.render()`](#builderrenderfn-options) calls from
define chains so the client bundle contains only hydration code.
Requires `typescript` as a peer dependency.

```ts
import { transform } from 'microtags/build'

const result = transform(source, {
    keep: ['my-notice'],   // keep these tags' render in the bundle
    cascade: true,         // dead-import removal, default false
    filename: 'app.ts',    // shown in warnings
})

console.log(result.code)
for (const w of result.warnings) {
    console.warn(`${w.file}:${w.line} ${w.message}`)
}
```

**Strip rule:** a `.render(...)` call is removed when it is a link in a
call chain rooted at a `define(...)` call imported from `microtags` or
`microtags/generic`, with import aliases tracked. Nothing else named `render` is touched.

**Keep rule (union):** the call is kept when its options argument is an
object literal containing `client: true`, or when the string literal
passed to `define` is listed in `keep`.

**Output fidelity:** removed spans are replaced with the same number of
newlines. Every other byte is unchanged, apart from the support import
below. TS in, TS out.

**Support import:** when a module keeps at least one `.render` link,
the transform appends `import 'microtags/render-support'` after the
last line, unless the module already imports it, so kept components
can render in the browser. A module where every link was stripped gets
no such import, and a bundle with no kept link and no templater import
contains none of the server render code. A bundler config that aliases
`microtags` to source should alias `microtags/render-support` too.

**Unsupported:** `const b = define('x'); b.render(fn)` -- the
non-chained form is not matched and is left unchanged.

**`client: true` detection:** only an object literal is recognised. A
variable or spread in the options position is not.

**Type gap:** `MicrotagElementClass` declares `render` and `props` as
always present. After stripping, `render` is `undefined` at runtime.

**Warnings** (each with file and line):

| Kind | Meaning |
|------|---------|
| `outside-chain` | `.render(` call not in a define chain |
| `stripped-static` | `X.render(` after X's render was stripped |
| `non-literal-tag` | `define(variable)` with `keep` set |

---

### `microtags/esbuild`

Node-only esbuild plugin that calls [`transform`](#microtagsbuild) on
every matching file during the build.

```ts
import { microtags } from 'microtags/esbuild'

// in your esbuild config
plugins: [
    microtags({
        cascade: true,
        keep: ['my-notice'],
    }),
]
```

The plugin accepts the same options as `transform` plus a file `filter`.
Warnings are forwarded to esbuild's warning channel.

---

### `microtags/vite`

Node-only Vite plugin, same interface as the
[esbuild plugin](#microtagsesbuild).

```ts
import { microtags } from 'microtags/vite'

// in vite.config.ts
plugins: [
    microtags({
        cascade: true,
        keep: ['my-notice'],
    }),
]
```

---

### `microbuild`

CLI for stripping `.render()` calls outside a bundler.

```sh
# stdin/stdout -- one file
cat src/counter.ts | microbuild --cascade > dist/counter.ts

# glob mode -- requires --outdir
microbuild 'src/**/*.ts' --outdir dist --cascade --keep my-notice
```

`--keep` is repeatable and accepts comma-separated tag names. `--root`
sets the base for output paths (defaults to the current directory).
Files are never rewritten in place.

stdin mode transforms one file only. A multi-file app should use the
[esbuild](#microtagsesbuild) or [vite](#microtagsvite) plugin, or
glob mode.

---

### `client:true` vs `--keep`

Both prevent [`microbuild`](#microbuild) from stripping a component's
`.render()` call, but they work at different levels:

- **`{ client: true }`** is set in source, in the `.render()` options.
  Use it for components that must render themselves in the browser --
  for example, a notice inserted dynamically after page load. The
  decision travels with the component and applies in every build.

- **`--keep tag-name`** (or the `keep` option in the plugin) is set at
  build time. Use it to override stripping for specific tags without
  changing source, for example during development or in a build
  variant that needs client rendering.

Both can be combined. A component is kept when either condition is met
(union semantics).

---

## Differences from `nanotags`

### Reactivity primitive

`nanotags` uses `nanostores` atoms; `microtags` uses
[signals](#signals).

| nanotags (nanostores) | microtags |
|---|---|
| `$count = atom(0)` | `const count = signal(0)` |
| `$count.get()` | `count.value` |
| `$count.set(1)` | `count.value = 1` |
| `ctx.props.$count` (store) | `ctx.props.count` (signal) |

Props declared with `withProps` are signals. There is no `$` prefix convention;
all prop names are plain identifiers.

### Effects + Subscriptions

In `nanotags`, `ctx.effect` takes the store(s) to watch
explicitly and hands the value to the callback:

```ts
// nanotags
ctx.effect(ctx.props.$count, count => {
    ctx.refs.display.textContent = String(count)
})
```

In `microtags`, `ctx.effect` takes a zero-argument function and tracks whichever
signals are read inside it:

```ts
// microtags
ctx.effect(() => {
    ctx.refs.display.textContent = String(ctx.props.count.value)
})
```

The read operation in `ctx.effect` subscribes to the signal, and runs on
any signal change. A read inside an effect that you do *not* want to track has
to go through `peek()` or [`untracked`](#signals).
In nanotags `.get()` never subscribes, so there is no equivalent.

### Refs: `r.all` instead of `r.many`

The multi-element ref is `r.all()` in `microtags` and `r.many()` in `nanotags`.
The empty-match behavior also differs: `r.all()` returns an empty array when
nothing matches, whereas nanotags' `r.many()` throws. `r.one()` throws on a
missing element in both.


### Context API

The context API is shaped differently. See
[`microtags/context`](#microtagscontext).

| nanotags | microtags |
|---|---|
| `createContext<T>('name')` | `createContext<T>()`, no name |
| `token.provide(ctx, value)` | `provide(ctx.host, token, value)`, standalone, returns a cleanup |
| `withContexts({ theme: token })` | `withContexts(() => ({ theme: token }))`, a function |
| `token.consume(ctx, cb)` | `ctx.consume(token)`, returns value-or-`undefined` |

### Props

| nanotags | microtags |
|---|---|
| `p.json(schema, default)`, hydrated from a `<script type="application/json">` tag, not an attribute | `p.json<T>()`, type-only, parsed from the observed attribute |
| custom schema passed directly as the prop def | wrap it in `p.schema(validator)` |
| property-only via `{ schema, attribute: false }` | `p.prop(initial)` |
| nullable fallback `p.string(null)` | no null-fallback argument; a failed `p.schema` falls back to `undefined` |

### Not ported

These nanotags APIs have no microtags equivalent:

- `ctx.getElement` / `ctx.getElements` -- declare refs with `withRefs`, or
  call `ctx.host.querySelector` directly.
- The `define(name, setupFn)` two-argument shorthand -- always use the
  builder chain ending in `.setup()`.

### Additions / New Features

* Serverside-compatible API -- see [serverside example](#serverside-example) --
  we expose `.TAG` and `.refs` on your component, which can be imported in a
  server environment.
