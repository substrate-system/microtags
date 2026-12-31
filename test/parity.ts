import { define } from '../src/index.js'
import { signal } from './engine.js'

// The server/browser parity contract for attributes and children. Each
// case renders the same markup input with a templater and expects the
// same HTML. Static text in a case holds no entities or markup
// characters, since the browser shows it literally. The SSR
// suite runs it against the server `html`; the browser suite runs it
// against the browser `html` and compares the two outputs.

export type Templater = (
    strings:TemplateStringsArray,
    ...values:unknown[]
) => { toString():string }

export interface ParityCase {
    name:string;
    input:(html:Templater) => { toString():string };
    expected:string;
}

// A host with one declared prop that renders its children as is, so it
// behaves the same under either templater.
export const ParityHost = define('parity-host')
    .withProps(p => ({ label: p.string() }))
    .render(({ children }) => children)
    .setup(() => {})

const Host = ParityHost

/**
 * Remove region and children markers. Only the server emits them.
 */
export function stripMarkers (s:string):string {
    return s.replace(/<!--\[c?-->|<!--\]-->/g, '')
}

export const parityCases:ParityCase[] = [
    {
        name: 'plain attribute with &',
        input: html => html`<a href=${'/x?a=1&b=2'}>x</a>`,
        expected: '<a href="/x?a=1&amp;b=2">x</a>',
    },
    {
        name: 'plain attribute with quotes',
        input: html => html`<p title=${'say "hi" \'yo\''}></p>`,
        expected: '<p title="say &quot;hi&quot; &#39;yo&#39;"></p>',
    },
    {
        name: 'plain attribute with <',
        input: html => html`<p title=${'a<b>c'}></p>`,
        expected: '<p title="a&lt;b&gt;c"></p>',
    },
    {
        name: 'plain attribute from a function',
        input: html => html`<p title=${() => 'a&b'}></p>`,
        expected: '<p title="a&amp;b"></p>',
    },
    {
        name: 'plain attribute with a number',
        input: html => html`<p data-n=${0}></p>`,
        expected: '<p data-n="0"></p>',
    },
    {
        name: 'plain attributes true, false, null, undefined',
        input: html => html`<p
            a=${true} b=${false} c=${null} d=${undefined}
        ></p>`,
        expected: '<p a></p>',
    },
    {
        name: 'host attribute with &',
        input: html => html`<${Host} data-x=${'/x?a=1&b=2'} />`,
        expected: '<parity-host data-x="/x?a=1&amp;b=2"></parity-host>',
    },
    {
        name: 'host attribute with quotes',
        input: html => html`<${Host} data-x=${'say "hi" \'yo\''} />`,
        expected: '<parity-host data-x="say &quot;hi&quot; ' +
            '&#39;yo&#39;"></parity-host>',
    },
    {
        name: 'host attribute with <',
        input: html => html`<${Host} data-x=${'a<b>c'} />`,
        expected: '<parity-host data-x="a&lt;b&gt;c"></parity-host>',
    },
    {
        name: 'host attribute from a function',
        input: html => html`<${Host} data-x=${() => 'a&b'} />`,
        expected: '<parity-host data-x="a&amp;b"></parity-host>',
    },
    {
        name: 'host attribute with a number',
        input: html => html`<${Host} data-n=${0} />`,
        expected: '<parity-host data-n="0"></parity-host>',
    },
    {
        name: 'host attributes true, false, null, undefined',
        input: html => html`<${Host}
            a=${true} b=${false} c=${null} d=${undefined}
        />`,
        expected: '<parity-host a></parity-host>',
    },
    {
        name: 'host declared prop with & and <',
        input: html => html`<${Host} label=${'a&b<c'} />`,
        expected: '<parity-host label="a&amp;b&lt;c"></parity-host>',
    },
    {
        name: 'string on attribute from a spread',
        input: html => html`<img ...${{ onerror: 'go()', alt: 'x' }} />`,
        expected: '<img alt="x">',
    },
    {
        name: 'string on attribute in mixed case',
        input: html => html`<img
            ...${{ OnError: 'go()', ONLOAD: true, oNclick: 1, alt: 'x' }}
        />`,
        expected: '<img alt="x">',
    },
    {
        name: 'string on attributes of a host',
        input: html => html`<${Host}
            ...${{ onclick: 'go()', OnError: 'go()', 'data-on': 'x' }}
        />`,
        expected: '<parity-host data-on="x"></parity-host>',
    },
    {
        name: 'signal in an on attribute',
        input: html => html`<p onclick=${signal('go()')}><${Host}
            onclick=${signal('go()')} /></p>`,
        expected: '<p><parity-host></parity-host></p>',
    },
    {
        name: 'function in an on attribute, in any case',
        input: html => html`<p onclick=${() => 'go()'}
            OnClick=${() => 'go()'}><${Host} onclick=${() => 'go()'}
            OnClick=${() => 'go()'} /></p>`,
        expected: '<p><parity-host></parity-host></p>',
    },
    {
        name: 'non-prop attribute named only',
        input: html => html`<${Host} only="a" label="b"><p only="a"></p><//>`,
        expected: '<parity-host label="b"><p></p></parity-host>',
    },
    {
        name: 'signal in a child hole',
        input: html => html`<p>${signal('a&b<c')}</p>`,
        expected: '<p>a&amp;b&lt;c</p>',
    },
    {
        name: 'signal in an attribute hole',
        input: html => html`<p title=${signal('a&b"c')}></p>`,
        expected: '<p title="a&amp;b&quot;c"></p>',
    },
    {
        name: 'signal in a host attribute and declared prop',
        input: html => html`<${Host}
            label=${signal('a&b')} data-x=${signal('<')} />`,
        expected: '<parity-host label="a&amp;b" ' +
            'data-x="&lt;"></parity-host>',
    },
    {
        name: 'nested markup',
        input: html => html`<p>${
            html`<em title=${'a&b'}>${'x<y'}</em>`
        }</p>`,
        expected: '<p><em title="a&amp;b">x&lt;y</em></p>',
    },
    {
        name: 'nested markup as host children',
        input: html => html`<${Host} data-x=${'"'}>${
            html`<b title=${'a&b'}>${'&'}</b>`
        }</${Host}>`,
        expected: '<parity-host data-x="&quot;">' +
            '<b title="a&amp;b">&amp;</b></parity-host>',
    },
    {
        name: 'array of strings in a child hole',
        input: html => html`<p>${['<em>x</em>', 'a&b', '"\'']}</p>`,
        expected: '<p>&lt;em&gt;x&lt;/em&gt;a&amp;b&quot;&#39;</p>',
    },
    {
        name: 'nested array in a child hole',
        input: html => html`<p>${['<a', ['<b', ['<c']]]}</p>`,
        expected: '<p>&lt;a&lt;b&lt;c</p>',
    },
    {
        name: 'function that returns a nested array',
        input: html => html`<p>${() => ['<a', ['<b', ['<c']]]}</p>`,
        expected: '<p>&lt;a&lt;b&lt;c</p>',
    },
    {
        name: 'signal that holds a nested array',
        input: html => html`<p>${signal(['<a', ['<b', ['<c']]])}</p>`,
        expected: '<p>&lt;a&lt;b&lt;c</p>',
    },
    {
        name: 'array of strings as host children',
        input: html => html`<${Host}>${['<a', ['<b']]}</${Host}>`,
        expected: '<parity-host>&lt;a&lt;b</parity-host>',
    },
    {
        name: 'markup beside strings in a nested array',
        input: html => html`<p>${[html`<b>${'&'}</b>`, ['<']]}</p>`,
        expected: '<p><b>&amp;</b>&lt;</p>',
    },
    {
        name: 'null, undefined, false and a number in an array',
        input: html => html`<p>${[null, undefined, false, 0]}</p>`,
        expected: '<p>0</p>',
    },
    {
        name: 'plain object in a child hole',
        input: html => html`<p>${{ a: 1 }}</p>`,
        expected: '<p>[object Object]</p>',
    },
    {
        name: 'object with the keys of a node description',
        input: html => html`<p>${{ t: 'img', p: { src: 'x' }, c: [] }}</p>`,
        expected: '<p>[object Object]</p>',
    },
    {
        name: 'object with p and c keys but no t key',
        input: html => html`<p>${{ p: { key: 'k' }, c: ['x'] }}</p>`,
        expected: '<p>[object Object]</p>',
    },
    {
        name: 'object whose string form holds markup characters',
        input: html => html`<p>${{ toString: () => '<em>x</em>' }}</p>`,
        expected: '<p>&lt;em&gt;x&lt;/em&gt;</p>',
    },
]
