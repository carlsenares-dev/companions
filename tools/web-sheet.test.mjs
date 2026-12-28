// The settings sheet of a website above a phone's keyboard (dress in web/sheet-head.js). Without a browser; with one it's part 89 of
// site/check.mjs.
import { openPage, send } from './lib/pretend-page.mjs';     // (first: the menu wants a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
const { dress } = await import('../web/sheet-head.js');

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
