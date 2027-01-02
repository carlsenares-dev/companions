// What may be in an object's file and in that of an animation with things in it (engine/scene-file.js): whole examples, every field right and wrong,
// every limit at its number and one above, made-up files, and files damaged by chance. Such a file comes out as it went in, or not at all.
//   node --test tools/scene-file.test.mjs                  100,000 damaged files (some seconds)
//   FILES=1000000 node --test tools/scene-file.test.mjs    so many (long)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './live-runtime.mjs';                                  // (what the engine needs of a page while it loads)
import { LIMITS, bytesIn, cleanName, inOrder, readKept } from '../engine/made-file.js';
import { BOUNDS, MOST, PARTS, objectParts, sceneParts, writeObject, writeScene } from '../engine/scene-file.js';
import { mostAtOnce, roundOf } from '../engine/scene-times.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { fullScene, madeUpScene } from './lib/made-up-scenes.mjs';

const FILES = Number(process.env.FILES) || 100000;
const textOf = name => readFileSync(new URL(`./scenes/${name}.json`, import.meta.url), 'utf8'), read = name => JSON.parse(textOf(name));
const BLOCK = read('up-on-a-block.scene'), CANDLE = read('candle.object');
const same = (a, b, what) => assert.equal(JSON.stringify(inOrder(a)), JSON.stringify(inOrder(b)), what);
const partsOf = file => (file.format === 'companion-object' ? objectParts : sceneParts)(file), write = file => (file.format === 'companion-object' ? writeObject : writeScene)(partsOf(file));
// The file with something else in one place: path, 'scene.rows.0.steps.1.ms'. GONE: without it.
const GONE = Symbol('gone');
function having(file, ...changes) {
  const all = structuredClone(file);
  for (const [path, value] of changes) {
    const keys = path.split('.'), last = keys.pop(), at = keys.reduce((part, key) => part[key], all);
    if (value === GONE) delete at[last]; else Object.defineProperty(at, last, { value: structuredClone(value), enumerable: true, configurable: true, writable: true });
  }
  return all;
}
const taken = (file, what) => {
  const got = partsOf(file), { format, version, ...parts } = file;
  assert.ok(got, `refused: ${what}`);
  assert.equal(got.left, false);
  same({ for: got.for, [format.slice(10)]: got[format.slice(10)] }, parts, what);
};
const refused = (file, what) => assert.equal(partsOf(file), null, `taken: ${what}`);

// Small ones with every field there is.
const OBJECT = { format: 'companion-object', version: 1, for: 'everyone', object: { id: 'my-000000000001', name: 'Lamp', colors: { a: '#112233', b: '#AABBCC' }, pictures: [{ art: ['ab', '.a', 'bb'], ms: 80 }, { art: ['a'], ms: 5000 }], places: { sit: [0, 0], sit2: [1, 0], stand: [1, 2], hold: [0, 1] } } };
const ON = { palette: { B: '#C47A3F', arms: '#C47A3F80' }, art: ['BB', '.B'] };
const SCENE = { format: 'companion-scene', version: 1, for: 'gingerbread', scene: { id: 'my-000000000002', name: 'Up', as: 'idle', times: 2, off: true, rows: [
  { is: 'thing', name: 'Block', from: { id: 'block-blue', mark: 'dush05d0uh' }, colors: { a: '#112233', b: '#aabbcc' }, pictures: [{ art: ['aba', 'b.a'] }, { art: ['a'] }], places: { stand: [2, 1] },
    steps: [{ ms: 600, gone: true }, { ms: 80, pic: 1, at: [-80, 160], turn: -26, by: 'feet', size: [0.25, 4], glide: 'falls', plane: 'behind' }] },
  { is: 'self', front: { on: ON, colors: { a: '#112233' }, follows: { a: 'B' }, pictures: [{ art: ['aa.', '.a.'], head: { cols: [0, 1], top: 0 } }, { art: ['a'] }] }, side: { on: ON, colors: { c: '#112233' }, follows: {}, pictures: [{ art: ['c'] }] },
    uses: { front: { armL: [-4.5, 4.5, 0.85], held: [48, -48, -7] }, side: { tail: [0, 0, 7] } },
    steps: [{ ms: 100, joints: { armL: 0, held: -26 }, glide: 'soft', at: [0, 0], turn: 0, size: 1 }, { ms: 100, pic: 1, left: true }, { ms: 100, side: true, sit: true, joints: { tail: 26 }, glide: 'even', plane: 'front' }, { ms: 100, side: true, left: true, pic: 0 }] },
] } };
const THING = 'scene.rows.0', SELF = 'scene.rows.1';

test('whole examples come out as they went in, and are written as the same text', () => {
  for (const name of ['up-on-a-block.scene', 'candle.object', 'tower.scene', 'bench.scene', 'ball.scene']) {
    const file = read(name), { format, version, for: whose, ...rest } = file, [[key, thing]] = Object.entries(rest);
    taken(file, name);
    assert.deepEqual(partsOf(file), { for: whose, [key]: thing, left: false }, name);
    assert.equal(write(file), JSON.stringify({ format, version, for: whose, [key]: inOrder(thing) }), name);
    assert.deepEqual(partsOf(JSON.parse(write(file))), partsOf(file), name);
  }
  // (These two are kept in order.)
  for (const name of ['up-on-a-block.scene', 'candle.object']) assert.equal(write(read(name)), JSON.stringify(read(name)));
  for (const file of [OBJECT, SCENE]) taken(file, file.format);
});

test('in whatever order the fields come, and nothing of the file itself comes out', () => {
  const turned = value => (Array.isArray(value) ? value.map(turned) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).reverse().map(([key, one]) => [key, turned(one)])) : value);
  const objects = (value, all = new Set()) => { if (value && typeof value === 'object') { all.add(value); Object.values(value).forEach(one => objects(one, all)); } return all; };
  for (const file of [OBJECT, SCENE, BLOCK, CANDLE]) {
    assert.equal(write(turned(file)), write(file));
    const theirs = objects(file);
    for (const one of objects(partsOf(file))) assert.ok(!theirs.has(one));
  }
});

// ---------- every field ----------

const NOT = { text: [GONE, null, 5, true, [], {}, ['x']], number: [null, '1', true, [], {}, [1]], only: [false, null, 0, 1, 'true', 'x', [], {}], list: [GONE, null, 5, 'aa', {}, { length: 1, 0: { art: ['a'] } }, []], object: [null, 5, 'x', [], {}] };
// Right ones and wrong ones for the place at `path`. more: what else changes with it.
function field(file, path, { right = [], wrong = [], more = [] }) {
  for (const value of right) taken(having(file, ...more, [path, value]), `${path}: ${String(JSON.stringify(value) ?? 'missing').slice(0, 80)}`);
  for (const value of wrong) refused(having(file, ...more, [path, value]), `${path}: ${String(JSON.stringify(value) ?? 'missing').slice(0, 80)}`);
}
const whole = (lo, hi) => ({ right: [lo, hi], wrong: [...NOT.number, lo - 1, hi + 1, lo + 0.5] }), between = (lo, hi) => ({ right: [lo, hi, 0.1 + 0.2, lo + 0.123], wrong: [...NOT.number, lo - 0.001, hi + 0.001] });
const optional = ({ right, wrong }) => ({ right: [GONE, ...right], wrong });
const words = (...right) => ({ right: [GONE, ...right], wrong: [null, '', 5, true, [], {}, ['even'], 'Even', 'feet ', 'middle', 'constructor'] });

test('whom it’s for, its id and its name', () => {
  field(OBJECT, 'for', { right: ['everyone'], wrong: [...NOT.text, '', 'ares', 'my-000000000001', 'Everyone'] });
  field(SCENE, 'for', { right: ['ares', 'my-cat', 'my-000000000001'], wrong: [...NOT.text, '', 'everyone', 'Ares', 'a b', '../a', 'constructor'] });
  for (const [file, thing] of [[OBJECT, 'object'], [SCENE, 'scene']]) {
    field(file, `${thing}.id`, { right: ['my-zzzzzzzzzzzz'], wrong: [...NOT.text, '', 'ares', 'my-00000000001', 'my-0000000000011', 'My-000000000001'] });
    field(file, thing, { wrong: [GONE, ...NOT.object] });
  }
});

test('a name is the one thing that is mended, and never refused', () => {
  const long = 'x'.repeat(60), names = [['', 'Unnamed'], ['  Two   words ', 'Two words'], [long, long.slice(0, 24)], ['\u202Eupside', 'upside'], ['\ud800', 'Unnamed'], ['हिन्दी '.repeat(9), null], ['constructor', 'constructor']];
  for (const [given, wanted] of names) for (const [file, path, nameIn] of [[OBJECT, 'object.name', ({ object }) => object.name], [SCENE, 'scene.name', ({ scene }) => scene.name], [SCENE, `${THING}.name`, ({ scene }) => scene.rows[0].name]]) {
    const got = partsOf(having(file, [path, given]));
    assert.equal(nameIn(got), wanted ?? cleanName(given), path);
    assert.equal(got.left, false);
    assert.deepEqual(partsOf(having(file, [path, nameIn(got)])), got, 'and stays so');
  }
  for (const [file, path] of [[OBJECT, 'object.name'], [SCENE, 'scene.name'], [SCENE, `${THING}.name`]]) field(file, path, { wrong: NOT.text });
});

test('colors', () => {
  for (const [file, path] of [[OBJECT, 'object'], [SCENE, THING], [SCENE, `${SELF}.front`]]) {
    const { a, b } = path.split('.').reduce((part, key) => part[key], file).colors, its = { a, ...(b && { b }) };
    field(file, `${path}.colors`, { right: [{ ...its, Z: '#FfFfFf' }, { ...its, 0: '#000000' }], wrong: [GONE, ...NOT.object, { Z: a }, { ...its, '.': a }, { ...its, ab: a }, { ...its, '?': a }, { ...its, c: null }, { ...its, c: '#fff' }, { ...its, c: '#11223344' }, { ...its, c: 'red' }] });
    const many = n => Object.fromEntries([...'abcdefghijklmnopqrstuvwxyzABCDEFG'].slice(0, n).map(ch => [ch, '#123456']));
    field(file, `${path}.colors`, { right: [many(MOST.colors)], wrong: [many(MOST.colors + 1)] });
  }
});

test('pictures: rows of equal length in their colors, with something to see, up to 48 x 48', () => {
  const square = (w, h) => Array(h).fill('a'.repeat(w)), places = [[OBJECT, 'object.pictures.1'], [SCENE, `${THING}.pictures.0`], [SCENE, `${SELF}.front.pictures.1`]];
  for (const [file, path] of places) {
    const more = path.startsWith(THING) ? [[`${THING}.places`, GONE]] : [];
    field(file, `${path}.art`, { more, right: [['a'], ['.a.', '...'], square(5, 2), square(48, 1), square(1, 48)], wrong: [GONE, null, 'a', {}, [], [''], ['.'], ['...', '...'], ['a', 'aa'], ['a', null], [['a']], ['x'], ['a '], square(49, 1), square(1, 49)] });
    field(file, path, { wrong: [...NOT.object, ['a']] });
  }
  field(SCENE, `${SELF}.front.pictures.0.head`, { right: [GONE, { cols: [2, 2], top: 1 }], wrong: [...NOT.object, { cols: [0, 3], top: 0 }, { cols: [0, 1], top: 2 }, { cols: [1, 0], top: 0 }, { cols: [0, 1] }, { cols: [0], top: 0 }, { cols: [0, 1.5], top: 0 }, { cols: [0, 1], top: -1 }] });
  field(SCENE, `${THING}.pictures.0.head`, { wrong: [{ cols: [0, 1], top: 0 }] });
  field(SCENE, `${THING}.pictures.0.ms`, { wrong: [200] });
  const one = { art: ['a'] };
  for (const [file, path, its] of [[OBJECT, 'object', { ...one, ms: 80 }], [SCENE, THING, one], [SCENE, `${SELF}.front`, one]])
    field(file, `${path}.pictures`, { more: path === `${SELF}.front` ? [] : [[`${path}.places`, GONE]], right: [Array(MOST.pictures).fill(its)], wrong: [...NOT.list, Array(MOST.pictures + 1).fill(its), [its, null]] });
  taken(having(SCENE, [`${SELF}.front.pictures`, Array(24).fill(one)], [`${SELF}.side.pictures`, Array(24).fill({ art: ['c'] })]), '24 of each view');
});

test('how long an object’s pictures show: all of several, and never a single one', () => {
  field(OBJECT, 'object.pictures.0.ms', { ...whole(80, 5000), wrong: [GONE, ...whole(80, 5000).wrong] });
  const alone = having(OBJECT, ['object.pictures', [{ art: ['ab', '.a', 'bb'] }]]);
  taken(alone, 'a single one');
  field(alone, 'object.pictures.0.ms', { wrong: [80, 200, null] });
});

test('places are squares of the first picture', () => {
  for (const [file, path, w, h] of [[OBJECT, 'object.places', 2, 3], [SCENE, `${THING}.places`, 3, 2]]) {
    field(file, path, { right: [GONE, { sit: [0, 0] }, { sit2: [w - 1, h - 1] }, { hold: [0, h - 1], stand: [w - 1, 0] }], wrong: [...NOT.object, { lie: [0, 0] }, { sit: null }] });
    field(file, `${path}.stand`, { wrong: [null, 1, [], [0], [0, 0, 0], ['0', 0], [w, 0], [0, h], [-1, 0], [0, -1], [0.5, 0], { 0: 0, 1: 0 }] });
  }
});

test('when and how often it plays, and whether it’s switched off', () => {
  field(SCENE, 'scene.as', { right: ['idle'], wrong: [...NOT.text, 'walk', 'dance', 'Idle'] });
  field(SCENE, 'scene.times', { ...whole(1, MOST.times), wrong: [GONE, ...whole(1, MOST.times).wrong] });
  field(SCENE, 'scene.off', { right: [GONE, true], wrong: NOT.only });
});

test('which object it was copied from', () => {
  field(SCENE, `${THING}.from`, { right: [GONE], wrong: [...NOT.object, { id: 'a' }, { mark: 'a' }] });
  field(SCENE, `${THING}.from.id`, { right: ['a', '1-b', 'my-000000000001', 'x'.repeat(40)], wrong: [...NOT.text, '', 'x'.repeat(41), 'A', 'a b', 'a\n', 'a_b'] });
  field(SCENE, `${THING}.from.mark`, { right: ['a', '0'.repeat(16)], wrong: [...NOT.text, '', '0'.repeat(17), 'A', 'a-b'] });
});

test('rows: exactly one is the companion', () => {
  const [thing, self] = SCENE.scene.rows;
  field(SCENE, 'scene.rows', { right: [[self], [self, thing], [thing, thing, self]], wrong: [...NOT.list, [thing], [self, self], [self, thing, self], [self, null], [self, 'thing'], [self, [thing]]] });
  field(SCENE, `${THING}.is`, { wrong: [...NOT.text, 'self', 'Thing', 'other'] });
  field(SCENE, `${SELF}.is`, { wrong: [...NOT.text, 'thing', 'constructor'] });
});

test('the companion’s views', () => {
  const bare = having(SCENE, [`${SELF}.steps`, [{ ms: 80 }]], [`${SELF}.uses`, GONE]);
  for (const view of ['front', 'side']) {
    field(bare, `${SELF}.${view}`, { right: [GONE], wrong: NOT.object });
    field(SCENE, `${SELF}.${view}.on`, { wrong: [GONE, ...NOT.object, { ...ON, view }, { palette: ON.palette }, { art: ON.art }, { ...ON, art: ['BX'] }, { ...ON, art: [] }, { ...ON, palette: { ...ON.palette, wings: '#112233' } }, { ...ON, palette: { ...ON.palette, B: 'red' } }] });
  }
  field(SCENE, `${SELF}.front.follows`, { right: [{}, { a: 'arms' }], wrong: [GONE, null, 5, 'x', [], { b: 'B' }, { a: 'X' }, { a: 5 }, { a: 'constructor' }] });
  taken(having(bare, [`${SELF}.front`, GONE], [`${SELF}.side`, GONE]), 'no drawn picture at all');
});

test('a step of a thing', () => {
  const at = `${THING}.steps.1`;
  field(SCENE, `${at}.ms`, { right: [80, 9000], wrong: [GONE, ...NOT.number, 79, 80.5, '80', 0, -80] });
  field(SCENE, `${at}.pic`, { right: [0, 1], wrong: [GONE, ...NOT.number, 2, -1, 0.5] });
  field(SCENE, `${THING}.steps.0`, { right: [{ ms: 80, gone: true }], wrong: [...NOT.object, { gone: true }, { ms: 80 }, { ms: 80, gone: false }, { ms: 80, gone: 1 }, ...[['at', [0, 0]], ['pic', 0], ['glide', 'even'], ['turn', 0], ['plane', 'front']].map(([key, value]) => ({ ms: 80, gone: true, [key]: value }))] });
  for (const [key, value] of [['side', true], ['left', true], ['sit', true], ['joints', { armL: 1 }], ['gone', false]]) field(SCENE, `${at}.${key}`, { wrong: [value] });
});

test('where, how large and how turned, for things and the companion', () => {
  for (const at of [`${THING}.steps.1`, `${SELF}.steps.1`, `${SELF}.steps.2`]) {
    field(SCENE, `${at}.at`, { right: [GONE, [0, 0], [-80, -8], [80, 160], [0.1 + 0.2, 1e-9]], wrong: [null, 5, 'x', {}, [], [0], [0, 0, 0], ['0', 0], [null, 0], [-80.001, 0], [80.001, 0], [0, -8.001], [0, 160.001]] });
    field(SCENE, `${at}.turn`, optional(between(...BOUNDS.turn)));
    field(SCENE, `${at}.by`, words('feet'));
    field(SCENE, `${at}.size`, { right: [GONE, 1, 0.25, 4, [1, 1], [0.25, 4], 1 / 3], wrong: [null, '1', true, {}, [], [1], [1, 1, 1], [1, '1'], 0, -1, 0.2499, 4.0001, [1, 4.0001], [0.2499, 1]] });
    field(SCENE, `${at}.glide`, words('even', 'soft', 'falls'));
    field(SCENE, `${at}.plane`, words('behind', 'front'));
  }
  // What is written stays written.
  same(partsOf(having(SCENE, [`${THING}.steps.1`, { ms: 80, pic: 0, turn: 0, size: 1, at: [0, 0] }])).scene.rows[0].steps[1], { ms: 80, pic: 0, turn: 0, size: 1, at: [0, 0] });
});

test('0 below nothing is 0', () => {
  const file = JSON.parse(JSON.stringify(having(SCENE, [`${THING}.steps.1`, { ms: 80, pic: 'P', turn: 'N', at: ['N', 'N'] }])).replaceAll('"N"', '-0').replace('"P"', '-0'));
  assert.ok(Object.is(file.scene.rows[0].steps[1].turn, -0));
  assert.deepEqual(sceneParts(file).scene.rows[0].steps[1], { ms: 80, pic: 0, turn: 0, at: [0, 0] });
});

test('a step of the companion', () => {
  const own = `${SELF}.steps.0`, drawn = `${SELF}.steps.1`;
  field(SCENE, `${drawn}.pic`, { right: [0, 1, GONE], wrong: [...NOT.number, 2, -1, 0.5] });
  for (const key of ['side', 'left', 'sit']) field(SCENE, `${key === 'side' ? `${SELF}.steps.2` : own}.${key}`, { right: key === 'side' ? [true] : [GONE, true], wrong: NOT.only });
  // A number of a picture counts in the view of its step.
  field(SCENE, `${SELF}.steps.3.pic`, { right: [0], wrong: [1] });
  refused(having(SCENE, [`${SELF}.side`, GONE]), 'a picture of a view that isn’t there');
  for (const [key, value] of [['sit', true], ['joints', { armL: 1 }]]) field(SCENE, `${drawn}.${key}`, { wrong: [value] });
  field(SCENE, `${own}.gone`, { wrong: [true, false] });
  refused(having(SCENE, [own, { ms: 100, gone: true }]), 'the companion itself gone');
});

test('joints, and where they were', () => {
  const one = view => [[`${SELF}.steps`, [{ ms: 80, ...(view === 'side' && { side: true }), joints: {} }]], [`${SELF}.uses`, { [view]: {} }]];
  for (const view of ['front', 'side']) for (const part of new Set([...PARTS.front, ...PARTS.side, 'leg8', 'wing', 'constructor', '__proto__'])) {
    const file = having(SCENE, ...one(view));
    for (const [at, value] of [[file.scene.rows[1].steps[0].joints, 0.5], [file.scene.rows[1].uses[view], [1, 2, 0.5]]]) Object.defineProperty(at, part, { value, enumerable: true });
    if (PARTS[view].includes(part)) taken(file, `${view}: ${part}`); else refused(file, `${view}: ${part}`);
  }
  assert.deepEqual([PARTS.front.length, PARTS.side.length], [11, 11]);
  field(SCENE, `${SELF}.steps.0.joints`, { right: [GONE], wrong: NOT.object });
  field(SCENE, `${SELF}.steps.0.joints.armL`, { ...between(...BOUNDS.turn), right: [GONE, ...between(...BOUNDS.turn).right] });
  // Whatever a step moves has its place there, in its view. More may stand there.
  field(SCENE, `${SELF}.uses`, { wrong: [GONE, ...NOT.object, { front: SCENE.scene.rows[1].uses.front }, { front: SCENE.scene.rows[1].uses.front, side: {} }, { ...SCENE.scene.rows[1].uses, left: { armL: [0, 0, 0] } }] });
  field(SCENE, `${SELF}.uses.front.armL`, { wrong: [GONE] });
  field(SCENE, `${SELF}.uses.front.leg0`, { right: [[-48, 48, 7], [0.5, 0.25, -7]], wrong: [null, 5, [], [0, 0], [0, 0, 0, 0], [0, 0, '0'], [48.1, 0, 0], [0, -48.1, 0], [0, 0, 7.1]] });
  taken(having(SCENE, [`${SELF}.uses.front.armR`, [0, 0, 0]]), 'one that nothing moves');
});

test('one field more anywhere, and all of it is refused', () => {
  let places = 0;
  for (const file of [OBJECT, SCENE, BLOCK, CANDLE]) {
    const walk = (value, path) => {
      if (!value || typeof value !== 'object') return;
      if (!Array.isArray(value)) for (const [key, more] of [['later', 1], ['__proto__', 1], ['id', 'my-000000000009'], ['name', 'More'], ['repeat', true], ['view', 'front']]) if (!Object.hasOwn(value, key)) { refused(having(file, [[...path, key].join('.'), more]), [...path, key].join('.')); places++; }
      for (const key of Object.keys(value)) walk(value[key], [...path, key]);
    };
    walk(file, []);
  }
  assert.ok(places > 300, String(places));
  for (const none of [undefined, null, 5, 'x', [], {}, { object: null }, Object.create(null), { get scene() { throw new Error(); } }]) { assert.equal(objectParts(none), null); assert.equal(sceneParts(none), null); }
});

// ---------- how much ----------

const thing = (steps, art = ['a']) => ({ is: 'thing', name: 'Thing', colors: { a: '#112233' }, pictures: [{ art }], steps }), step = (ms, more = {}) => ({ ms, pic: 0, ...more }), self = (steps = [{ ms: 80 }]) => ({ is: 'self', steps });
const scene = (rows, more = {}) => ({ ...SCENE, scene: { id: 'my-000000000003', name: 'Much', as: 'idle', times: 1, rows, ...more } });

test('every limit at its number and one above', () => {
  const steps = n => Array.from({ length: n }, () => step(80)), rows = (n, its = 1) => Array.from({ length: n }, () => thing(steps(its)));
  taken(scene([self(), ...rows(23)]), '24 rows'); refused(scene([self(), ...rows(24)]), '25 rows');
  taken(scene([self(), thing(steps(48))]), '48 steps'); refused(scene([self(), thing(steps(49))]), '49 steps');
  taken(scene([self(Array(48).fill({ ms: 80 })), thing(steps(48))]), '48 of the companion'); refused(scene([self(Array(49).fill({ ms: 80 }))]), '49 of the companion');
  taken(scene([self(), ...rows(9, 48), thing(steps(47))]), '480 in all'); refused(scene([self(), ...rows(9, 48), thing(steps(48))]), '481 in all');
  taken(scene([self([{ ms: 20000 }])]), '20 seconds'); refused(scene([self([{ ms: 20001 }])]), 'more in one step');
  refused(scene([self([{ ms: 20000 }, { ms: 80 }])]), 'more in a round');
  taken(scene([self([{ ms: 1000 }])], { times: 20 }), '20 rounds'); refused(scene([self([{ ms: 1001 }])], { times: 20 }), '20 rounds of more'); refused(scene([self(), thing([step(6667)])], { times: 3 }), 'the longest row counts');
  assert.deepEqual([MOST.rows, MOST.steps, MOST.together, MOST.ms, MOST.squares], [24, 48, 480, 20000, 8000]);
});

test('how much there can be at once', () => {
  const art = (w, h) => Array(h).fill('a'.repeat(w)), big = (w, h, more) => scene([thing([step(80, more)], art(w, h)), self()]);
  // 400 for the companion's own figure, and 1520 x 5.
  assert.equal(mostAtOnce(big(40, 38, { size: [2.5, 2] }).scene), 8000);
  taken(big(40, 38, { size: [2.5, 2] }), '8000'); refused(big(40, 38, { size: [2.5, 2.001] }), 'more');
  taken(big(40, 38, { size: [1.25, 2], turn: 1 }), '8000, turned'); refused(big(40, 38, { size: [1.25, 2.001], turn: 1 }), 'more, turned');
  taken(big(48, 48, { size: 1.8 }), '48 x 48 at 1.8'); refused(big(48, 48, { size: 1.82 }), '48 x 48 at 1.82');
  // Right at the limit the order of the rows says nothing: a hair more than 800 twice, and 6400.
  const hair = () => thing([step(80, { size: [1.0000000000000004, 1] })], art(40, 20)), large = self([{ ms: 80, size: 4 }]);
  for (const rows of [[large, hair(), hair()], [hair(), large, hair()], [hair(), hair(), large]]) {
    assert.equal(mostAtOnce({ rows }), 8000);
    taken(scene(rows), `the companion as number ${rows.indexOf(large)}`);
  }
  // A tower of 16 blocks that come one after the other.
  const block = { ...BLOCK.scene.rows[0], places: undefined }, tower = Array.from({ length: 16 }, (_, i) => ({ ...block, steps: [{ ms: 600 + 200 * i, gone: true }, { ms: 80, pic: 0, at: [0, 7 * i] }] }));
  assert.equal(mostAtOnce(scene([...tower, self()]).scene), 1520);
  taken(JSON.parse(JSON.stringify(scene([...tower, self()]))), 'a tower');
});

test('the fullest one is read as well, and quickly', () => {
  const file = fullScene(), text = JSON.stringify(file), { scene: full } = file;
  taken(file, 'full');
  assert.deepEqual([full.rows.length, full.rows.reduce((n, { steps }) => n + steps.length, 0), roundOf(full), mostAtOnce(full)], [24, 480, 19998, 7912]);
  assert.equal(readKept(text).problem, undefined);
  // As long as a file may be.
  let longest = fullScene({ large: 24 });
  const [, , ...small] = longest.scene.rows, room = () => LIMITS.file - bytesIn(JSON.stringify(longest));
  for (const row of small) for (const wide of [40, 24]) { const more = { ...row.pictures[0], art: Array(wide).fill('ab'.repeat(wide / 2)) }; if (row.pictures.length < 24 && room() > 4000) row.pictures = [...row.pictures, more, more].slice(0, 24); }
  assert.ok(room() >= 0 && room() < 80000, `${room()} bytes are left`);
  const times = Array.from({ length: 10 }, () => { const from = performance.now(); assert.ok(sceneParts(JSON.parse(JSON.stringify(longest)))); return performance.now() - from; });
  // (A few ms; 22 on one of GitHub's computers with much else to do. One that grows much faster than its file would take far longer.)
  assert.ok(Math.min(...times) < 100, `${Math.min(...times)} ms`);
});

// ---------- by chance ----------

test('made-up ones: taken when they are within the limits', () => {
  const seen = { taken: 0, refused: 0 };
  for (let seed = 0; seed < 1500; seed++) {
    const file = madeUpScene(`file ${seed}`), much = mostAtOnce(file.scene) > MOST.squares;
    (much ? refused : taken)(file, `made up ${seed}`);
    seen[much ? 'refused' : 'taken']++;
  }
  assert.ok(seen.taken > 500 && seen.refused > 20, JSON.stringify(seen));
});

const VALUES = ['null', '0', '-0', '1', '0.5', '2', '79', '80', '81', '20001', '1e999', '""', '"x"', '"a"', '"."', '"#112233"', '"__proto__"', '"constructor"', '"\\ud800"', '[]', '{}', 'true', 'false', '[null]', '[0,0]', '["a"]', '["a","aa"]', '{"length":2}',
  '"front"', '"self"', '"thing"', '"even"', '"soft"', '"feet"', '"idle"', '"everyone"', '"my-000000000000"', '{"armL":1}', '{"front":{}}'].map(text => () => JSON.parse(text));
const KEYS = ['__proto__', 'constructor', 'length', 'gone', 'pic', 'at', 'turn', 'by', 'size', 'glide', 'plane', 'side', 'left', 'sit', 'joints', 'uses', 'front', 'places', 'from', 'follows', 'head', 'on', 'off', 'name', 'a', 'armL', 'leg9'];
test('damaged by chance: nothing throws, and what is taken is the very same', () => {
  const seen = { taken: 0, refused: 0 }, random = randomFrom(seedOf('damaged scenes')), pick = list => list[Math.floor(random() * list.length)];
  for (let i = 0; i < FILES; i++) {
    const file = structuredClone(pick([OBJECT, SCENE, SCENE, BLOCK])), { format, version, ...before } = file;
    for (let n = random() < 0.7 ? 1 : 3; n > 0; n--) {
      const places = [], walk = value => { if (value && typeof value === 'object') { places.push(value); Object.values(value).forEach(walk); } };
      walk(before);
      const at = pick(places), keys = Object.keys(at), key = random() < 0.7 && keys.length ? pick(keys) : Array.isArray(at) ? at.length : pick(KEYS);
      if (random() < 0.25) { if (Array.isArray(at)) at.splice(Number(key), 1); else delete at[key]; }
      else if (typeof at[key] === 'number' && random() < 0.5) at[key] += pick([1, -1, 0.5, 1000]);
      else Object.defineProperty(at, key, { value: random() < 0.2 && keys.length ? structuredClone(at[pick(keys)]) : pick(VALUES)(), enumerable: true, configurable: true, writable: true });
    }
    const got = partsOf({ format, version, ...before });
    seen[got ? 'taken' : 'refused']++;
    if (!got) continue;
    const { left, ...parts } = got, thing = format.slice(10), named = value => ({ ...value, name: '', ...(value.rows && { rows: value.rows.map(row => (row.is === 'thing' ? { ...row, name: '' } : row)) }) });
    same({ ...parts, [thing]: named(parts[thing]) }, { ...before, [thing]: named(before[thing]) }, `file ${i}`);
  }
  assert.ok(seen.taken > FILES / 50 && seen.refused > FILES / 2, JSON.stringify(seen));
});
