// "Less flashing" (engine/less-flashing.js): the switch as the preview keeps it.   node --test tools/less-flashing.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import './lib/pretend-page.mjs';                              // (first: what draws wants a page while it loads)
import { lessFlashing, setLessFlashing } from '../engine/less-flashing.js';
import { LESS_FLASHING, tellsFlashing } from '../preview/less-flashing.js';
import { menuHost } from '../preview/menu-host.js';
import { createStorage } from '../runtime/storage.js';

// A browser's storage, and the page of a tab, where what another tab saved comes in.
function browser(saved = {}) {
  const all = new Map(Object.entries(saved)), pages = [];
  const storage = { getItem: key => all.get(key) ?? null, setItem: (key, value) => all.set(key, value) };
  const open = () => { const page = new EventTarget(); pages.push(page); return tellsFlashing(createStorage(storage), page); };
  const elsewhere = (key, value) => { if (key === null) all.clear(); else all.set(key, value); for (const page of pages) page.dispatchEvent(Object.assign(new Event('storage'), { key })); };
  return { all, open, elsewhere };
}
const rowOf = store => menuHost({ runtime: { setPreference: store.set } }).settings.app()[0];

test('off until somebody switches it on, and nobody but this one file says so', () => {
  assert.equal(lessFlashing(), false);
  setLessFlashing(true);
  assert.equal(lessFlashing(), true);
  setLessFlashing(undefined);
  assert.equal(lessFlashing(), false);
});

test('the preview keeps it in the browser: it is on again when the page is loaded, and follows another tab', () => {
  const at = browser(), store = at.open();
  assert.equal(rowOf(store).on, false);
  rowOf(store).set(true);
  assert.deepEqual([lessFlashing(), rowOf(store).on, at.all.get(LESS_FLASHING)], [true, true, 'true']);
  setLessFlashing(false);                                      // (the page is loaded again)
  at.open();
  assert.equal(lessFlashing(), true, 'before there is anybody');
  at.elsewhere(LESS_FLASHING, 'false');
  assert.equal(lessFlashing(), false);
  at.elsewhere(LESS_FLASHING, 'true');
  at.elsewhere('companion.bit', '{}');
  assert.equal(lessFlashing(), true, 'another key says nothing about it');
  at.elsewhere(null);
  assert.equal(lessFlashing(), false, 'everything there was cleared');
});
