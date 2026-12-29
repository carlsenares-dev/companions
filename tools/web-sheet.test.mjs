// The settings sheet of a website above a phone's keyboard (dress in web/sheet-head.js), without a browser.
import { openPage, send } from './lib/pretend-page.mjs';     // (first: the menu wants a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
const { dress } = await import('../web/sheet-head.js');
const { createSheet } = await import('../web/sheet.js');

test('the sheet stays above the keyboard until the keyboard has gone, not only until its field has lost the focus', t => {
  const page = openPage(), view = Object.assign(new EventTarget(), { scale: 1, height: 659, offsetTop: 0 }), was = globalThis.innerHeight;
  Object.assign(globalThis, { innerHeight: 659 });
  window.visualViewport = view;
  t.after(() => { delete window.visualViewport; globalThis.innerHeight = was; });
  const dialog = document.createElement('dialog'), field = document.createElement('input'), result = document.createElement('button');
  field.matches = selector => selector.includes('input[type=text]');      // (this page knows only quoted values)
  dialog.append(field, result);
  page.body.append(dialog);
  dress(dialog, { getPreference: (key, otherwise = null) => otherwise });
  const now = () => [dialog.style.top || '', dialog.style.height || '', dialog.hasAttribute('data-keyboard')];
  const seen = (height, offsetTop) => { Object.assign(view, { height, offsetTop }); view.dispatchEvent(new Event('resize')); };

  field.focus();
  seen(368, 20);
  assert.deepEqual(now(), ['20px', '368px', true]);
  send(field, 'focusout');                         // (a press on a result: the focus goes first, and the keyboard only after the click)
  result.focus();
  assert.deepEqual(now(), ['20px', '368px', true], 'nothing moves away under the finger');
  seen(659, 0);
  assert.deepEqual(now(), ['', '', false]);
  field.focus();
  seen(368, 0);
  assert.deepEqual(now(), ['0px', '368px', true], 'and the next time it goes above it again');
});

test('the close event of an earlier opening leaves the reopened sheet and its opener alone', async t => {
  const { body } = openPage(), first = document.createElement('button'), next = document.createElement('button'), events = [], closes = [];
  body.append(first, next);
  const make = document.createElement;
  t.mock.method(document, 'createElement', tag => {
    const el = make(tag);
    if (tag === 'dialog') Object.assign(el, {
      showModal() { el.open = true; },
      close() { el.open = false; closes.push(() => send(el, 'close')); },
    });
    return el;
  });
  const addEventListener = globalThis.addEventListener;
  globalThis.addEventListener = () => {};
  t.after(() => { globalThis.addEventListener = addEventListener; });
  const runtime = { getPreference: (_, fallback) => fallback, on: () => () => {}, getCompanions: () => ['bit'],
    isReady: () => false, ready: () => new Promise(() => {}) };
  const sheet = createSheet({ root: body, runtime, motion: () => 'moving', onToggle: open => events.push(open) });
  t.after(sheet.destroy);
  sheet.open(first);
  sheet.close();
  await Promise.resolve().then(() => sheet.open(next));
  closes.shift()();
  assert.deepEqual([sheet.isOpen, [...events]], [true, [true, true]]);
  sheet.close();
  closes.shift()();
  assert.deepEqual(events, [true, true, false]);
  assert.equal(document.activeElement, next);
});

test('an early start failure reports only the error that stopped it', async t => {
  const proto = Object.getPrototypeOf(document);
  Object.defineProperty(proto, 'currentScript', { get: () => null, configurable: true });
  document.readyState = 'complete';
  t.after(() => { delete proto.currentScript; delete document.readyState; });
  const { default: api } = await import('../web/embed.js');
  const error = new Error('bad storage name');
  await assert.rejects(api.start({ storage: { toString() { throw error; } } }), error);
  await new Promise(resolve => setImmediate(resolve));   // the test runner also catches any unhandled rejection
});
