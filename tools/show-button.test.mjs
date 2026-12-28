// The Show me buttons on a companion's page (ui/actions.js): busy for as long as the companion does it, whatever is
// drawn again meanwhile.   node --test tools/show-button.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import './live-runtime.mjs';                                  // (what the engine needs of a page while it loads)

class Node extends EventTarget {
  constructor(tag) { super(); Object.assign(this, { tag, nodeType: 1, children: [], attributes: {}, names: new Set() }); }
  append(...nodes) { this.children.push(...nodes); }
  setAttribute(key, value) { this.attributes[key] = value; }
  set className(names) { this.names = new Set(names.split(' ')); }
  get classList() { return { add: name => this.names.add(name), remove: name => this.names.delete(name) }; }
  closest() { return null; }
}
globalThis.document = { createElement: tag => new Node(tag), createElementNS: (_, tag) => new Node(tag), createTextNode: textContent => ({ nodeType: 3, textContent }) };
const { showButton } = await import('../ui/actions.js');
const later = () => new Promise(done => setImmediate(done));

const bit = { design: { id: 'bit' } }, clawd = { design: { id: 'clawd' } }, row = { id: 'chair', label: 'Deck chair' };
// A page with Show mes that are answered when the test says so.
function page() {
  const answers = [], ctx = { play: () => new Promise(done => answers.push(done)), rerender() {} };
  const button = (me, key = 'chair') => showButton(ctx, me, { ...row, id: key }, { key });
  return { answers, button, press: one => one.dispatchEvent(new Event('click')) };
}
const isBusy = button => button.names.has('busy');

test('a page that is drawn again while a Show me plays has its button busy, until it’s over', async () => {
  const { answers, button, press } = page(), old = button(bit);
  press(old);
  const now = button(bit);
  assert.deepEqual([old, now, button(bit, 'think'), button(clawd)].map(isBusy), [true, true, false, false]);
  const last = button(bit);
  answers[0]({ played: true }); await later();
  assert.deepEqual([isBusy(last), isBusy(button(bit))], [false, false]);
});

test('pressed again, it’s busy until the second one is over', async () => {
  const { answers, button, press } = page(), one = button(bit);
  press(one); press(one);
  answers[0]({ played: false, reason: 'replaced' }); await later();
  assert.equal(isBusy(one), true);
  answers[1]({ played: true }); await later();
  assert.equal(isBusy(one), false);
});
