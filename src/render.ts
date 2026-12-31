const elementData = new WeakMap<Element, unknown>()
const elementKeys = new WeakMap<Element, string | number>()

/**
 * Render a keyed list into `container` by cloning `template`. Elements
 * are matched to items by key: an existing element is kept and moved
 * into place, a new key clones the template's first element child, and
 * elements whose key is gone are removed. `update` runs for a new
 * element, and for a kept one only when its item changed (by identity).
 *
 * @param container The parent element of the list.
 * @param template Its content's first element child is the item.
 * @param options `data` is the items, `key` returns a stable key for
 * an item, and `update` fills an element from its item.
 */
export function renderList<T, E extends Element = Element> (
    container:Element,
    template:HTMLTemplateElement,
    options:{
        data:readonly T[];
        key:(item:T, index:number) => string|number;
        update:(el:E, item:T) => void;
    }
):void {
    const { data, key: getKey, update } = options
    const existingByKey = new Map<string | number, E>()

    for (const child of Array.from(container.children)) {
        const key = elementKeys.get(child)
        if (key !== undefined) existingByKey.set(key, child as E)
    }

    const dataKeys = new Set(data.map(getKey))

    for (const child of Array.from(container.children)) {
        const key = elementKeys.get(child)
        if (key === undefined || !dataKeys.has(key)) {
            child.remove()
            elementKeys.delete(child)
            elementData.delete(child)
        }
    }

    let prev:E | null = null
    for (let i = 0; i < data.length; i++) {
        const item = data[i]
        const key = getKey(item, i)
        let el = existingByKey.get(key)

        if (!el) {
            el = (template.content.cloneNode(true) as Element)
                .firstElementChild as E
            elementKeys.set(el, key)
        }

        // a new element has no recorded item, which reads as `undefined`
        if (elementData.get(el) !== item || !existingByKey.has(key)) {
            update(el, item)
            elementData.set(el, item)
        }

        const expected = prev ?
            prev.nextElementSibling :
            container.firstElementChild

        if (el !== expected) {
            if (prev) prev.after(el)
            else container.prepend(el)
        }

        prev = el
    }
}

let _tplCounter = 0
const tplIds = new WeakMap<HTMLTemplateElement, number>()

/**
 * Render a single item into `container` by cloning `template` once.
 * Later calls with the same template reuse the element, running
 * `update` again only when `data` changed (by identity).
 *
 * @param container The element to render into.
 * @param template Its content's first element child is cloned.
 * @param options `data` is the item; `update` fills the element.
 */
export function render<T, E extends Element = Element> (
    container:Element,
    template:HTMLTemplateElement,
    options?:{
        data?:T;
        update?:(el:E, item:T) => void;
    }
):void {
    renderList<T, E>(container, template, {
        data: [
            options !== undefined && 'data' in options ?
                options.data as T :
                {} as T
        ],
        key: () => {
            let id = tplIds.get(template)
            if (id === undefined) {
                id = _tplCounter++
                tplIds.set(template, id)
            }
            return id
        },
        update: options?.update ?? (() => {}),
    })
}
