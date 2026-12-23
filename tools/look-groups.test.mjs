// Which drawings are shown quickly one after the other (tools/look-groups.mjs): how it is noted, and that its table names
// drawings there are. (Whether the table is of today's sources: node tools/look-groups.mjs --check.)
//   node --test tools/look-groups.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LOOK_GROUPS } from '../engine/look-groups-data.js';
import { drawingOf } from '../engine/drawings.js';
import { grouped, watcher } from './look-groups.mjs';

// What a row of drawings, each with how long it shows (ms), is noted as.
function noted(...shown) {
  const watch = watcher();
  let now = 0;
  for (const [keys, ms] of shown) for (const end = now + ms; now < end; now += 20) watch.see(keys.split(' ').filter(Boolean), now);
  return grouped(watch.pairs.values());
}

test('two looks within a second of each other belong together, later ones do not', () => {
  assert.deepEqual(noted(['front.a', 200], ['front.b', 200]), [['front.a', 'front.b']]);
  assert.deepEqual(noted(['front.a', 200], ['front', 900], ['front.b', 200]), [['front.a', 'front.b']]);
  assert.deepEqual(noted(['front.a', 200], ['front', 1100], ['front.b', 200]), []);
  assert.deepEqual(noted(['front.a', 200], ['', 1100], ['front.b', 200]), []);
  assert.deepEqual(noted(['side.a side@4x6', 200]), [['side.a', 'side@4x6']], 'a copy beside it');
});

test('the main drawing only with a look that comes back', () => {
  assert.deepEqual(noted(['front', 500], ['front.a', 200], ['front', 500]), []);
  assert.deepEqual(noted(['front', 500], ['front.a', 200], ['front', 100], ['front.a', 200]), [['front', 'front.a']]);
  assert.deepEqual(noted(['front.a', 200], ['front', 1100], ['front.a', 200]), []);
  assert.deepEqual(noted(['front.a', 200], ['', 100], ['front.a', 200]), [], 'it was gone, and nothing else was there');
});

test('each view by itself, and all that hang together are one group', () => {
  assert.deepEqual(noted(['front.a', 200], ['side.b', 200], ['front.c', 200], ['side.d', 200], ['left.a', 100]), [['front.a', 'front.c'], ['side.b', 'side.d']]);
  assert.deepEqual(noted(['front.a', 100], ['front.b', 1500], ['front.c', 100], ['front', 2000], ['front.x', 100], ['front.y', 100]), [['front.a', 'front.b', 'front.c'], ['front.x', 'front.y']]);
  const watch = watcher();
  watch.see(['front.a'], 0); watch.forget(); watch.see(['front.b'], 20);
  assert.equal(watch.pairs.size, 0, 'another move');
});

test('the table names drawings there are, each in one group at most', () => {
  for (const [id, groups] of Object.entries(LOOK_GROUPS)) {
    const { body } = JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8')), keys = groups.flat();
    for (const key of keys) assert.ok(drawingOf(body, key), `${id} ${key}`);
    assert.equal(new Set(keys).size, keys.length, id);
    assert.ok(groups.every(group => group.length > 1), id);
  }
});
