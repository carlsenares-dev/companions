// What the app hears of the menu's look, for the window around it (desktop/app/window-look.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { followLook } from '../app/window-look.js';

const soon = () => new Promise(resolve => { setImmediate(resolve); });

test('the looks somebody chooses quickly go to the app one after the other, and the last one stays', async t => {
  const had = globalThis.MutationObserver, root = { dataset: { theme: 'system', color: 'sky' } }, asked = [], reports = [];
  let changed;
  globalThis.MutationObserver = class { constructor(heard) { changed = heard; } observe() {} };
  t.after(() => { globalThis.MutationObserver = had; });
  const choose = look => { Object.assign(root.dataset, look); changed(); };
  // The app answers when it's told to here, not in the order it was asked.
  const tell = look => new Promise((resolve, reject) => { asked.push({ look, resolve, reject }); });
  followLook({ root, grounds: ({ color }) => ({ light: `${color} light`, dark: `${color} dark` }), tell, report: e => reports.push(e.message) });
  await soon();
  assert.deepEqual(asked.map(({ look }) => look), [{ theme: null, light: 'sky light', dark: 'sky dark' }]);

  choose({ theme: 'dark' });
  choose({ theme: 'light' });
  choose({ theme: 'system', color: 'rose' });
  await soon();
  assert.equal(asked.length, 1, 'nothing overtakes the one that is on its way');
  asked[0].resolve();
  await soon();
  assert.deepEqual(asked.slice(1).map(({ look }) => look), [{ theme: null, light: 'rose light', dark: 'rose dark' }], 'then only the last one');

  // One the app refuses is reported, and doesn't hold up the next.
  choose({ theme: 'dark' });
  asked[1].reject(new Error('no'));
  await soon();
  assert.deepEqual([reports, asked[2]?.look.theme], [['no'], 'dark']);
  asked[2].resolve();
  changed();
  await soon();
  assert.equal(asked.length, 3, 'the same look again is no news');
});
