// The file of a hat that somebody made (engine/own-file.js), and that of an unfinished one (engine/made-file.js): what can be in them, what is
// refused, and what locks one.
//   node --test tools/hat-file.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bareWork, EVERYONE, hatWork, inOrder, listOf, listOfWork, readDraft, readKept, writeDraft } from '../engine/made-file.js';
import { drawOutfit, hatHeight, OUTFITS } from '../engine/outfits.js';
import { rowsOfHat } from '../maker/hat-rows.js';
import { HAT, hatOf, hatParts, writeAnimation, writeHat, writeSkin } from '../engine/own-file.js';
import { colored } from './lib/skin-windows.mjs';
import { moved } from './lib/play-windows.mjs';

const ID = 'my-000000000001', WHO = 'my-000000000002', STRAW = { id: ID, name: 'Straw hat', colors: { a: '#E9C46A', b: '#2a9d8f' }, rows: ['aaaaaaaa', '..bbbb..'] };
const file = (hat = {}, more = {}) => ({ format: 'companion-hat', version: 1, for: EVERYONE, hat: { ...STRAW, ...hat }, ...more });
const read = (hat, more) => hatParts(file(hat, more)), rows = (wide, high, letter = 'a') => Array(high).fill(letter.repeat(wide));

test('what it says comes out as it went in, to the letter, and written again it is the same file', () => {
  assert.deepEqual(read(), { for: EVERYONE, hat: STRAW, left: false });
  const text = writeHat({ for: EVERYONE, hat: STRAW }), kept = readKept(text, { id: ID });
  assert.deepEqual([kept.kind, kept.locked, kept.for, kept.hat], ['companion-hat', false, EVERYONE, STRAW]);
  assert.equal(writeHat(kept), text);
});

test('who it is for: everybody, one of ours, or one that somebody made, here or not', () => {
  for (const whose of [EVERYONE, 'bit', 'nobody-we-know', WHO]) assert.equal(read({}, { for: whose })?.for, whose);
  for (const whose of [undefined, null, '', 'Bit', 7, ['bit'], '../bit', '__proto__', 'constructor']) assert.equal(read({}, { for: whose }), null, String(whose));
});

test('"everyone" is no companion: no skin and no animation can be for it, and none of ours is called that', () => {
  assert.equal(readKept(writeSkin({ for: EVERYONE, skin: colored(1, ID) })).problem, 'refused');
  assert.equal(readKept(writeAnimation({ for: EVERYONE, ...moved(1, ID, 'walk') })).problem, 'refused');
  assert.ok(!JSON.parse(readFileSync(new URL('../companions/index.json', import.meta.url), 'utf8')).includes(EVERYONE));
});

test('how large it can be, and that it is refused and not cut when it is larger', () => {
  assert.deepEqual(HAT, { wide: 24, high: 12, colors: 32 });
  for (const [wide, high] of [[1, 1], [24, 1], [1, 12], [24, 12], [7, 3]]) assert.deepEqual(read({ rows: rows(wide, high) })?.hat.rows, rows(wide, high));
  for (const [wide, high] of [[25, 1], [1, 13], [25, 13], [0, 1], [1, 0]]) assert.equal(read({ rows: rows(wide, high) }), null, `${wide} x ${high}`);
});

test('empty rows under it and over it, and empty columns beside it, stay: they say where it sits', () => {
  const floats = ['........', '........', '......a.', '........'];
  assert.deepEqual(read({ rows: floats }).hat.rows, floats);
  for (const none of [['........'], ['.', '.'], []]) assert.equal(read({ rows: none }), null, 'something has to be on it');
});

test('rows that are none, or not equally wide, or with a sign that has no color', () => {
  for (const bad of [null, 'aa', {}, ['aa', 'a'], ['aa', 7], ['aa', null], ['ax'], ['a '], ['a\u0000'], ['é'], ['__proto__']]) assert.equal(read({ rows: bad }), null, JSON.stringify(bad));
});

test('up to 32 colors, each a letter with #RRGGBB', () => {
  const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'], some = n => Object.fromEntries(letters.slice(0, n).map((letter, i) => [letter, `#0000${(i + 10).toString(16).padStart(2, '0')}`]));
  assert.deepEqual(read({ colors: some(32), rows: ['ABCDEFGHIJKLMNOPQRSTUVWX', 'YZabcdef................'] })?.hat.colors, some(32));
  assert.equal(read({ colors: some(33), rows: ['ABCD'] }), null);
  assert.deepEqual(Object.keys(read({ rows: ['a'] }).hat.colors), ['a', 'b'], 'one that is not on it stays');
  for (const colors of [null, [], 'red', {}, { a: 'red' }, { a: '#fff' }, { a: '#12345678' }, { a: '#12345g' }, { a: 7 }, { a: '#123456', ab: '#123456' }, { a: '#123456', '.': '#123456' }, { a: '#123456', '': '#123456' }, { a: '#123456', '<': '#123456' }]) assert.equal(read({ colors, rows: ['a'] }), null, JSON.stringify(colors));
  assert.equal(hatParts(JSON.parse(JSON.stringify(file({ rows: ['a'] })).replace('"a":"#E9C46A"', '"a":"#E9C46A","__proto__":"#123456"'))), null);
  assert.equal({}.a, undefined);
});

test('a name can be missing; without its own id, or with one that is none, it is refused', () => {
  const nameless = file();
  delete nameless.hat.name;
  assert.deepEqual([hatParts(nameless).hat.name, hatParts(nameless).left], ['Unnamed', false]);
  for (const id of [undefined, null, 'straw', 'my-1', `${ID}:3`, 'everyone']) assert.equal(read({ id }), null, String(id));
  assert.equal(readKept(JSON.stringify(file()), { id: WHO }).problem, 'refused', 'and under another name than its id');
});

test('what a later version wrote besides stays with it: it is worn, and can\'t be changed', () => {
  for (const later of [file({ glows: true }), file({}, { by: 'somebody' })]) {
    const kept = readKept(JSON.stringify(later));
    assert.deepEqual([kept.locked, kept.hat], [true, STRAW]);
  }
  assert.deepEqual(readKept(JSON.stringify({ ...file(), version: 2 })), { problem: 'newer' });
});

test('it never throws, whatever it is given', () => {
  const trap = new Proxy({}, { get() { throw new Error('no'); }, ownKeys() { throw new Error('no'); } });
  for (const bad of [undefined, null, 7, 'hat', [], {}, { hat: null }, { for: EVERYONE, hat: [] }, trap, file({ colors: trap })]) assert.equal(hatParts(bad), null);
  for (const bad of [undefined, null, 7, [], {}]) assert.equal(hatOf(bad), null);
});

// ---------- an unfinished one ----------
const begun = (more = {}) => hatWork({ for: EVERYONE, hat: STRAW, over: 'bit', start: 'cap', mirror: true, ...more });
test('a draft says over whose head it is drawn, what it began with and whether both sides are colored at once, and no file has that', () => {
  const back = readDraft(writeDraft({ name: 'Begun', source: begun() }));
  assert.deepEqual([back.kind, back.locked, inOrder(back.source)], ['hat', undefined, inOrder(begun())]);
  assert.deepEqual([listOf('companion-hat', 'bit'), listOf('companion-skin', 'bit'), listOfWork(begun({ for: 'bit' }))], [EVERYONE, 'bit', EVERYONE], 'it belongs to no companion, whomever it is for');
  assert.ok(!/over|start|mirror/.test(writeHat({ for: EVERYONE, hat: STRAW })));
});

test('nothing on it yet is a draft all the same, and no hat', () => {
  for (const drawn of [[], ['........', '........']]) {
    const source = begun({ hat: { ...STRAW, colors: {}, rows: drawn } }), back = readDraft(writeDraft({ name: null, source }));
    assert.deepEqual([back.problem, back.locked, back.source?.hat.rows], [undefined, undefined, drawn]);
    assert.equal(read({ rows: drawn }), null);
  }
});

test('another `for` is other work; another name, companion under it or mirror is not', () => {
  assert.notDeepEqual(bareWork(begun({ for: 'bit' })), bareWork(begun()));
  assert.notDeepEqual(bareWork(begun({ hat: { ...STRAW, rows: ['aa'] } })), bareWork(begun()));
  for (const same of [{ over: 'cat' }, { mirror: false }, { hat: { ...STRAW, name: 'Another' } }]) assert.deepEqual(bareWork(begun(same)), bareWork(begun()), JSON.stringify(same));
});

test('each of ours, drawn as somebody would have, has the squares it has on a head', () => {
  for (const key of Object.keys(OUTFITS.head).filter(key => key !== 'none')) {
    const drawn = rowsOfHat(key), read = hatOf({ id: ID, name: 'A hat', ...drawn });
    assert.ok(read, `${key} can be in a file`);
    assert.deepEqual([read.rows, read.colors, drawn.rows.length], [drawn.rows, drawn.colors, hatHeight(key)], key);
    const squares = [];
    drawOutfit({ head: key, body: 'none' }, {}, { design: {}, L0: 0, R0: 7, top: 0, eyes: [], eyeSquares: new Set(), bodyPx: [], put: (c, r, color) => squares.push([c, r, color]) });
    const latest = new Map(squares.map(([c, r, color]) => [`${c} ${r}`, color])), half = drawn.rows[0].length / 2;
    const again = drawn.rows.flatMap((row, r) => [...row].flatMap((letter, c) => (letter === '.' ? [] : [[`${c - half + 4} ${-1 - r}`, drawn.colors[letter]]])));
    assert.deepEqual(new Map(again.sort()), new Map([...latest].sort()), key);
  }
});
