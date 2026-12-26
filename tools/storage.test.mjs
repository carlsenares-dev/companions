// What was chosen counts for as long as the page is open, also where the browser keeps nothing (runtime/storage.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStorage } from '../runtime/storage.js';

test('a choice that could not be kept counts all the same, also over what was kept before', async () => {
  const kept = new Map([['color', 'sky']]);
  let isFull = true;
  const store = createStorage({ get: key => kept.get(key) ?? null, set(key, value) { if (isFull) throw new Error('full'); kept.set(key, value); } });
  assert.equal(store.get('color'), 'sky');
  store.set('color', 'rose');
  assert.deepEqual([store.get('color'), kept.get('color'), await store.unsaved()], ['rose', 'sky', ['color']]);
  // Once there is room again, what is there counts: another page can have changed it.
  isFull = false;
  store.set('color', 'mint');
  kept.set('color', 'peach');
  assert.deepEqual([store.get('color'), await store.unsaved()], ['peach', []]);
});
