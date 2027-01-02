import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { newRuntime } from './lib/two-pages.mjs';
import { createKept } from '../preview/kept.js';
import { createMade } from '../maker/companions.js';
import { createDrafts } from '../maker/drafts.js';
import { KINDS, LIMITS, writeDraft } from '../engine/made-file.js';

const id = 'my-000000000001';
const changed = { code: 'changed' };
function browser(values, withLocks = true) {
  let line = Promise.resolve(), full = false;
  const locks = { request(_, job) { const result = line.then(job); line = result.catch(() => {}); return result; } };
  const storage = {
    get length() { return values.size; }, key: i => [...values.keys()][i], getItem: k => values.get(k) ?? null,
    setItem(k, v) { if (full) throw new DOMException('Full', 'QuotaExceededError'); values.set(k, v); },
    removeItem(k) { values.delete(k); },
  };
  return { storage, fill() { full = true; }, async open() {
    const host = createKept({ storage, locks: withLocks && locks, setOnScreen() {} });
    const made = createMade({ host, runtime: newRuntime() }), drafts = createDrafts({ host, made });
    await drafts.ready;
    return { made, drafts, host };
  } };
}

for (const format of [...Object.keys(KINDS), 'companion-draft']) {
  const draft = format === 'companion-draft', prefix = draft ? 'draft.' : 'made.', place = prefix + id;
  for (const [problem, text] of Object.entries({
    refused: JSON.stringify({ format, version: 1, source: {} }), damaged: '{', newer: JSON.stringify({ format, version: 2 }),
    'too-big': 'x'.repeat(LIMITS.file + 1), aside: 'broken',
  })) test(format + ' ' + problem + ' goes alone when full, once', async () => {
    const file = problem === 'aside' ? place + '.damaged-2' : place;
    const values = new Map([[file, problem === 'aside' ? text : '7 ' + text], [place + '.damaged', 'old'], [(draft ? 'made.' : 'draft.') + id, '3 {"format":"companion-draft","version":2}']]);
    if (problem === 'aside') values.set(place, '4 {"format":"companion","version":2}');
    const world = browser(values), first = await world.open(), other = await world.open();
    const entry = page => {
      const owner = draft ? page.drafts : page.made;
      const row = owner.problems().find(one => problem === 'aside' ? one.file === file : one.file !== place + '.damaged');
      assert.ok(row);
      return owner.problemEntry(row);
    };
    const a = entry(first), b = entry(other);
    if ((draft && problem === 'newer') || problem === 'too-big') {
      const store = draft ? first.host.drafts : first.host;
      await assert.rejects(store.remove(id, 7), { code: 'newer' });
      if (draft) {
        const { source } = JSON.parse(readFileSync(new URL('./maker/saved-free-1.json', import.meta.url)));
        await assert.rejects(store.save(id, writeDraft({ source }), 7), { code: 'newer' });
        await assert.rejects(store.restore(id, 7), { code: 'newer' });
        await assert.rejects(store.remove(id, 6), { code: 'newer' });
      }
      const row = { id, rev: 7 };
      await assert.rejects(first.host.removeForGood(draft ? [row] : [], draft ? null : row), { code: 'newer' });
    }
    const before = new Map(values);
    before.delete(a.file);
    world.fill();
    const results = await Promise.allSettled([a.remove(), b.remove()]);
    assert.equal(results[0].value, true);
    assert.equal(results[1].reason?.code, 'changed');
    assert.deepEqual(values, before);
    const next = await world.open();
    assert.ok(!(draft ? next.drafts : next.made).problems().some(one => (one.file ?? place) === a.file));
    assert.deepEqual(values, before);
  });
}

for (const locks of [false, true]) for (const after of [null, '7 fixed', '8 {']) test('changed or missing, locks ' + locks + ', now ' + after, async () => {
  const place = 'made.' + id, values = new Map([[place, '7 {']]), world = browser(values, locks);
  const { made } = await world.open(), entry = made.problemEntry(made.problems()[0]);
  if (after) values.set(place, after); else values.delete(place);
  await assert.rejects(entry.remove(), changed);
  assert.equal(values.get(place) ?? null, after);
  assert.equal((await world.open()).made.problems().length, after ? 1 : 0);
  assert.equal(after ? values.get(place).endsWith(after.slice(1)) : made.problems().length === 0, true);
});

test('ordinary browser changes keep their rules for made files of every kind', async () => {
  for (const format of Object.keys(KINDS)) for (const text of ['{', JSON.stringify({ format, version: 2 })]) {
    const place = 'made.' + id, values = new Map([[place, '7 ' + text]]);
    const { host } = await browser(values).open();
    await assert.rejects(host.restore(id, 0), changed);
    const deletion = await host.remove(id, 7);
    assert.deepEqual((await host.deleted()).all, []);
    const back = await host.restore(id, deletion.rev);
    assert.equal(back.text, text);
    const saved = await host.save(id, 'again', back.rev);
    assert.equal(saved.text, 'again');
    const next = await host.save(id, text, saved.rev);
    await host.removeForGood([], { id, rev: next.rev });
    assert.equal((await host.list()).files.length, 0);
  }
  const { host } = await browser(new Map([['made.' + id, '7 ' + 'x'.repeat(LIMITS.file + 1)]])).open();
  assert.equal((await host.save(id, 'shorter', 7)).text, 'shorter');
});

test('an oversized draft can be deleted by size or by its locked row without parsing it', async t => {
  const key = 'draft.' + id, text = 'x'.repeat(6_000_000);
  const values = new Map([[key, '7 ' + text]]);
  const { parse } = JSON;
  let reads = 0;
  t.mock.method(JSON, 'parse', (raw, ...rest) => {
    if (raw === text) reads++;
    return parse(raw, ...rest);
  });
  const { host, drafts } = await browser(values).open();
  const locked = drafts.problemEntry(drafts.problems()[0]);
  const large = host.drafts.problemEntry({ id, rev: 7, problem: 'too-big' });
  assert.ok(locked && large);
  assert.equal(await large.remove(), true);
  await assert.rejects(locked.remove(), changed);
  assert.equal(values.has(key), false);
  assert.equal(reads, 0);
  const shorter = await browser(new Map([[key, '7 {"format":"companion-draft","version":2}']])).open();
  assert.equal(shorter.host.drafts.problemEntry({ id, rev: 7, problem: 'too-big' }), null);
});

test('a number alone cannot select a whole file for permanent deletion', async () => {
  const place = 'made.' + id, whole = JSON.parse(readFileSync(new URL('./maker/saved-free-1.json', import.meta.url)));
  whole.design.id = id;
  const raw = '7 ' + JSON.stringify(whole), values = new Map([[place, raw]]);
  const { host } = await browser(values).open();
  assert.equal(host.problemEntry({ id, rev: 7, problem: 'damaged' }), null);
  assert.equal(values.get(place), raw);
});

test('a name can be read without accepting the rest of the file', async () => {
  const values = new Map([
    ['made.' + id, '4 {"format":"companion-skin","version":2,"skin":{"name":"   Moss   "}}'],
    ['draft.' + id, '5 {"format":"companion-draft","version":2,"name":"A very long name for a drawing"}'],
    ['draft.' + id + '.damaged', '{"name":"Old"}'],
  ]);
  const { made, drafts } = await browser(values).open();
  assert.equal(made.problemEntry(made.problems()[0]).name, 'Moss');
  assert.deepEqual(drafts.problems().map(one => drafts.problemEntry(one).name), ['Old', 'A very long name for a d']);
});

test('a repair keeping the same number is shown and left exactly as written', async () => {
  const place = 'made.' + id, values = new Map([[place, '7 {']]), world = browser(values);
  const { made } = await world.open(), entry = made.problemEntry(made.problems()[0]);
  const whole = JSON.parse(readFileSync(new URL('./maker/saved-free-1.json', import.meta.url)));
  whole.design.id = id;
  const repaired = '7 ' + JSON.stringify(whole);
  values.set(place, repaired);
  await assert.rejects(entry.remove(), changed);
  assert.equal(values.get(place), repaired);
  assert.deepEqual(made.problems(), []);
  assert.deepEqual((await world.open()).made.problems(), []);
});

test('without locks the last comparison catches a change after the first look', async () => {
  const place = 'made.' + id, values = new Map([[place, '7 {']]), world = browser(values, false);
  const { made } = await world.open(), entry = made.problemEntry(made.problems()[0]);
  const get = world.storage.getItem;
  world.storage.getItem = k => { const raw = get(k); if (k === place) values.set(k, '8 fixed'); return raw; };
  await assert.rejects(entry.remove(), changed);
  assert.equal(values.get(place), '8 fixed');
});

test('a full store with all twenty recovery names in use can still drop just the damaged draft', async t => {
  t.mock.method(console, 'error', () => {});
  const place = 'draft.' + id, values = new Map([[place, '8 {']]);
  for (let n = 1; n <= 20; n++) values.set(place + '.damaged' + (n === 1 ? '' : '-' + n), 'broken ' + n);
  const world = browser(values);
  world.fill();
  const { drafts } = await world.open();
  assert.equal(drafts.problems().length, 21);
  const row = drafts.problems().find(one => one.file === place);
  assert.equal(await drafts.problemEntry(row).remove(), true);
  assert.equal(values.has(place), false);
  assert.equal((await world.open()).drafts.problems().length, 20);
  assert.equal(values.size, 20);
});
