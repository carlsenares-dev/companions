// A small DOM for tests without a browser: what web/dom.js reads of a page's nodes, and changes of their children, each
// written down as a MutationObserver would. No layout and no selectors: every element has the same box, matches nothing, and
// its style is what its kind has by itself, with what a test gives it in `css`.
//
// What a node is lies where only the DOM's own getters reach it, as in a browser: a page can hang a "parentNode" of its
// own on an element (a form with a field of that name does), and the getter of the prototype still tells the truth.
let serial = 0;
export const state = { page: null, records: [], compared: 0, styles: 0 };   // the page's top, its changes, how often attributes and styles were read
const BOX = { left: 100, top: 100, right: 700, bottom: 140, width: 600, height: 40 };
export class Node {
  #kids = []; #parent = null; #shadow = null; #host = null; #type; #name; #data; #attrs;
  id = ++serial;
  constructor(name, data = null, attrs = {}) { this.#name = name; this.#data = data; this.#attrs = attrs; this.#type = { '#text': 3, '#document': 9, '#shadow': 11 }[name] ?? 1; }
  get nodeType() { return this.#type; }
  get nodeName() { return this.#name; }
  get nodeValue() { return this.#data; }
  get parentNode() { return this.#parent; }
  get firstChild() { return this.#kids[0] ?? null; }
  get nextSibling() { const list = this.#parent?.#kids ?? []; return list[list.indexOf(this) + 1] ?? null; }
  get isConnected() { return this.#onPage(); }
  #onPage() { for (let n = this; n; n = n.#parent ?? n.#host) if (n === state.page) return true; return false; }
  #place() { return this.#parent.#kids.indexOf(this); }
  get localName() { return this.#name; }
  get namespaceURI() { return 'html'; }
  get prefix() { return null; }
  get attributes() {
    state.compared++;
    const list = Object.entries(this.#attrs).map(([localName, value]) => ({ namespaceURI: null, localName, value }));
    return Object.assign(list, { getNamedItemNS: (space, name) => list.find(a => a.localName === name) ?? null });
  }
  get shadowRoot() { return this.#shadow; }
  get host() { if (!this.#host) throw new TypeError('Illegal invocation'); return this.#host; }
  get assignedSlot() { return null; }
  get parentElement() { return this.#parent?.#type === 1 ? this.#parent : null; }
  get textContent() { return this.#type === 3 ? this.#data : this.#kids.map(n => n.textContent).join(''); }
  get isContentEditable() { return false; }
  get clientLeft() { return 0; }
  get clientTop() { return 0; }
  get clientWidth() { return BOX.width; }
  get clientHeight() { return BOX.height; }
  get scrollHeight() { return BOX.height; }
  contains(node) { for (let n = node; n; n = n.#parent) if (n === this) return true; return false; }
  getRootNode() { let n = this; while (n.#parent) n = n.#parent; return n; }
  getAttribute(name) { return this.#attrs[name] ?? null; }
  hasAttribute(name) { return name in this.#attrs; }
  getBoundingClientRect() { return BOX; }
  getClientRects() { return [BOX]; }
  matches() { return false; }
  closest() { return null; }
  // For the tests' own use (the script reads none of these).
  static kindOf(node) { return node.#name; }
  get childNodes() { return [...this.#kids]; }
  get children() { return this.#kids.filter(n => n.#type === 1); }
  get outerHTML() { return this.#type === 3 ? this.#data : `<${this.#name}${Object.entries(this.#attrs).map(([k, v]) => ` ${k}="${v}"`).join('')}>${this.#kids.map(n => n.outerHTML).join('')}</>`; }
  set(name, value) { this.#attrs[name] = value; return this; }
  // Puts `fresh` in the place of the `count` children from `at` on, in one change. Only changes on the page are written down.
  #splice(at, count, fresh) {
    const previousSibling = this.#kids[at - 1] ?? null, nextSibling = this.#kids[at + count] ?? null;
    const removedNodes = this.#kids.splice(at, count, ...fresh);
    for (const n of removedNodes) n.#parent = null;
    for (const n of fresh) n.#parent = this;
    if (this.#onPage()) state.records.push({ type: 'childList', target: this, addedNodes: fresh, removedNodes, previousSibling, nextSibling });
  }
  remove() { this.#parent?.#splice(this.#place(), 1, []); }
  before(...fresh) { for (const n of fresh) n.remove(); this.#parent.#splice(this.#place(), 0, fresh); }
  append(...fresh) { for (const n of fresh) n.remove(); this.#splice(this.#kids.length, 0, fresh); }
  replaceWith(...fresh) { for (const n of fresh) n.remove(); this.#parent.#splice(this.#place(), 1, fresh); }
  replaceChildren(...fresh) { for (const n of fresh) n.remove(); this.#splice(0, this.#kids.length, fresh); }
  put(child) { child.#parent = this; this.#kids.push(child); return child; }   // (for building off the page: no questions asked)
  attachShadow(...inner) { this.#shadow = make('#shadow', ...inner); this.#shadow.#host = this; return this; }
  copy() { const c = new Node(this.#name, this.#data, { ...this.#attrs }); c.#kids = this.#kids.map(n => { const q = n.copy(); q.#parent = c; return q; }); return c; }
}
const BLOCKS = new Set(['html', 'body', 'main', 'form', 'div', 'h1', 'h2', 'h3', 'p', 'ul', 'li']);
const PLAIN = { visibility: 'visible', opacity: '1', position: 'static', backgroundColor: 'rgba(0, 0, 0, 0)', backgroundImage: 'none', boxShadow: 'none',
  borderTopWidth: '0px', borderTopStyle: 'none', borderTopLeftRadius: '0px', overflowX: 'visible', overflowY: 'visible', contain: 'none', fontSize: '16px' };
class Page extends Node {
  constructor(...inner) { super('#document'); for (const n of inner) this.put(n); }
  get documentElement() { return this.firstChild; }
  get body() { return this.firstChild.firstChild; }
  createElement(name) { return new Node(name); }
  elementsFromPoint() { return []; }
  // (A window whose scripts have a Node and an Element of their own, as a page about lists or graphs may.)
  defaultView = { Node: class {}, Element: class {}, getComputedStyle: node => {
    if (++state.styles > 200000) throw new Error('it asks for styles without end');
    const kind = Node.kindOf(node);
    return { ...PLAIN, display: BLOCKS.has(kind) ? 'block' : kind === 'input' ? 'none' : 'inline', ...node.css };
  } };
}
export const pageOf = (...inner) => new Page(make('html', make('body', ...inner)));
export const make = (name, ...inner) => { const el = new Node(name); el.append(...inner.map(n => (typeof n === 'string' ? new Node('#text', n) : n))); return el; };
// A chain of elements this deep, each in the one before, with a text at the bottom. (Built and read without recursion.)
export function deep(levels, name = 'div') {
  const top = make(name), within = [top];
  for (let i = 1; i < levels; i++) within.push(within.at(-1).put(new Node(name)));
  within.at(-1).put(new Node('#text', 'at the bottom'));
  return within;
}
