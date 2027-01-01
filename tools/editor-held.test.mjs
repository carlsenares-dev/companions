// A key somebody holds down in an editor: Undo, Redo, from picture to picture, and Enter on a button can each change the whole paper at once.
// Held, a key does that at most six times in any second, so that what somebody made in light and dark never flashes there. One pressed again
// and again counts each time.
//   node --test tools/editor-held.test.mjs
import { click, openPage, press } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

Object.assign(globalThis, {
  devicePixelRatio: 2, ResizeObserver: class { observe() {} unobserve() {} disconnect() {} }, matchMedia: () => Object.assign(new EventTarget(), { matches: false }),
  getComputedStyle: () => ({ direction: 'ltr', colorScheme: 'light', getPropertyValue: () => '' }), location: { origin: 'https://editor.test' }, addEventListener() {}, removeEventListener() {},
});
const { createPlayEditor } = await import('../maker/editor/play-editor.js'), { createPlayWork } = await import('../maker/editor/play-work.js');
const design = JSON.parse(await readFile(new URL('../companions/bit/design.json', import.meta.url), 'utf8')), id = 'my-000000000001';

function editor(t) {
  const work = createPlayWork({ design, id, name: 'My move' }, { kept() {}, changed() {} });
  work.begin('hop');
  const page = openPage(), it = createPlayEditor(page.body, { design, ...work.result().out, id, check: async value => ({ design: value }) }), at = name => page.find(`[data-focus="${name}"]`);
  let time = 5000;
  t.mock.method(performance, 'now', () => time);
  t.after(() => it.destroy());
  // Held for `ms`: the first press, half a second later one after the other as fast as a keyboard repeats. count(): what it did, over all.
  function hold(key, more, count, ms = 3000) {
    const times = [];
    let was = count();
    for (let after = 0; after <= ms; after = after ? after + 33 : 500) {
      time += after ? (after === 500 ? 500 : 33) : 0;
      const event = press(more.on ?? at('grid'), key, { ...more, repeat: after > 0 });
      assert.ok(event.defaultPrevented || more.on, `${key} stays with the editor`);
      if (count() !== was) { times.push(time); was = count(); }
    }
    return times;
  }
  return { page, it, at, hold, wait: ms => { time += ms; } };
}
const most = times => Math.max(...times.map(from => times.filter(one => one >= from && one < from + 1000).length));

test('Undo and Redo, held: the first at once, then at most six a second', t => {
  const { it, at, hold, wait } = editor(t), pictures = () => it.now().out.play.pictures.length;
  for (let n = 0; n < 12; n++) { wait(400); click(at('row:add')); }
  const all = pictures(), back = hold('z', { metaKey: true }, pictures);
  assert.ok(back.length >= 12 && pictures() < all, `it goes on for as long as it's held: ${back.length}`);
  assert.ok(most(back) <= 6, `${most(back)} in a second`);
  wait(2000);
  const again = hold('z', { metaKey: true, shiftKey: true }, pictures);
  assert.ok(again.length >= 12 && most(again) <= 6, `Redo: ${again.length}, ${most(again)} in a second`);
});

test('from picture to picture with a held key, and Enter held on a button: at most six a second as well', t => {
  const { page, at, hold, wait } = editor(t), open = () => page.all('.ed-pictures [data-focus^="picture:"]').findIndex(el => el.getAttribute('aria-current') === 'true' || el.getAttribute('aria-pressed') === 'true');
  assert.ok(open() >= 0, 'a picture is open');
  for (const key of ['.', ',']) {
    wait(2000);
    const turned = hold(key, {}, open);
    assert.ok(turned.length >= 12 && most(turned) <= 6, `${key}: ${turned.length}, ${most(turned)} in a second`);
  }
  wait(2000);
  let clicks = 0;
  const undo = at('undo');
  at('row:add').click();
  undo.addEventListener('click', () => { clicks++; });
  undo.focus();
  const entered = hold('Enter', { on: undo }, () => clicks);
  assert.ok(entered.length > 0 && most(entered) <= 6, `Enter: ${entered.length}, ${most(entered)} in a second`);
});

test('pressed again and again, each press counts', t => {
  const { it, at, wait } = editor(t), pictures = () => it.now().out.play.pictures.length, before = pictures();
  for (let n = 0; n < 5; n++) { wait(400); click(at('row:add')); }
  for (let n = 0; n < 5; n++) { wait(60); press(at('grid'), 'z', { metaKey: true }); }
  assert.equal(pictures(), before);
});
