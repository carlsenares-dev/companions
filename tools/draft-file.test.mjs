// The file of a draft (engine/made-file.js): a drawing or a skin somebody still works on.
//   node --test tools/draft-file.test.mjs
import './lib/wear-design.mjs';                                // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anySource } from './lib/drawn-sources.mjs';
import { SKIN } from './lib/own-files.mjs';
import { isTooLong, markOf, MAX_FILE, readDraft, skinWork, writeDraft } from '../engine/made-file.js';
import { emptySource, paint } from '../maker/source.js';

const bit = JSON.parse(readFileSync(new URL('./maker/bit.json', import.meta.url), 'utf8')), MARK = markOf(bit);
const changed = more => JSON.stringify({ ...JSON.parse(writeDraft({ name: 'Pebble', was: MARK, source: bit })), ...more });
const backwards = value => (Array.isArray(value) ? value.map(backwards) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).reverse().map(key => [key, backwards(value[key])])) : value);

test('what was written is read again, also an empty grid and a drawing nothing can be made of yet', () => {
  const sources = [bit, emptySource('floats', 4, 48), paint(emptySource(), 'front', [[3, 3]], '#ff0000'), ...Array.from({ length: 200 }, (_, i) => anySource(i))];
  for (const source of sources) for (const [name, was] of [[null, null], ['Pebble 🐸', MARK]]) {
    const text = writeDraft({ name, was, source });
    assert.deepEqual(readDraft(text), { name, was, source });
    assert.equal(writeDraft(readDraft(text)), text);
  }
});

test('its text and the mark of its drawing depend on what it says, not on the order it was put together in', () => {
  assert.equal(writeDraft({ source: backwards(bit) }), writeDraft({ source: bit }));
  assert.equal(markOf(backwards(bit)), MARK);
  assert.equal(markOf(JSON.parse(JSON.stringify(bit))), MARK);
  // (Kept in files for as long as somebody works on a drawing: another way to work it out would make every draft a stranger to its companion.)
  assert.equal(markOf({ b: [1, 'ä'], a: null }), '3kr6ks7utq');
  const marks = new Set(Array.from({ length: 1000 }, (_, i) => markOf(anySource(i))));
  assert.equal(marks.size, new Set(Array.from({ length: 1000 }, (_, i) => writeDraft({ source: anySource(i) }))).size, 'another drawing has another one');
});

test('what a newer version wrote is locked: whatever would be lost by writing it again', () => {
  const locked = (text, source = null, name = null) => assert.deepEqual(readDraft(text), { name, was: null, source, locked: true }, text.slice(0, 200));
  locked(changed({ version: 2 }));
  locked(changed({ version: 99999999999999999999999, source: 'something else' }));
  locked(changed({ mood: 'happy' }), bit, 'Pebble');
  locked(changed({ source: { ...bit, by: 2 } }), null, 'Pebble');
  locked(changed({ source: { ...bit, plan: 'player' } }), null, 'Pebble');
  locked(changed({ source: { ...bit, tail: 'long' } }), bit, 'Pebble');
  for (const picks of [{ walk: 'moonwalk' }, { pointer: 'laserdot' }]) locked(changed({ source: { ...bit, picks } }), { ...bit, picks: {} }, 'Pebble');
  locked(changed({ source: { ...bit, front: { ...bit.front, art: ['A'] } } }), null, 'Pebble');
  for (const name of ['', ' Pebble', 'Peb\u202eble', 5, ['Pebble']]) assert.equal(readDraft(changed({ name })).locked, true, JSON.stringify(name));
  for (const was of ['', 5, 'A long and quite different way to say it', {}]) assert.equal(readDraft(changed({ was })).locked, true, JSON.stringify(was));
  // Nothing is lost of one without a name or a mark.
  assert.deepEqual(readDraft(changed({ name: undefined, was: undefined })), { name: null, was: null, source: bit });
});

// ---------- a skin's ----------
const { skin } = SKIN, MADE = 'my-000000000001', { from, ...inSource } = { ...skin, from: 'gold' }, work = skinWork({ for: 'ghost', skin });
const skinDraft = more => JSON.stringify({ ...JSON.parse(writeDraft({ name: 'Dusk', was: MARK, source: work })), ...more });

test('a draft of a skin says so, and is read again as it was written', () => {
  assert.deepEqual(work, { plan: 'skin', by: 1, for: 'ghost', id: skin.id, skin });
  for (const one of [work, skinWork({ for: 'bit', skin: { ...skin, from } }), skinWork({ for: MADE, skin: inSource })]) for (const [name, was] of [[null, null], ['Dusk', MARK]]) {
    const text = writeDraft({ name, was, source: one });
    assert.deepEqual(readDraft(text), { kind: 'skin', name, was, source: one });
    assert.equal(writeDraft(readDraft(text)), text);
  }
});

test('a draft of a skin with something this version doesn\'t know is locked, and still says that it is a skin\'s', () => {
  const locked = (more, source, name = 'Dusk') => assert.deepEqual(readDraft(skinDraft(more)), { kind: 'skin', name, was: null, source, locked: true }, JSON.stringify(more).slice(0, 200));
  locked({ mood: 'happy' }, work);
  locked({ source: { ...work, tail: 'long' } }, work);
  locked({ source: { ...work, skin: { ...skin, glow: 1 } } }, work);
  locked({ source: { ...work, by: 2 } }, null);
  locked({ source: { ...work, for: 'Not one of ours' } }, null);
  locked({ source: { ...work, id: MADE } }, null);
  locked({ source: { ...work, skin: null } }, null);
  locked({ source: { plan: 'skin' } }, null);
  locked({ name: 5 }, work, null);
  // (Only one of ours has skins to start from.)
  locked({ source: { ...work, for: MADE, skin: { ...skin, from } } }, skinWork({ for: MADE, skin }));
});

test('what is no draft is damaged', () => {
  const texts = ['', 'nonsense', '{', 'null', '[]', '3', '"text"', writeDraft({ source: bit }).slice(0, -1), changed({ format: 'companion' }), changed({ format: undefined }),
    ...[undefined, '1', 0, -1, 1.5, null].map(version => changed({ version })), ...[undefined, null, [], 'text', 3].map(source => changed({ source }))];
  for (const text of [...texts, undefined, null, 5, {}]) assert.deepEqual(readDraft(text), { problem: 'damaged' }, String(text).slice(0, 200));
});

test('its length counts in bytes, and one that is too long stays as it is', () => {
  const long = (bytes, fill) => { const text = changed({}), room = bytes - Buffer.byteLength(text); return text + fill.repeat(room / Buffer.byteLength(fill)); };
  assert.deepEqual(readDraft(long(MAX_FILE, ' ')).source, bit);
  assert.deepEqual(readDraft(long(MAX_FILE + 1, ' ')), { name: null, was: null, source: null, locked: true });
  for (const [fill, each] of [['a', 1], ['ä', 2], ['€', 3], ['🐸', 4]]) {
    const most = Math.floor(MAX_FILE / each);
    assert.deepEqual([isTooLong(fill.repeat(most)), isTooLong(fill.repeat(most + 1))], [false, true], fill);
  }
});
