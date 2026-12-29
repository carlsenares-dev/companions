import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { readKept } from '../engine/made-file.js';
import { writeColor } from '../engine/own-file.js';

const ID = 'my-000000000001';
const OTHER_ID = 'my-abc123def456';
const FORMAT = 'companion-color';
const PINK = '#FF6FA8';
const MAX_BYTES = 256 * 1024;
const MAX_NAME = 24;
const PROBLEMS = ['damaged', 'too-big', 'newer', 'refused'];
const SPECIAL_KEYS = ['__proto__', 'constructor', 'toString'];

const color = (fields = {}) => ({ id: ID, name: 'Pink', colors: [PINK], ...fields });
const file = (fields = {}) => ({ format: FORMAT, version: 1, for: 'everyone', color: color(), ...fields });
// What the reader hands on of a color: its first one, which is worn. More of them, a word for how they move and sparkle stay in the
// file, which is copied to the letter and locked for it.
const worn = ({ id, name, colors: [first] }) => ({ id, name, colors: [first] });
const kept = (value, locked = false) => ({ kind: FORMAT, for: 'everyone', color: worn(value.color), locked });
const read = value => readKept(JSON.stringify(value), { id: ID });
const bytes = text => Buffer.byteLength(text, 'utf8');
const without = (value, key) => {
  const { [key]: omitted, ...rest } = value;
  return rest;
};
const labelled = (values, build) => values.map(value => [JSON.stringify(value), build(value)]);

function expectProblem(reader, expected, cases) {
  const answers = cases.map(([label, input]) => [label, reader(input)]);
  assert.deepEqual(answers, cases.map(([label]) => [label, { problem: expected }]));
}

// An object without a usable toString or valueOf: turning it into text throws, so no field may be turned into text
// before its type is known. A list with one good text in it is the opposite trap: as text it looks like the good value.
const NO_TEXT = { toString: 1, valueOf: 1 };

// ---- What a good file gives

test('reads the example exactly, with or without a kept id', () => {
  const text = '{"format":"companion-color","version":1,"for":"everyone",'
    + '"color":{"id":"my-000000000001","name":"Pink","colors":["#FF6FA8"]}}';
  const expected = {
    kind: 'companion-color', for: 'everyone',
    color: { id: 'my-000000000001', name: 'Pink', colors: ['#FF6FA8'] }, locked: false,
  };
  assert.deepEqual(readKept(text, { id: 'my-000000000001' }), expected);
  assert.deepEqual(readKept(text), expected);
  assert.deepEqual(readKept(text, {}), expected);
  assert.deepEqual(readKept(text, { id: undefined }), expected);
});

test('one color opens unlocked, two and three lock, and the first one is worn', () => {
  const lists = [[PINK], ['#000000', '#FFFFFF'], ['#FFFFFF', '#000000'], ['#030303', '#010101', '#020202']];
  for (const colors of lists) {
    const value = file({ color: color({ colors }) });
    assert.deepEqual(read(value), kept(value, colors.length > 1), JSON.stringify(colors));
  }
});

test('the same color two or three times locks, too', () => {
  for (const colors of [[PINK, PINK], [PINK, PINK, PINK]]) {
    const value = file({ color: color({ colors }) });
    assert.deepEqual(read(value), kept(value, true));
  }
});

test('small, large and mixed hex letters are kept as written and lock nothing', () => {
  for (const one of ['#abcdef', '#ABCDEF', '#aBcDeF', '#012345', '#6789af']) {
    const value = file({ color: color({ colors: [one] }) });
    assert.deepEqual(read(value), kept(value), one);
  }
});

test('ids of only digits or only letters are ids too', () => {
  for (const id of ['my-000000000000', 'my-999999999999', 'my-aaaaaaaaaaaa', 'my-zzzzzzzzzzzz', 'my-constructor0']) {
    const value = file({ color: color({ id }) });
    assert.deepEqual(readKept(JSON.stringify(value), { id }), kept(value), id);
  }
});

test('moves of 1 and of 16 letters lock a single color', () => {
  // Any word of the right shape is one, also a word that every object answers to.
  for (const moves of ['a', 'z', 'rainbow', 'constructor', 'abcdefghijklmnop']) {
    const value = file({ color: color({ moves }) });
    assert.deepEqual(read(value), kept(value, true), moves);
  }
});

test('sparkle locks a single color', () => {
  const value = file({ color: color({ sparkle: true }) });
  assert.deepEqual(read(value), kept(value, true));
});

test('three colors, moves and sparkle together lock, and the first color is worn', () => {
  const value = file({ color: color({ colors: ['#a1B2c3', PINK, '#000000'], moves: 'shimmer', sparkle: true }) });
  assert.deepEqual(read(value), kept(value, true));
});

// ---- Damaged and newer

test('non-text inputs and malformed JSON are damaged', () => {
  const trap = new Proxy({}, { get() { throw new Error('touched'); }, getPrototypeOf() { throw new Error('touched'); } });
  assert.deepEqual(readKept(), { problem: 'damaged' });
  expectProblem(readKept, 'damaged', [
    ['missing input', undefined], ['null input', null], ['numeric input', 3], ['big integer', 3n],
    ['symbol', Symbol('text')], ['function', () => '{}'], ['list input', [JSON.stringify(file())]],
    ['object input', file()], ['boxed text', new String(JSON.stringify(file()))],
    ['bytes', new TextEncoder().encode(JSON.stringify(file()))], ['object that throws when touched', trap],
    ['empty text', ''], ['only spaces', '  \n'], ['a word', 'pink'], ['unfinished object', '{"format":'],
    ['trailing comma', '{"format":"companion-color",}'], ['trailing text', JSON.stringify(file()) + 'x'],
    ['two JSON values', '{} {}'], ['single quotes', JSON.stringify(file()).replaceAll('"', "'")],
    ['a comment', '/* pink */' + JSON.stringify(file())], ['no value', JSON.stringify(file()).replace('"Pink"', '')],
    ['raw control sign in a text', JSON.stringify(file()).replace('Pink', 'Pi\u0007nk')],
  ]);
});

test('JSON whose root is not an object is damaged', () => {
  expectProblem(readKept, 'damaged', [
    ['null', 'null'], ['number', '42'], ['boolean', 'true'], ['list', '[]'], ['string', '"color"'],
    ['a good file in a list', JSON.stringify([file()])], ['a good file in a text', JSON.stringify(JSON.stringify(file()))],
  ]);
});

test('a missing or ill-formed format is damaged', () => {
  expectProblem(read, 'damaged', [
    ['missing', without(file(), 'format')], ['nothing at all', {}],
    ...labelled([null, 7, true, [], {}, NO_TEXT, [FORMAT], '', 'Companion-color', 'companion_color', 'companion color',
      'color2', 'companion-color ', 'companion-color\n', 'companion-côlor', '__proto__', 'toString'],
    format => file({ format })),
  ]);
});

test('a version below one or other than a whole JSON number is damaged', () => {
  expectProblem(read, 'damaged', [
    ['missing', without(file(), 'version')],
    ...labelled([0, -1, 0.9, 1.1, 2.5, '1', null, [], [1], {}, NO_TEXT, true], version => file({ version })),
  ]);
});

test('one in decimal or exponent notation is still version one', () => {
  for (const version of ['1.0', '1e0', '10e-1']) {
    const text = JSON.stringify(file()).replace('"version":1', `"version":${version}`);
    assert.deepEqual(readKept(text), kept(file()), version);
  }
});

test('an unknown well-formed format or a later whole version is newer', () => {
  // `constructor` is a word of a-z as well, so it is a format nobody knows yet and not a kind that was found.
  // What a later version holds isn't known here, so nothing else in such a file is judged.
  expectProblem(read, 'newer', [
    ...labelled(['companion-colors', 'companion-color-', 'color', 'future-thing', 'constructor'],
      format => file({ format })),
    ...labelled([2, 3, 1000], version => file({ version })),
    ['later version without a color', { format: FORMAT, version: 2 }],
    ['later version with other colors', file({ version: 2, for: 'spark', color: { colors: 'pink' } })],
    ['unknown format of a later version', { format: 'future-thing', version: 2 }],
  ]);
});

test('an unknown format with an impossible version is damaged', () => {
  expectProblem(read, 'damaged', [
    ['version 0', { format: 'future-thing', version: 0 }], ['no version', { format: 'future-thing' }],
  ]);
});

test('duplicate top-level keys are damaged even when the values agree', () => {
  const good = JSON.stringify(file());
  expectProblem(readKept, 'damaged', [
    ['same value', `{"version":1,${good.slice(1)}`],
    ['the color twice', `{"color":${JSON.stringify(color())},${good.slice(1)}`],
    ['at the end', `${good.slice(0, -1)},"for":"everyone"}`],
    ['spaces before the colon', `{"for" \n\t: "everyone",${good.slice(1)}`],
    ['escaped spelling', String.raw`{"f\u006frmat":"companion-color",${good.slice(1)}`],
    ['unknown key', `{"note":1,"note":2,${good.slice(1)}`],
    ['empty key', `{"":1,"":2,${good.slice(1)}`],
    ...SPECIAL_KEYS.map(key => [key, `{"${key}":{},"${key}":{},${good.slice(1)}`]),
  ]);
});

test('texts and inner fields that look like top-level keys are no duplicates', () => {
  const quoted = file({ color: color({ name: '","for":"x","for":"' }) });
  assert.deepEqual(read(quoted), kept(quoted));
  const slashes = file({ color: color({ name: '\\","version":1,\\' }) });
  assert.deepEqual(read(slashes), kept(slashes));
  const inner = { format: 'x', version: 2, for: 'spark', color: { color: 1 } };
  assert.deepEqual(read(file({ note: inner })), kept(file(), true));
  assert.deepEqual(read(file({ color: color(inner) })), kept(file(), true));
});

test('duplicate keys directly inside color use the last value', () => {
  // Only the top level is checked for keys that come twice; inside, ordinary JSON parsing keeps the last one.
  const good = JSON.stringify(file());
  const last = [
    ['two names', good.replace('"name":"Pink"', '"name":"First","name":"Pink"')],
    ['two lists', good.replace('"colors":', '"colors":["#000000","#111111"],"colors":')],
    ['two ids', good.replace('"id":', String.raw`"i\u0064":"${OTHER_ID}","id":`)],
  ];
  assert.deepEqual(last.map(([label, text]) => [label, readKept(text, { id: ID })]),
    last.map(([label]) => [label, kept(file())]));
  expectProblem(readKept, 'refused', [
    ['a wrong list last', good.replace(`"colors":["${PINK}"]`, `"colors":["${PINK}"],"colors":[]`)],
    ['a wrong sparkle last', good.replace('"name":', '"sparkle":true,"sparkle":false,"name":')],
  ]);
});

test('LF, CRLF, CR and tabs work between JSON tokens', () => {
  for (const ending of ['\n', '\r\n', '\r', '\t']) {
    const text = ending + JSON.stringify(file(), null, 2).replaceAll('\n', ending) + ending;
    assert.deepEqual(readKept(text), kept(file()), JSON.stringify(ending));
  }
});

test('a leading BOM is damaged', () => {
  assert.deepEqual(readKept('\uFEFF' + JSON.stringify(file())), { problem: 'damaged' });
});

// ---- 256 KiB

function atByteLimit(size) {
  const base = JSON.stringify(file({ note: '' }));
  const remaining = size - bytes(base);
  const signs = 'é界🌸';
  const text = base.replace('"note":""',
    `"note":"${signs.repeat(Math.floor(remaining / bytes(signs)))}${'x'.repeat(remaining % bytes(signs))}"`);
  assert.equal(bytes(text), size);
  assert.ok(text.length < MAX_BYTES);
  return text;
}

test('accepts exactly 256 KiB of UTF-8', () => {
  assert.deepEqual(readKept(atByteLimit(MAX_BYTES), { id: ID }), kept(file(), true));
});

test('refuses 256 KiB plus one UTF-8 byte as too-big', () => {
  // The bytes count, not the characters: one of these texts has far fewer than 256 Ki of them.
  assert.deepEqual(readKept(atByteLimit(MAX_BYTES) + ' '), { problem: 'too-big' });
  assert.deepEqual(readKept(atByteLimit(MAX_BYTES + 1)), { problem: 'too-big' });
  const plain = JSON.stringify(file());
  assert.deepEqual(readKept(plain + ' '.repeat(MAX_BYTES - plain.length)), kept(file()));
  assert.deepEqual(readKept(plain + ' '.repeat(MAX_BYTES + 1 - plain.length)), { problem: 'too-big' });
});

// ---- Refused

test('a recipient other than everyone is refused', () => {
  // A hat can be for one companion; a color can't, not even for one that is there.
  expectProblem(read, 'refused', [
    ['missing', without(file(), 'for')],
    ...labelled([null, 7, true, [], {}, NO_TEXT, ['everyone'], '', 'clawd', 'spark', ID, OTHER_ID, ...SPECIAL_KEYS,
      'Everyone', 'everyone ', ' everyone', 'everyone\n', 'every'], target => file({ for: target })),
  ]);
});

test('an absent or non-object color is refused', () => {
  expectProblem(read, 'refused', [
    ['missing', without(file(), 'color')],
    ...labelled([null, 7, true, [], [color()], {}, PINK, [PINK]], value => file({ color: value })),
  ]);
});

test('an invalid color id is refused even without a kept id', () => {
  const open = value => readKept(JSON.stringify(value));
  expectProblem(open, 'refused', [
    ['missing', file({ color: without(color(), 'id') })],
    ...labelled([null, 7, true, [], [ID], {}, NO_TEXT, '', ...SPECIAL_KEYS, 'my-__proto__', 'my-constructor', 'my-toString',
      'everyone', 'pink', 'abc123def456', 'my-', 'my-00000000001', 'my-0000000000001', 'my-00000000000A', 'My-000000000001',
      'my_000000000001', 'my-00000000000_', 'my-00000000000é', 'my-00000000000１', ID + ' ', ' ' + ID, ID + '\n'],
    id => file({ color: color({ id }) })),
  ]);
});

test('the id must be the one the file is kept under', () => {
  const text = JSON.stringify(file({ color: color({ id: OTHER_ID }) }));
  assert.deepEqual(readKept(text, { id: OTHER_ID }), kept(file({ color: color({ id: OTHER_ID }) })));
  for (const id of [ID, OTHER_ID.toUpperCase(), OTHER_ID + ' ', 'clawd', ...SPECIAL_KEYS]) {
    assert.deepEqual(readKept(text, { id }), { problem: 'refused' }, id);
  }
});

test('a word every object answers to is no id, even when the file is kept under it', () => {
  for (const id of SPECIAL_KEYS) {
    const text = JSON.stringify(file({ color: color({ id }) }));
    assert.deepEqual(readKept(text, { id }), { problem: 'refused' }, id);
  }
});

test('colors that are missing, no list, none or four are refused', () => {
  expectProblem(read, 'refused', [
    ['missing', file({ color: without(color(), 'colors') })],
    ...labelled([null, 7, true, PINK, {}, NO_TEXT, { 0: PINK, length: 1 }, [], [PINK, PINK, PINK, PINK],
      ['#000000', '#111111', '#222222', '#333333'], [PINK, PINK, PINK, null], Array(5).fill(PINK)],
    colors => file({ color: color({ colors }) })),
  ]);
});

test('a wrong color is refused in every place of the list', () => {
  const wrong = [null, 7, 0xFF6FA8, true, [], [PINK], {}, NO_TEXT, '', '#', '#F6A', '#F6A8', '#FF6FA', '#FF6FA88',
    '#FF6FA8FF', 'FF6FA8', '0xFF6FA8', 'pink', 'red', 'transparent', 'rgb(255, 111, 168)', '#GG6FA8', '#FF6FAg', '#FF 6FA8',
    '##FF6FA', '#-F6FA8', ' #FF6FA8', '#FF6FA8 ', '#FF6FA8\n', '\n#FF6FA8', '＃FF6FA8', '#１２３４５６', '#ÉF6FA8',
    ...SPECIAL_KEYS];
  expectProblem(read, 'refused', wrong.flatMap(one => [[one], [one, PINK], [PINK, one], [PINK, PINK, one], [PINK, one, PINK]]
    .map(colors => [JSON.stringify(colors), file({ color: color({ colors }) })])));
});

test('wrong moves are refused', () => {
  // 17 letters aren't cut to 16, and null isn't the same as missing.
  expectProblem(read, 'refused', labelled(['', 'abcdefghijklmnopq', 'a'.repeat(1000), 'Rainbow', 'rainboW', 'a1', '1', 'a-b',
    'a b', ' a', 'a ', 'a\n', 'é', 'ſ', 'K', '__proto__', 'toString', null, 7, 0, true, false, [], ['rainbow'], {}, NO_TEXT],
  moves => file({ color: color({ moves }) })));
});

test('a sparkle other than true is refused', () => {
  expectProblem(read, 'refused', labelled([false, 'true', '', 'yes', 1, 0, null, [], [true], {}, NO_TEXT],
    sparkle => file({ color: color({ sparkle }) })));
});

test('something wrong is still refused beside something unknown', () => {
  // What locks a file doesn't excuse what is wrong in it.
  expectProblem(read, 'refused', [
    ['unknown at the top, four colors', file({ note: 1, color: color({ colors: Array(4).fill(PINK) }) })],
    ['unknown inside, 17 letters', file({ color: color({ shine: 1, moves: 'a'.repeat(17) }) })],
    ['two colors, sparkle false', file({ color: color({ colors: [PINK, PINK], sparkle: false }) })],
    ['a long name, a wrong recipient', file({ for: 'spark', color: color({ name: 'x'.repeat(25) }) })],
  ]);
});

// ---- Names

test('a missing name is the first color in capitals and locks nothing', () => {
  // The colors themselves stay as written.
  for (const [first, name] of [[PINK, PINK], ['#ff6fa8', '#FF6FA8'], ['#aBcDeF', '#ABCDEF'], ['#012345', '#012345']]) {
    const nameless = without(color({ colors: [first] }), 'name');
    assert.deepEqual(read(file({ color: nameless })), kept(file({ color: { ...nameless, name } })), first);
  }
  const three = without(color({ colors: ['#00ff00', '#0000ff', '#ff0000'] }), 'name');
  assert.deepEqual(read(file({ color: three })), kept(file({ color: { ...three, name: '#00FF00' } }), true));
});

test('an unusable name is the first color in capitals and locks', () => {
  // A supplied value was replaced, so the file no longer says what is shown.
  const names = ['', ' ', '   ', '\t\n', '\u00A0', '\u3000\u2003', '\u200B', '\u0000\u001B', '\u202E', '\uFEFF \u2060', '\u200D',
    7, 0, true, false, null, [], ['Pink'], {}, NO_TEXT];
  const expected = kept(file({ color: color({ name: '#FF6FA8', colors: ['#ff6fa8'] }) }), true);
  const cases = labelled(names, name => file({ color: color({ name, colors: ['#ff6fa8'] }) }));
  assert.deepEqual(cases.map(([label, value]) => [label, read(value)]), cases.map(([label]) => [label, expected]));
});

// Characters as people see them: each of these takes one place, however many signs it is made of. More than 24 are cut
// to 24, which changes the name and so locks the file. Only a name is ever cut; everything else is refused instead.
for (const [label, sign] of [
  ['ASCII', 'x'], ['multibyte', 'é'], ['astral', '🌸'], ['combining', 'e\u0301'], ['twice combining', 'o\u0302\u0323'],
  ['joined emoji', '👩‍🎨'], ['family', '👨‍👩‍👧‍👦'], ['skin tone', '👍🏽'], ['flag', '🇫🇷'], ['keycap', '1\uFE0F\u20E3'],
  ['heart with its variation sign', '❤\uFE0F'], ['Hangul from parts', '\u1112\u1161\u11AB'],
]) {
  test(`keeps 24 characters and cuts 25 to 24 while locking: ${label}`, () => {
    const under = file({ color: color({ name: sign.repeat(23) }) });
    const edge = file({ color: color({ name: sign.repeat(24) }) });
    const long = file({ color: color({ name: sign.repeat(25) }) });
    assert.deepEqual(
      { at23: read(under), at24: read(edge), at25: read(long) },
      { at23: kept(under), at24: kept(edge), at25: kept(edge, true) },
    );
  });
}

test('signs that do not show go from a name and lock it', () => {
  const names = ['Pi\u0000nk', '\u001BPink', 'Pink\u007F', 'Pi\u0085nk', 'Pi\u200Bnk', 'Pink\u2060', '\uFEFFPink', 'Pi\u00ADnk',
    '\u202EPink', '\u2066Pink\u2069', 'Pi\u200Enk', 'Pi\u200Fnk', 'Pi\u061Cnk'];
  const cases = labelled(names, name => read(file({ color: color({ name }) })));
  assert.deepEqual(cases, cases.map(([label]) => [label, kept(file(), true)]));
});

test('hidden tag letters behind a name go and lock it', () => {
  // Tag letters spell words nobody sees; they show only inside a few flags.
  const hidden = [...'hello'].map(sign => String.fromCodePoint(0xE0000 + sign.codePointAt(0))).join('');
  assert.deepEqual(read(file({ color: color({ name: 'Pink' + hidden }) })), kept(file(), true));
});

test('a name of only Hangul fillers shows nothing and becomes the first color', () => {
  for (const name of ['\u3164', '\u3164\u3164\u3164', '\u115F\u1160', '\uFFA0']) {
    assert.deepEqual(read(file({ color: color({ name }) })), kept(file({ color: color({ name: PINK }) }), true),
      JSON.stringify(name));
  }
});

test('signs that do not show take no place among the 24', () => {
  const edge = file({ color: color({ name: 'x'.repeat(24) }) });
  assert.deepEqual(read(file({ color: color({ name: '\u0000\u200B' + 'x'.repeat(24) }) })), kept(edge, true));
  assert.deepEqual(read(file({ color: color({ name: 'x\u202E'.repeat(24) }) })), kept(edge, true));
});

test('words every object answers to are ordinary names', () => {
  for (const name of [...SPECIAL_KEYS, 'null', 'undefined', '<b>Pink</b>', '#000000']) {
    const value = file({ color: color({ name }) });
    assert.deepEqual(read(value), kept(value), name);
  }
});

// ---- What is unknown

test('anything unknown at the top or inside locks and doesn\'t come out', () => {
  for (const key of ['note', '', 'Moves', 'SPARKLE', 'color ', 'hat', 'locked', 'kind', 'problem', 'length', 'hasOwnProperty']) {
    for (const value of [null, false, 'x', [], { colors: ['#000000'] }]) {
      const label = `${key}: ${JSON.stringify(value)}`;
      assert.deepEqual(read(file({ [key]: value })), kept(file(), true), `top, ${label}`);
      assert.deepEqual(read(file({ color: color({ [key]: value }) })), kept(file(), true), `inside, ${label}`);
    }
  }
});

test('a field that is known in the other place is unknown here', () => {
  assert.deepEqual(read(file({ moves: 'rainbow' })), kept(file(), true));
  assert.deepEqual(read(file({ sparkle: false })), kept(file(), true));
  assert.deepEqual(read(file({ id: OTHER_ID, name: 7, colors: [] })), kept(file(), true));
  assert.deepEqual(read(file({ color: color({ version: 2, for: 'spark' }) })), kept(file(), true));
});

test('fields behind __proto__ count for nothing', () => {
  // Copying such an object carelessly would make its fields show through as if the file had them.
  const behind = value => ({ ['__proto__']: value });
  assert.deepEqual(read(behind(file())), { problem: 'damaged' });
  assert.deepEqual(read({ ...without(file(), 'format'), ...behind(file()) }), { problem: 'damaged' });
  for (const key of ['for', 'color']) {
    assert.deepEqual(read({ ...without(file(), key), ...behind(file()) }), { problem: 'refused' }, key);
  }
  for (const key of ['id', 'colors']) {
    assert.deepEqual(read(file({ color: { ...without(color(), key), ...behind(color()) } })), { problem: 'refused' }, key);
  }
  const more = behind({ moves: 'rainbow', sparkle: true, name: 'Behind' });
  assert.deepEqual(read(file({ color: { ...color(), ...more } })), kept(file(), true));
  assert.deepEqual(read(file({ color: { ...without(color(), 'name'), ...more } })),
    kept(file({ color: color({ name: PINK }) }), true));
});

// ---- Files that want to break something

/** Runs it and makes sure that nothing everybody shares was changed by it. */
function leavesGlobalsAlone(run) {
  const shared = [globalThis, Object, Object.prototype, Array.prototype, Function.prototype, String.prototype, RegExp.prototype,
    JSON];
  // Node materializes lazy globals on the first descriptor snapshot.
  Object.getOwnPropertyDescriptors(globalThis);
  const before = shared.map(value => Object.getOwnPropertyDescriptors(value));
  const answer = run();
  for (const [index, value] of shared.entries()) {
    const after = Object.getOwnPropertyDescriptors(value);
    const keys = Reflect.ownKeys(before[index]);
    assert.deepEqual(Reflect.ownKeys(after), keys);
    for (const key of keys) assert.deepEqual(after[key], before[index][key], `descriptor for ${String(key)}`);
  }
  return answer;
}

test('prototype-like keys only lock the file and leave globals intact', () => {
  const marker = 'madeColorsOutsideMarker';
  const extra = {
    ['__proto__']: { [marker]: true },
    constructor: { prototype: { [marker]: true } },
    toString: { [marker]: true },
  };
  const opened = leavesGlobalsAlone(() => [
    read({ ...file(), ...extra }),
    read(file({ color: color(extra) })),
    ...SPECIAL_KEYS.flatMap(key => [read({ ...file(), [key]: extra[key] }), read(file({ color: color({ [key]: extra[key] }) }))]),
  ]);
  assert.equal(({})[marker], undefined);
  assert.equal((() => {})[marker], undefined);
  assert.deepEqual(opened, opened.map(() => kept(file(), true)));
  for (const { color: one } of opened) assert.equal(one[marker], undefined);
  assert.deepEqual(read(file()), kept(file()));
});

test('prototype-like words in every field leave globals intact', () => {
  leavesGlobalsAlone(() => {
    for (const word of SPECIAL_KEYS) {
      for (const value of [
        file({ format: word }), file({ for: word }), file({ color: word }), file({ color: color({ id: word }) }),
        file({ color: color({ name: word }) }), file({ color: color({ colors: [word] }) }), file({ color: color({ moves: word }) }),
        file({ color: color({ sparkle: word }) }),
      ]) {
        const answer = readKept(JSON.stringify(value), { id: word });
        // None of them has the id it is kept under in the right shape, so none may open.
        assert.deepEqual(Object.keys(answer), ['problem'], JSON.stringify(value));
      }
    }
  });
  assert.deepEqual(read(file()), kept(file()));
});

const deepLists = depth => '['.repeat(depth) + '0' + ']'.repeat(depth);
const deepObjects = depth => '{"a":'.repeat(depth) + '0' + '}'.repeat(depth);

for (const [label, deep] of [['lists', deepLists(40_000)], ['objects', deepObjects(40_000)]]) {
  /** The good file with one field (of the color, or of the file) holding the deep value. */
  const withDeep = (key, inside) => {
    const value = inside ? file({ color: color({ [key]: 'DEEP' }) }) : file({ [key]: 'DEEP' });
    return readKept(JSON.stringify(value).replace('"DEEP"', deep), { id: ID });
  };

  test(`very deep ${label} in an unknown field only lock`, () => {
    assert.deepEqual(withDeep('note', false), kept(file(), true));
    assert.deepEqual(withDeep('note', true), kept(file(), true));
  });

  test(`very deep ${label} in a known field are answered like any wrong value`, () => {
    assert.deepEqual(['format', 'version'].map(key => withDeep(key, false)), Array(2).fill({ problem: 'damaged' }));
    assert.deepEqual(['for', 'color'].map(key => withDeep(key, false)), Array(2).fill({ problem: 'refused' }));
    assert.deepEqual(['id', 'colors', 'moves', 'sparkle'].map(key => withDeep(key, true)), Array(4).fill({ problem: 'refused' }));
    assert.deepEqual(withDeep('name', true), kept(file({ color: color({ name: PINK }) }), true));
  });
}

test('very deep nesting without a file around it, or without an end, is damaged', () => {
  expectProblem(readKept, 'damaged', [
    ['lists', deepLists(40_000)], ['objects', deepObjects(40_000)], ['unfinished lists', '['.repeat(200_000)],
    ['unfinished objects', '{"a":'.repeat(40_000)], ['unfinished in a field', `{"note":${'['.repeat(40_000)}0`],
  ]);
});

// ---- The rules once more, written down by themselves, to judge answers to files nobody thought of

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isColor = value => typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value);
const characters = text => [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)].length;

/** The keys at the top of a text that is known to be a JSON object, each as often as it is written. */
function topKeys(text) {
  const keys = [];
  let depth = 0;
  for (const { 0: token, index } of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}[\]]/g)) {
    if (token === '{' || token === '[') depth++;
    else if (token === '}' || token === ']') depth--;
    else if (depth === 1 && /^\s*:/.test(text.slice(index + token.length))) keys.push(JSON.parse(token));
  }
  return keys;
}

/** The problems a text of less than 256 KiB may be answered with (two where two hold at once); none for one that opens. */
function problemsOf(text, id) {
  let value;
  try { value = JSON.parse(text); } catch { return ['damaged']; }
  if (!isObject(value)) return ['damaged'];
  const own = key => (Object.hasOwn(value, key) ? value[key] : undefined);
  if (typeof own('format') !== 'string' || !/^[a-z-]+$/.test(own('format'))) return ['damaged'];
  if (!Number.isInteger(own('version')) || own('version') < 1) return ['damaged'];
  const keys = topKeys(text);
  const twice = new Set(keys).size < keys.length;
  if (own('format') !== FORMAT || own('version') > 1) return twice ? ['damaged', 'newer'] : ['newer'];
  if (twice) return ['damaged'];
  const one = own('color');
  const good = own('for') === 'everyone' && isObject(one)
    && typeof one.id === 'string' && /^my-[a-z0-9]{12}$/.test(one.id) && one.id === id
    && Array.isArray(one.colors) && one.colors.length >= 1 && one.colors.length <= 3 && one.colors.every(isColor)
    && (!Object.hasOwn(one, 'moves') || (typeof one.moves === 'string' && /^[a-z]{1,16}$/.test(one.moves)))
    && (!Object.hasOwn(one, 'sparkle') || one.sparkle === true);
  return good ? [] : ['refused'];
}

/** Checks one answer against the rules and says in a word what it was. How a wrong name is mended is only checked for
 *  what must hold of every name, because a random one can be wrong in several ways at once. */
function judge(text, answer, label) {
  const allowed = problemsOf(text, ID);
  if (Object.hasOwn(answer, 'problem')) {
    assert.deepEqual(Object.keys(answer), ['problem'], label);
    assert.ok(PROBLEMS.includes(answer.problem), label);
    assert.ok(allowed.includes(answer.problem), `${answer.problem} instead of ${allowed.join(' or ') || 'opening'}: ${label}`);
    return answer.problem;
  }
  assert.deepEqual(allowed, [], `opened instead of ${allowed.join(' or ')}: ${label}`);
  const value = JSON.parse(text);
  const { name } = answer.color;
  const { id, colors } = value.color;
  const plain = { id, name, colors: [colors[0]] };
  const given = Object.hasOwn(value.color, 'name');
  const more = colors.length > 1 || Object.hasOwn(value.color, 'moves') || Object.hasOwn(value.color, 'sparkle');
  const unknown = Object.keys(value).some(key => !['format', 'version', 'for', 'color'].includes(key))
    || Object.keys(value.color).some(key => !['id', 'name', 'colors', 'moves', 'sparkle'].includes(key));
  assert.equal(typeof name, 'string', label);
  assert.ok(characters(name) <= MAX_NAME, `a name of ${characters(name)} characters: ${label}`);
  assert.match(name, /[^\s\p{Cc}\p{Cf}]/u, `a name that shows nothing: ${label}`);
  assert.doesNotMatch(name, /[\p{Cc}\u00AD\u061C\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/u,
    `a sign that doesn't show: ${label}`);
  if (!given || typeof value.color.name !== 'string') assert.equal(name, colors[0].toUpperCase(), label);
  const changed = given && value.color.name !== name;
  assert.deepEqual(answer, { kind: FORMAT, for: 'everyone', color: plain, locked: more || unknown || changed }, label);
  // What came out is good from then on: written and read again, it is the same and nothing has to be changed.
  assert.deepEqual(readKept(writeColor({ color: answer.color }), { id: ID }),
    { kind: FORMAT, for: 'everyone', color: plain, locked: false }, `read back: ${label}`);
  return answer.locked ? 'locked' : 'open';
}

function dice(state) {
  return limit => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) % limit;
  };
}

const goodFiles = [
  file(),
  file({ color: without(color({ colors: ['#ff6fa8'] }), 'name') }),
  file({ color: color({ name: '👩‍🎨 Rosé', colors: ['#a1B2c3', PINK, '#000000'], moves: 'shimmer', sparkle: true }) }),
  file({ note: { version: 2 }, color: color({ shine: [1] }) }),
];

test('2,000 seeded changes in the text of a good file never throw and never break a rule', t => {
  const pick = dice(0x7e57c0de);
  const tokens = ['"', ',', ':', '{', '}', '[', ']', 'null', 'true', '1', '9', '-', 'a', 'F', ' ', '\r', '\u0000', '\\', '\\u0000',
    '\\u202e', '\\u200b', '\\ud83c', 'é', '🌸', '__proto__', `"${PINK}",`, '"note":0,', '"for":"everyone",'];
  const texts = goodFiles.map(value => JSON.stringify(value));
  const seen = {};
  for (let i = 0; i < 2_000; i++) {
    const original = texts[pick(texts.length)];
    let text = original;
    for (let changes = 1 + pick(3); changes > 0; changes--) {
      const position = pick(text.length + 1);
      const removed = pick(3) === 0 ? pick(16) : pick(2);
      const added = pick(3) === 0 ? '' : tokens[pick(tokens.length)];
      text = text.slice(0, position) + added + text.slice(position + removed);
    }
    if (text === original) text += '!';
    const label = `change ${i}: ${JSON.stringify(text)}`;
    let answer;
    assert.doesNotThrow(() => { answer = readKept(text, { id: ID }); }, label);
    const word = judge(text, answer, label);
    seen[word] = (seen[word] ?? 0) + 1;
  }
  // The changes must reach past the JSON parser, or this test says nothing about the rules.
  t.diagnostic(JSON.stringify(seen));
  for (const word of ['damaged', 'newer', 'refused', 'locked', 'open']) assert.ok(seen[word] > 0, `${word} never came: ${JSON.stringify(seen)}`);
});

test('2,000 seeded changes in the values of a good file never throw and never break a rule', t => {
  const pick = dice(0x1ce0cafe);
  const one = list => list[pick(list.length)];
  const nameParts = ['x', 'Pink', ' ', '  ', '\u00A0', 'é', 'e\u0301', '\u0301', '🌸', '👩‍🎨', '🇫🇷', '🇫', '👍🏽', '\uFE0F', '\u200D', '\u200C',
    '\u200B', '\u2060', '\uFEFF', '\u00AD', '\u202E', '\u2066', '\u0000', '\u0007', '\n', '\u0085', '\u2028', '\uD83C', '\uDF38', '한',
    '\u1112', '\u1161', 'क', '\u094D', '#', '"', '\\', '__proto__'];
  const names = () => Array.from({ length: pick(4) === 0 ? 20 + pick(12) : pick(5) }, () => one(nameParts)).join('');
  const values = [null, true, false, 0, 1, 2, 1.5, -1, '', 'x', 'everyone', ID, OTHER_ID, FORMAT, PINK, '#abcdef', '#abc', [], {}, [PINK],
    ['#abcdef', PINK], [PINK, PINK, PINK], Array(4).fill(PINK), [null], [[PINK]], NO_TEXT, { 0: PINK, length: 1 }, 'rainbow',
    'abcdefghijklmnop', 'abcdefghijklmnopq', ...SPECIAL_KEYS];
  const topFields = ['format', 'version', 'for', 'color', 'note', ...SPECIAL_KEYS];
  const colorFields = ['id', 'name', 'colors', 'moves', 'sparkle', 'shine', ...SPECIAL_KEYS];
  // Defining, not assigning: `value.__proto__ = x` would leave the file as it was.
  const put = (target, key, value) => Object.defineProperty(target, key,
    { value, enumerable: true, configurable: true, writable: true });
  const seen = {};
  for (let i = 0; i < 2_000; i++) {
    const value = structuredClone(one(goodFiles));
    for (let changes = 1 + pick(3); changes > 0; changes--) {
      const inside = isObject(value.color) && pick(4) > 0;
      const target = inside ? value.color : value;
      const key = one(inside ? colorFields : topFields);
      const way = pick(8);
      if (way === 0) delete target[key];
      else if (way < 4 && isObject(value.color)) put(value.color, 'name', names());
      else if (way === 4 && Array.isArray(value.color?.colors)) value.color.colors.splice(pick(3), pick(2), one(values));
      else put(target, key, one(values));
    }
    const text = JSON.stringify(value);
    const label = `change ${i}: ${text}`;
    let answer;
    assert.doesNotThrow(() => { answer = readKept(text, { id: ID }); }, label);
    const word = judge(text, answer, label);
    seen[word] = (seen[word] ?? 0) + 1;
  }
  t.diagnostic(JSON.stringify(seen));
  for (const word of ['damaged', 'newer', 'refused', 'locked', 'open']) assert.ok(seen[word] > 0, `${word} never came: ${JSON.stringify(seen)}`);
});

// ---- What comes out is new

test('changing one answer changes no other', () => {
  const value = file({ color: color({ colors: ['#111111', '#222222'], moves: 'rainbow', sparkle: true }) });
  const text = JSON.stringify(value);
  const [first, second] = [readKept(text, { id: ID }), readKept(text, { id: ID })];
  assert.notEqual(first, second);
  assert.notEqual(first.color, second.color);
  assert.notEqual(first.color.colors, second.color.colors);
  first.color.colors[0] = '#999999';
  first.color.colors.push('#333333', '#444444');
  first.color.name = 'Changed';
  first.locked = false;
  assert.deepEqual(second, kept(value, true));
  assert.deepEqual(readKept(text, { id: ID }), kept(value, true));
});

test('changing a problem changes no later problem', () => {
  for (const [problem, text] of [
    ['damaged', '{'], ['refused', JSON.stringify(file({ for: 'spark' }))], ['newer', JSON.stringify(file({ version: 2 }))],
    ['too-big', ' '.repeat(MAX_BYTES + 1)],
  ]) {
    const first = readKept(text);
    assert.deepEqual(first, { problem });
    // Refusing the change (a frozen answer) is as good as an answer of its own.
    try { first.problem = 'changed'; } catch (error) { assert.ok(error instanceof TypeError); }
    assert.deepEqual(readKept(text), { problem });
  }
});

test('changing what was parsed changes no answer', t => {
  // The parsed value is caught on its way out of JSON.parse. A reader that parses in another way has none to change.
  const value = file({ color: color({ colors: ['#111111', '#222222'] }) });
  const { parse } = JSON;
  const parsed = [];
  let answer;
  JSON.parse = function (...given) {
    const result = parse.apply(this, given);
    parsed.push(result);
    return result;
  };
  try { answer = readKept(JSON.stringify(value), { id: ID }); } finally { JSON.parse = parse; }
  t.diagnostic(`${parsed.length} parsed`);
  for (const one of parsed.filter(isObject)) {
    if (Array.isArray(one.color?.colors)) one.color.colors.push('#333333');
    if (isObject(one.color)) one.color.name = 'Changed';
    one.for = 'spark';
  }
  assert.deepEqual(answer, kept(value, true));
});

// ---- Time

/** A text of exactly 256 KiB: `unit` as often as it fits between the two ends (or what a function of the place gives),
 *  spaces for the rest. */
function full(start, unit, end) {
  const parts = [];
  let room = MAX_BYTES - bytes(start) - bytes(end);
  for (let i = 0; ; i++) {
    const part = typeof unit === 'function' ? unit(i) : unit;
    if (bytes(part) > room) break;
    parts.push(part);
    room -= bytes(part);
  }
  const text = start + parts.join('') + end + ' '.repeat(room);
  assert.equal(bytes(text), MAX_BYTES);
  return text;
}

/** The good file cut in two where the mark stands. */
const around = value => JSON.stringify(value).split('MARK');
const inName = around(file({ color: color({ name: 'MARK' }) }));
const damaged = { problem: 'damaged' };
const refused = { problem: 'refused' };
const named = name => kept(file({ color: color({ name }) }), true);
const good = JSON.stringify(file());
const lists = Math.floor((MAX_BYTES - good.length - 10) / 2);
const objects = Math.floor((MAX_BYTES - good.length - 10) / 6);
const plainEnd = good.slice(0, -1);
const colorEnd = good.slice(0, -2);

for (const [label, build, expected] of [
  ['very deep lists', () => full(`{"note":${deepLists(lists)},${good.slice(1)}`, ' ', ''), kept(file(), true)],
  ['very deep objects', () => full(`${colorEnd},"note":${deepObjects(objects)}}}`, ' ', ''), kept(file(), true)],
  ['as many keys at the top as fit', () => full(plainEnd, i => `,"_${i.toString(36)}":0`, '}'), kept(file(), true)],
  ['as many escaped keys at the top as fit', () => full(plainEnd, i => `,"\\u005f${i.toString(36)}":0`, '}'), kept(file(), true)],
  ['as many keys inside the color as fit', () => full(colorEnd, i => `,"_${i.toString(36)}":0`, '}}'), kept(file(), true)],
  ['many keys and the last one twice', () => full(plainEnd, i => `,"_${i.toString(36)}":0`, ',"for":0}'), damaged],
  ['one endless key', () => full(`${plainEnd},"`, 'k', '":0}'), kept(file(), true)],
  ['nothing but spaces behind the file', () => full(good, ' ', ''), kept(file())],
  ['nothing but spaces before a colon', () => full(`${plainEnd},"note"`, ' ', ':0}'), kept(file(), true)],
  ['a text of nothing but backslashes', () => full(`${plainEnd},"note":"`, '\\\\', '"}'), kept(file(), true)],
  ['a text of nothing but quotes and brackets', () => full(`${plainEnd},"note":"`, '\\"{[', '"}'), kept(file(), true)],
  ['an unfinished text of backslashes', () => full(`${plainEnd},"note":"`, '\\\\', ''), damaged],
  ['a version with endless zeros', () => full(good.slice(0, good.indexOf('1,')) + '1.', '0', good.slice(good.indexOf('1,') + 1)),
    kept(file())],
  ['an endless id', () => full('{"format":"companion-color","version":1,"for":"everyone","color":{"id":"my-', '0', '","colors":["#000000"]}}'),
    refused],
  ['an endless recipient', () => full('{"format":"companion-color","version":1,"for":"', 'everyone', `","color":${JSON.stringify(color())}}`),
    refused],
  ['endless moves', () => full(`${colorEnd},"moves":"`, 'a', '"}}'), refused],
  ['as many colors as fit', () => full(`${colorEnd.slice(0, -1)}`, `,"${PINK}"`, ']}}'), refused],
  ['one endless color', () => full(`${colorEnd.slice(0, -2)}`, 'F', '"]}}'), refused],
  ['a name of letters', () => full(inName[0], 'x', inName[1]), named('x'.repeat(24))],
  ['a name of spaces and one letter', () => full(inName[0], ' ', 'x' + inName[1]), null],
  ['a name of signs that do not show', () => full(inName[0], '\u200B', inName[1]), named(PINK)],
  ['a name of escaped control signs', () => full(inName[0], '\\u0000', inName[1]), named(PINK)],
  ['a name of flags', () => full(inName[0], '🇫🇷', inName[1]), named('🇫🇷'.repeat(24))],
  // Each of these two is a single character as people see it, so how much of it stays isn't said here, only that it is quick.
  ['a name of one letter under endless accents', () => full(inName[0] + 'e', '\u0301', inName[1]), null],
  ['a name of endlessly joined emoji', () => full(inName[0], '👩\u200D', '👩' + inName[1]), null],
]) {
  test(`reads 256 KiB in under 500 ms: ${label}`, () => {
    const text = build();
    // The best of three: a busy machine can slow down one of them, a slow reader all three.
    let best = Infinity;
    let answer;
    for (let i = 0; i < 3 && best >= 500; i++) {
      const start = performance.now();
      answer = readKept(text, { id: ID });
      best = Math.min(best, performance.now() - start);
    }
    assert.ok(best < 500, `reading took ${best.toFixed(1)} ms`);
    if (expected) assert.deepEqual(answer, expected);
    else {
      assert.deepEqual(Object.keys(answer).sort(), ['color', 'for', 'kind', 'locked']);
      assert.ok(characters(answer.color.name) <= MAX_NAME);
      assert.deepEqual(answer, kept(file({ color: color({ name: answer.color.name }) }), answer.locked));
    }
  });
}

// ---- Writing

test('writeColor writes the file and it reads back the same', () => {
  const colors = [
    color(), color({ name: '👩‍🎨 "Rosé" \\ 粉', colors: ['#aBcDeF'] }), color({ id: OTHER_ID, name: '__proto__' }),
    color({ name: 'x'.repeat(24) }), color({ colors: ['#010203', PINK] }),
    color({ colors: ['#010203', PINK, '#aabbcc'], moves: 'abcdefghijklmnop', sparkle: true }), color({ moves: 'a' }),
    color({ sparkle: true }),
  ];
  for (const one of colors) {
    const text = writeColor({ color: one });
    assert.equal(typeof text, 'string');
    assert.deepEqual(JSON.parse(text), file({ color: one }));
    const more = one.colors.length > 1 || 'moves' in one || 'sparkle' in one;
    assert.deepEqual(readKept(text, { id: one.id }), kept(file({ color: one }), more), text);
  }
});

test('the same color always gives the same text', () => {
  const one = color({ colors: ['#010203', PINK], moves: 'rainbow', sparkle: true });
  const text = writeColor({ color: one });
  assert.equal(writeColor({ color: one }), text);
  assert.equal(writeColor({ color: structuredClone(one) }), text);
  // The order of the fields says nothing about the color.
  const turned = Object.fromEntries(Object.entries(one).reverse());
  assert.deepEqual(Object.keys(turned), ['sparkle', 'moves', 'colors', 'name', 'id']);
  assert.equal(writeColor({ color: turned }), text);
  // What the reader gives of a plain one is the same color as well, however the file it came from was laid out.
  const plain = color({ colors: ['#010203'] }), its = Object.fromEntries(Object.entries(plain).reverse());
  assert.equal(writeColor(readKept(JSON.stringify(file({ color: its }), null, 3), { id: ID })), writeColor({ color: plain }));
});

test('another name, id, color or order of colors gives another text', () => {
  const texts = [
    color(), color({ name: 'pink' }), color({ id: OTHER_ID }), color({ colors: ['#ff6fa8'] }), color({ colors: [PINK, '#000000'] }),
    color({ colors: ['#000000', PINK] }), color({ moves: 'rainbow' }), color({ sparkle: true }),
  ].map(one => writeColor({ color: one }));
  assert.equal(new Set(texts).size, texts.length);
});

test('writing changes nothing in the color it is given', () => {
  const one = color({ colors: ['#010203', PINK], moves: 'rainbow' });
  const before = structuredClone(one);
  writeColor({ color: one });
  assert.deepEqual(one, before);
  Object.freeze(one.colors);
  assert.equal(typeof writeColor(Object.freeze({ color: Object.freeze(one) })), 'string');
});

test('a mended name is written as it was mended and opens unlocked', () => {
  // The cut can fall behind a space, where a second reading must not find anything more to change.
  const names = ['x'.repeat(25), 'x'.repeat(23) + ' yy', 'x'.repeat(23) + '\u200B yy', ' '.repeat(3) + 'x'.repeat(25), 'Pi\u202Enk', '', 7];
  for (const name of names) {
    const opened = read(file({ color: color({ name }) }));
    assert.equal(opened.locked, true, JSON.stringify(name));
    const again = readKept(writeColor({ color: opened.color }), { id: ID });
    assert.deepEqual(again, { ...opened, locked: false }, JSON.stringify(name));
  }
});
