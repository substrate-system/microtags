// Page-side case recording, shared by the fixtures' scripts. No Node
// globals here.

/** A node as plain data, so pages can be compared with each other. */
export interface Snap {
    type:number
    name:string|null
    ns:string|null
    attrs:[string, string][]
    text:string|null
    kids:Snap[]
}

export interface CaseResult {
    name:string
    ok:boolean
    /** Why the case failed, if it threw. */
    error?:string
    snapshot:Snap[]
}

export interface EnvWindow {
    __ENV_RESULTS__?:CaseResult[]
    /** One line per violation event, filled by the runner. */
    __ENV_VIOLATIONS__?:string[]
}

function snap (parent:Node):Snap[] {
    return Array.from(parent.childNodes, n => {
        const el = n instanceof Element ? n : null
        return {
            type: n.nodeType,
            name: el && el.localName,
            ns: el && el.namespaceURI,
            attrs: Array.from(
                el?.attributes ?? [],
                (a):[string, string] => [a.name, a.value]
            ).sort(([a], [b]) => a < b ? -1 : 1),
            text: n.nodeValue,
            kids: snap(n),
        }
    })
}

const results:CaseResult[] = []

/** Run one case: `fn` returns if it holds, `root` is snapshotted. */
export function check (name:string, root:Element, fn:() => boolean) {
    const res:CaseResult = { name, ok: false, snapshot: [] }
    try {
        res.ok = fn()
    } catch (err) {
        res.error = String(err)
    }
    res.snapshot = snap(root)
    results.push(res)
}

/** Hand the results to the runner. Call it last. */
export function finish () {
    // Violation events are queued as tasks, so let them arrive first.
    setTimeout(() => {
        (window as EnvWindow).__ENV_RESULTS__ = results
    })
}
