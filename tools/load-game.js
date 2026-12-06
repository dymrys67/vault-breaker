// Loads the real game script out of index.html into a sandbox, so tests and
// the balance sim run against the shipping code (not a copy).
//   const g = loadGame();  g.run('state.credits')  ->  0
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const DEFAULT_HTML = path.join(__dirname, '..', 'index.html');

function extractScript(html) {
    // The game is the last inline <script> (no src=) in the page.
    const re = /<script>([\s\S]*?)<\/script>/g;
    let m, last = null;
    while ((m = re.exec(html))) last = m[1];
    if (!last) throw new Error('No inline game script found');
    // Don't boot the UI: drop the final "init();" call.
    const i = last.lastIndexOf('init();');
    return i >= 0 ? last.slice(0, i) + last.slice(i + 'init();'.length) : last;
}

// An element that accepts anything the UI code does to it.
function stubElement() {
    const el = {
        style: { setProperty() {} }, dataset: {}, innerHTML: '', innerText: '', textContent: '', value: '',
        classList: { _s: new Set(), add(...c) { c.forEach(x => this._s.add(x)); }, remove(...c) { c.forEach(x => this._s.delete(x)); },
                     toggle(c, on) { const want = on === undefined ? !this._s.has(c) : on; want ? this._s.add(c) : this._s.delete(c); return want; },
                     contains(c) { return this._s.has(c); } },
        addEventListener() {}, removeEventListener() {}, appendChild(c) { return c; }, removeChild() {}, remove() {},
        querySelector() { return stubElement(); }, querySelectorAll() { return []; },
        getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100 }; },
        animate() { return { finished: Promise.resolve(), cancel() {} }; },
        focus() {}, click() {}, setAttribute() {}, getAttribute() { return null; },
        offsetWidth: 100, offsetHeight: 100, clientWidth: 100, clientHeight: 100, children: []
    };
    return el;
}

function loadGame(htmlPath = DEFAULT_HTML) {
    const code = extractScript(fs.readFileSync(htmlPath, 'utf8'));
    const store = new Map();
    const elements = new Map();
    const document = {
        getElementById(id) { if (!elements.has(id)) elements.set(id, stubElement()); return elements.get(id); },
        querySelector() { return stubElement(); }, querySelectorAll() { return []; },
        createElement() { return stubElement(); }, addEventListener() {}, body: stubElement(), hidden: false
    };
    const ctx = {
        console, Math, JSON, Date, Promise, Object, Array, Number, String, Set, Map, Error, RegExp, Uint8Array,
        TextEncoder, TextDecoder, btoa, atob, URL, URLSearchParams,
        document,
        localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
        location: { href: 'file:///index.html', protocol: 'file:', origin: 'null', hash: '', search: '' },
        navigator: { userAgent: 'node' },
        confirm: () => true, alert: () => {}, prompt: () => null,
        setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
        requestAnimationFrame: () => 0,
        lucide: { createIcons() {} },
        getComputedStyle: () => ({ getPropertyValue: () => '' }),
        innerWidth: 1280, innerHeight: 800
    };
    ctx.window = ctx;
    ctx.globalThis = ctx;
    vm.createContext(ctx);
    vm.runInContext(code, ctx, { filename: 'index.html' });
    return { run: src => vm.runInContext(src, ctx), ctx };
}

module.exports = { loadGame, extractScript };
