import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { readDraft, readKept } from '../engine/made-file.js';
import { hatOf, writeHat } from '../engine/own-file.js';

const ID = 'my-abc123def456';
const OTHER_ID = 'my-000000000000';
const FORMAT = 'companion-hat';
const MAX_BYTES = 256 * 1024;
const SPECIAL_KEYS = ['__proto__', 'constructor', 'toString'];
const COLOR_KEYS = 'abcdefghijklmnopqrstuvwxyz01AZÀÁ';

const hat = (fields = {}) => ({
  id: ID, name: 'Straw hat', colors: { a: '#E9C46A' }, rows: ['aaaa', '.aa.'], ...fields,
});
const file = (fields = {}) => ({ format: FORMAT, version: 1, for: 'everyone', hat: hat(), ...fields });
const kept = (value, locked = false) => ({ kind: FORMAT, for: value.for, hat: value.hat, locked });
const read = value => readKept(JSON.stringify(value), { id: ID });
const without = (value, key) => {
  const { [key]: omitted, ...rest } = value;
  return rest;
};

function expectProblem(reader, expected, cases) {
  const answers = cases.map(([label, input]) => [label, reader(input)]);
  assert.deepEqual(answers, cases.map(([label]) => [label, { problem: expected }]));
}

test('reads the example exactly, with or without a kept id', () => {
  const value = file();
  const text = JSON.stringify(value);
  assert.deepEqual(read(value), kept(value));
  assert.deepEqual(readKept(text), kept(value));
  assert.deepEqual(readKept(text, {}), kept(value));
});

test('keeps the bottom row first, including transparent edges', () => {
  const value = file({ hat: hat({ rows: ['.a..', 'a...', '...a', '....'] }) });
  assert.deepEqual(read(value), kept(value));
});

test('accepts a built-in id, an absent short id, and a made id', () => {
  for (const target of ['spark', 'zang', OTHER_ID]) {
    const value = file({ for: target });
    assert.deepEqual(read(value), kept(value), target);
  }
});

test('accepts 24 characters in a built-in-style recipient id and refuses 25', () => {
  // Built-in-style ids start with a lowercase letter followed by up to 23 lowercase letters, digits, or hyphens.
  const atLimit = 'a' + 'a0-'.repeat(7) + 'b1';
  const value = file({ for: atLimit });
  assert.deepEqual(read(value), kept(value));
  expectProblem(read, 'refused', [
    ['25 characters', file({ for: atLimit + 'c' })],
    ['long absent id', file({ for: 'outside-companion-not-installed' })],
  ]);
});

test('preserves a short my-prefixed recipient as an absent companion id', () => {
  // A my- prefix with an 11-character suffix still fits the built-in-style syntax and targets only that id.
  const value = file({ for: 'my-abc123def45' });
  assert.deepEqual(read(value), kept(value));
});

test('non-text inputs and malformed JSON are damaged', () => {
  expectProblem(readKept, 'damaged', [
    ['missing input', undefined], ['null input', null], ['numeric input', 3],
    ['list input', []], ['object input', file()], ['boxed text', new String(JSON.stringify(file()))],
    ['empty text', ''], ['unfinished object', '{"format":'], ['trailing comma', '{"format":"companion-hat",}'],
    ['trailing text', JSON.stringify(file()) + 'x'], ['two JSON values', '{} {}'],
  ]);
});

test('JSON whose root is not an object is damaged', () => {
  expectProblem(readKept, 'damaged', [
    ['null', 'null'], ['number', '42'], ['boolean', 'true'], ['list', '[]'], ['string', '"hat"'],
  ]);
});

test('a missing or ill-formed format is damaged', () => {
  expectProblem(read, 'damaged', [
    ['missing', without(file(), 'format')],
    ...[null, 7, [], {}, '', 'Companion-hat', 'companion_hat', 'companion hat', 'hat2', 'hat\n']
      .map(value => [JSON.stringify(value), file({ format: value })]),
  ]);
});

test('a version below one or other than a whole JSON number is damaged', () => {
  expectProblem(read, 'damaged', [
    ['missing', without(file(), 'version')],
    ...[0, -1, 0.9, 1.1, 2.5, '1', null, [], {}, true]
      .map(value => [JSON.stringify(value), file({ version: value })]),
  ]);
});

test('one in decimal or exponent notation is still version one', () => {
  // Version checks use the parsed number, so decimal and exponent spellings of one are equivalent.
  for (const version of ['1.0', '1e0']) {
    const text = JSON.stringify(file()).replace('"version":1', `"version":${version}`);
    assert.deepEqual(readKept(text), kept(file()), version);
  }
});

test('an unknown well-formed format or a later whole version is newer', () => {
  expectProblem(read, 'newer', [
    ['unknown format', { format: 'future-hat', version: 1 }],
    ['later version', { format: FORMAT, version: 2 }],
    ['large later version', { format: FORMAT, version: 1000 }],
  ]);
});

test('duplicate top-level keys are damaged even when the values agree', () => {
  // Duplicate-key checks apply to the top-level envelope, including unknown keys and escaped spellings.
  const good = JSON.stringify(file());
  expectProblem(readKept, 'damaged', [
    ['same value', `{"version":1,${good.slice(1)}`],
    ['escaped spelling', String.raw`{"f\u006frmat":"companion-hat",${good.slice(1)}`],
    ['unknown key', `{"note":1,"note":2,${good.slice(1)}`],
    ...SPECIAL_KEYS.map(key => [key, `{"${key}":{},"${key}":{},${good.slice(1)}`]),
  ]);
});

test('duplicate keys directly inside hat use the last value', () => {
  // Inside the envelope, ordinary JSON parsing keeps the last value for each decoded key.
  const good = JSON.stringify(file());
  const cases = [
    ['two names', good.replace('"name":"Straw hat"', '"name":"First","name":"Straw hat"')],
    ['two ids with equivalent spellings', good.replace(`"id":"${ID}"`, String.raw`"i\u0064":"${OTHER_ID}","id":"${ID}"`)],
  ];
  assert.deepEqual(cases.map(([label, text]) => [label, readKept(text, { id: ID })]),
    cases.map(([label]) => [label, kept(file())]));
});

test('a duplicate palette key uses the last color', () => {
  // The palette is nested too, so its repeated keys follow the same last-value rule.
  const text = JSON.stringify(file()).replace('"a":"#E9C46A"', '"a":"#010101","a":"#E9C46A"');
  assert.deepEqual(readKept(text), kept(file()));
});

test('LF, CRLF, and CR work between JSON tokens', () => {
  // Carriage return and line feed are both valid JSON whitespace between tokens.
  for (const ending of ['\n', '\r\n', '\r']) {
    const text = ending + JSON.stringify(file(), null, 2).replaceAll('\n', ending) + ending;
    assert.deepEqual(readKept(text), kept(file()), JSON.stringify(ending));
  }
});

test('a leading BOM is damaged', () => {
  // A BOM at the start of the supplied text is not JSON whitespace and the reader leaves it in place.
  assert.deepEqual(readKept('\uFEFF' + JSON.stringify(file())), { problem: 'damaged' });
});

function atByteLimit(size) {
  const base = JSON.stringify(file({ note: '' }));
  const remaining = size - Buffer.byteLength(base, 'utf8');
  const signs = 'é界🧢';
  const signBytes = Buffer.byteLength(signs, 'utf8');
  const text = base.replace('"note":""', `"note":"${signs.repeat(Math.floor(remaining / signBytes))}${'x'.repeat(remaining % signBytes)}"`);
  assert.equal(Buffer.byteLength(text, 'utf8'), size);
  assert.ok(text.length < MAX_BYTES);
  return text;
}

test('accepts exactly 256 KiB of UTF-8', () => {
  assert.deepEqual(readKept(atByteLimit(MAX_BYTES)), kept(file(), true));
});

test('refuses 256 KiB plus one UTF-8 byte as too-big', () => {
  const text = atByteLimit(MAX_BYTES) + ' ';
  assert.equal(Buffer.byteLength(text, 'utf8'), MAX_BYTES + 1);
  assert.deepEqual(readKept(text), { problem: 'too-big' });
});

test('an invalid recipient is refused', () => {
  expectProblem(read, 'refused', [
    ['missing', without(file(), 'for')],
    ...[null, 7, [], {}, '', ...SPECIAL_KEYS, 'Spark', 'sparK', '1spark', '-spark', 'a_b',
      'two words', 'everyone ', 'spark\n']
      .map(value => [JSON.stringify(value), file({ for: value })]),
  ]);
});

test('an absent or non-object hat is refused', () => {
  expectProblem(read, 'refused', [
    ['missing', without(file(), 'hat')],
    ...[null, 7, [], 'hat'].map(value => [JSON.stringify(value), file({ hat: value })]),
  ]);
});

test('an invalid hat id is refused even without a kept id', () => {
  const open = value => readKept(JSON.stringify(value));
  expectProblem(open, 'refused', [
    ['missing', file({ hat: without(hat(), 'id') })],
    ...[null, 7, [], ...SPECIAL_KEYS, 'everyone', 'abc123def456', 'my-abc123def45',
      'my-abc123def4567', 'my-Abc123def456', 'my-abc123def45_', ID + ' ', ID + '\n']
      .map(value => [JSON.stringify(value), file({ hat: hat({ id: value }) })]),
  ]);
});

test('a different valid kept id is refused without replacing the hat id', () => {
  const value = file({ hat: hat({ id: OTHER_ID }) });
  const text = JSON.stringify(value);
  assert.deepEqual(readKept(text, { id: OTHER_ID }), kept(value));
  assert.deepEqual(readKept(text, { id: ID }), { problem: 'refused' });
});

test('missing, non-object, and insufficient palettes are refused', () => {
  expectProblem(read, 'refused', [
    ['missing', file({ hat: without(hat(), 'colors') })],
    ...[null, 7, [], '#E9C46A', {}].map(value => [JSON.stringify(value), file({ hat: hat({ colors: value }) })]),
  ]);
});

test('invalid color keys are refused, even for unused entries', () => {
  expectProblem(read, 'refused', ['', '.', 'aa', ' ', 'a\n', 'Â', '🧢', ...SPECIAL_KEYS].map(key => [
    JSON.stringify(key), file({ hat: hat({ colors: { a: '#E9C46A', [key]: '#123456' } }) }),
  ]));
});

test('invalid color values are refused, even for unused entries', () => {
  expectProblem(read, 'refused', ['#abc', '#12345678', 'gold', '123456', '#12345z', '#123456\n', 7, [], null]
    .map(value => [JSON.stringify(value), file({ hat: hat({ colors: { a: '#E9C46A', b: value } }) })]));
});

test('palette case, accented keys, and unused entries are preserved', () => {
  const value = file({ hat: hat({
    colors: { a: '#e9c46a', A: '#AaBbcC', 0: '#010203', 9: '#091009', À: '#F0F0f0', Á: '#123aBC', z: '#ABCDEF' },
    rows: ['aA09ÀÁ.'],
  }) });
  assert.deepEqual(read(value), kept(value));
});

const palette = keys => Object.fromEntries([...keys].map(key => [key, '#12aBcD']));

test('accepts 32 colors including unused colors', () => {
  const value = file({ hat: hat({ colors: palette(COLOR_KEYS) }) });
  assert.equal(Object.keys(value.hat.colors).length, 32);
  assert.deepEqual(read(value), kept(value));
});

test('refuses 33 colors without dropping an unused color', () => {
  const oversized = file({ hat: hat({ colors: palette(COLOR_KEYS + '9') }) });
  assert.equal(Object.keys(oversized.hat.colors).length, 33);
  assert.deepEqual(read(oversized), { problem: 'refused' });
});

test('absent, non-list, empty, and non-text rows are refused', () => {
  expectProblem(read, 'refused', [
    ['missing', file({ hat: without(hat(), 'rows') })],
    ...[null, 7, 'a', {}, [], [7], [[]], [null], ['a', false]]
      .map(value => [JSON.stringify(value), file({ hat: hat({ rows: value }) })]),
  ]);
});

test('ragged rows, zero width, unknown pixels, and all-transparent hats are refused', () => {
  expectProblem(read, 'refused', [
    ['ragged', file({ hat: hat({ rows: ['a', 'aa'] }) })],
    ['zero width', file({ hat: hat({ rows: [''] }) })],
    ['undeclared pixel', file({ hat: hat({ rows: ['ab'] }) })],
    ['space is not transparent', file({ hat: hat({ rows: ['a '] }) })],
    ['newline is not a pixel', file({ hat: hat({ rows: ['a\n'] }) })],
    ['accent must be declared', file({ hat: hat({ rows: ['aÀ'] }) })],
    ['no colored pixels', file({ hat: hat({ rows: ['....', '....'] }) })],
  ]);
});

const edgeRows = Array.from({ length: 12 }, (_, i) => '.'.repeat(i) + 'a' + '.'.repeat(23 - i));

test('accepts 12 rows of width 24 without resizing or reordering', () => {
  const value = file({ hat: hat({ rows: edgeRows }) });
  assert.deepEqual(read(value), kept(value));
});

test('refuses a thirteenth row even if it is transparent', () => {
  const value = file({ hat: hat({ rows: [...edgeRows, '.'.repeat(24)] }) });
  assert.deepEqual(read(value), { problem: 'refused' });
});

test('refuses a twenty-fifth column even if it is transparent', () => {
  const value = file({ hat: hat({ rows: edgeRows.map(row => row + '.') }) });
  assert.deepEqual(read(value), { problem: 'refused' });
});

test('a missing name defaults to Unnamed without locking the file', () => {
  // An omitted name has no supplied value to lose when the default is written.
  const opened = read(file({ hat: without(hat(), 'name') }));
  const expected = kept(file({ hat: hat({ name: 'Unnamed' }) }));
  assert.deepEqual(opened, expected);
  assert.deepEqual(readKept(writeHat(opened), { id: ID }), expected);
});

test('empty and non-text names become Unnamed and lock the file', () => {
  // Replacing an explicitly supplied value with the default changes the file's contents.
  const expected = kept(file({ hat: hat({ name: 'Unnamed' }) }), true);
  const cases = ['', 7, [], null, {}, false].map(name => [JSON.stringify(name), hat({ name })]);
  assert.deepEqual(cases.map(([label, value]) => [label, read(file({ hat: value }))]),
    cases.map(([label]) => [label, expected]));
});

// The limit counts visible characters, so combining sequences and joined emoji each take one place.
for (const [label, sign] of [
  ['ASCII', 'x'], ['multibyte', 'é'], ['astral', '🧢'], ['combining', 'e\u0301'], ['joined emoji', '👩‍🎨'],
]) {
  test(`keeps 24 ${label} characters and cuts 25 to 24 while locking`, () => {
    const edge = file({ hat: hat({ name: sign.repeat(24) }) });
    const long = file({ hat: hat({ name: sign.repeat(25) }) });
    assert.deepEqual(
      { at24: read(edge), at25: read(long) },
      { at24: kept(edge), at25: kept(edge, true) },
    );
  });
}

test('removes controls and bidi overrides from a visible name and locks it', () => {
  const value = file({ hat: hat({ name: 'Straw\u0000\u001B\u202E hat' }) });
  assert.deepEqual(read(value), kept(file(), true));
});

test('a name containing only spaces becomes Unnamed and locks the file', () => {
  // A supplied blank name changes when it is replaced with the default.
  const value = file({ hat: hat({ name: '   ' }) });
  assert.deepEqual(read(value), kept(file({ hat: hat({ name: 'Unnamed' }) }), true));
});

test('extra fields at either level lock the hat while preserving every known field', () => {
  const value = file({ hat: hat({ colors: { a: '#e9c46a', B: '#BbaA09' }, rows: edgeRows }) });
  assert.deepEqual(read({ ...value, note: { hat: 'another level' } }), kept(value, true));
  assert.deepEqual(read({ ...value, hat: { ...value.hat, brim: 'stiff' } }), kept(value, true));
});

test('prototype-like extra keys only lock the file and leave globals intact', () => {
  const marker = 'madeHatsOutsideMarker';
  const extra = {
    ['__proto__']: { [marker]: true },
    constructor: { prototype: { [marker]: true } },
    toString: { [marker]: true },
  };
  const globals = [globalThis, Object.prototype, Array.prototype, Function.prototype, String.prototype];
  // Node materializes lazy globals on the first descriptor snapshot.
  Object.getOwnPropertyDescriptors(globalThis);
  const before = globals.map(value => Object.getOwnPropertyDescriptors(value));
  const opened = [
    read({ ...file(), ...extra }),
    read(file({ hat: hat(extra) })),
  ];
  for (const [index, value] of globals.entries()) {
    const after = Object.getOwnPropertyDescriptors(value);
    const keys = Reflect.ownKeys(before[index]);
    assert.deepEqual(Reflect.ownKeys(after), keys);
    for (const key of keys) {
      assert.deepEqual(after[key], before[index][key], `descriptor for ${String(key)}`);
    }
  }
  assert.equal(({})[marker], undefined);
  assert.deepEqual(opened, [kept(file(), true), kept(file(), true)]);
  assert.deepEqual(read(file()), kept(file()));
});

test('a deeply nested unknown field is damaged even in a valid hat', () => {
  const depth = 40_000;
  const text = `{"note":${'['.repeat(depth)}0${']'.repeat(depth)},${JSON.stringify(file()).slice(1)}`;
  assert.deepEqual(readKept(text), { problem: 'damaged' });
});

test('an unfinished deeply nested value is damaged', () => {
  const text = `{"note":${'['.repeat(40_000)}0`;
  assert.deepEqual(readKept(text), { problem: 'damaged' });
});

test('reads a 256 KiB hat with a maximally deep extra array in under 500 ms', () => {
  const value = file({ hat: hat({ colors: palette(COLOR_KEYS), rows: edgeRows }) });
  const rest = JSON.stringify(value).slice(1);
  const prefix = '{"note":';
  const suffix = ',' + rest;
  const spare = MAX_BYTES - Buffer.byteLength(prefix + '0' + suffix, 'utf8');
  const depth = Math.floor(spare / 2);
  const text = prefix + '['.repeat(depth) + '0' + ']'.repeat(depth) + ' '.repeat(spare % 2) + suffix;
  assert.equal(Buffer.byteLength(text, 'utf8'), MAX_BYTES);
  const start = performance.now();
  const opened = readKept(text);
  const elapsed = performance.now() - start;
  assert.ok(elapsed < 500, `reading took ${elapsed.toFixed(1)} ms`);
  assert.deepEqual(opened, { problem: 'damaged' });
});

test('reads a 256 KiB hat crowded with distinct top-level keys in under 500 ms', () => {
  const base = JSON.stringify(file()).slice(0, -1);
  const parts = [base];
  let room = MAX_BYTES - Buffer.byteLength(base, 'utf8') - 1;
  for (let i = 0; ; i++) {
    const entry = `,"_${i.toString(36)}":0`;
    if (entry.length > room) break;
    parts.push(entry);
    room -= entry.length;
  }
  const text = parts.join('') + ' '.repeat(room) + '}';
  assert.equal(Buffer.byteLength(text, 'utf8'), MAX_BYTES);
  const start = performance.now();
  const opened = readKept(text);
  const elapsed = performance.now() - start;
  assert.ok(elapsed < 500, `reading took ${elapsed.toFixed(1)} ms`);
  assert.deepEqual(opened, kept(file(), true));
});

test('2,000 seeded mutations of a good file never throw', () => {
  let state = 0x7e57cafe;
  function pick(limit) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) % limit;
  }
  const original = JSON.stringify(file());
  const tokens = ['"', ',', '{', ']', 'null', '9', '\r', '\u0000', 'é', '🧢', '__proto__'];
  for (let i = 0; i < 2_000; i++) {
    let text = original;
    const changes = 1 + pick(5);
    for (let n = 0; n < changes; n++) {
      const position = pick(text.length + 1);
      const removed = pick(16);
      const added = pick(3) === 0 ? '' : tokens[pick(tokens.length)];
      text = text.slice(0, position) + added + text.slice(position + removed);
    }
    if (text === original) text += '!';
    assert.doesNotThrow(() => readKept(text, { id: ID }), `mutation ${i}: ${JSON.stringify(text)}`);
  }
});

test('writeHat round-trips the hat and emits the same text twice', () => {
  const value = file({ for: OTHER_ID, hat: hat({ colors: { a: '#e9c46a', À: '#BBCCdd' }, rows: ['aÀ.', '.a.'] }) });
  const input = { for: value.for, hat: value.hat };
  const text = writeHat(input);
  assert.equal(typeof text, 'string');
  assert.equal(writeHat(input), text);
  assert.deepEqual(readKept(text, { id: ID }), kept(value));
});

test('the same palette in another key order writes identical text', () => {
  const first = { for: 'everyone', hat: hat({ colors: { a: '#123456', b: '#654321' } }) };
  const second = { for: 'everyone', hat: hat({ colors: { b: '#654321', a: '#123456' } }) };
  assert.equal(writeHat(first), writeHat(second));
});

test('writeHat serializes the known fields of a locked reader result', () => {
  // Callers enforce the lock, so the writer serializes the known hat fields it receives.
  const value = file({ note: { later: true }, hat: hat({ brim: 'stiff' }) });
  const text = JSON.stringify(value, null, 2) + '\n';
  const opened = readKept(text);
  assert.deepEqual(opened, kept(file(), true));
  const written = writeHat(opened);
  assert.deepEqual(JSON.parse(written), file());
  assert.deepEqual(readKept(written, { id: ID }), kept(file()));
});

test('hatOf reads the same inner hat and returns null for an invalid one', () => {
  const good = hat({ colors: palette(COLOR_KEYS), rows: edgeRows });
  assert.deepEqual(hatOf(good), good);
  const bad = [null, [], 'hat', hat({ id: 'outside' }), hat({ rows: [...edgeRows, edgeRows[0]] }),
    hat({ rows: ['.'.repeat(24) + 'a'] }), hat({ colors: palette(COLOR_KEYS + '9') })];
  assert.deepEqual(bad.map(value => hatOf(value)), bad.map(() => null));
});

const source = (fields = {}) => ({ plan: 'hat', by: 1, for: 'everyone', id: ID, hat: hat(), ...fields });
const draft = value => readDraft(JSON.stringify({
  format: 'companion-draft', version: 1, name: null, was: null, source: value,
}));

function draftSource(value) {
  const opened = draft(value);
  assert.equal(opened.problem, undefined);
  assert.ok(opened.source);
  return opened.source;
}

function draftState(value) {
  const { problem, locked, source } = draft(value);
  return { problem, locked, source };
}

const lockedDraft = { problem: undefined, locked: true, source: null };

test('a hat draft preserves the hat and its recipient', () => {
  const value = source({ for: OTHER_ID });
  const opened = draftSource(value);
  for (const key of Object.keys(value)) assert.deepEqual(opened[key], value[key], key);
});

test('a draft can have no rows or only transparent rows', () => {
  // An unfinished drawing can have zero rows or positive-width rows of transparent pixels.
  const noRows = hat({ colors: {}, rows: [] });
  const transparent = hat({ colors: {}, rows: ['...', '...'] });
  assert.deepEqual(
    [draftSource(source({ hat: noRows })).hat, draftSource(source({ hat: transparent })).hat],
    [noRows, transparent],
  );
});

test('a draft with empty strings for rows is locked with no source', () => {
  // A row needs a width even in a draft. Transparent pixels are represented by dots.
  const drawing = hat({ colors: {}, rows: ['', ''] });
  assert.deepEqual(draftState(source({ hat: drawing })), lockedDraft);
});

test('a hat draft can preserve valid over, start, and either boolean mirror value', () => {
  for (const [over, mirror] of [['spark', true], [OTHER_ID, false]]) {
    const opened = draftSource(source({ over, start: 'brim', mirror }));
    assert.deepEqual({ over: opened.over, start: opened.start, mirror: opened.mirror }, { over, start: 'brim', mirror });
  }
});

for (const [field, values] of Object.entries({
  over: ['everyone', ...SPECIAL_KEYS, 'Spark', 'two words', 7, [], null],
  start: ['', 'Upper', 'a-b', 'a2', 'é', 7, [], null],
  mirror: ['true', 'false', 0, 1, [], null],
})) {
  test(`drops an invalid draft ${field} and keeps the valid optional fields`, () => {
    const options = { over: 'spark', start: 'brim', mirror: false };
    for (const value of values) {
      const opened = draftSource(source({ ...options, [field]: value }));
      assert.deepEqual(opened.hat, hat());
      assert.equal(Object.hasOwn(opened, field), false, JSON.stringify(value));
      for (const [key, expected] of Object.entries(without(options, field))) {
        assert.deepEqual(opened[key], expected, key);
      }
    }
  });
}

test('a wrong hat or recipient locks the draft with no source', () => {
  // The envelope can still be kept as it was, even though its drawing cannot be opened.
  const cases = [
    ['missing hat', without(source(), 'hat')],
    ['null hat', source({ hat: null })],
    ['oversized hat', source({ hat: hat({ rows: ['a'.repeat(25)] }) })],
    ['missing recipient', without(source(), 'for')],
    ...['__proto__', 'Two words', 7, [], null].map(value => [JSON.stringify(value), source({ for: value })]),
  ];
  assert.deepEqual(cases.map(([label, value]) => [label, draftState(value)]),
    cases.map(([label]) => [label, lockedDraft]));
});

test('a draft with two different valid ids is locked with no source', () => {
  // The source id and the drawing id must identify the same hat before the draft can open.
  assert.deepEqual(draftState(source({ id: OTHER_ID })), lockedDraft);
});
