// The menu's list with skins somebody made (ui/roster.js): its small pictures are drawn again when a companion has got
// another design under the same names, and only then. On a page that is only remembered.
//   node --test tools/own-menu.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { PaintedCanvas, design as read, startLive } from './live-runtime.mjs';

class Node extends EventTarget {
  constructor(tag) { super(); Object.assign(this, { tag, children: [], attributes: {}, nodeType: 1, style: {}, dataset: {}, classList: { toggle() {}, add() {}, remove() {} } }); }
  append(...nodes) { for (const node of nodes) node.parentNode = this; this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes.filter(node => node.nodeType)); }
  replaceWith(node) { const { children } = this.parentNode; node.parentNode = this.parentNode; children[children.indexOf(this)] = node; }
  remove() { const { children } = this.parentNode; children.splice(children.indexOf(this), 1); }
  get childNodes() { return this.children; }
  get lastChild() { return this.children.at(-1); }
  setAttribute(key, value) { this.attributes[key] = value; }
  removeAttribute(key) { delete this.attributes[key]; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
}
// (Its pixels are all there when they're read, so nothing is cropped away.)
class Picture extends PaintedCanvas {
  nodeType = 1;
  constructor() { super(); this.ctx.getImageData = (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }); }
  setAttribute() {}
}
globalThis.document = { activeElement: null, createElement: tag => (tag === 'canvas' ? new Picture() : new Node(tag)), createElementNS: (_, tag) => new Node(tag), createTextNode: textContent => ({ nodeType: 3, textContent }) };
globalThis.CSS = { escape: String };
const { createRoster } = await import('../ui/roster.js');

const ID = 'my-000000000001', PINK = '#ff5fa2', BLUE = '#2a6fff';
const pictures = node => (node instanceof Picture ? [node] : (node.children ?? []).flatMap(pictures));

test('the list has a new picture of one whose skins changed, and keeps those of the others', async () => {
  const live = await startLive({ designs: { bit: read('bit'), duck: read('duck') }, options: { alive: false, companions: ['bit', 'duck'] } });
  try {
    const { runtime, all } = live, companions = [all.bit, all.duck], base = read('bit');
    const roster = createRoster({ runtime, companions, state: { query: '', view: 'companion', chosen: all.bit }, look: { filter: 'all', list: 'list', density: 'comfortable' }, appTitle: () => '', appSub: () => '',
      everyone: () => [], pick() {}, openApp() {}, openMake: null, onScreen: () => ({ on: true }), toggleOnScreen() {}, deletedRows: () => [], unfinished: () => ({ fresh: [], changed: new Set() }), setFilter() {}, setList() {} });
    const now = () => { roster.render(); const list = pictures(roster.el); assert.equal(list.length, 2); return list; };
    const sunset = color => ({ id: ID, name: 'Sunset', palette: { ...base.body.palette }, colors: {}, inks: { a: color }, drawings: { front: { on: base.body.art, ink: base.body.art.map(row => row.replace(/[^.]/g, 'a')) } } });
    runtime.setCompanion('bit', { skin: ID });
    runtime.setOwn('bit', { skins: [sunset(PINK)] });
    const first = now(), again = now();
    assert.deepEqual(first.map((picture, i) => picture === again[i]), [true, true], 'nothing changed: the same pictures');
    assert.equal(first.filter(({ ctx }) => ctx.colors.has(PINK)).length, 1);
    // The same skin in another color, under the same id.
    runtime.setOwn('bit', { skins: [sunset(BLUE)] });
    const then = now();
    assert.deepEqual([then.filter(({ ctx }) => ctx.colors.has(PINK)).length, then.filter(({ ctx }) => ctx.colors.has(BLUE)).length], [0, 1]);
    assert.equal(then.filter(picture => first.includes(picture)).length, 1, 'the other one keeps its picture');
  } finally { await live.stop(); }
});
