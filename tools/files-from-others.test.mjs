import test from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { readFileSync } from 'node:fs';
import { createKept } from '../preview/kept.js';
import { tabs } from './lib/two-pages.mjs';
import { everyMoment } from './lib/made-plays.mjs';
import { designOf, small, withTinted } from './lib/drawn-skins.mjs';
import { ANIMATION, SKIN } from './lib/own-files.mjs';
import { inOrder, markOf, readDraft, readKept, readMade, writeDraft, writeMade } from '../engine/made-file.js';
import { cleanSource, same } from '../engine/made-source.js';

const sample = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const drawn = sample('./maker/saved-free-1.json');
const id = n => 'my-' + String(n).padStart(12, '0');
const deep = n => '['.repeat(n) + ']'.repeat(n);
const file = (depth, n = 1, version = 1) => JSON.stringify({ ...drawn, version, built: 'abc', design: { ...drawn.design, id: id(n), extra: null } }).replace('"extra":null', '"extra":' + deep(depth));

test('depth counts objects and lists, including the file', t => {
  const depth = value => value && typeof value === 'object' ? 1 + Math.max(0, ...Object.values(value).map(depth)) : 0;
  const samples = [drawn, sample('./maker/saved-free-2.json'), sample('./skin/saved-1.json'), SKIN, ANIMATION, JSON.parse(writeDraft(drawn))];
  const source = everyMoment(withTinted(small(), [id(2), 3]));
  const built = writeMade({ design: { ...designOf(source), id: id(1) }, source, built: true });
  assert.equal(readKept(built, { source: true }).built, true);
  samples.push(JSON.parse(built), JSON.parse(writeDraft({ source })));
  const deepest = Math.max(...samples.map(depth));
  t.diagnostic('Deepest sample: ' + deepest);
  assert.ok(deepest < 32);
  for (const read of [readMade, readKept]) for (const source of [false, true]) {
    assert.equal(read(file(62), { source }).locked, true);
    assert.deepEqual(read(file(63), { source }), { problem: 'damaged' });
    assert.deepEqual(read(file(60000, 1, 2), { source }), { problem: 'newer' });
  }
  assert.equal(readDraft(writeDraft(drawn).replace('{', '{"extra":' + deep(64) + ',')).problem, 'damaged');
});

test('a failed mark does not make a readable design ours or unlock it', t => {
  const text = file(1), encode = TextEncoder.prototype.encode;
  t.mock.method(TextEncoder.prototype, 'encode', function (value) {
    if (value !== text) throw new RangeError();
    return encode.call(this, value);
  });
  assert.equal(markOf(drawn.design), null);
  const written = JSON.parse(writeMade({ ...drawn, built: true }));
  assert.equal(written.built, undefined);
  assert.deepEqual(written.source, drawn.source);
  const result = readKept(text, { source: true });
  assert.equal(result.locked, true);
  assert.equal(result.built, 'abc');
  assert.equal(result.design.id, id(1));
});

test('two copies of a locked draft agree even inside a deeply nested source', () => {
  const kind = '{"x":'.repeat(3000) + '0' + '}'.repeat(3000);
  const text = `{"format":"companion-draft","version":9007199254740993,"source":{"kind":${kind}}}`;
  assert.equal(readDraft(text).locked, true);
  const first = JSON.parse(text), second = JSON.parse(text);
  assert.equal(same(first, second), true);
  assert.equal(same(first.source, second.source), true);
  assert.equal(same(first, JSON.parse(text.replace(':0}', ':1}'))), false);
});

test('a deep value cannot break a comparison, a mark or a write', () => {
  const extra = JSON.parse(deep(60000)), design = { ...drawn.design, extra };
  assert.equal(same(extra, JSON.parse(deep(60000))), true);
  assert.equal(same(extra, JSON.parse(deep(59999))), false);
  assert.equal(inOrder(design), undefined);
  assert.equal(markOf(design), null);
  assert.equal(writeMade({ design, built: true }), '');
  assert.deepEqual(cleanSource({ ...drawn.source, extra }), cleanSource(drawn.source));
});

test('repeated deeply nested imports leave all the room for the next drawing', async () => {
  const world = tabs(), page = await world.open();
  for (let n = 1; n <= 22; n++) {
    const text = file(120000, n);
    for (const how of [undefined, 'both', 'replace']) assert.equal((await page.made.takeIn(text, { how })).refused.code, 'damaged');
    assert.equal(world.text(id(n)), null);
  }
  const next = await world.open();
  assert.deepEqual(next.made.problems(), []);
  const text = file(5);
  assert.equal((await next.made.takeIn(text)).id, id(1));
  assert.equal(world.text(id(1)), text);
  assert.equal((await world.open()).files.kept(id(1)).locked, true);
});

test('a later source version keeps its deep file and its deletion intact', async () => {
  for (const draft of [true, false]) {
    const format = draft ? 'companion-draft' : 'companion';
    const text = `{"format":"${format}","version":1,"source":{"by":2,"extra":${deep(1000)}}}`;
    if (draft) assert.equal(readDraft(text).locked, true);
    else for (const read of [readMade, readKept]) assert.deepEqual(read(text), { problem: 'newer' });
    const prefix = draft ? 'draft.' : 'made.';
    const entries = new Map([[prefix + id(1), '5 ' + text], [prefix + id(2), '-7 123 ' + text]]);
    const storage = { length: 2, key: i => [...entries.keys()][i], getItem: at => entries.get(at) ?? null, setItem: () => assert.fail('unexpected write') };
    const host = createKept({ storage }), store = draft ? host.drafts : host;
    assert.equal((await store.list()).files[0].text, text);
    assert.deepEqual((await store.deleted()).all, []);
    await assert.rejects(store.restore(id(2), 7), { code: 'newer' });
    // The next save only fits if the old deletion gives up its text.
    const deleted = prefix + id(2), before = entries.get(deleted);
    storage.setItem = (key, value) => {
      if (key === 'made.' + id(3) && entries.get(deleted) === before) throw Object.assign(new Error(), { name: 'QuotaExceededError' });
      entries.set(key, value);
    };
    await assert.rejects(host.save(id(3), 'another', 0), { code: 'write-failed' });
    assert.equal(entries.get(deleted), before);
  }
});

test('Undo leaves a deep file in place, even with its deletion number', async () => {
  for (const [version, code] of [[1, 'damaged'], [2, 'newer']]) {
    const key = 'made.' + id(1), raw = '-7 123 ' + file(6000, 1, version);
    const storage = { length: 1, key: () => key, getItem: name => name === key ? raw : null, setItem: () => assert.fail('unexpected write') };
    const host = createKept({ storage });
    assert.deepEqual((await host.deleted()).all, []);
    await assert.rejects(host.restore(id(1), 7), { code });
    assert.deepEqual((await host.list()).files, []);
  }
});

test('a cycle and flicker in a supplied design get the same answer when reopened', async () => {
  const full = ch => Array(44).fill(ch.repeat(48));
  const body = { kind: 'art', art: full('K'), palette: { K: '#000000', w: '#FFFFFF' }, eyes: { style: 'none', at: [] }, legs: { style: 'none', length: 2 } };
  for (const more of [{ variants: { flap: { art: full('w') } }, cycle: { variants: ['', 'flap'], every: 40 } },
    { flicker: { every: 60, frames: [{ K: 'w' }, {}] } }]) {
    const design = { id: id(1), name: 'F', body: { ...body, ...more } };
    const text = JSON.stringify({ format: 'companion', version: 1, design });
    const world = tabs(), page = await world.open();
    const before = readKept(text), after = readKept(text, { source: true });
    assert.deepEqual(before, after);
    assert.equal((await page.made.takeIn(text)).id, id(1));
    assert.deepEqual((await world.open()).files.kept(id(1)).design, before.design);
    assert.equal(world.text(id(1)), text);
    const nested = text.replace('"body":{', '"body":{"extra":' + deep(6000) + ',');
    assert.equal((await page.made.takeIn(nested, { how: 'replace' })).refused.code, 'damaged');
    assert.equal(world.text(id(1)), text);
  }
});
