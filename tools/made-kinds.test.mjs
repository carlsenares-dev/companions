// Files of every kind a person can make, from the host or from somebody else (readKept and withId in engine/made-file.js):
// what is damaged, newer, too big or refused, what is locked, and the same file under another id.
//   node --test tools/made-kinds.test.mjs                  some thousand texts made by chance, seconds
//   TEXTS=1000000 node --test tools/made-kinds.test.mjs    so many (long)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './live-runtime.mjs';                                  // (what the engine needs of a page while it loads)
import { KINDS, LIMITS, THING, isOtherKind, kindOf, readKept, readMade, withId, writeMade } from '../engine/made-file.js';
import { writeAnimation, writeSkin } from '../engine/own-file.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { ANIMATION, SKIN } from './lib/own-files.mjs';

const TEXTS = Number(process.env.TEXTS) || 3000;
const file = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const DRAWN = file('./maker/saved-free-1.json').trim(), PLAYER = file('./skin/saved-1.json').trim(), skin = writeSkin(SKIN), animation = writeAnimation(ANIMATION);
const ALL = { drawn: DRAWN, player: PLAYER, skin, animation }, OTHER = 'my-000000000000';
const thingIn = read => read[THING[read.kind]], idIn = text => thingIn(readKept(text)).id;
// The text with something added at its top level, written as given.
const more = (text, members) => text.replace(/\}$/, `,${members}}`);
const long = (text, bytes) => { const wide = more(text, `"more":"${'é'.repeat(1000)}`), left = bytes - Buffer.byteLength(wide) - 2; return `${wide}${'x'.repeat(left)}"}`; };

test('what is damaged and what is newer, as the desktop app sees it', () => {
  const texts = JSON.parse(file('./made-texts.json'));
  assert.deepEqual([...new Set(texts.map(({ is }) => is))], ['damaged', 'newer', 'good']);
  // (A good one is one this version can read: whether what is in it can be used is another question.)
  const is = text => { const { problem } = readKept(text); return ['damaged', 'newer'].includes(problem) ? problem : 'good'; };
  for (const { text, is: wanted } of texts) assert.equal(is(text), wanted, text);
  const deep = `{ "format": "companion", "version": 1, "design": {"a":${'['.repeat(50_000)}${']'.repeat(50_000)}} }`;
  assert.equal(is(deep), 'damaged');
  for (const none of [undefined, null, 5, true, {}, [], ['{}'], Object(skin)]) assert.deepEqual(readKept(none), { problem: 'damaged' });
  assert.deepEqual(readKept(`\uFEFF${skin}`), { problem: 'damaged' });
  // The one known difference: half of a character as a key, written in two ways. The app compares how it's written.
  assert.equal(is(more(skin, String.raw`"\ud800":1,"\uD800":2`)), 'damaged');
});

test('a key twice at the top level, however it is written and whatever stands around it', () => {
  for (const text of Object.values(ALL)) {
    for (const twice of ['"format":"companion"', String.raw`"\u0066ormat":1`, '"version" : 1', '"x":1,"y":{"x":1},"x":1', String.raw`"a\"b":1,"a\u0022b":2`, '"__proto__":1,"__proto__":1', '"":0,"":0', '"x":"}","x":"{"'])
      assert.deepEqual([readKept(more(text, twice)), kindOf(more(text, twice))], [{ problem: 'damaged' }, null], twice);
    // Further in, in a value, or nearly the same.
    for (const once of ['"x":{"a":1,"a":2}', '"x":["format","format"]', '"x":"\\"format\\":1,\\"format\\":2"', '"x":"\\\\","y":"\\\\"', '"Format":1', '"format ":1', String.raw`"forma\u0074s":1`, '"x":[{"x":[]},{"x":[]}],"y":"x"']) {
      const read = readKept(more(text, once));
      assert.deepEqual([read.problem, read.locked], [undefined, true], once);
    }
  }
});

test('longer than a file may be, in bytes: not read at all', () => {
  for (const text of Object.values(ALL)) {
    assert.equal(Buffer.byteLength(long(text, LIMITS.file)), LIMITS.file);
    assert.equal(readKept(long(text, LIMITS.file)).locked, true);
    assert.deepEqual(readKept(long(text, LIMITS.file + 1)), { problem: 'too-big' });
    assert.ok(long(text, LIMITS.file + 1).length < LIMITS.file);
    assert.equal(kindOf(long(text, LIMITS.file + 1)), null);
  }
  assert.deepEqual(readKept('x'.repeat(LIMITS.file + 1)), { problem: 'too-big' });
});

test('a companion: as readMade has it, with its kind', () => {
  for (const text of [DRAWN, PLAYER, more(PLAYER, '"mood":"happy"'), more(DRAWN, '"mood":1')]) for (const source of [true, false]) {
    const { locked = false, ...read } = readMade(text, { source });
    assert.deepEqual(readKept(text, { source }), { kind: 'companion', ...read, locked });
  }
  assert.ok(readKept(DRAWN, { source: true }).source && readKept(PLAYER, { source: true }).source);
  // One whose design is missing is whole all the same: nothing may write over it.
  for (const design of [undefined, null, [], 'x', 1, {}]) {
    const text = JSON.stringify({ ...JSON.parse(DRAWN), design });
    assert.deepEqual(readKept(text), { problem: 'refused' }, text.slice(0, 80));
    assert.equal(readMade(text).problem, Object.keys(design ?? [0]).length || Array.isArray(design) || typeof design !== 'object' ? 'damaged' : 'refused');
  }
});

test('a skin and an animation: their parts, and locked when anything in them was left out', () => {
  const { format, version, ...skinOf } = SKIN, { format: _, version: __, ...animationOf } = ANIMATION;
  assert.deepEqual(readKept(skin), { kind: 'companion-skin', ...skinOf, locked: false });
  assert.deepEqual(readKept(animation), { kind: 'companion-animation', ...animationOf, locked: false });
  assert.deepEqual(readKept(JSON.stringify({ ...SKIN, version: 1 }, null, 2)), readKept(skin));
  for (const [text, member] of [[skin, 'skin'], [animation, 'play']]) {
    const json = JSON.parse(text), whole = readKept(text);
    assert.deepEqual(readKept(more(text, '"later":[1]')), { ...whole, locked: true });
    assert.deepEqual(readKept(JSON.stringify({ ...json, [member]: { ...json[member], later: 1 } })), { ...whole, locked: true });
    for (const bad of [{ for: undefined }, { for: 'Ghost' }, { for: OTHER }, { [member]: undefined }, { [member]: [json[member]] }, { [member]: { ...json[member], id: 'bit' } }]) assert.deepEqual(readKept(JSON.stringify({ ...json, ...bad })), { problem: 'refused' }, JSON.stringify(bad).slice(0, 80));
  }
  assert.equal(readKept(JSON.stringify({ ...SKIN, skin: { ...SKIN.skin, drawings: { ...SKIN.skin.drawings, wing: SKIN.skin.drawings.front } } })).locked, true, 'a drawing nobody knows yet');
  assert.deepEqual(readKept(JSON.stringify({ ...ANIMATION, on: { ...ANIMATION.on, art: ANIMATION.on.art.map(row => `${row}.`) } })), { problem: 'refused' }, 'made for another drawing than it brings along');
});

test('under which id it is kept: the one in its text, or it is refused', () => {
  for (const text of Object.values(ALL)) {
    const id = idIn(text);
    assert.equal(idIn(text), thingIn(readKept(text, { id })).id);
    for (const wrong of [OTHER, 'bit', '', null, 5]) assert.deepEqual(readKept(text, { id: wrong }), { problem: 'refused' });
  }
  assert.deepEqual(readKept('{"format":"companion","version":2}', { id: OTHER }), { problem: 'newer' });
});

test('what kind a text says it is', () => {
  assert.deepEqual(Object.keys(THING), Object.keys(KINDS));
  assert.deepEqual(Object.values(ALL).map(kindOf), ['companion', 'companion', 'companion-skin', 'companion-animation']);
  assert.deepEqual([skin, '{"format":"later","version":9}', PLAYER, '{', more(skin, '"a":1,"a":1')].map(isOtherKind), [true, true, false, false, false]);
});

// ---------- the same file under another id ----------
test('another id: only that is another, and all else stays to the letter', () => {
  for (const text of Object.values(ALL)) for (const given of [text, more(text, '"later":{"id":"my-111111111111","n":1e999,"m":12345678901234567890,"k":-0,"2":0,"1":1.10}'), JSON.stringify(JSON.parse(text), null, 2), more(text, '"\\ud800":"\\ud800"')]) {
    const id = idIn(given), next = withId(given, OTHER);
    assert.equal(next, given.replace(new RegExp(`"id":( ?)"${id}"`), (_, space) => `"id":${space}"${OTHER}"`));
    assert.notEqual(next, given);
    assert.equal(idIn(next), OTHER);
    assert.equal(withId(next, id), given);
    // What can be used of it is the same.
    const [a, b] = [given, next].map(text => readKept(text, { source: true }));
    thingIn(b).id = id;
    assert.deepEqual(b, a);
  }
});

test('its id stands where it is read: not in other places, and the last one when it is there twice', () => {
  const [open, close] = ['{"format":"companion-skin","version":1,"for":"ghost",', '}'], { id, ...others } = SKIN.skin, rest = JSON.stringify(others).slice(1, -1);
  const text = `${open}"play":{"id":"${id}"},"more":"\\"skin\\":{\\"id\\":\\"${id}\\"}","\\u0073kin" : {"id":"my-222222222222","x":{"id":"${id}"},${rest}, "\\u0069d" : "\\u006dy-${id.slice(3)}" ,"y":["id",{"id":1}]}${close}`;
  assert.equal(idIn(text), id);
  const next = withId(text, OTHER);
  assert.equal(next, text.replace(`"\\u006dy-${id.slice(3)}"`, `"${OTHER}"`));
  assert.equal(idIn(next), OTHER);
});

// ---------- any text ----------
test('texts made by chance: an answer for each, with the keys as a careful reader finds them', () => {
  for (let seed = 1; seed <= TEXTS; seed++) {
    const chance = randomFrom(seedOf(`text ${seed}`)), below = n => Math.floor(chance() * n), pick = list => list[below(list.length)];
    const space = () => pick(['', '', ' ', '\n\t', '  ']), KEYS = ['a', 'b', 'id', 'skin', 'source', '', '__proto__', '\\', '"', '{', '}', ',', ':', 'ü', '😀', 'constructor'];
    const written = key => JSON.stringify(key).replace(/[a-z]/g, ch => (chance() < 0.2 ? `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}` : ch));
    const value = depth => { const kind = below(depth > 3 ? 4 : 6); return kind === 0 ? pick(['1', '-0', '1e999', 'null', 'true', '0.5']) : kind < 4 ? written(KEYS[below(KEYS.length)] + pick(KEYS)) : kind === 4 ? `[${space()}${Array.from({ length: below(4) }, () => value(depth + 1)).join(`${space()},${space()}`)}${space()}]` : object(Array.from({ length: below(4) }, () => pick(KEYS)), depth + 1); };
    const object = (keys, depth, first = []) => `{${space()}${[...first, ...keys.map(key => `${written(key)}${space()}:${space()}${value(depth)}`)].join(`${space()},${space()}`)}${space()}}`;
    const keys = Array.from({ length: below(7) }, () => pick(KEYS)), text = space() + object(keys, 1, ['"format":"companion-skin"', `"version"${space()}:${space()}1`]) + space(), what = `text ${seed}: ${text}`;
    assert.equal(readKept(text).problem, new Set(keys).size < keys.length ? 'damaged' : 'refused', what);
    // Cut off or changed anywhere it's an answer too, never an error.
    const at = below(text.length), broken = pick([text.slice(0, at), text.slice(0, at) + pick(['"', '\\', '}', '{', ',', ':', '1']) + text.slice(at + below(2))]);
    let isJson = true;
    try { JSON.parse(broken); } catch { isJson = false; }
    assert.ok(isJson || readKept(broken).problem === 'damaged', broken);
  }
});

test('the longest texts take no time', () => {
  const fill = (from, member, to) => { let text = from; const parts = []; for (let bytes = Buffer.byteLength(from + to), n = 0; ; n++) { const part = member(n); if ((bytes += Buffer.byteLength(part)) > LIMITS.file) break; parts.push(part); } text += parts.join(''); return text + to; };
  const start = '{"format":"companion-skin","version":1';
  for (const text of [fill(start, n => `,"${n}":0`, '}'), fill(start, n => `,"\\u0061${n}":[]`, '}'), fill(`${start},"a":"`, () => '\\"', '"}'), `${start},"a":${'['.repeat(LIMITS.file / 2 - 40)}${']'.repeat(LIMITS.file / 2 - 40)}}`, fill(`${start},"skin":{"id":"x"`, n => `,"${n}":{}`, '}}')]) {
    assert.ok(Buffer.byteLength(text) > LIMITS.file - 100 && Buffer.byteLength(text) <= LIMITS.file);
    assert.equal(readKept(text).problem, text.includes('[[[') ? 'damaged' : 'refused');
    // (The best of three: a computer that is busy with something else says nothing about it.)
    const took = Math.min(...[1, 2, 3].map(() => { const from = performance.now(); readKept(text); return performance.now() - from; }));
    assert.ok(took < 150, `${took} ms for ${text.slice(0, 60)}`);
  }
});

test('nothing is written into what is asked for: the same text gives the same answer, and new objects', () => {
  for (const text of [...Object.values(ALL), writeMade({ design: readKept(PLAYER).design })]) {
    const first = readKept(text, { source: true }), again = readKept(text, { source: true });
    assert.deepEqual(first, again);
    thingIn(first).name = 'Another';
    assert.deepEqual(readKept(text, { source: true }), again);
  }
});
