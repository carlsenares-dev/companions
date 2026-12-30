import test from 'node:test';
import assert from 'node:assert/strict';
import { createKept } from '../preview/kept.js';

const id = n => 'my-' + String(n).padStart(12, '0');
const limit = 9e15;
const old = '{"format":"companion","version":1}';
for (const n of [limit - 1000001, limit - 1000000, limit - 999999, limit - 2, limit - 1, limit, limit + 1, Number.MAX_SAFE_INTEGER]) {
  test('saving twice and opening again with change ' + n, async () => {
    const values = new Map([['made.' + id(1), n + ' original'], ['made.' + id(2), String(n)], ['made.' + id(3), '-' + n + ' 42 ' + old]]);
    const storage = { get length() { return values.size; }, key: i => [...values.keys()][i], getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) };
    const open = () => createKept({ storage, locks: { request: (_, job) => job() } });
    const first = open(), { files } = await first.list();
    assert.deepEqual(files.map(f => f.text), ['original']);
    if (n >= limit - 1000000) {
      assert.ok(files[0].rev < 10);
      await assert.rejects(first.save(id(1), 'late', n), { code: 'changed' });
      await assert.rejects(first.restore(id(3), n), { code: 'changed' });
    }
    const saved = await first.save(id(4), 'mine', 0);
    await first.save(id(4), 'again', saved.rev);
    for (const page of [first, open(), open()]) {
      const entries = (await page.list()).files;
      assert.deepEqual(entries.map(f => f.text), ['original', 'again']);
      const { all } = await page.deleted();
      assert.deepEqual(all.map(f => [f.text, f.at]), [[old, 42]]);
      assert.match(values.get('made.' + id(2)), /^\d+$/);
    }
    const next = open();
    assert.equal((await next.restore(id(3), (await next.deleted()).all[0].rev)).text, old);
  });
}

test('a page counting across the boundary never accepts the number it replaced', async () => {
  const n = limit - 1000000;
  const values = new Map([['made.' + id(1), n - 1 + ' a'], ['made.' + id(2), n + ' b']]);
  const storage = { get length() { return values.size; }, key: i => [...values.keys()][i], getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) };
  for (let i = 0; i < 2; i++) {
    const page = createKept({ storage });
    assert.equal((await page.list()).files[1].text, 'b');
    await assert.rejects(page.save(id(2), 'late', n), { code: 'changed' });
  }
});
