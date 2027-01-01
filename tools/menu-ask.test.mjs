// A question over the whole menu (ui/menu/ask.js) and where the keyboard's focus is meanwhile (ui/focus.js: over). In a real menu, with real
// files: tools/check-menu.mjs page-make.   node --test tools/menu-ask.test.mjs
import { openPage, press } from './lib/pretend-page.mjs';      // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFocus } from '../ui/focus.js';
import { createAsk } from '../ui/menu/ask.js';
import { draw, h } from '../ui/menu/tree.js';

// A menu with these buttons and, beside it on the host's page, one of its own; drawn as menu.js does it.
function start(t) {
  const { body } = openPage(), el = () => document.createElement('div'), container = el(), tree = el(), layer = el(), host = document.createElement('button'), proto = Object.getPrototypeOf(Object.getPrototypeOf(host));
  const had = Object.hasOwn(proto, 'getClientRects');
  if (!had) { proto.getClientRects = () => [{}]; t.after(() => { delete proto.getClientRects; }); }
  container.append(tree, layer);
  body.append(container, host);
  let keys = ['one', 'two', 'three'], question = null, heard = 0;
  body.addEventListener('keydown', () => { heard++; });
  const focus = createFocus({ root: container, container, redraw: render, reveal() {}, otherwise: () => focus.control('one') }), ask = createAsk({ layer, behind: () => [tree], focus });
  const pressed = [], button = (key, text, kind = '') => ({ focus: key, text, kind, does: () => { pressed.push(key); put(null); } });
  function render() {
    const after = focus.before();
    draw(tree, keys.map(key => h('button', { key, 'data-focus': key }, key)));
    ask.draw(question, draw);
    after();
    ask.settle('two');
  }
  function put(one) { question = one; render(); }
  render();
  const find = key => container.querySelector(`[data-focus="${key}"]`), at = () => document.activeElement?.dataset?.focus ?? (document.activeElement === host ? 'the host' : null);
  return { focus, ask, layer, tree, host, pressed, render, find, at, heard: () => heard, drop(key) { keys = keys.filter(one => one !== key); render(); }, close: () => put(null),
    asks: (more = {}) => put({ key: 'q', asked: 'May it?', text: 'It could.', about: 'nova.json', cancel: 'q:no', buttons: [button('q:yes', 'Yes', 'primary'), button('q:no', 'No')], ...more }) };
}

test('the focus starts on what leaves everything as it was, the rest can’t be used, and Tab goes round inside', t => {
  const m = start(t);
  m.find('two').focus();
  m.asks({ box: { focus: 'q:box', text: 'Not again', on: false, does() {} } });
  assert.deepEqual([m.at(), m.tree.hasAttribute('inert'), m.layer.hasAttribute('inert'), m.ask.isOpen], ['q:no', true, false, true]);
  const went = ['Tab', 'Tab', 'Tab', 'Tab'].map(key => { assert.ok(press(m.find(m.at()), key).defaultPrevented); return m.at(); });
  assert.deepEqual(went, ['q:box', 'q:yes', 'q:no', 'q:box']);
  const back = [1, 2, 3].map(() => { press(m.find(m.at()), 'Tab', { shiftKey: true }); return m.at(); });
  assert.deepEqual(back, ['q:no', 'q:yes', 'q:box']);
  assert.equal(m.heard(), 0, 'nobody outside hears of these keys');
  m.render();
  assert.equal(m.at(), 'q:box', 'another drawing leaves it where it is');
});

test('names that have to be scrolled are one of the places Tab goes to', t => {
  const m = start(t);
  m.asks();
  const names = m.layer.querySelector('.ask-about');
  Object.assign(names, { scrollHeight: 300, clientHeight: 90 });
  press(m.find('q:no'), 'Tab');
  assert.equal(document.activeElement, names);
});

test('Escape presses Cancel, once, and nobody else hears of it; the focus is where it was', t => {
  const m = start(t);
  m.find('two').focus();
  m.asks();
  assert.ok(press(m.find('q:no'), 'Escape', { repeat: true }).defaultPrevented);
  assert.deepEqual(m.pressed, [], 'not the Escape that is still held from before');
  assert.ok(press(m.find('q:yes'), 'Escape').defaultPrevented);
  assert.deepEqual([m.pressed, m.heard(), m.at(), m.tree.hasAttribute('inert'), m.ask.isOpen, m.layer.children.length], [['q:no'], 0, 'two', false, false, 0]);
});

test('an Enter that is still held, or the second click of two, is no answer', t => {
  const m = start(t);
  m.asks();
  assert.ok(press(m.find('q:no'), 'Enter', { repeat: true }).defaultPrevented);
  m.find('q:yes').click();
  assert.deepEqual([m.pressed, m.ask.isOpen], [[], true]);
});

test('when what had the focus is gone by then, it goes where something wanted it meanwhile, or as after any other drawing', t => {
  const m = start(t);
  m.find('two').focus();
  m.asks();
  m.drop('two');
  m.focus.lost('three');
  assert.equal(m.at(), 'q:no', 'not while it is asked');
  m.close();
  assert.equal(m.at(), 'three');
  m.find('three').focus();
  m.asks();
  m.focus.goTo('one');
  assert.equal(m.at(), 'q:no');
  m.close();
  assert.equal(m.at(), 'one', 'an answer that is needed there');
});

test('whoever clicked without getting the focus, as in WebKit, comes back to what they clicked', t => {
  const m = start(t);
  document.activeElement = document.body;
  m.asks();
  assert.equal(m.at(), 'q:no');
  m.close();
  assert.equal(m.at(), 'two');
});

test('somebody who is elsewhere on the host’s page stays there', t => {
  const m = start(t);
  m.host.focus();
  m.asks();
  assert.equal(m.at(), 'the host');
  m.close();
  assert.equal(m.at(), 'the host');
});
