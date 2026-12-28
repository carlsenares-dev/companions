// Whether somebody has moved the keyboard's focus on while something took its time (ui/focus.js: held): by hand counts, and what the menu
// does itself doesn't.   node --test tools/focus-held.test.mjs
import { openPage } from './lib/pretend-page.mjs';             // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFocus } from '../ui/focus.js';

// A menu with these buttons, drawn anew each time. on(key): somebody goes there by hand. goes(key, to): that button is gone, and the focus is to go there.
function start() {
  const { body } = openPage(), container = document.createElement('div');
  body.append(container);
  let keys = ['one', 'delete', 'other', 'undo'];
  const focus = createFocus({ root: container, container, redraw: draw, reveal() {} }), find = key => container.querySelectorAll(`[data-focus="${key}"]`)[0];
  function draw() {
    const after = focus.before();
    container.replaceChildren(...keys.map(key => Object.assign(document.createElement('button'), { getClientRects: () => [{}] })).map((el, i) => { el.setAttribute('data-focus', keys[i]); return el; }));
    after();
  }
  draw();
  return { focus, draw, on: key => find(key).focus(), goes(key, to) { keys = keys.filter(one => one !== key); focus.lost(to); }, at: () => document.activeElement?.dataset?.focus ?? null };
}

test('it is held where it was, also in the button that took its place when all was drawn again', () => {
  const m = start();
  m.on('delete');
  const isStill = m.focus.held();
  assert.equal(isStill(), true);
  m.draw();
  assert.deepEqual([m.at(), isStill()], ['delete', true]);
});

test('whoever went on to something else has moved it', () => {
  const m = start();
  m.on('delete');
  const isStill = m.focus.held();
  m.on('other');
  assert.equal(isStill(), false);
  m.draw();
  assert.deepEqual([m.at(), isStill()], ['other', false]);
});

test('two elements without menu keys can have the focus in turn', () => {
  const m = start(), first = document.createElement('button'), next = document.createElement('button');
  document.body.append(first, next);
  first.focus();
  const isStill = m.focus.held();
  next.focus();
  assert.equal(isStill(), false);
});

test('where the menu itself put it, because its button went, it wasn’t moved by hand; from there on by hand it was', () => {
  const m = start();
  m.on('delete');
  const isStill = m.focus.held();
  m.goes('delete', 'one');
  assert.deepEqual([m.at(), isStill()], ['one', true]);
  m.on('other');
  assert.equal(isStill(), false);
});

test('back by hand to where the menu had put it earlier is moved, too', () => {
  const m = start();
  m.focus.goTo('one');
  m.on('delete');
  const isStill = m.focus.held();
  m.on('one');
  assert.equal(isStill(), false);
});
