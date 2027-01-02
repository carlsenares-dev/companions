// What was chosen counts for as long as the page is open, also where the browser keeps nothing (runtime/storage.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStorage } from '../runtime/storage.js';
import { namespaced } from '../web/storage.js';

test('a change in another tab and Back refresh the last readable choices until teardown', t => {
  const page = new EventTarget(), end = new AbortController();
  let blocked = false, size = '5';
  globalThis.testStorage = { getItem(key) {
    if (blocked) throw new Error('Blocked');
    return key === 'tabs.size' ? size : null;
  } };
  t.after(() => { delete globalThis.testStorage; });
  const store = namespaced('testStorage', 'tabs.');
  store.watch(page, end.signal);
  assert.equal(store.get('size'), '5');
  for (const [type, value, expected] of [['storage', '6', '6'], ['pageshow', null, null], ['storage', '7', null]]) {
    size = value;
    page.dispatchEvent(Object.assign(new Event(type), { key: 'tabs.size', persisted: true }));
    blocked = true;
    assert.equal(store.get('size'), expected);
    blocked = false;
    if (type === 'pageshow') end.abort();
  }
});

test('a successful read after another tab deletes a choice clears both browser and runtime caches', () => {
  const saved = new Map([['size', '5']]), store = createStorage(createStorage(saved));
  assert.equal(store.get('size'), '5');
  saved.delete('size');
  assert.equal(store.get('size', '4'), '4');
});

test('only refused writes carry over to another start, until a write succeeds', async () => {
  const saved = new Map([['size', '2'], ['activity', 'calm']]), refused = new Map();
  const first = createStorage({ get: k => saved.get(k), set() { throw new Error('full'); } }, refused);
  assert.equal(first.get('activity'), 'calm');
  first.set('size', '5');
  saved.delete('activity');
  const next = createStorage(saved, refused);
  assert.deepEqual([next.get('activity'), next.get('size'), await next.unsaved()], [null, '5', ['size']]);
  next.set('size', '6');
  assert.equal(refused.size, 0);
});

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
