// How many canvases the overlay's page has and who made them, and what it threw away that the browser still has, for the debug log
// (app/kept.js), on a made-up document.
//   node --expose-gc --test desktop/tests/kept.test.mjs      (without --expose-gc the two about what is gone are skipped)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { askedBy, countCanvases, thrownAway } from '../app/kept.js';

const page = () => ({ made: [], createElement(tag, options) { this.made.push([tag, options]); return { tag, width: 300, height: 150 }; } });
const total = ({ made, there, bytes }) => ({ made, there, bytes });

test('every canvas made from then on counts, with four bytes a pixel as large as it is now', () => {
  const doc = page();
  doc.createElement('canvas');
  const canvases = countCanvases(doc), one = doc.createElement('canvas'), two = doc.createElement('CANVAS'), other = doc.createElement('div', { is: 'x' });
  assert.deepEqual(total(canvases()), { made: 2, there: 2, bytes: 2 * 4 * 300 * 150 });
  Object.assign(one, { width: 10, height: 20 }); two.width = 0;
  assert.deepEqual(total(canvases()), { made: 2, there: 2, bytes: 800 });
  assert.equal(other.tag, 'div');
  assert.deepEqual(doc.made, [['canvas', undefined], ['canvas', undefined], ['CANVAS', undefined], ['div', { is: 'x' }]], 'each is made by the page as it was asked for');
});

test('each file that made canvases has its own number, those with the most bytes first', () => {
  const doc = page(), canvases = countCanvases(doc), ask = file => new Function('doc', `return doc.createElement('canvas');\n//# sourceURL=app://localhost/engine/${file}`)(doc);
  const held = [ask('small.js'), ask('small.js'), ask('large.js')];
  Object.assign(held[2], { width: 1000, height: 1000 });
  assert.deepEqual(Object.entries(canvases().by), [['large.js', { canvases: 1, bytes: 4e6 }], ['small.js', { canvases: 2, bytes: 2 * 4 * 300 * 150 }]]);
});

test('the file is told from what either browser says about a call', () => {
  assert.equal(askedBy('Error\n    at doc.createElement (http://tauri.localhost/app/kept.js:18:80)\n    at limbPicture (http://tauri.localhost/engine/companion.js:598:40)\n    at drawLimb (http://tauri.localhost/engine/rig.js:6:2)'), 'companion.js');
  assert.equal(askedBy('createElement@tauri://localhost/app/kept.js:18:80\nmodule code@tauri://localhost/engine/abilities/sleigh.js:67:38\n@[native code]'), 'sleigh.js');
  assert.equal(askedBy(undefined), 'unknown');
});

test('one that nobody holds any more is gone from the count, and those that are held stay', { skip: !globalThis.gc && 'needs --expose-gc' }, async () => {
  const doc = page(), canvases = countCanvases(doc), held = [doc.createElement('canvas')];
  for (let i = 0; i < 50; i++) doc.createElement('canvas');
  await sleep(0);
  globalThis.gc();
  await sleep(0);
  assert.deepEqual(total(canvases()), { made: 51, there: 1, bytes: 4 * 300 * 150 });
  assert.equal(held.length, 1);
});

test('what was thrown away grows older until the browser has gone through all of its memory', { skip: !globalThis.gc && 'needs --expose-gc' }, async () => {
  let at = 0;
  const garbage = thrownAway(() => at), ages = [];
  for (let i = 0; i < 4; i++) { ages.push(garbage()); at += 60000; await sleep(0); }
  assert.deepEqual(ages, [0, 60000, 120000, 180000]);
  globalThis.gc();
  await sleep(0);
  assert.equal(garbage(), 0);
  at += 60000;
  assert.equal(garbage(), 60000, 'and from then on anew');
});
