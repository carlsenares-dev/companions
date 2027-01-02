// A page that is only remembered, for tests of the menu's own parts in Node: elements with children, attributes and
// events, and nothing that draws. Import it before the menu.
import '../live-runtime.mjs';                                 // (what the engine needs of a page while it loads)

export class Node extends EventTarget {
  constructor(tag) { super(); Object.assign(this, { tag, children: [], attributes: {}, nodeType: 1, style: {} }); }
  append(...nodes) { for (const node of nodes) node.parent = this; this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  insertBefore(node, next) { this.children.splice(next ? this.children.indexOf(next) : this.children.length, 0, node); }
  removeAttribute(key) { delete this.attributes[key]; }
  get className() { return this.attributes.class; }
  set className(value) { this.attributes.class = value; }
  remove() { const { parent } = this; if (parent) parent.children = parent.children.filter(node => node !== this); }
  setAttribute(key, value) { this.attributes[key] = value; }
  getRootNode() { return document; }
  querySelector() { return null; }
  click() { this.dispatchEvent(new Event('click')); }
  get textContent() { return this.children.map(node => node.textContent).join(''); }
}
const silent = { addEventListener() {}, removeEventListener() {} };   // (nothing happens on it by itself)
globalThis.document = { ...silent, defaultView: silent, activeElement: null, createElement: tag => new Node(tag), createElementNS: (_, tag) => new Node(tag),
  createTextNode: textContent => ({ nodeType: 3, textContent }) };
globalThis.CSS = { escape: String };
globalThis.IntersectionObserver = class { observe() {} unobserve() {} };   // (no picture ever comes into view)

export function* nodesIn(node) { yield node; for (const child of node?.children ?? []) yield* nodesIn(child); }
// The control with this key (data-focus), or null.
export const control = (root, key) => [...nodesIn(root)].find(node => node.attributes?.['data-focus'] === key) ?? null;
export const tick = () => new Promise(done => setImmediate(done));
