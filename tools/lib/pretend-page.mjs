// A page without a browser that holds together well enough to be used: elements that find one another by a selector, the
// keyboard's focus, events that travel up, pictures that remember what was painted. For tests of the menu's and the
// editor's parts. Import it before them; import it instead of ../live-runtime.mjs (it brings that along).
//
//   const page = openPage();                      an empty one: { body, find(selector), all(selector), focus() (its data-focus) }
//   click(el), press(el, 'ArrowDown', { shiftKey: true }), type(input, 'neko')
//   press gives the event back: whether anybody took it is event.defaultPrevented
//
// Nothing is laid out: a test gives an element its place with el.box = [left, top, width, height]. And no style counts: what one hides says
// the test, hides('.past-3'), until the next page.
import { readFile } from 'node:fs/promises';
import { PaintedCanvas } from '../live-runtime.mjs';

// ---------- events ----------
class PageEvent {
  constructor(type, { bubbles = false, cancelable = false, ...more } = {}) { Object.assign(this, { type, bubbles, cancelable, defaultPrevented: false, target: null, path: [], ...more }); }
  preventDefault() { if (this.cancelable) this.defaultPrevented = true; }
  stopPropagation() { this.stopped = true; }
  composedPath() { return this.path; }
}
class CustomEvent extends PageEvent { constructor(type, { detail = null, ...more } = {}) { super(type, more); this.detail = detail; } }
class Target {
  #hears = new Map(); #hearsFirst = new Map();                 // (first: on the way down to where it happens, `capture`)
  addEventListener(type, does, options = {}) {
    const { signal = null, capture = options === true } = options, hears = capture ? this.#hearsFirst : this.#hears;
    if (!hears.has(type)) hears.set(type, new Set());
    hears.get(type).add(does);
    signal?.addEventListener('abort', () => this.removeEventListener(type, does));
  }
  removeEventListener(type, does) { for (const hears of [this.#hears, this.#hearsFirst]) hears.get(type)?.delete(does); }
  forget() { this.#hears.clear(); this.#hearsFirst.clear(); }
  hear(event, first = false) { event.currentTarget = this; for (const does of [...(first ? this.#hearsFirst : this.#hears).get(event.type) ?? []]) does.call(this, event); }
  dispatchEvent(event) {
    const path = [this];
    if (event.bubbles) for (let on = this.parentNode; on; on = on.parentNode) path.push(on);
    Object.assign(event, { target: this, path });
    for (const on of path.toReversed()) { if (event.stopped) break; on.hear(event, true); }
    for (const on of path) { if (event.stopped) break; on.hear(event); }
    return !event.defaultPrevented;
  }
}

// ---------- selectors: *, a, .b, [c], [c="d"], [c*="d"], :not(...), one in another, a list ----------
const PART = /([a-z][\w-]*)|\.([\w-]+)|\[([\w-]+)(?:([*^$]?)="([^"]*)")?\]|:not\(([^)]*)\)|:scope|\*/gi;
function isOne(el, compound) {
  let read = 0;
  for (const [all, tag, cls, key, how, value, not] of compound.matchAll(PART)) {
    read += all.length;
    const has = key && el.getAttribute(key);
    if (tag ? el.tag !== tag.toLowerCase() : cls ? !el.classList.contains(cls) : not ? isOne(el, not)
      : key && (has === null || (value !== undefined && !{ '': has === value, '*': has.includes(value), '^': has.startsWith(value), $: has.endsWith(value) }[how]))) return false;
  }
  if (read !== compound.length) throw new Error(`The pretend page doesn't know ${compound}`);
  return true;
}
function fits(el, selector) {
  return selector.split(/,(?![^(]*\))/).some(one => {
    const parts = one.trim().split(/\s+(?![^(]*\))/);
    if (!isOne(el, parts.pop())) return false;
    for (let up = el.parentNode; parts.length && up?.nodeType === 1; up = up.parentNode) if (isOne(up, parts.at(-1))) parts.pop();
    return !parts.length;
  });
}

// ---------- elements ----------
let hidden = '[hidden]';
export const hides = selector => { hidden = `[hidden], ${selector}`; };
const camel = key => key.replace(/-(\w)/g, (_, ch) => ch.toUpperCase()), dashed = key => key.replace(/[A-Z]/g, ch => `-${ch.toLowerCase()}`);
const styleOf = () => ({ setProperty(key, value) { this[key] = String(value); }, removeProperty(key) { delete this[key]; }, getPropertyValue(key) { return this[key] ?? ''; } });
const after = node => { const all = node.parentNode?.childNodes ?? []; return all[all.indexOf(node) + 1] ?? null; };
class Text { nodeType = 3; constructor(text) { this.textContent = text; } get nextSibling() { return after(this); } remove() { this.parentNode?.replaceChildren(...this.parentNode.childNodes.filter(one => one !== this)); } }
class Element extends Target {
  nodeType = 1; parentNode = null; childNodes = []; attributes = new Map(); style = styleOf(); scrollTop = 0; box = [0, 0, 0, 0]; tabIndex = -1;
  constructor(tag) { super(); this.tag = tag; if (['button', 'input'].includes(tag)) this.tabIndex = 0; if (tag === 'input') { this.value = ''; this.files = []; } }
  get tagName() { return this.tag.toUpperCase(); }
  get ownerDocument() { return document; }
  get parentElement() { return this.parentNode; }
  get children() { return this.childNodes.filter(one => one.nodeType === 1); }
  get firstChild() { return this.childNodes[0] ?? null; }
  get lastChild() { return this.childNodes.at(-1) ?? null; }
  get nextSibling() { return after(this); }
  get isConnected() { return this.getRootNode() === document; }
  getRootNode() { let up = this; while (up.parentNode) up = up.parentNode; return up; }
  getAttribute(key) { return this.attributes.get(key) ?? null; }
  setAttribute(key, value) { this.attributes.set(key, String(value)); if (key === 'tabindex') this.tabIndex = Number(value); }
  removeAttribute(key) { this.attributes.delete(key); }
  toggleAttribute(key, on = !this.hasAttribute(key)) { if (on) this.setAttribute(key, ''); else this.removeAttribute(key); return on; }
  hasAttribute(key) { return this.attributes.has(key); }
  get className() { return this.getAttribute('class') ?? ''; }
  set className(value) { this.setAttribute('class', value); }
  get hidden() { return this.hasAttribute('hidden'); }
  set hidden(on) { if (on) this.setAttribute('hidden', ''); else this.removeAttribute('hidden'); }
  get classList() {
    const names = () => new Set(this.className.split(/\s+/).filter(Boolean)), put = set => { this.className = [...set].join(' '); };
    return { contains: name => names().has(name), add: name => put(names().add(name)), remove: name => { const set = names(); set.delete(name); put(set); },
      toggle(name, on = !names().has(name)) { if (on) this.add(name); else this.remove(name); return on; } };
  }
  get dataset() {
    return new Proxy(this, { get: (el, key) => (typeof key === 'string' ? el.getAttribute(`data-${dashed(key)}`) ?? undefined : undefined), set(el, key, value) { el.setAttribute(`data-${dashed(key)}`, value); return true; } });
  }
  get textContent() { return this.childNodes.map(one => one.textContent).join(''); }
  set textContent(text) { this.replaceChildren(...text === '' ? [] : [new Text(String(text))]); }
  set innerHTML(html) { throw new TypeError('This page takes no markup, like one with Trusted Types'); }   // (ui/svg.js draws the icons)
  #take(nodes) { return nodes.map(one => { const node = typeof one === 'object' ? one : new Text(String(one)); if (node.parentNode) leave(node); node.parentNode = this; return node; }); }
  append(...nodes) { this.childNodes.push(...this.#take(nodes)); }
  prepend(...nodes) { this.childNodes.unshift(...this.#take(nodes)); }
  insertBefore(node, before) { const [one] = this.#take([node]); this.childNodes.splice(before ? this.childNodes.indexOf(before) : this.childNodes.length, 0, one); return one; }
  before(...nodes) { for (const one of nodes) this.parentNode.insertBefore(one, this); }
  replaceChildren(...nodes) { for (const one of [...this.childNodes]) leave(one); this.append(...nodes); }
  remove() { if (this.parentNode) leave(this); }
  isEqualNode(other) {
    if (other?.nodeType !== 1 || other.tag !== this.tag || other.attributes.size !== this.attributes.size || other.childNodes.length !== this.childNodes.length) return false;
    return [...this.attributes].every(([key, value]) => other.attributes.get(key) === value) && this.childNodes.every((one, i) => (one.nodeType === 1 ? one.isEqualNode(other.childNodes[i]) : other.childNodes[i].nodeType === 3 && one.textContent === other.childNodes[i].textContent));
  }
  contains(node) { for (let up = node; up; up = up.parentNode) if (up === this) return true; return false; }
  matches(selector) { return fits(this, selector); }
  closest(selector) { for (let up = this; up?.nodeType === 1; up = up.parentNode) if (fits(up, selector)) return up; return null; }
  * inside() { for (const one of this.children) { yield one; yield* one.inside(); } }
  querySelectorAll(selector) { return [...this.inside()].filter(one => fits(one, selector)); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  getBoundingClientRect() { const [left, top, width, height] = this.box; return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }; }
  getClientRects() { return this.isConnected && !this.closest(hidden) ? [this.getBoundingClientRect()] : []; }
  focus() { if (!this.isConnected || document.activeElement === this) return; document.activeElement = this; this.dispatchEvent(new PageEvent('focusin', { bubbles: true })); }
  click() { this.dispatchEvent(new PageEvent('click', { bubbles: true, cancelable: true, detail: 1 })); }
  scrollIntoView() {} setPointerCapture() {} select() {}
}
// What is taken off the page loses the keyboard's focus, as in a browser.
function leave(node) {
  if (node.nodeType === 1 && node.contains(document.activeElement)) document.activeElement = document.body;
  const { childNodes } = node.parentNode;
  childNodes.splice(childNodes.indexOf(node), 1);
  node.parentNode = null;
}
// A picture that keeps its pixels as they were put in it, or a color for each square that was painted ("x,y" -> color).
class Canvas extends Element {
  constructor() { super('canvas'); this.painted = new PaintedCanvas(); this.squares = new Map(); this.pixels = null; const ctx = this.painted.getContext('2d'), fill = ctx.fillRect.bind(ctx); ctx.canvas = this;
    ctx.fillRect = (x, y, w, h) => { fill(x, y, w, h); if (w === 1 && h === 1) this.squares.set(`${x},${y}`, ctx.fillStyle); }; ctx.putImageData = data => { this.pixels = data; };
    ctx.drawImage = from => { this.pixels = from.pixels ?? this.pixels; for (const color of from.painted?.getContext('2d').colors ?? []) ctx.colors.add(color); };
    ctx.getImageData = (x, y, width, height) => this.pixels ?? { width, height, data: new Uint8ClampedArray(width * height * 4).fill(255) }; }
  get width() { return this.painted.width; } set width(v) { this.painted.width = v; this.squares.clear(); }
  get height() { return this.painted.height; } set height(v) { this.painted.height = v; this.squares.clear(); }
  getContext() { return this.painted.getContext('2d'); }
}

const document = Object.assign(new Target(), { nodeType: 9, hidden: false, defaultView: null, activeElement: null, body: null,
  createElement: tag => (tag === 'canvas' ? new Canvas() : new Element(tag)), createElementNS: (_, tag) => new Element(tag), createTextNode: text => new Text(text) });
const view = Object.assign(new Target(), { document, CustomEvent, KeyboardEvent: PageEvent });
document.defaultView = view;
// Nothing comes into view by itself. Each observer keeps its targets until told to let go.
const watching = new Set();
class IntersectionObserver {
  targets = new Set();
  observe(node) { this.targets.add(node); watching.add(this); }
  unobserve(node) { this.targets.delete(node); if (!this.targets.size) watching.delete(this); }
  disconnect() { this.targets.clear(); watching.delete(this); }
}
Object.assign(globalThis, { document, CSS: { escape: String }, CustomEvent, getComputedStyle: () => ({ direction: 'ltr' }),
  requestAnimationFrame: does => setTimeout(does), cancelAnimationFrame: clearTimeout, ImageData: class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } },
  IntersectionObserver });
// The repo's own files, which the page asks for.
const fromWeb = globalThis.fetch;
globalThis.fetch = async url => (String(url).startsWith('file:') ? { ok: true, json: async () => JSON.parse(await readFile(new URL(url), 'utf8')) } : fromWeb(url));

export function openPage() {
  hidden = '[hidden]';
  document.forget(); view.forget();                            // (what an earlier one listened to)
  for (const observer of watching) observer.disconnect();
  document.body = Object.assign(new Element('body'), { parentNode: document });
  document.activeElement = document.body;
  return { body: document.body, find: selector => document.body.querySelector(selector), all: selector => document.body.querySelectorAll(selector), focus: () => document.activeElement.dataset?.focus ?? null,
    observed: () => [...watching].flatMap(observer => [...observer.targets]) };
}
export const click = el => { if (!el?.isConnected) throw new Error('A click on what isn’t there'); if (el.tabIndex >= -1) el.focus(); el.click(); };
export function send(el, type, more = {}) { const event = new PageEvent(type, { bubbles: true, cancelable: true, ...more }); el.dispatchEvent(event); return event; }
// A key where the keyboard's focus is, or on `el`. Enter and Space on a button click it, unless somebody took the key.
export function press(el, key, more = {}) {
  const event = send(el, 'keydown', { key, ...more });
  if (!event.defaultPrevented && el.tag === 'button' && (key === 'Enter' || key === ' ')) el.click();
  return event;
}
export const type = (input, text) => { input.value = text; send(input, 'input'); };
export const on = () => document.activeElement;
export async function until(done, what = String(done), most = 8000) {
  for (const end = Date.now() + most; Date.now() < end; await new Promise(go => setTimeout(go, 5))) if (done()) return;
  throw new Error(`never: ${what}`);
}
