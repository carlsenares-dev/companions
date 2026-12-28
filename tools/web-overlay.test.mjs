// The website's pointer targets (web/overlay.js): what takes a press over the page, and from when on it doesn't any more.
// The elements are only what the overlay asks of them; how it looks and where a press goes is checked in the browser (web/check.mjs).
//   node --test tools/web-overlay.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

class Element {
  constructor(name) { Object.assign(this, { name, children: [], parent: null, attributes: new Map(), style: { setProperty() {} } }); }
  append(...them) { for (const it of them) { it.parent = this; this.children.push(it); } }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(it => it !== this); this.parent = null; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  hasAttribute(name) { return this.attributes.has(name); }
  addEventListener() {}
  attachShadow() { return new Element('#shadow'); }
}
globalThis.getComputedStyle = () => [];
globalThis.document = { createElement: name => new Element(name), documentElement: new Element('html') };
const { createOverlay } = await import('../web/overlay.js');

const box = (id, x) => ({ id, x, y: 10, width: 20, height: 20, parts: [{ x, y: 10, width: 20, height: 20 }] });

test('a thing that has gone takes no press from that moment on, a companion until the next picture', () => {
  const overlay = createOverlay({ mount: document.documentElement, button: false, nameOf: id => ({ bit: 'Bit', clawd: 'Clawd' })[id] }), targets = overlay.root.children.find(it => it.className === 'targets');
  const lefts = () => targets.children.map(it => it.style.left).join();
  const [bit, clawd, ball, hill] = [box('bit', 1), box('clawd', 2), box('snowball', 3), { ...box('snow-1', 4), exact: true }];
  overlay.setRegions([bit, clawd, ball, hill]);
  assert.equal(lefts(), '1px,2px,3px,4px');
  assert.deepEqual(targets.children.map(it => it.name), ['button', 'button', 'div', 'div']);
  overlay.dropThings([bit, ball]);
  assert.equal(lefts(), '1px,2px,3px');
  overlay.dropThings([]);
  assert.equal(lefts(), '1px,2px');
  // The next picture has the last word, also about a thing that is back by then.
  overlay.setRegions([bit, hill]);
  assert.equal(lefts(), '1px,4px');
  overlay.destroy();
  assert.equal(document.documentElement.children.length, 0);
});
