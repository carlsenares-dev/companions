// A building block somebody drew, asked from outside: what its file may say, what a file made to do harm gets, how the block is
// drawn at each height, and that a choice of one outlives its file.
//   node --test tools/made-blocks-outside.test.mjs
import { startLive } from './live-runtime.mjs';               // (first: it brings what the engine needs of a page)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { pixelCanvases } from './lib/pixel-canvas.mjs';
import { testDesign } from './skin/test-design.mjs';
import { blockWork, drawBlock, kindOf, stackOf } from '../engine/abilities/playerblocks.js';
import { cushion, tumble } from '../engine/abilities/playerbox.js';
import { clockNow } from '../engine/clock.js';
import { makeCompanion } from '../engine/companion.js';
import { env } from '../engine/core.js';
import { readKept, withId } from '../engine/made-file.js';
import { bringBlocks } from '../engine/own-blocks.js';
import { writeBlock } from '../engine/own-file.js';
import { applySettings, settingsOf } from '../engine/settings.js';
import { props } from '../engine/stage.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

pixelCanvases();

const ID = 'my-abc123def456', OTHER_ID = 'my-000000000000', FORMAT = 'companion-block', MAX_BYTES = 256 * 1024;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789ÀÁ';
const SPECIAL_KEYS = ['__proto__', 'constructor', 'prototype', 'toString', 'hasOwnProperty', 'valueOf'];
const DIRECTION = ['\u061C', '\u200E', '\u200F', '\u202A', '\u202B', '\u202C', '\u202D', '\u202E', '\u2066', '\u2067', '\u2068', '\u2069'];

const FULL = Array(7).fill('aaaaaaaaaa');
const block = (fields = {}) => ({ id: ID, name: 'Brick', colors: { a: '#B5483A' }, rows: FULL, ...fields });
const file = (fields = {}) => ({ format: FORMAT, version: 1, for: 'everyone', block: block(), ...fields });
const kept = (value, locked = false) => ({ kind: FORMAT, for: 'everyone', block: value.block, locked });
const read = value => readKept(JSON.stringify(value));
const without = (value, key) => Object.fromEntries(Object.entries(value).filter(([one]) => one !== key));
const palette = keys => Object.fromEntries([...keys].map((key, i) => [key, `#${(i * 0x050709 + 0x102030).toString(16).padStart(6, '0')}`]));
const nested = depth => '['.repeat(depth) + '0' + ']'.repeat(depth);
// This many painted squares, from the ground up and from the left.
const painted = count => Array.from({ length: 7 }, (_, r) => { const n = Math.min(10, Math.max(0, count - (6 - r) * 10)); return 'a'.repeat(n) + '.'.repeat(10 - n); });

function expectProblem(expected, cases, reader = read) {
  assert.deepEqual(cases.map(([label, input]) => [label, reader(input)]), cases.map(([label]) => [label, { problem: expected }]));
}
const refusedBlocks = cases => expectProblem('refused', cases.map(([label, fields]) => [label, file({ block: block(fields) })]));
const labeled = values => values.map(value => [JSON.stringify(value) ?? 'nothing', value]);

// ---------- what a file may say ----------
test('both example files are read as they are written, whether an id is asked for or not', () => {
  for (const name of ['stripe', 'pip']) {
    const text = readFileSync(new URL(`./blocks/${name}.json`, import.meta.url), 'utf8'), value = JSON.parse(text);
    for (const options of [undefined, {}, { id: value.block.id }]) assert.deepEqual(readKept(text, options), kept(value), name);
    assert.deepEqual(readKept(text, { id: ID }), { problem: 'refused' }, `${name}: under another id`);
  }
});

test('nobody can change a block that was read', () => {
  const { block: one } = read(file());
  assert.deepEqual([one, one.colors, one.rows].map(Object.isFrozen), [true, true, true]);
});

test('seven rows, not six and not eight', () => {
  assert.deepEqual(read(file()), kept(file()));
  refusedBlocks([0, 1, 6, 8, 14].map(count => [`${count} rows`, { rows: Array(count).fill('aaaaaaaaaa') }]));
  refusedBlocks([['an empty row more, at the top', { rows: ['..........', ...FULL] }]]);
});

test('ten signs in every row, not nine and not eleven', () => {
  refusedBlocks([9, 11].map(count => [`${count} signs`, { rows: Array(7).fill('a'.repeat(count)) }]));
  for (let r = 0; r < 7; r++) refusedBlocks(['aaaaaaaaa', 'aaaaaaaaaaa', 'aaaaaaaaaa.', ''].map(row => [`row ${r}: "${row}"`, { rows: FULL.with(r, row) }]));
});

test('35 painted squares are enough, 34 are not', () => {
  const at = count => file({ block: block({ rows: painted(count) }) });
  for (const count of [35, 36, 69, 70]) assert.deepEqual(read(at(count)), kept(at(count)), `${count}`);
  expectProblem('refused', [0, 1, 10, 33, 34].map(count => [`${count}`, at(count)]));
});

test('one square on the ground is enough, none is not, however many there are above it', () => {
  for (let c = 0; c < 10; c++) {
    const value = file({ block: block({ rows: FULL.with(6, '.'.repeat(c) + 'a' + '.'.repeat(9 - c)) }) });
    assert.deepEqual(read(value), kept(value), `in column ${c}`);
  }
  refusedBlocks([['60 squares, none on the ground', { rows: FULL.with(6, '..........') }]]);
  // Exactly 35 with one of them on the ground, and the same 35 without that one there.
  const rows = ['....aaaa..', 'aaaaaaaaaa', 'aaaaaaaaaa', 'aaaaaaaaaa', '..........', '..........', '.........a'], least = file({ block: block({ rows }) });
  assert.deepEqual(read(least), kept(least));
  refusedBlocks([['35 squares, none on the ground', { rows: rows.with(5, '.........a').with(6, '..........') }]]);
});

test('an empty top row is allowed, and the order of the rows stays', () => {
  const value = file({ block: block({ colors: palette('abcdef'), rows: ['..........', 'aaaaaaaaaa', 'bbbbbbbbbb', 'cccccccccc', 'dddddddddd', 'eeeeeeeeee', 'f.........'] }) });
  assert.deepEqual(read(value), kept(value));
});

test('rows that are missing or no list of texts are refused', () => {
  expectProblem('refused', [['missing', file({ block: without(block(), 'rows') })]]);
  refusedBlocks([null, 7, true, 'aaaaaaaaaa', {}, [], Object.fromEntries(FULL.entries()), Array(7).fill(7), Array(7).fill(1111111111), Array(7).fill(null), Array(7).fill([...'aaaaaaaaaa'])]
    .map(rows => [JSON.stringify(rows), { rows }]));
  for (const row of [7, null, [], {}, true]) refusedBlocks([[`one row is ${JSON.stringify(row)}`, { rows: FULL.with(3, row) }]]);
});

test('a sign without a color is refused', () => {
  refusedBlocks(['b', 'A', ' ', '\n', '\u0000', '-', 'À', 'à', '\u202E'].map(sign => [JSON.stringify(sign), { rows: FULL.with(2, 'aaaa' + sign + 'aaaaa') }]));
  refusedBlocks([['a picture sign, two units long', { rows: FULL.with(2, 'aaaaaaaa🧱') }], ['ten picture signs', { rows: FULL.with(2, '🧱'.repeat(10)) }]]);
});

test('every letter there is can be a color, and nothing beside them', () => {
  for (const letter of LETTERS) {
    const value = file({ block: block({ colors: { [letter]: '#0a1B2c' }, rows: Array(7).fill(letter.repeat(10)) }) });
    assert.deepEqual(read(value), kept(value), letter);
  }
  refusedBlocks(['', '.', ' ', 'aa', 'a\n', '-', '_', '@', '[', '`', '{', '/', ':', 'Â', 'à', 'á', 'A\u0300', 'é', '١', 'а', '🧱', '\u202E', ...SPECIAL_KEYS]
    .map(key => [JSON.stringify(key), { colors: { a: '#B5483A', [key]: '#123456' } }]));
});

test('a color is # and six digits, also one that no square has', () => {
  for (const color of ['#000000', '#ffffff', '#AbCdEf', '#012345']) {
    const value = file({ block: block({ colors: { a: color, b: color } }) });
    assert.deepEqual(read(value), kept(value), color);
  }
  const wrong = ['', '#', '#abc', '#12345', '#1234567', '#12345678', '123456', '1234567', '#12345g', ' #123456', '#123456 ', '#123456\n', '\n#123456', 'red', 'rgb(1,2,3)',
    '#１２３４５６', 7, 0x123456, null, true, [], ['#123456'], {}];
  for (const letter of ['a', 'b']) refusedBlocks(labeled(wrong).map(([label, color]) => [`${letter}: ${label}`, { colors: { a: '#B5483A', b: '#B5483A', [letter]: color } }]));
});

test('32 colors, not 33, counting those that no square has', () => {
  const at = count => file({ block: block({ colors: palette('a' + LETTERS.replace('a', '').slice(0, count - 1)) }) });
  for (const count of [1, 31, 32]) { assert.equal(Object.keys(at(count).block.colors).length, count); assert.deepEqual(read(at(count)), kept(at(count)), `${count}`); }
  expectProblem('refused', [33, 64].map(count => [`${count}`, at(count)]));
});

test('colors that are missing or no table are refused', () => {
  expectProblem('refused', [['missing', file({ block: without(block(), 'colors') })]]);
  refusedBlocks(labeled([null, 7, '#B5483A', [], ['#B5483A'], {}]).map(([label, colors]) => [label, { colors }]));
});

test('it is for everyone, or refused', () => {
  expectProblem('refused', [['missing', without(file(), 'for')],
    ...labeled([null, 7, [], ['everyone'], {}, '', 'Everyone', 'everyone ', 'everyone\n', 'spark', 'skin-gardener', ID, OTHER_ID, ...SPECIAL_KEYS]).map(([label, value]) => [label, file({ for: value })])]);
});

test('a block that is missing or no object is refused', () => {
  expectProblem('refused', [['missing', without(file(), 'block')], ...labeled([null, 7, 'block', true, [], [block()]]).map(([label, value]) => [label, file({ block: value })]),
    ['under a hat’s name', { ...without(file(), 'block'), hat: block() }]]);
});

test('an id is my- and twelve small letters or digits', () => {
  for (const id of [ID, OTHER_ID, 'my-zzzzzzzzzzzz', 'my-999999999999']) assert.deepEqual(read(file({ block: block({ id }) })), kept(file({ block: block({ id }) })), id);
  expectProblem('refused', [['missing', file({ block: without(block(), 'id') })]]);
  refusedBlocks(labeled([null, 7, [], [ID], {}, '', 'my-', ID.slice(0, -1), `${ID}7`, ID.toUpperCase(), 'my-Abc123def456', 'my-abc123def45_', 'my-abc123def45é', ` ${ID}`, `${ID} `, `${ID}\n`,
    `block:${ID}`, 'abc123def456', 'everyone', 'linen', ...SPECIAL_KEYS]).map(([label, id]) => [label, { id }]));
});

test('a known id has to be the one in the file', () => {
  const text = JSON.stringify(file({ block: block({ id: OTHER_ID }) }));
  assert.equal(readKept(text, { id: OTHER_ID }).block.id, OTHER_ID);
  assert.deepEqual(readKept(text, { id: ID }), { problem: 'refused' });
});

// ---------- names, and what locks a file ----------
const named = name => file({ block: block({ name }) });

test('a missing name is Unnamed and locks nothing, an empty one or none at all locks', () => {
  assert.deepEqual(read(file({ block: without(block(), 'name') })), kept(named('Unnamed')));
  for (const name of ['', '   ', 7, 0, null, true, false, [], ['Brick'], {}, '\u0000', '\u202E']) assert.deepEqual(read(named(name)), kept(named('Unnamed'), true), JSON.stringify(name));
});

for (const [label, sign] of [['plain letters', 'x'], ['letters of two bytes', 'é'], ['picture signs', '🧱'], ['a letter with a loose accent', 'x\u0301'], ['joined picture signs', '👩‍🎨']]) {
  test(`a name of 24 stays, of 25 it is cut to 24 and locks: ${label}`, () => {
    assert.deepEqual(read(named(sign.repeat(24))), kept(named(sign.repeat(24))));
    assert.deepEqual(read(named(sign.repeat(25))), kept(named(sign.repeat(24)), true));
  });
}

test('a name has at most 384 units, however few signs they are', () => {
  const sign = 'x' + '\u0301'.repeat(15), longest = sign.repeat(24);
  assert.equal(longest.length, 384);
  assert.deepEqual(read(named(longest)), kept(named(longest)));
  const one = read(named(`${longest}\u0301`));
  assert.equal(one.locked, true);
  assertName(one.block.name);
});

test('controls and signs that turn direction go from a name and lock it', () => {
  for (const sign of ['\u0000', '\u0007', '\u001B', '\u007F', ...DIRECTION]) assert.deepEqual(read(named(`Br${sign}ick`)), kept(named('Brick'), true), `U+${sign.charCodeAt(0).toString(16)}`);
});

test('spaces at the ends and doubled ones go from a name and lock it', () => {
  for (const name of [' Red brick', 'Red brick ', 'Red  brick', '  Red    brick  ', 'Red \t brick', 'Red \n brick']) assert.deepEqual(read(named(name)), kept(named('Red brick'), true), JSON.stringify(name));
  assert.deepEqual(read(named('Red brick')), kept(named('Red brick')));
});

test('a field nobody knows locks the file, wherever it is, and changes nothing else', () => {
  for (const [key, value] of [['note', 'later'], ['locked', false], ['locked', true], ['size', 2], ['hat', block()], ['', 0], ['Rows', []]]) {
    assert.deepEqual(read({ ...file(), [key]: value }), kept(file(), true), `${key} at the top`);
    assert.deepEqual(read(file({ block: block({ [key]: value }) })), kept(file(), true), `${key} in the block`);
  }
});

// ---------- the four answers ----------
test('what is no text, no JSON or no object is damaged', () => {
  const good = JSON.stringify(file());
  expectProblem('damaged', [['nothing', undefined], ['null', null], ['a number', 3], ['a list', []], ['an object', file()], ['a boxed text', new String(good)], ['bytes', Buffer.from(good)],
    ['empty', ''], ['a space', ' '], ['cut off', good.slice(0, -1)], ['something behind it', `${good}x`], ['two of them', good + good], ['a comma too many', `${good.slice(0, -1)},}`],
    ['a BOM', `\uFEFF${good}`], ...['null', '42', 'true', '[]', '"block"', `[${good}]`].map(text => [text, text])], readKept);
});

test('a format that is none and a version that is no whole number are damaged', () => {
  expectProblem('damaged', [['no format', without(file(), 'format')], ['no version', without(file(), 'version')],
    ...labeled([null, 7, [], [FORMAT], {}, '', 'Companion-block', 'companion_block', 'companion block', 'companion-block2', `${FORMAT}\n`, ` ${FORMAT}`, 'a'.repeat(33), '__proto__', 'toString']).map(([label, format]) => [label, file({ format })]),
    ...labeled([0, -1, 0.5, 1.5, 2.5, '1', null, [], [1], {}, true]).map(([label, version]) => [`version ${label}`, file({ version })])]);
  expectProblem('damaged', ['-0', '-1e999', '1.0000001'].map(version => [version, JSON.stringify(file()).replace('"version":1', `"version":${version}`)]), readKept);
});

test('one can be written 1.0 or 1e0', () => {
  for (const version of ['1.0', '1e0']) assert.deepEqual(readKept(JSON.stringify(file()).replace('"version":1', `"version":${version}`)), kept(file()), version);
});

test('a format or a version of later is newer, whatever else is in it', () => {
  expectProblem('newer', [['a format of later', file({ format: 'companion-later' })], ['the longest', file({ format: 'a'.repeat(32) })], ['one letter', file({ format: 'a' })], ['constructor', file({ format: 'constructor' })],
    ['nothing else', { format: 'companion-later', version: 1 }], ['version 2', file({ version: 2 })], ['version 1000', file({ version: 1000 })],
    ['version 2 of another shape', file({ version: 2, for: 'spark', block: { rows: 7 } })], ['version 2 without a block', { format: FORMAT, version: 2 }]]);
});

function withBytes(size) {
  const base = JSON.stringify(file({ note: '' })), room = size - Buffer.byteLength(base), signs = 'é界🧱', each = Buffer.byteLength(signs);
  const text = base.replace('"note":""', `"note":"${signs.repeat(Math.floor(room / each))}${'x'.repeat(room % each)}"`);
  assert.equal(Buffer.byteLength(text), size);
  return text;
}
test('256 KiB are read, one byte more is too big, counted in bytes and not in signs', () => {
  assert.deepEqual(readKept(withBytes(MAX_BYTES)), kept(file(), true));
  for (const text of [withBytes(MAX_BYTES + 1), `${withBytes(MAX_BYTES)} `, 'x'.repeat(MAX_BYTES + 1), '界'.repeat(MAX_BYTES / 3 + 1)]) assert.deepEqual(readKept(text), { problem: 'too-big' });
});

test('any line ends between the parts are the same file', () => {
  for (const end of ['\n', '\r\n', '\r']) assert.deepEqual(readKept(end + JSON.stringify(file(), null, 2).replaceAll('\n', end) + end), kept(file()), JSON.stringify(end));
});

// ---------- written and read again ----------
test('what is written is version 1 for everyone, says no more than the block, and comes in again the same', () => {
  const one = block({ name: 'Two colors', colors: { b: '#0a0B0c', a: '#B5483A', À: '#ffffff' }, rows: FULL.with(0, '..bbbbbb..').with(6, 'ab.bab.bab') }), text = writeBlock({ block: one });
  assert.deepEqual(JSON.parse(text), file({ block: one }));
  assert.deepEqual(readKept(text, { id: ID }), kept({ block: one }));
  assert.equal(writeBlock({ block: one }), text);
  assert.equal(writeBlock(readKept(text)), text);
});

test('another id in a file changes just that', () => {
  const value = file({ note: { id: ID }, block: block({ name: ID, extra: [1, 2] }) }), text = withId(JSON.stringify(value), OTHER_ID);
  assert.deepEqual(JSON.parse(text), { ...value, block: { ...value.block, id: OTHER_ID } });
  assert.deepEqual(readKept(text, { id: OTHER_ID }), kept(file({ block: block({ id: OTHER_ID, name: ID }) }), true));
});

// ---------- a few hundred good ones, a few thousand broken ones ----------
const chance = seed => { const next = randomFrom(seedOf(seed)), below = n => Math.floor(next() * n); return { below, pick: list => list[below(list.length)] }; };
const NAME_SIGNS = [...'abcdefXYZ019-.,!?()\'"/\\<>&{}[]:', 'é', 'Ж', '界', '🧱', '👩‍🎨', 'x\u0301', 'ß'];
function goodOne({ below, pick }) {
  const id = `my-${Array.from({ length: 12 }, () => pick('abcdefghijklmnopqrstuvwxyz0123456789')).join('')}`;
  const letters = [...LETTERS].sort(() => below(2) - 0.5).slice(0, 1 + (below(4) ? below(6) : below(32))), colors = Object.fromEntries(letters.map(letter => [letter, `#${Array.from({ length: 6 }, () => pick('0123456789abcdefABCDEF')).join('')}`]));
  // Often just as many squares as it takes, so that one less is one too few.
  const count = below(2) ? 35 : 35 + below(36), ground = 60 + below(10), free = Array.from({ length: 70 }, (_, i) => i).filter(i => i !== ground), on = new Set([ground]);
  while (on.size < count) on.add(free.splice(below(free.length), 1)[0]);
  const rows = Array.from({ length: 7 }, (_, r) => Array.from({ length: 10 }, (_, c) => (on.has(r * 10 + c) ? pick(letters) : '.')).join(''));
  const word = () => Array.from({ length: 1 + below(7) }, () => pick(NAME_SIGNS)).join('');
  return { id, name: Array.from({ length: 1 + below(3) }, word).join(' '), colors, rows };
}

test('400 random good ones go out and come in again the same', () => {
  const dice = chance('good blocks');
  for (let i = 0; i < 400; i++) {
    const one = goodOne(dice), text = writeBlock({ block: one });
    assert.deepEqual(read(file({ block: one })), kept({ block: one }), `${i}`);
    assert.deepEqual(readKept(text, { id: one.id }), kept({ block: one }), `${i}, written`);
    assert.equal(writeBlock(readKept(text)), text, `${i}, written again`);
  }
});

const signsOf = text => [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)].length;
function assertName(name, label) {
  assert.equal(typeof name, 'string', label);
  assert.ok(name.length > 0 && name.length <= 384 && signsOf(name) <= 24, `${label}: ${name.length} units`);
  assert.doesNotMatch(name, /[\u0000-\u001F\u007F-\u009F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]|^ | $| {2}/u, label);
}
const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value), own = (value, key) => (Object.hasOwn(value, key) ? value[key] : undefined);
const isText = (value, shape) => typeof value === 'string' && value.replace(shape, '') === '' && value !== '';
// The rules of the agreement, said a second time: the inner block of a file, or null where one of them is broken (its name aside).
function rulesOf(value) {
  if (!isObject(value)) return null;
  const [id, colors, rows] = ['id', 'colors', 'rows'].map(key => own(value, key));
  if (!isText(id, /^my-[a-z0-9]{12}/) || !isObject(colors) || Object.keys(colors).length > 32) return null;
  if (!Object.entries(colors).every(([key, color]) => key.length === 1 && LETTERS.includes(key) && isText(color, /^#[0-9a-fA-F]{6}/))) return null;
  if (!Array.isArray(rows) || rows.length !== 7 || !rows.every(row => typeof row === 'string' && row.length === 10 && [...row].every(sign => sign === '.' || Object.hasOwn(colors, sign)))) return null;
  const count = row => [...row].filter(sign => sign !== '.').length;
  return rows.reduce((sum, row) => sum + count(row), 0) >= 35 && count(rows[6]) ? { id, colors, rows } : null;
}
// The keys at the top of a JSON text, as often as they are there.
function topKeys(text) {
  const out = []; let depth = 0;
  for (const [token, , after] of text.matchAll(/("(?:[^"\\]|\\.)*")(\s*:)?|[[\]{}]/g)) {
    if ('[{'.includes(token[0])) depth++; else if (']}'.includes(token[0])) depth--; else if (after && depth === 1) out.push(JSON.parse(token.replace(/\s*:$/, '')));
  }
  return out;
}
// What the agreement says of a text, held against what the reader said.
function check(text, label) {
  let opened, value;
  assert.doesNotThrow(() => { opened = readKept(text); }, label);
  const problem = expected => assert.deepEqual(opened, { problem: expected }, label);
  try { value = JSON.parse(text); } catch { return problem('damaged'); }
  if (!isObject(value) || new Set(topKeys(text)).size < topKeys(text).length) return problem('damaged');
  const [format, version] = [own(value, 'format'), own(value, 'version')];
  if (!isText(format, /^[a-z-]{1,32}/) || !Number.isInteger(version) || version < 1) return problem('damaged');
  if (format !== FORMAT || version > 1) return problem('newer');
  const inner = own(value, 'for') === 'everyone' ? rulesOf(own(value, 'block')) : null;
  if (!inner) return problem('refused');
  const { name, ...rest } = opened.block ?? {}, given = own(value.block, 'name');
  assert.deepEqual(rest, inner, label);
  assertName(name, label);
  if (typeof given !== 'string') assert.equal(name, 'Unnamed', label);
  const more = Object.keys(value).some(key => !['format', 'version', 'for', 'block'].includes(key)) || Object.keys(value.block).some(key => !['id', 'name', 'colors', 'rows'].includes(key));
  assert.deepEqual(without(opened, 'block'), { kind: FORMAT, for: 'everyone', locked: more || (Object.hasOwn(value.block, 'name') && name !== given) }, label);
  return undefined;
}
const put = (to, key, value) => Object.defineProperty(to, key, { value, enumerable: true, configurable: true, writable: true });
const ODD = [null, 0, 1, 7, -1, 1.5, true, false, '', ' ', '.', 'a', '#12345', '#123456', '#1234567', 'everyone', 'spark', 'constructor', '__proto__', FORMAT, 'companion-later', ID, `block:${ID}`, 'x'.repeat(5000),
  'left \u202E right', 'two  spaces', '🧱🧱🧱🧱🧱', [], {}, [[]], ['a'], FULL, { a: '#123456' }, { ['__proto__']: { id: ID } }];
const ODD_KEYS = ['note', 'locked', 'Name', '', 'a', 'b', 'é', '.', 'id', 'rows', ...SPECIAL_KEYS];
const CHANGES = {
  head({ pick }, value) { const [key, all] = pick([['format', ['companion-later', 'companion-', 'constructor', 'Later', 'later file']], ['version', [2, 3, 1000, 0, -2, 1.5, '1']], ['for', ['spark', ID, 'Everyone', '__proto__']]]); value[key] = pick(all); },
  value({ pick }, value) { const at = pick([value, value, value.block, value.block, value.block, value.block.colors, value.block.rows]); put(at, pick(Object.keys(at)), pick(ODD)); },
  missing({ pick }, value) { const at = pick([value, value.block, value.block.colors]); delete at[pick(Object.keys(at))]; },
  more({ pick }, value) { const at = pick([value, value.block, value.block.colors]), key = pick(ODD_KEYS); if (!Object.hasOwn(at, key)) put(at, key, pick(ODD)); },
  sign({ below, pick }, { block: { rows, colors } }) { const r = below(7), c = below(10); rows[r] = rows[r].slice(0, c) + pick(['.', '.', '.', ' ', 'à', '🧱', ...Object.keys(colors), pick(LETTERS)]) + rows[r].slice(c + 1); },
  width({ below, pick }, { block: { rows } }) { const r = below(7), c = below(10); rows[r] = rows[r].slice(0, c) + pick(['', rows[r].slice(c, c + 1).repeat(2)]) + rows[r].slice(c + 1); },
  rows({ below, pick }, { block: { rows } }) { const r = below(7), other = below(7); pick([() => rows.splice(r, 1), () => rows.splice(r, 0, rows[other]), () => rows.reverse(), () => rows.splice(r, 1, '..........'), () => rows.push(...rows.splice(r, 1))])(); },
};

test('3,000 good ones with one thing changed get the answer the agreement has for it', () => {
  const dice = chance('one thing changed'), seen = {};
  for (let i = 0; i < 3000; i++) {
    const value = JSON.parse(JSON.stringify(file({ block: goodOne(dice) }))), how = dice.pick(Object.keys(CHANGES));
    CHANGES[how](dice, value);
    const text = JSON.stringify(value);
    check(text, `${i}, ${how}: ${text.slice(0, 900)}`);
    const { problem = 'let in' } = readKept(text);
    seen[problem] = (seen[problem] ?? 0) + 1;
  }
  for (const answer of ['let in', 'refused', 'damaged', 'newer']) assert.ok(seen[answer] >= 20, `${answer}: ${seen[answer]}`);
});

test('3,000 good ones with one piece of their text changed never throw, and what is let in keeps every rule', () => {
  const dice = chance('one piece of text changed'), { below, pick } = dice, seen = {};
  const TOKENS = ['"', ',', '{', '}', '[', ']', ':', '\\', '.', '#', 'null', '-1', '1e9', '\r', '\u0000', '\u202E', '\uD83E', 'é', '🧱', '\\u0000', '\\ud800', '\\u202e', '"__proto__":{},', '"id":7,', '"version":1,', '"rows":[],'];
  for (let i = 0; i < 3000; i++) {
    const good = pick([JSON.stringify, value => JSON.stringify(value, null, 2)])(file({ block: goodOne(dice) })), at = below(good.length), much = 1 + below(below(4) ? 3 : 60);
    const text = pick([() => good.slice(0, at) + good.slice(at + much), () => good.slice(0, at) + pick(TOKENS) + good.slice(at), () => good.slice(0, at) + pick(TOKENS) + good.slice(at + 1),
      () => good.slice(0, at + much) + good.slice(at), () => good.slice(0, at)])();
    check(text, `${i}: ${JSON.stringify(text.slice(0, 900))}`);
    const { problem = 'let in' } = readKept(text);
    seen[problem] = (seen[problem] ?? 0) + 1;
  }
  for (const answer of ['let in', 'refused', 'damaged']) assert.ok(seen[answer] >= 20, `${answer}: ${seen[answer]}`);
});

// ---------- made by hand to do harm ----------
const GLOBALS = [globalThis, Object, Object.prototype, Array.prototype, Function.prototype, String.prototype, Number.prototype, Map.prototype];
// Does it, and says whether any of the page's own objects is another afterwards.
function leavesThePage(does) {
  Object.getOwnPropertyDescriptors(globalThis);                // (Node makes some of its globals when they are first looked at)
  const before = GLOBALS.map(one => Object.getOwnPropertyDescriptors(one));
  const out = does();
  GLOBALS.forEach((one, i) => {
    const now = Object.getOwnPropertyDescriptors(one);
    assert.deepEqual(Reflect.ownKeys(now), Reflect.ownKeys(before[i]));
    for (const key of Reflect.ownKeys(now)) assert.deepEqual(now[key], before[i][key], String(key));
  });
  return out;
}
// (Written as a text: { __proto__: ... } in code would not be a key.)
const keyed = (value, key, text) => `{${JSON.stringify(key)}:${text},${JSON.stringify(value).slice(1)}`;

test('keys every object has already are keys nobody knows at the top and in the block, and no colors', () => {
  leavesThePage(() => {
    const colors = JSON.stringify(block().colors), good = JSON.stringify(file());
    for (const key of SPECIAL_KEYS) for (const value of ['{}', 'null', '7', '"#123456"', '{"harm":true}', `{"prototype":{"harm":true}}`, JSON.stringify(block())]) {
      const label = `${key}: ${value}`;
      assert.deepEqual(readKept(keyed(file(), key, value)), kept(file(), true), `${label}, at the top`);
      assert.deepEqual(readKept(good.replace(JSON.stringify(block()), keyed(block(), key, value))), kept(file(), true), `${label}, in the block`);
      assert.deepEqual(readKept(good.replace(colors, keyed(block().colors, key, value))), { problem: 'refused' }, `${label}, in the colors`);
    }
    assert.equal({}.harm, undefined);
  });
});

test('what only a __proto__ holds is not there', () => {
  leavesThePage(() => {
    const inside = value => JSON.stringify({ ['__proto__']: value });
    assert.deepEqual(readKept(inside(file())), { problem: 'damaged' });
    assert.deepEqual(readKept(keyed({ format: FORMAT, version: 1 }, '__proto__', JSON.stringify({ for: 'everyone', block: block() }))), { problem: 'refused' });
    assert.deepEqual(readKept(JSON.stringify(file({ block: 7 })).replace('"block":7', `"block":${inside(block())}`)), { problem: 'refused' });
    for (const key of ['id', 'colors', 'rows']) assert.deepEqual(readKept(JSON.stringify(file({ block: 7 })).replace('"block":7', `"block":${keyed(without(block(), key), '__proto__', JSON.stringify(block()))}`)), { problem: 'refused' }, key);
    // A letter of the rows that is only in the __proto__ of the colors.
    assert.deepEqual(readKept(JSON.stringify(file({ block: block({ colors: 7 }) })).replace('"colors":7', '"colors":{"__proto__":{"a":"#123456"}}')), { problem: 'refused' });
  });
});

test('names every object has are no ids, no recipients, no colors and no rows, but may be a name', () => {
  for (const word of SPECIAL_KEYS) {
    refusedBlocks([[`${word} as an id`, { id: word }], [`${word} as a color`, { colors: { a: word } }], [`${word} as rows`, { rows: word }], [`${word} as a row`, { rows: FULL.with(6, word) }]]);
    expectProblem('refused', [[`for ${word}`, file({ for: word })]]);
    assert.deepEqual(read(named(word)), kept(named(word)));
  }
});

test('a number in the place of any text never gets in as one', () => {
  for (const number of [0, 1, -1, 1.5, 1e21, 123456, 1111111111]) {
    expectProblem('damaged', [[`format ${number}`, file({ format: number })]]);
    expectProblem('refused', [[`for ${number}`, file({ for: number })]]);
    refusedBlocks([[`id ${number}`, { id: number }], [`color ${number}`, { colors: { a: number } }], [`rows ${number}`, { rows: number }], [`row ${number}`, { rows: Array(7).fill(number) }]]);
    assert.deepEqual(read(named(number)), kept(named('Unnamed'), true), `name ${number}`);
  }
});

test('the same key twice: at the top the file is damaged, further in the last one counts and is what is checked', () => {
  const good = JSON.stringify(file());
  expectProblem('damaged', [['the version', keyed(file(), 'version', '1')], ['the block', keyed(file(), 'block', JSON.stringify(block()))], ['a block that is none', keyed(file(), 'block', '7')],
    ['written another way', String.raw`{"bl\u006fck":7,` + good.slice(1)], ['one nobody knows', `{"note":1,"note":1,${good.slice(1)}`], ['__proto__', `{"__proto__":{},"__proto__":{},${good.slice(1)}`]], readKept);
  const twice = (key, first, last) => good.replace(`${JSON.stringify(key)}:${JSON.stringify(block()[key])}`, `${JSON.stringify(key)}:${JSON.stringify(first)},${JSON.stringify(key)}:${JSON.stringify(last)}`);
  for (const [key, wrong] of [['id', 'constructor'], ['colors', { a: 'red' }], ['rows', FULL.slice(1)], ['rows', painted(34)]]) {
    assert.deepEqual(readKept(twice(key, wrong, block()[key])), kept(file()), `${key}: the wrong one first`);
    assert.deepEqual(readKept(twice(key, block()[key], wrong)), { problem: 'refused' }, `${key}: the wrong one last`);
  }
  assert.deepEqual(readKept(twice('name', 7, 'Brick')), kept(file()), 'name');
  const color = (first, last) => good.replace('"a":"#B5483A"', `"a":"${first}","a":"${last}"`);
  assert.deepEqual([readKept(color('red', '#B5483A')), readKept(color('#B5483A', 'red'))], [kept(file()), { problem: 'refused' }]);
});

test('texts that turn direction get in nowhere but in a field nobody knows', () => {
  for (const sign of DIRECTION) {
    refusedBlocks([['id', { id: `my-abc123${sign}def45` }], ['id, one more', { id: ID + sign }], ['color', { colors: { a: `#12345${sign}` } }], ['color, one more', { colors: { a: `#123456${sign}` } }], ['letter', { colors: { a: '#B5483A', [sign]: '#123456' } }],
      ['row', { rows: FULL.with(0, `aaaaaaaaa${sign}`) }], ['row, one more', { rows: FULL.with(0, `aaaaaaaaaa${sign}`) }]]);
    expectProblem('refused', [['for', file({ for: `everyone${sign}` })]]);
    expectProblem('damaged', [['format', file({ format: FORMAT + sign })]]);
    assert.deepEqual(read(file({ note: sign, block: block({ name: `${sign}Brick${sign}` }) })), kept(file(), true));
  }
});

test('very long and very deep values in every place get their answer, and soon', () => {
  const long = 'a'.repeat(200000), many = Object.fromEntries(Array.from({ length: 9000 }, (_, i) => [`k${i}`, '#123456'])), began = performance.now();
  refusedBlocks([['id', { id: `my-${long}` }], ['color', { colors: { a: `#${long}` } }], ['letter', { colors: { a: '#B5483A', [long]: '#123456' } }], ['colors', { colors: many }],
    ['one row', { rows: FULL.with(3, long) }], ['rows', { rows: Array(15000).fill('aaaaaaaaaa') }], ['empty rows', { rows: Array(60000).fill('') }]]);
  expectProblem('refused', [['for', file({ for: long })]]);
  expectProblem('damaged', [['format', file({ format: long })]]);
  for (const sign of ['a', '🧱', 'x\u0301']) assert.deepEqual(read(named(sign.repeat(40000))), kept(named(sign.repeat(24)), true));
  for (const name of [`x${'\u0301'.repeat(100000)}`, '👩\u200D'.repeat(20000), ' '.repeat(200000), `${' '.repeat(100000)}x${' '.repeat(100000)}`, '\u202E'.repeat(60000)]) {
    const one = read(named(name));
    assert.equal(one.locked, true);
    assertName(one.block.name, JSON.stringify(name.slice(0, 5)));
  }
  assert.deepEqual(read(file({ note: long, block: block({ note: many }) })), { problem: 'too-big' });
  assert.deepEqual(read(file({ block: block({ note: long }) })), kept(file(), true));
  // Lists in lists in lists.
  const deep = nested(40000), good = JSON.stringify(file()), instead = (was, now) => { assert.ok(good.includes(was)); return readKept(good.replace(was, now)); };
  assert.deepEqual(readKept(keyed(file(), 'note', deep)), { problem: 'damaged' });
  assert.deepEqual(instead('"name"', `"note":${deep},"name"`), { problem: 'damaged' });
  assert.deepEqual(instead('"name":"Brick"', `"name":${deep}`), { problem: 'damaged' });
  for (const [was, now] of [[`"id":"${ID}"`, `"id":${deep}`], ['"a":"#B5483A"', `"a":${deep}`], ['["aaaaaaaaaa",', `[${deep},`], [JSON.stringify(FULL), deep], [JSON.stringify(block()), deep], ['"everyone"', deep]]) assert.deepEqual(instead(was, now), { problem: 'damaged' }, was);
  for (const [was, now] of [[`"${FORMAT}"`, deep], ['"version":1', `"version":${deep}`]]) assert.deepEqual(instead(was, now), { problem: 'damaged' }, was);
  assert.deepEqual(readKept('['.repeat(100000)), { problem: 'damaged' });
  const took = performance.now() - began;
  assert.ok(took < 5000, `all of it took ${Math.round(took)} ms`);
});

// ---------- drawn ----------
const WIDE = 160, HIGH = 120, [X, Y] = [80, 100], NOTHING = '';
// (Its settings say how large somebody is, too: here one of its pixels is always this many on the page.)
const choose = (me, settings, s = me.s) => { applySettings(me, settings); return Object.assign(me, { s }); };
const player = (key = 'gardener', settings = {}, s = 4) => Object.assign(choose(makeCompanion(testDesign(key), s), settings, s), { x: X, y: Y });
function sheet() {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: WIDE, height: HIGH });
  return canvas.getContext('2d');
}
const hex = (data, k) => { const [r, g, b, a] = data.subarray(k, k + 4); return a ? `#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')}${a < 255 ? `/${a}` : ''}` : NOTHING; };
const pixels = ctx => { const { data } = ctx.getImageData(0, 0, WIDE, HIGH); return Array.from({ length: WIDE * HIGH }, (_, i) => hex(data, i * 4)); };
// One block, its foot at X, Y in the middle, as the moves draw it: every pixel's color.
function drawn(me, options) { const ctx = sheet(); drawBlock(me, X, Y, { ...options, ctx }); return pixels(ctx); }
// What a move draws with the page's own canvas.
function onPage(draw) { const { ctx } = env, mine = env.ctx = sheet(); try { draw(); } finally { env.ctx = ctx; } return pixels(mine); }
const difference = (now, wanted) => { const at = wanted.findIndex((color, i) => color !== now[i]); return at < 0 ? null : `${at % WIDE}, ${Math.floor(at / WIDE)}: "${now[at]}" instead of "${wanted[at]}"`; };
const same = (now, wanted, label) => assert.equal(difference(now, wanted), null, label);
const colorsIn = picture => [...new Set(picture)].filter(color => color !== NOTHING).sort();
const colorAt = ({ colors, rows }, r, c) => (rows[r]?.[c] ?? '.') === '.' ? NOTHING : colors[rows[r][c]].toLowerCase();
// Which rows of the drawing are seen at a height, from the top down: row round(6 r / (height - 1)) of it is row r.
const SEEN = { 3: [0, 3, 6], 4: [0, 2, 4, 6], 5: [0, 2, 3, 5, 6], 6: [0, 1, 2, 4, 5, 6], 7: [0, 1, 2, 3, 4, 5, 6], 8: [0, 1, 2, 3, 3, 4, 5, 6], 9: [0, 1, 2, 2, 3, 4, 5, 5, 6], 10: [0, 1, 1, 2, 3, 3, 4, 5, 5, 6] };
// What there should be: each square as large as `unit` pixels, standing on Y, its middle at X.
const wantedOf = (one, height, unit) => Array.from({ length: WIDE * HIGH }, (_, i) => {
  const c = Math.floor((i % WIDE + 0.5 - X) / unit + 5), r = Math.floor((Math.floor(i / WIDE) + 0.5 - Y) / unit + height);
  return r >= 0 && r < height && c >= 0 && c < 10 ? colorAt(one, SEEN[height][r], c) : NOTHING;
});

// Every row, every column and every corner is told from the others by its colors; some squares are empty.
const MARKED = 'abcdefghijklmnopqrstuvwxyzABCDEF';
const marked = (fields = {}) => block({ colors: palette(MARKED), rows: Array.from({ length: 7 }, (_, r) => Array.from({ length: 10 }, (_, c) => `${MARKED}....`[(r * 11 + c * 5) % 36]).join('')), ...fields });
const FLIPPED = marked({ rows: marked().rows.toReversed() }), CHOICE = `block:${ID}`;
function bring(...list) { bringBlocks(list); return list; }
// A player skin that builds with this one.
function builderWith(one, key) { bring(one); const me = player(key, { block: `block:${one.id}` }); return { me, kind: kindOf(me) }; }
const HEIGHTS = [[-5, 10], [-4, 10], [-3, 10], [-2, 9], [-1, 8], [0, 7], [1, 6], [2, 5], [3, 4], [4, 3], [5, 3], [6, 3], [7, 3], [20, 3]];

test('the block these tests draw is one that can be read', () => {
  for (const one of [marked(), FLIPPED]) assert.deepEqual(read(file({ block: one })), kept({ block: one }));
});

test('who has chosen one builds with the block itself, which nobody can change, also not through the list it came in', () => {
  const [given] = bring(structuredClone(marked())), me = player('gardener', { block: CHOICE }), kind = kindOf(me);
  assert.deepEqual(kind, marked());
  assert.deepEqual([kind, kind.rows, kind.colors].map(Object.isFrozen), [true, true, true]);
  given.rows[0] = 'aaaaaaaaaa'; given.colors.a = '#ffffff'; given.name = 'Another';
  assert.deepEqual(kindOf(me), marked());
  same(drawn(me, { kind: kindOf(me) }), wantedOf(marked(), 7, 4));
  for (const word of ['linen', 'sleepy', 'parcel']) assert.equal(kindOf(player('gardener', { block: word })), word);
});

test('each height shows the rows agreed for it, the top one at the top, and nothing but its own colors', () => {
  const { me, kind } = builderWith(marked());
  assert.deepEqual([...new Set(HEIGHTS.map(([, height]) => height))].sort((a, b) => a - b), Object.keys(SEEN).map(Number), 'all eight of them');
  for (const [flat, height] of HEIGHTS) same(drawn(me, { kind, flat }), wantedOf(marked(), height, 4), `flat ${flat}`);
  same(drawn(me, { kind }), wantedOf(marked(), 7, 4), 'without a word about its height');
  const { me: other, kind: turned } = builderWith(FLIPPED);
  for (const [flat, height] of HEIGHTS) same(drawn(other, { kind: turned, flat }), wantedOf(FLIPPED, height, 4), `the other way up, flat ${flat}`);
});

test('it is as large as it should be, wherever ours is, and a size of nothing draws nothing', () => {
  const { me, kind } = builderWith(marked()), { kind: full } = builderWith(block());
  const boxOf = picture => { const at = picture.flatMap((color, i) => (color ? [[i % WIDE, Math.floor(i / WIDE)]] : [])), [xs, ys] = [0, 1].map(k => at.map(p => p[k])); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  for (const size of [0.25, 0.5, 1, 1.5, 2]) for (const [flat, height] of HEIGHTS.filter(([flat]) => flat >= -1)) {
    same(drawn(me, { kind, flat, size }), wantedOf(marked(), height, 4 * size), `size ${size}, flat ${flat}`);
    assert.deepEqual(boxOf(drawn(me, { kind: full, flat, size })), boxOf(drawn(me, { kind: 'linen', flat, size })), `size ${size}, flat ${flat}: where Linen is`);
  }
  for (const s of [1, 2, 6]) same(drawn(Object.assign(player(), { s }), { kind }), wantedOf(marked(), 7, s), `a companion ${s} times as large`);
  for (const size of [0, -1, -0.5]) assert.deepEqual(colorsIn(drawn(me, { kind, size })), [], `size ${size}`);
});

test('it is never mirrored: whichever way its builder looks, the how manieth it is and whether it falls', () => {
  const { me, kind } = builderWith(marked()), wanted = wantedOf(marked(), 7, 4);
  for (const face of [1, -1]) for (let n = 0; n < 8; n++) for (const mood of ['calm', 'falls']) same(drawn(Object.assign(me, { face }), { kind, n, mood }), wanted, `${face}, ${n}, ${mood}`);
});

// A picture turned round the middle of a block that isn't pressed, by looking each pixel up in the one that wasn't turned. Pixels near
// an edge between two colors are left out: null.
function turned(picture, rot, s) {
  const middle = Y - 3.5 * s, [cos, sin] = [Math.cos(rot), Math.sin(rot)], at = (x, y) => picture[Math.floor(y) * WIDE + Math.floor(x)] ?? NOTHING;
  return Array.from({ length: WIDE * HIGH }, (_, i) => {
    const [dx, dy] = [i % WIDE + 0.5 - X, Math.floor(i / WIDE) + 0.5 - middle], x = X + cos * dx + sin * dy, y = middle - sin * dx + cos * dy;
    const near = [[0, 0], [0.8, 0.8], [-0.8, 0.8], [0.8, -0.8], [-0.8, -0.8]].map(([p, q]) => at(x + p, y + q));
    return near.every(color => color === near[0]) ? near[0] : null;
  });
}
const likeness = (now, wanted) => { const asked = wanted.flatMap((color, i) => (color === null || (color === NOTHING && now[i] === NOTHING) ? [] : [color === now[i]])); return asked.filter(Boolean).length / asked.length; };

test('it is turned as ours are, round the same point and the same way', () => {
  const { kind } = builderWith(marked()), me = player('gardener', {}, 8);
  for (const rot of [0.3, -0.3, 1, Math.PI / 2, Math.PI, 4]) {
    for (const [name, one] of [['its own', kind], ['ours', 'sleepy']]) {
      const now = drawn(me, { kind: one, rot }), flat = drawn(me, { kind: one });
      assert.ok(likeness(now, turned(flat, rot, 8)) > 0.99, `${name}, ${rot}: ${likeness(now, turned(flat, rot, 8))}`);
      if (Math.sin(rot) ** 2 > 0.01) assert.ok(likeness(now, turned(flat, -rot, 8)) < 0.9, `${name}, ${rot}: not the other way`);
    }
  }
});

test('its pixels stay hard, and the picture of a height is made once', () => {
  const { me, kind } = builderWith(marked()), create = document.createElement, soft = []; let made = 0;
  const draw = options => { const ctx = sheet(), { drawImage } = ctx; ctx.imageSmoothingEnabled = true; ctx.drawImage = function (...all) { soft.push(this.imageSmoothingEnabled); return drawImage.apply(this, all); }; const before = made; drawBlock(me, X, Y, { ...options, ctx }); return made - before; };
  document.createElement = tag => { if (tag === 'canvas') made++; return create.call(document, tag); };
  try {
    let count = 0;
    for (const [flat] of HEIGHTS) count += draw({ kind, flat });
    assert.ok(count <= 8, `${count} pictures for eight heights`);
    for (const [flat] of HEIGHTS) for (const size of [0.5, 1, 1.3]) assert.equal(draw({ kind, flat, size, rot: size }), 0, `flat ${flat} again`);
  } finally { document.createElement = create; }
  assert.ok(soft.length > 0 && soft.every(flag => flag === false), 'no smoothing');
});

test('a name nobody knows, and none, draw the builder’s own colors', () => {
  bring(marked());
  for (const key of ['gardener', 'keeper']) {
    const own = player(key), wanted = drawn(own, { kind: 'own' });
    assert.ok(colorsIn(wanted).length > 0);
    same(drawn(own, {}), wanted, `${key}: nothing chosen`);
    for (const chosen of [null, 'linen', CHOICE]) {
      const me = player(key, { block: chosen });
      for (const kind of ['nobody', '', 'my-', `block:my-000000000009`, 'my-000000000009', 'LINEN', 'linen ', ...SPECIAL_KEYS]) {
        for (const flat of [-3, 0, 4]) {
          let now;
          assert.doesNotThrow(() => { now = drawn(me, { kind, flat }); }, `${key}, ${chosen}: ${kind}`);
          same(now, drawn(own, { kind: 'own', flat }), `${key}, ${chosen}: ${JSON.stringify(kind)}`);
        }
      }
    }
  }
});

test('a choice nobody can have made draws the builder’s own colors, too', () => {
  bring(marked());
  for (const wrong of ['block:my-000000000009', 'block:', ID, 'nobody', ...SPECIAL_KEYS, ...SPECIAL_KEYS.map(key => `block:${key}`)]) {
    const own = player(), me = player('gardener', { block: wrong }), byHand = Object.assign(player(), { block: wrong });
    for (const [how, one] of [['chosen', me], ['put there', byHand]]) {
      let now;
      assert.doesNotThrow(() => { now = drawn(one, { kind: kindOf(one) }); }, `${how}: ${wrong}`);
      same(now, drawn(own, { kind: 'own' }), `${how}: ${wrong}`);
    }
  }
});

test('a friend’s block has the friend’s own colors, and one of a single color is as plain as Linen', () => {
  const { me, kind } = builderWith(marked()), friend = player('keeper', { block: CHOICE });
  same(drawn(me, { kind, of: friend }), drawn(friend, { kind: 'own' }), 'a friend’s');
  same(drawn(me, { of: friend }), drawn(friend, { kind: 'own' }), 'a friend’s, without a kind');
  for (const cloth of ['#123456', '#EFE9DD']) same(drawn(me, { kind, cloth }), drawn(me, { kind: 'linen', cloth }), cloth);
});

test('what isn’t a block isn’t brought in, what is there with it is', () => {
  const wrong = [null, 7, 'linen', [], {}, block({ id: OTHER_ID, rows: painted(34) }), block({ id: OTHER_ID, rows: FULL.with(6, '..........') }), block({ id: OTHER_ID, colors: { a: 'red' } }), block({ id: 'constructor' }), file({ block: block({ id: OTHER_ID }) }),
    JSON.parse(`{"__proto__":${JSON.stringify(block({ id: OTHER_ID }))}}`)];
  const me = player('gardener', { block: CHOICE }), other = player('gardener', { block: `block:${OTHER_ID}` }), own = drawn(player(), { kind: 'own' });
  leavesThePage(() => {
    for (const one of wrong) {
      for (const list of [[one, marked()], [marked(), one]]) assert.doesNotThrow(() => bringBlocks(list), JSON.stringify(one));
      assert.deepEqual(kindOf(me), marked(), JSON.stringify(one));
      same(drawn(other, { kind: kindOf(other) }), own, JSON.stringify(one));
    }
  });
});

// ---------- what stands stays ----------
const EDITED = block({ colors: { z: '#00ff7f' }, rows: Array(7).fill('zzzzzzzzzz') });
const CHANGED = [['another drawing under the same id', () => bringBlocks([EDITED])], ['the file is gone', () => bringBlocks([])], ['another one is there', () => bringBlocks([block({ id: OTHER_ID })])], ['it is back as it was', () => bringBlocks([marked()])]];

test('a block that is kept keeps its picture at every height while its file is replaced and deleted', () => {
  const { me, kind } = builderWith(marked());
  same(drawn(me, { kind }), wantedOf(marked(), 7, 4));           // (one height has been drawn, the others haven't)
  for (const [what, change] of CHANGED) {
    change();
    for (const [flat, height] of HEIGHTS) same(drawn(me, { kind, flat }), wantedOf(marked(), height, 4), `${what}, flat ${flat}`);
  }
  bringBlocks([EDITED]);
  assert.notEqual(kindOf(me), kind);
  same(drawn(me, { kind: kindOf(me) }), wantedOf(EDITED, 7, 4), 'the next one');
  bringBlocks([]);
  same(drawn(me, { kind: kindOf(me) }), drawn(player(), { kind: 'own' }), 'the next one without a file');
  assert.equal(settingsOf(me).block, CHOICE);
});

test('blocks that were put down stay as they are, the next one is new', () => {
  for (const [what, change, next] of [['replaced', () => bringBlocks([EDITED]), '#00ff7f'], ['deleted', () => bringBlocks([]), null], ['another chosen', me => choose(me, { block: 'linen' }), null]]) {
    const { me } = builderWith(marked()), work = blockWork(me, () => ({ x: X, y: Y })), later = clockNow() + 1000, picture = () => onPage(() => work.draw(later));
    work.put(-10, 7); work.put(0, 14);
    const before = picture(), mine = colorsIn(before);
    assert.ok(mine.length > 20 && mine.every(color => Object.values(marked().colors).includes(color)), what);
    change(me);
    same(picture(), before, `${what}: they stand as they stood`);
    work.put(10, 7);
    const more = colorsIn(picture()).filter(color => !mine.includes(color));
    if (next) assert.deepEqual(more, [next], `${what}: the next one`); else assert.ok(more.length > 0, `${what}: the next one is another`);
  }
});

test('a cushion that comes loose falls as it was', t => {
  const { W, H } = env;
  t.after(() => { props.clear(); Object.assign(env, { W, H }); });
  Object.assign(env, { W: WIDE, H: HIGH * 2 });                // (what falls past the page's end is gone)
  for (const [what, change] of CHANGED.slice(0, 3)) {
    const { me } = builderWith(marked()), one = Object.assign(cushion(me, 0, 0, 40), { t: 1 });
    change();
    props.clear();
    tumble(me, () => ({ x: X, y: Y + 100 }), [one]);
    const seen = colorsIn(onPage(() => { for (const prop of props) { prop.draw?.(clockNow() + 1); prop.drawFront?.(clockNow() + 1); } }));
    assert.ok(seen.length > 20 && seen.every(color => Object.values(marked().colors).includes(color)), `${what}: ${seen}`);
  }
});

// A stack this high, as the moves put it up: where it begins and ends in the middle, and how much of that is empty, in the builder's pixels.
function stacked(me, rise) {
  const work = blockWork(me, () => ({ x: X, y: Y }));
  for (const { top, low } of stackOf(rise)) work.put(0, top, { low });
  const picture = onPage(() => work.draw(clockNow() + 1000)), column = Array.from({ length: HIGH }, (_, y) => picture[y * WIDE + X] !== NOTHING), top = column.indexOf(true), foot = column.lastIndexOf(true) + 1;
  return { high: (Y - top) / me.s, foot: (Y - foot) / me.s, empty: column.slice(top, foot).filter(one => !one).length / me.s };
}
test('a stack of them is as high as it should be, without a gap', () => {
  const { me } = builderWith(block());
  for (let rise = 13; rise <= 24; rise++) assert.deepEqual(stacked(me, rise), { high: rise, foot: 0, empty: 0 }, `${rise} high`);
});

test('a stack up to an edge between two of the builder’s pixels has no gap either, as with ours', () => {
  bringBlocks([block()]);
  const gaps = chosen => { const me = player('gardener', { block: chosen }), out = []; for (let rise = 13; rise <= 24; rise += 0.25) if (stacked(me, rise).empty) out.push(rise); return out; };
  for (const kind of [null, 'linen', 'sleepy', 'parcel', CHOICE]) assert.deepEqual(gaps(kind), [], `with ${kind ?? 'its own colors'}`);
});

// ---------- the choice ----------
const NOT_ONE = ['block:', 'block:my-', CHOICE.slice(0, -1), `${CHOICE}7`, CHOICE.toUpperCase(), `Block:${ID}`, 'block:my-Abc123def456', 'block:my-abc123def45_', `block:block:${ID}`, `block: ${ID}`, ` ${CHOICE}`, `${CHOICE} `, `${CHOICE}\n`,
  `color:${ID}`, ID, 'block:linen', 'block:own', 'nobody', '', ...SPECIAL_KEYS, ...SPECIAL_KEYS.map(key => `block:${key}`), 7, true, [], [CHOICE], {}, { block: CHOICE }, { id: ID }];

test('a choice stays as it is while its file isn’t here, comes and goes', () => {
  bringBlocks([]);
  const me = player('gardener', { block: CHOICE }), chosen = () => settingsOf(me).block;
  assert.equal(chosen(), CHOICE, 'before any file');
  bringBlocks([marked()]);
  assert.equal(chosen(), CHOICE);
  same(drawn(me, { kind: kindOf(me) }), wantedOf(marked(), 7, 4), 'it builds with it without being told again');
  bringBlocks([]);
  assert.equal(chosen(), CHOICE, 'without its file');
  // Written down and read again by another one, twice.
  let text = JSON.stringify(settingsOf(me));
  for (let i = 0; i < 2; i++) { const next = makeCompanion(testDesign('gardener'), 4); applySettings(next, JSON.parse(text)); assert.equal(settingsOf(next).block, CHOICE); text = JSON.stringify(settingsOf(next)); }
  for (const id of [OTHER_ID, 'my-zzzzzzzzzzzz']) assert.equal(settingsOf(player('keeper', { block: `block:${id}` })).block, `block:${id}`);
});

test('a choice that is none isn’t taken', () => {
  bringBlocks([marked()]);
  leavesThePage(() => {
    for (const wrong of NOT_ONE) {
      const me = player();
      assert.doesNotThrow(() => applySettings(me, { block: wrong }), JSON.stringify(wrong));
      assert.equal(settingsOf(me).block, null, JSON.stringify(wrong));
    }
  });
});

test('the app keeps a choice through saves and a new start without its file, and reads none that is broken', async () => {
  const design = testDesign('gardener'), { id } = design, key = `companion.${id}`, start = saved => startLive({ designs: { [id]: design }, options: { companions: [id], alive: false }, saved });
  const first = await start({});
  let saved;
  try {
    first.runtime.setBlocks([marked()]);
    first.runtime.setCompanion(id, { block: CHOICE });
    assert.deepEqual(kindOf(first.all[id]), marked());
    first.runtime.setBlocks([]);
    assert.ok(first.changes.filter(({ type }) => type === 'blocks').length >= 2);
    first.runtime.setCompanion(id, { size: 1 });
    assert.deepEqual([first.runtime.getCompanion(id).block, JSON.parse(first.saved.get(key)).block], [CHOICE, CHOICE]);
    saved = Object.fromEntries(first.saved);
  } finally { await first.stop(); }
  const second = await start(saved);
  try {
    assert.equal(second.runtime.getCompanion(id).block, CHOICE);
    second.runtime.setCompanion(id, { size: 0 });
    assert.equal(JSON.parse(second.saved.get(key)).block, CHOICE, 'saved again without its file');
    second.runtime.setBlocks([null, marked(), block({ id: OTHER_ID, rows: painted(34) })]);
    assert.deepEqual(kindOf(second.all[id]), marked(), 'and it is back with it');
    second.runtime.setBlocks([]);
  } finally { await second.stop(); }
  assert.deepEqual([first.errors, second.errors], [[], []]);
  for (const wrong of NOT_ONE.filter((_, i) => i % 4 === 0)) {
    const live = await start({ [key]: JSON.stringify({ ...JSON.parse(saved[key]), block: wrong }) });
    try { assert.deepEqual([live.runtime.getCompanion(id).block, live.runtime.getCompanion(id).size], [null, 1], JSON.stringify(wrong)); } finally { await live.stop(); }
  }
});
