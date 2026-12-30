// The things somebody has put into animations before (maker/things-used.js), read out of animations made up here.
//   node --test tools/things-used.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { markOf } from '../engine/made-file.js';
import { objectParts, sceneParts } from '../engine/scene-file.js';
import { MOST_USED, thingsUsed } from '../maker/things-used.js';
import { asFile, readPack } from './objects.mjs';

const PACK = Object.fromEntries(readPack().map(({ id, object }) => [id, object])), SELF = { is: 'self', steps: [{ ms: 1000 }] };
// A row with a copy of an object, each picture as long as it says. more: what is another way.
function thing({ name, colors, pictures, places }, more = {}) {
  return { is: 'thing', name, colors, pictures: pictures.map(({ art }) => ({ art })), ...(places && { places }), steps: pictures.map(({ ms = 1000 }, pic) => ({ ms, pic })), ...more };
}
const copyOf = (id, more) => thing(PACK[id], { from: { id, mark: markOf(PACK[id]) }, ...more });
// An animation with these rows, from the back to the front, last changed then.
let count = 0;
function scene(changed, rows, whose = 'bit') {
  const its = { id: `my-${String(++count).padStart(12, '0')}`, name: 'One', as: 'idle', times: 1, rows: [SELF, ...rows] };
  return { scene: its, for: whose, changed };
}
const kept = one => { assert.ok(sceneParts({ format: 'companion-scene', version: 1, for: one.for, scene: one.scene }), 'an animation as it can be in a file'); return one; };
const names = used => used.map(({ object }) => object.name);
const block = (color, name = color) => ({ name, colors: { a: color }, pictures: [{ art: ['aa', 'aa'] }] });
const blue = ({ colors, ...its }) => ({ ...its, colors: Object.fromEntries(Object.keys(colors).map((ch, i) => [ch, `#0000${(200 + i).toString(16)}`])) });

test('nothing was used: nothing is there', () => {
  assert.deepEqual(thingsUsed([]), []);
  assert.deepEqual(thingsUsed([scene(1, [])]), []);
});

test('each of ours comes out of an animation as it was put in', () => {
  for (const [id, object] of Object.entries(PACK)) {
    const [{ object: its, from, ...where }, ...more] = thingsUsed([kept(scene(5, [copyOf(id)], 'ares'))]);
    assert.deepEqual([its, from, where, more], [object, { id, mark: markOf(object) }, { for: 'ares', changed: 5 }, []], id);
    assert.deepEqual(objectParts(asFile({ object: its })).object.pictures, object.pictures, 'an object again');
  }
});

test('the one used last comes first, whatever order the animations are given in', () => {
  const all = [scene(10, [copyOf('bench')]), scene(30, [copyOf('apple')], 'ares'), scene(20, [copyOf('kite')])];
  for (const order of [[0, 1, 2], [2, 1, 0], [1, 0, 2], [0, 2, 1]]) assert.deepEqual(names(thingsUsed(order.map(i => all[i]))), ['Apple', 'Kite', 'Bench']);
  assert.deepEqual(thingsUsed(all).map(({ for: whose, changed }) => [whose, changed]), [['ares', 30], ['bit', 20], ['bit', 10]]);
});

test('of one animation the thing in front comes first, since that was put in last', () => {
  assert.deepEqual(names(thingsUsed([scene(1, [copyOf('bench'), copyOf('apple'), copyOf('kite')])])), ['Kite', 'Apple', 'Bench']);
});

test('the same one is there once, with the name and the companion it had last', () => {
  const named = (changed, name, whose) => scene(changed, [copyOf('bench', { name }), copyOf('bench', { name: `${name} behind` })].reverse(), whose);
  const used = thingsUsed([named(1, 'Old', 'bit'), named(3, 'New', 'ares'), named(2, 'Between', 'cat')]);
  assert.deepEqual(used.map(({ object, for: whose, changed }) => [object.name, whose, changed]), [['New', 'ares', 3]]);
});

test('one without a name has the last one it had, if it ever had one', () => {
  const nameless = changed => scene(changed, [copyOf('bench', { name: '' })]), { name: _, ...none } = copyOf('bench');
  assert.deepEqual(names(thingsUsed([nameless(3), scene(1, [copyOf('bench', { name: 'First' })]), scene(2, [copyOf('bench', { name: 'Second' })])])), ['Second']);
  assert.deepEqual(names(thingsUsed([nameless(3)])), ['']);
  assert.deepEqual(names(thingsUsed([scene(3, [none])])), ['']);
});

test('the same bench in blue is another thing, and both are there', () => {
  const used = thingsUsed([scene(1, [copyOf('bench')]), scene(2, [thing(blue(PACK.bench), { from: { id: 'bench', mark: markOf(PACK.bench) } })])]);
  assert.deepEqual(used.map(({ object }) => object.colors), [blue(PACK.bench).colors, PACK.bench.colors]);
  assert.deepEqual(used.map(({ from }) => from.id), ['bench', 'bench'], 'both say what they were a copy of');
});

test('what looks the same is the same: letters, colors nobody sees, big letters in a color, and times say nothing', () => {
  const one = { name: 'A', colors: { a: '#ff0000', b: '#00ff00' }, pictures: [{ art: ['ab', 'b.'] }, { art: ['bb', 'a.'] }] };
  const same = [
    { ...one, name: 'other letters', colors: { b: '#ff0000', a: '#00ff00' }, pictures: [{ art: ['ba', 'a.'] }, { art: ['aa', 'b.'] }] },
    { ...one, name: 'one more color', colors: { ...one.colors, z: '#123456' } },
    { ...one, name: 'big letters', colors: { a: '#FF0000', b: '#00FF00' } },
    { ...one, name: 'two letters for a color', colors: { ...one.colors, c: '#00ff00' }, pictures: [{ art: ['ac', 'b.'] }, { art: ['cb', 'a.'] }] },
  ];
  for (const it of same) assert.deepEqual(names(thingsUsed([scene(1, [thing(one)]), scene(2, [thing(it, { steps: [{ ms: 90, pic: 1 }] })])])), [it.name]);
  const others = [
    { ...one, name: 'colors changed about', colors: { a: '#00ff00', b: '#ff0000' } },
    { ...one, name: 'pictures changed about', pictures: one.pictures.toReversed() },
    { ...one, name: 'one picture less', pictures: one.pictures.slice(0, 1) },
    { ...one, name: 'other paper', pictures: one.pictures.map(({ art }) => ({ art: [...art, '..'] })) },
    { ...one, name: 'in one row', pictures: [{ art: ['abb.'] }, one.pictures[1]] },
  ];
  for (const it of others) assert.deepEqual(names(thingsUsed([scene(1, [thing(one)]), scene(2, [thing(it)])])), [it.name, 'A']);
});

test('each picture takes as long as it showed the first time', () => {
  const its = { name: 'A', colors: { a: '#ff0000' }, pictures: [{ art: ['a'] }, { art: ['aa'] }, { art: ['aaa'] }, { art: ['aaaa'] }] };
  const times = steps => thingsUsed([kept(scene(1, [thing(its, { steps })]))])[0].object.pictures.map(({ ms }) => ms);
  // The first one is moved while it shows, the second one comes again, the third is there for longer than a picture can be, the fourth never.
  assert.deepEqual(times([{ ms: 100, gone: true }, { ms: 100, pic: 0 }, { ms: 150, pic: 0, at: [3, 0] }, { ms: 300, pic: 1 }, { ms: 6000, pic: 2 }, { ms: 900, pic: 1 }]), [250, 300, 5000, 200]);
  assert.equal(thingsUsed([scene(1, [copyOf('bench')])])[0].object.pictures[0].ms, undefined, 'a single one has no time');
});

test('of an unfinished one only what is painted counts', () => {
  const colors = { a: '#ff0000' }, empty = { art: ['..', '..'] }, full = { art: ['aa', 'aa'] }, more = { art: ['a.', 'aa'] }, places = { sit: [1, 1] };
  const only = (pictures, steps) => thingsUsed([scene(1, [thing({ name: 'A', colors, pictures, places }, steps && { steps })])]).map(({ object }) => object);
  assert.deepEqual(only([empty]), []);
  assert.deepEqual(only([empty, empty]), []);
  assert.deepEqual(only([full, empty]), [{ name: 'A', colors, pictures: [full], places }]);
  assert.deepEqual(only([full, empty, more], [{ ms: 100, pic: 0 }, { ms: 110, pic: 1 }, { ms: 120, pic: 2 }]), [{ name: 'A', colors, pictures: [{ ...full, ms: 100 }, { ...more, ms: 120 }], places }]);
  assert.deepEqual(only([empty, full]), [{ name: 'A', colors, pictures: [full] }], 'the places were squares of a picture that is not there');
});

test('24 at the most, the ones used last', () => {
  const colorOf = n => `#${n.toString(16).padStart(6, '0')}`, all = Array.from({ length: 200 }, (_, n) => scene(n, [thing(block(colorOf(n))), thing(block(colorOf(1000 + n)))]));
  assert.equal(MOST_USED, 24);
  assert.deepEqual(names(thingsUsed(all)), Array.from({ length: 12 }, (_, i) => [colorOf(1199 - i), colorOf(199 - i)]).flat());
  assert.equal(thingsUsed(all.slice(0, 11)).length, 22);
});

test('what was only in an animation that is gone is gone, and nothing given is changed', () => {
  const all = [scene(1, [copyOf('bench')]), scene(2, [copyOf('apple', { name: '' }), copyOf('bench')]), scene(3, [copyOf('kite')])], before = structuredClone(all);
  assert.deepEqual(names(thingsUsed(all)), ['Kite', 'Bench', '']);
  assert.deepEqual(names(thingsUsed(all.slice(0, 2))), ['Bench', '']);
  assert.deepEqual(all, before);
});

test('200 animations full of the largest things are read quickly', () => {
  // The same pictures everywhere, so that none of them can be left unread.
  const art = Array.from({ length: 48 }, (_, r) => Array.from({ length: 48 }, (_, c) => 'abcdefgh'[(r * c) % 8]).join('')), colors = Object.fromEntries([...'abcdefgh'].map((ch, i) => [ch, `#00000${i}`]));
  const large = thing({ name: 'Large', colors, pictures: Array.from({ length: 4 }, () => ({ art, ms: 100 })) }), all = Array.from({ length: 200 }, (_, n) => scene(n, Array.from({ length: 6 }, () => large)));
  const took = Math.min(...Array.from({ length: 3 }, () => { const from = performance.now(); assert.equal(thingsUsed(all).length, 1); return performance.now() - from; }));
  assert.ok(took < 3000, `${took} ms`);
});
