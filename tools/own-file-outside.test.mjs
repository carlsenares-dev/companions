// Rules of engine/own-file.js that hold for every file, written without looking at how it works. Its parts have their own
// tests in tools/own-file.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inspect, isDeepStrictEqual } from 'node:util';
import { cleanOwnSkin, cleanPlay, skinParts, cleanAnimation, writeSkin, writeAnimation } from '../engine/own-file.js';

const id = 'my-0123456789az', solid = '#123456', alpha = '#12345678';
const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789ÀÁ';
const paletteLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789' +
  Array.from({ length: 400 }, (_, i) => String.fromCharCode(0xc0 + i)).filter(c => c !== '×' && c !== '÷').join('');
const parts = ['arms', 'hands', 'armsR', 'handsR', 'legs', 'feet', 'eye', 'white', 'iris', 'lid', 'body'];
const hostile = ['__proto__', 'constructor', 'toString', 'hasOwnProperty'];
const copies = (count, make) => Array.from({ length: count }, (_, i) => make(i));
const map = (keys, value) => Object.fromEntries([...keys].map(key => [key, value]));
const grid = (w, h, letter = 'A') => Array(h).fill(letter.repeat(w));
const plain = (w = 2, h = 1) => ({ on: grid(w, h), plain: true });
const drawing = { on: ['A.'], ink: ['a.'] };
const skin = { id, name: 'Sunset', from: 'gold', palette: { A: alpha }, colors: { A: solid }, inks: { a: solid }, drawings: { front: drawing } };
const skinFile = { for: 'ghost', skin };
const picture = (ms = 80, art = ['AA']) => ({ art, ms });
const play = (as = 'sleep', pictures = copies(['walk', 'fly'].includes(as) ? 2 : 1, () => picture())) => ({
  id, name: 'Wave', as, view: 'front', ...({ walk: { stride: 2 }, idle: { times: 1 }, attack: { hit: 0 } }[as]), pictures,
});
const animation = { for: 'ghost', colors: { A: solid }, follows: { A: 'A' }, on: { view: 'front', palette: { A: alpha }, art: ['A.'] }, play: play() };
const readPlay = value => cleanPlay(value, animation.colors);
const ownSource = value => cleanOwnSkin(value, { inFile: false });
const object = value => value !== null && typeof value === 'object';
const records = value => Array.isArray(value) ? value.map(records) : object(value) ?
  Object.fromEntries(Object.entries(value).map(([key, child]) => [key, records(child)])) : value;
const equal = (actual, expected) => assert.deepEqual(records(actual), records(expected));
const drop = Symbol('omit field'), refuse = Symbol('refuse whole input');
function changed(input, path, value) {
  const copy = structuredClone(input), parent = path.slice(0, -1).reduce((at, key) => at[key], copy), key = path.at(-1);
  if (value === drop && Array.isArray(parent)) parent.splice(key, 1);
  else if (value === drop) delete parent[key];
  else Object.defineProperty(parent, key, { value: structuredClone(value), enumerable: true, writable: true, configurable: true });
  return copy;
}
function variants(label, read, base, path, rows, payload = value => value) {
  for (const [i, [value, expected = value, replaceAt = path]] of rows.entries()) {
    const size = object(value) ? Object.keys(value).length : 0;
    const detail = size > 5 ? `${size} ${Array.isArray(value) ? 'items' : 'keys'}` : inspect(value, { depth: 0, maxStringLength: 32 });
    test(`${label} ${i + 1} / ${detail}`, () => {
      const input = changed(base, path, value), result = read(input);
      if (expected === refuse) return assert.equal(result, null);
      const kept = changed(base, replaceAt, expected);
      equal(result, { ...payload(kept), left: !isDeepStrictEqual(input, kept) });
    });
  }
}

for (const [read, base, idPath] of [[skinParts, skinFile, ['skin', 'id']], [cleanAnimation, animation, ['play', 'id']]]) {
  variants(`${idPath[0]} companion id`, read, base, ['for'], [['a'.repeat(24)], ...['a'.repeat(25), id, 'Ghost', 7, drop].map(x => [x, refuse])]);
  variants(`${idPath[0]} made id`, read, base, idPath, [[id], ...[id + '0', id.slice(1), id.toUpperCase(), 7, drop].map(x => [x, refuse])]);
  test(`${idPath[0]} ignores format and version`, () => {
    for (const envelope of [{}, { format: 1, version: {} }, { format: 'other', version: 999 }]) equal(read({ ...base, ...envelope }), { ...base, left: false });
  });
}
const skinPayload = value => ({ skin: value }), playPayload = value => ({ play: value });
for (const [label, read, base, payload] of [['skin', cleanOwnSkin, skin, skinPayload], ['play', readPlay, play(), playPayload]]) {
  const grapheme = '👩‍🎨';
  variants(`${label} name`, read, base, ['name'], [[grapheme.repeat(24)], [grapheme.repeat(25), grapheme.repeat(24)],
    ['', 'Unnamed'], [17, 'Unnamed'], ['A\u0000\u202e\u2067\ud800B\udfff', 'AB'], ...hostile.map(x => [x])], payload);
}
variants('skin from', cleanOwnSkin, skin, ['from'], [['A'.repeat(24)], ['A'.repeat(25), drop], [2, drop], ...hostile.map(x => [x, drop])], skinPayload);
test('a source skin loses from and a file skin can have no front', () => {
  const { from, ...kept } = { ...skin, drawings: {} };
  equal(ownSource({ ...kept, from }), { skin: kept, left: true });
  equal(ownSource(kept), { skin: kept, left: false });
  equal(skinParts({ for: 'ghost', skin: kept }), { for: 'ghost', skin: kept, left: false });
});
for (const key of ['palette', 'colors', 'inks', 'drawings']) {
  const base = { ...skin, colors: key === 'palette' ? {} : skin.colors, drawings: { front: plain() } };
  variants(`skin ${key} object`, cleanOwnSkin, base, [key], [[drop, {}], [[], {}]], skinPayload);
}
variants('palette values and keys', cleanOwnSkin, skin, ['palette'], [[{ A: alpha, ...map(parts, alpha) }],
  [{ A: solid, B: '#1234567', C: 7, D: 'red', AB: solid, main: solid, '\ud800': solid }, { A: solid }]], skinPayload);
variants('skin color choices', cleanOwnSkin, skin, ['colors'], [[{ A: solid, ...map(parts, solid) }],
  [{ A: alpha, B: solid, iris: 7, body: solid, AB: solid }, { body: solid }]], skinPayload);
variants('ink values and letters', cleanOwnSkin, skin, ['inks'], [[map(letters, solid)], [{ ...map(letters, solid), Â: solid }, map(letters, solid)],
  [{ a: solid, b: alpha, c: 7, aa: solid }, { a: solid }]], skinPayload);

function capped(label, read, field, base, entries, limit) {
  for (const count of [limit, limit + 1]) test(`${label} at ${count} entries`, () => {
    const result = read({ ...base, [field]: Object.fromEntries(entries.slice(0, count)) });
    assert.ok(result);
    assert.equal(result.left, count > limit);
    equal(result.skin?.[field] ?? result[field], Object.fromEntries(entries.slice(0, limit)));
  });
}
capped('palette letters alongside parts', cleanOwnSkin, 'palette', skin,
  [['A', alpha], ...Object.entries(map(parts, alpha)), ...[...paletteLetters.slice(1, 257)].reverse().map(key => [key, solid])], 267);
capped('drawings in file order', cleanOwnSkin, 'drawings', skin, copies(161, i => [`front.look${160 - i}`, plain()]), 160);
capped('animation colors in file order', cleanAnimation, 'colors', animation, [['A', solid], ...[...letters.slice(1, 33)].reverse().map(key => [key, solid])], 32);
test('skin drawings have 100,000 squares to share', () => {
  const drawings = Object.fromEntries([...copies(43, i => [`side.k${i}`, plain(48, 48)]), ['front', plain(32, 29)]]);
  const atLimit = { ...skin, drawings };
  equal(cleanOwnSkin(atLimit), { skin: atLimit, left: false });
  equal(cleanOwnSkin({ ...skin, drawings: { ...drawings, left: plain(1, 1) } }), { skin: atLimit, left: true });
});
const badDrawing = value => [value, drop];
variants('skin drawing', cleanOwnSkin, skin, ['drawings', 'front'], [[plain(48, 48)], [{ on: ['..'], plain: true }],
  [{ on: ['B.'], ink: ['a.'] }], [{ on: ['A.'], ink: ['b.'] }, { on: ['A.'], ink: ['..'] }],
  ...[plain(49, 48), plain(48, 49), { on: ['A', 'AA'], plain: true }, { on: 'A', plain: true }, { on: [7], plain: true },
    { on: ['💡'], plain: true }, { on: ['A\ud800'], plain: true }, { ...drawing, ink: ['aa'] }, { ...drawing, ink: ['a'] },
    { ...drawing, ink: ['a.', 'a.'] }, { ...drawing, ink: 'a.' }, { ...drawing, plain: true }, { on: ['A.'] }, { on: ['A.'], plain: 1 }, 7].map(badDrawing)], skinPayload);
for (const key of ['arm', 'armR', 'armSide', 'leg', 'left', 'side', `front.${'a'.repeat(24)}`, 'side@2x1', 'left@48x48']) {
  const value = key.endsWith('48x48') ? plain(48, 48) : plain();
  variants(`drawing key ${key}`, cleanOwnSkin, skin, ['drawings', key], [[value]], skinPayload);
}
for (const key of ['back', 'front.', 'front@02x1', 'front@2X1', `front.${'a'.repeat(25)}`]) {
  variants(`drawing key ${key}`, cleanOwnSkin, skin, ['drawings', key], [[plain(), drop]], skinPayload);
}

const rejects = (...values) => values.map(value => [value, refuse]);
variants('play moment', readPlay, play(), ['as'], [['dance'], ...rejects('jump', 7, drop)], playPayload);
variants('play view', readPlay, play(), ['view'], [['front'], ['side'], ...rejects('left', 7, drop)], playPayload);
for (const as of ['sleep', 'attack', 'idle', 'walk', 'fly', 'dance']) {
  const minimum = ['walk', 'fly'].includes(as) ? 2 : 1, pictures = n => copies(n, () => picture());
  variants(`${as} picture count`, readPlay, play(as), ['pictures'], [[pictures(minimum)], [pictures(24)], ...rejects(pictures(minimum - 1), pictures(25), {})], playPayload);
}
variants('picture art', readPlay, play(), ['pictures', 0, 'art'], [[grid(48, 48)], [['..']],
  ...rejects(grid(49, 48), grid(48, 49), ['AA', 'A'], ['AB'], [7], 'AA', drop)], playPayload);
variants('pictures keep one canvas', readPlay, play('walk'), ['pictures', 1, 'art'], rejects(['A'], ['AA', 'AA']), playPayload);
const huge = JSON.parse('1e999');
variants('picture time', readPlay, play(), ['pictures', 0, 'ms'], [[80], [5000], ...rejects(79, 5001, 80.5, 0.5, -0, huge, '80', drop)], playPayload);
variants('walk stride', readPlay, play('walk'), ['stride'], [[2], [2.5], [96], ...rejects(1, 97, huge, '2', drop)], playPayload);
variants('idle rounds', readPlay, play('idle'), ['times'], [[1], [20], ...rejects(0, 21, 1.5, '1', drop)], playPayload);
variants('attack hit', readPlay, play('attack', [picture(), picture()]), ['hit'], [[0], [1], ...rejects(-1, 2, 0.5, '0', drop)], playPayload);
for (const as of ['sleep', 'dance']) for (const key of ['stride', 'times', 'hit']) variants(`${as} has no ${key}`, readPlay, play(as), [key], [[2, drop]], playPayload);
variants('play back', readPlay, play(), ['back'], [[true], [false, drop], [1, drop]], playPayload);
variants('picture head', readPlay, play(), ['pictures', 0, 'head'], [[{ cols: [0, 1], top: 0 }],
  [{ cols: [-1, 2], top: 0 }, { cols: [0, 1], top: 0 }], ...[{ cols: [0, 1], top: 1 }, { cols: [0.5, 1], top: 0 }, { cols: [1, 0], top: 0 }, 7].map(badDrawing)], playPayload);
for (const [as, ms, times] of [['attack', 2500], ['idle', 2500, 2], ['dance', 2000]]) {
  const base = { ...play(as, copies(3, () => picture(ms))), back: true, ...(as === 'idle' && { times }) };
  variants(`${as} duration counts the middle picture twice`, readPlay, base, ['pictures', 1, 'ms'], [[ms], [ms + 1, refuse], [`${ms}`, refuse]], playPayload);
}

variants('animation colors', cleanAnimation, animation, ['colors'], [[{ A: solid, B: alpha, C: 7, AB: solid }, { A: solid }], ...rejects([], drop)]);
variants('missing animation colors with no letters to look up', cleanAnimation,
  { ...animation, follows: {}, play: play('sleep', [picture(80, ['..'])]) }, ['colors'], [[drop, {}], [[], {}]]);
variants('animation follows', cleanAnimation, animation, ['follows'], [[{ A: 'A' }], [{ A: 'B', B: 'A' }, {}], [{ A: 7 }, {}], [drop, {}], [[], {}]]);
test('all 32 animation colors can follow one of the snapshot letters', () => {
  const keys = letters.slice(0, 32), file = { ...animation, colors: map(keys, solid), follows: map(keys, 'A') };
  equal(cleanAnimation(file), { ...file, left: false });
  equal(cleanAnimation({ ...file, follows: { ...file.follows, g: 'A' } }), { ...file, left: true });
});
variants('animation on', cleanAnimation, animation, ['on'], rejects([], drop));
variants('animation on view agrees with the play', cleanAnimation, animation, ['on', 'view'], [['front'], ...rejects('side', 'left', 7, drop)]);
variants('animation on art', cleanAnimation, animation, ['on', 'art'], [[grid(48, 48)], [['..']], ...rejects(grid(49, 48), grid(48, 49), ['A', 'AA'], ['B.'], [7], drop)]);
variants('animation on palette', cleanAnimation, animation, ['on', 'palette'], [[{ A: alpha }], [{ A: alpha, B: 7 }, { A: alpha }], ...rejects({ A: 'red' }, [], drop)]);

for (const word of hostile) test(`object property ${word} in keys, letters, looks and for`, () => {
  const input = { ...skinFile, skin: { ...skin, palette: { A: alpha, [word]: solid }, colors: { A: solid, [word]: solid },
    inks: { a: solid, [word]: solid }, drawings: { front: drawing, [word]: plain(), [`front.${word}`]: plain() } } };
  equal(skinParts(input), { ...skinFile, left: true });
  equal(cleanAnimation({ ...animation, colors: { A: solid, [word]: solid }, follows: { A: word, [word]: 'A' },
    on: { ...animation.on, palette: { A: alpha, [word]: solid } } }), { ...animation, follows: {}, left: true });
  const files = [skinFile, animation].map(base => ({ ...base, for: word }));
  equal([skinParts(files[0]), cleanAnimation(files[1])], [null, null]);
});
test('negative zero survives only if it can be written and read back faithfully', () => {
  const input = { ...animation, play: { ...play('attack'), hit: JSON.parse('-0') } };
  const result = cleanAnimation(input);
  assert.ok(result);
  assert.ok(result.play.hit === 0);
  assert.ok(Object.is(result.play.hit, 0));   // (the same number: nothing is lost)
  equal(cleanAnimation(JSON.parse(writeAnimation(result))), { ...result, left: false });
});

const unwrap = ({ left, ...value }) => value;
const withoutEnvelope = ({ format, version, ...value }) => value;
function* nodes(value, path = []) {
  yield [path, value];
  if (object(value)) for (const [key, child] of Object.entries(value)) yield* nodes(child, [...path, key]);
}
function noAliases(input, result) {
  const given = new Set([...nodes(input)].map(([, value]) => value).filter(object));
  for (const [path, value] of nodes(result)) if (object(value)) assert.ok(!given.has(value), path.join('.'));
}
function reverseKeys(value) {
  if (Array.isArray(value)) return value.map(reverseKeys);
  return object(value) ? Object.fromEntries(Object.entries(value).reverse().map(([key, child]) => [key, reverseKeys(child)])) : value;
}
for (const [write, read, base, format, fields] of [
  [writeSkin, skinParts, skinFile, 'companion-skin', ['for', 'skin']],
  [writeAnimation, cleanAnimation, animation, 'companion-animation', ['for', 'colors', 'follows', 'on', 'play']],
]) test(`${format} writes its envelope in fixed order`, () => {
  const text = write(base), file = JSON.parse(text);
  assert.deepEqual(Object.keys(file), ['format', 'version', ...fields]);
  assert.equal(file.format, format);
  assert.equal(file.version, 1);
  assert.equal(write(reverseKeys(base)), text);
  equal(read(file), { ...base, left: false });
});

// Every JSON position gets each applicable one-change mutation. Duplicate JSON keys belong to the envelope reader.
function* mutations(input) {
  for (const [path, value] of nodes(input)) {
    if (path.length) {
      const wrongType = typeof value === 'string' ? 7 : typeof value === 'number' || typeof value === 'boolean' ? String(value) : null;
      for (const [kind, replacement] of [['removed', drop], ['wrong type', wrongType], ['too long', 'A'.repeat(65)], ['reserved name', 'constructor']]) {
        yield [`${path.join('.')} ${kind}`, changed(input, path, replacement)];
      }
      if (typeof value === 'string' || Array.isArray(value) || typeof value === 'number') {
        yield [`${path.join('.')} doubled`, changed(input, path, typeof value === 'number' ? value * 2 : value.concat(value))];
      }
    }
    if (object(value) && !Array.isArray(value)) yield [`${path.join('.')} unknown key`, changed(input, [...path, 'extra'], true)];
  }
}
function sample(n, pick) {
  const field = n % 2 ? 'side' : 'front', width = 1 + pick(5), height = 1 + pick(4), count = 2 + pick(3);
  const color = () => `#${pick(0x1000000).toString(16).padStart(6, '0')}`;
  const art = () => copies(height, () => copies(width, () => 'AB.'[pick(3)]).join(''));
  const { from, ...base } = skin;
  const sourceSkin = { ...base, name: `Paint ${n}`, palette: { B: color(), A: alpha }, colors: { B: color() },
    drawings: { [field]: { on: grid(width, height), ink: grid(width, height, 'a') }, [`${field}.shy`]: { on: art(), plain: true } } };
  const animationFile = { ...animation, colors: { B: color(), A: color() }, on: { view: field, art: art(), palette: sourceSkin.palette },
    play: { ...play(['walk', 'fly', 'sleep', 'attack', 'idle', 'dance'][n % 6], copies(count, () => ({ ...picture(80 + pick(240), art()),
      head: { cols: [0, width - 1], top: pick(height) } }))), name: `Move ${n}`, view: field, ...(n % 3 && { back: true }) } };
  return { sourceSkin, fileSkin: { ...sourceSkin, from }, animationFile };
}
for (const [label, read, select, payload, write] of [
  ['source skin', ownSource, x => x.sourceSkin, skinPayload], ['skin', cleanOwnSkin, x => x.fileSkin, skinPayload],
  ['skin file', skinParts, x => ({ for: 'ghost', skin: x.fileSkin }), withoutEnvelope, writeSkin],
  ['play', readPlay, x => ({ ...x.animationFile.play, pictures: x.animationFile.play.pictures.map(p => ({ ...p, art: p.art.map(row => row.replaceAll('B', 'A')) })) }), playPayload],
  ['animation file', cleanAnimation, x => x.animationFile, withoutEnvelope, writeAnimation],
]) test(`${label} keeps its promises on seeded single changes`, () => {
  let seed = 0x67e2a983;
  const pick = limit => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) % limit;
  const failures = new Map();
  function check(rule, label, input, checkRule) {
    try { return checkRule(); } catch (error) {
      const example = JSON.stringify(input);
      if (!failures.has(rule) || example.length < failures.get(rule).example.length) failures.set(rule, { label, example, error });
    }
  }
  for (let i = 0; i < 20; i++) {
    const good = select(sample(i, pick));
    for (const [label, input] of [['good', good], ...mutations(good), ['null', null], ['array', []], ['number', 7]]) {
      const before = structuredClone(input), result = check('never throws', label, before, () => read(input));
      check('input is untouched', label, before, () => { assert.deepEqual(input, before); assert.equal(JSON.stringify(input), JSON.stringify(before)); });
      if (label === 'good') check('good data stays whole', label, before, () => equal(result, { ...payload(before), left: false }));
      if (!result) continue;
      check('left accounts for changes', label, before, () => {
        assert.equal(typeof result.left, 'boolean');
        if (!result.left) equal(unwrap(result), payload(before));
      });
      check('no object is shared', label, before, () => noAliases(input, result));
      const clean = unwrap(result);
      const again = clean.skin && (read === cleanOwnSkin || read === ownSource) ? clean.skin : read === readPlay ? clean.play : clean;
      check('cleaning twice', label, before, () => equal(read(again), { ...clean, left: false }));
      if (write) check('writing and reading', label, before, () => {
        const snapshot = structuredClone(clean);
        equal(read(JSON.parse(write(clean))), { ...snapshot, left: false });
        assert.deepEqual(clean, snapshot);
      });
    }
  }
  assert.equal(failures.size, 0, [...failures].map(([rule, { label, example, error }]) => `${rule} / ${label}\n${example}\n${error.message}`).join('\n'));
});

test('very deep and very wide data outside the file limit still reads without throwing', () => {
  const depth = 60_000, deep = JSON.parse('['.repeat(depth) + '0' + ']'.repeat(depth));
  const wide = Object.fromEntries(copies(200_000, i => [`bad.${i}`, 0]));
  equal(skinParts({ ...skinFile, extra: deep, skin: { ...skin, drawings: { ...wide, front: drawing } } }), { ...skinFile, left: true });
  equal(cleanAnimation({ ...animation, extra: deep, follows: { ...wide, A: 'A' } }), { ...animation, left: true });
  assert.equal(readPlay({ ...play(), pictures: Array(200_000).fill(null) }), null);
});

const fileBytes = 262_144;
const fullArt = grid(48, 48), fullPaint = { on: fullArt, ink: grid(48, 48, 'a') };
const repeatToFit = (prefix, item, suffix) => prefix + item.repeat(Math.floor((fileBytes - Buffer.byteLength(prefix + suffix)) / Buffer.byteLength(item))) + suffix;
const withField = (base, key, value) => `${JSON.stringify(base).slice(0, -1)},"${key}":${value}}`;
for (const [label, read, make] of [
  ['painted skin', skinParts, () => JSON.stringify({ ...skinFile, skin: { ...skin,
    drawings: Object.fromEntries(copies(51, i => [`front.look${i}`, fullPaint])) } })],
  ['invalid drawings', skinParts, () => JSON.stringify({ ...skinFile, skin: { ...skin,
    drawings: Object.fromEntries(copies(5150, i => [`front.k${i}`, { on: 'A'.repeat(14), ink: ['a'] }])) } })],
  ['long rows and many rows', skinParts, () => JSON.stringify({ ...skinFile, skin: { ...skin,
    drawings: { front: { on: ['A'.repeat(127_000)], plain: true }, side: { on: Array(32_000).fill('A'), plain: true } } } })],
  ['long Unicode name', skinParts, () => JSON.stringify({ ...skinFile, skin: { ...skin, name: '👩‍🎨'.repeat(23_800) } })],
  ['deep unknown object', skinParts, () => withField(skinFile, 'extra', '{"x":'.repeat(43_000) + '0' + '}'.repeat(43_000))],
  ['dense pictures and snapshot', cleanAnimation, () => withField({ ...animation, on: { ...animation.on, art: fullArt },
    play: play('fly', copies(24, () => picture(5000, fullArt))) }, 'extra', '"' + 'x'.repeat(198_000) + '"')],
  ['many pictures', cleanAnimation, () => repeatToFit(`${JSON.stringify({ ...animation, play: undefined }).slice(0, -1)},"play":` +
    `${JSON.stringify({ ...play(), pictures: undefined }).slice(0, -1)},"pictures":[`, '0,', '0]}}')],
  ['wide color map', cleanAnimation, () => JSON.stringify({ ...animation, colors: { ...animation.colors,
    ...Object.fromEntries(copies(12_800, i => [`key${i}`, solid])) } })],
]) test(`a 262,144-byte file with ${label} reads in under 200 ms`, () => {
  const raw = make(), padding = fileBytes - Buffer.byteLength(raw);
  assert.ok(padding >= 0, `fixture exceeds the limit by ${-padding} bytes`);
  const text = raw + ' '.repeat(padding);
  assert.equal(Buffer.byteLength(text), fileBytes);
  const start = process.cpuUsage();   // (its own time: the computer may be busy with something else)
  assert.doesNotThrow(() => read(JSON.parse(text)));
  const { user, system } = process.cpuUsage(start), elapsed = (user + system) / 1000;
  assert.ok(elapsed < 200, `${elapsed.toFixed(1)} ms`);
});
