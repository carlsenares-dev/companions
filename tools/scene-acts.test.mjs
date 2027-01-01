// What somebody does with an animation that has several things in it (maker/editor/scene-acts.js): each action on each kind of row, what comes down when
// something is taken away, and long runs by chance after which the file still has to be right.
//   node --test tools/scene-acts.test.mjs
//   RUNS=2000 node --test tools/scene-acts.test.mjs      so many runs by chance, of 200 actions each
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOST, objectParts, sceneParts, writeScene } from '../engine/scene-file.js';
import { markOf } from '../engine/made-file.js';
import { pictureOf, placeAt, pointAt, roundOf } from '../engine/scene-times.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import * as acts from '../maker/editor/scene-acts.js';
import { fullScene, madeUpScene } from './lib/made-up-scenes.mjs';

const ID = 'my-000000000001', COLORS = { a: '#3e5a96', b: '#5b7fc7' };
const block = (w, h) => Array.from({ length: h }, () => 'a'.repeat(w));
const thing = (steps, { w = 10, h = 7, places, ...more } = {}) => ({ is: 'thing', name: 'Block', colors: COLORS, pictures: [{ art: block(w, h) }], ...(places && { places }), steps: steps.map(step => (step.gone ? step : { ms: 200, pic: 0, at: [0, 0], ...step })), ...more });
const own = (...steps) => ({ is: 'self', steps: steps.map(step => ({ ms: 200, at: [0, 0], ...step })) });
const sceneWith = (...rows) => ({ id: ID, name: 'Up', as: 'idle', times: 1, rows });
const freeze = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
const isRight = scene => !!sceneParts(JSON.parse(writeScene({ for: 'ares', scene: acts.plain(scene) })));
const right = (scene, what) => { assert.ok(isRight(scene), `${what ?? ''} the file is right`); return scene; };
const did = ({ scene, no }, what) => { assert.equal(no, undefined, what); return right(scene, what); };
const ups = (scene, n) => scene.rows[n].steps.map(({ at }) => at[1]);
const BENCH = { w: 20, h: 9, places: { sit: [5, 4], sit2: [14, 4] } };           // (its seat is 5 up)
const only = (row, ...steps) => ({ row, steps });

// ---------- things come and go ----------

test('a thing is put in front of all, in every picture, and says which object it is a copy of', () => {
  const scene = freeze(sceneWith(own({}, {}, {}))), object = { id: 'bench', name: 'Bench', colors: COLORS, pictures: [{ art: block(20, 9) }], places: BENCH.places };
  const got = acts.added(scene, object, [12, 0]), next = did(got), row = next.rows[1];
  assert.deepEqual([got.row, got.note, row.name, row.places], [1, undefined, 'Bench', BENCH.places]);
  assert.deepEqual(row.steps, [{ ms: 600, pic: 0, at: [12, 0] }]);
  assert.deepEqual(row.from, { id: 'bench', mark: markOf({ colors: COLORS, pictures: object.pictures, places: object.places }) });
  assert.equal(next.rows[0], scene.rows[0]);
  assert.deepEqual(acts.nextTo(scene, 0, object), [16, 0]);
  assert.deepEqual(acts.nextTo(sceneWith(own({ at: [30, 5] })), 0, object), [14, 0], 'on the side with more room');
});

test('one with several pictures runs through them until the round is over', () => {
  const flame = (...ms) => ({ id: 'candle', name: 'Candle', colors: COLORS, pictures: ms.map((one, i) => ({ art: block(3, i + 2), ms: one })) }), steps = got => did(got).rows[1].steps.map(({ pic, ms }) => [pic, ms]), of = ms => sceneWith(own({ ms }));
  assert.deepEqual(steps(acts.added(of(500), flame(100, 100), [0, 0])), [[0, 100], [1, 100], [0, 100], [1, 100], [0, 100]]);
  assert.deepEqual(steps(acts.added(of(280), flame(100, 100), [0, 0])), [[0, 100], [1, 100], [0, 80]], 'the last one is cut');
  assert.deepEqual(steps(acts.added(of(250), flame(100, 100), [0, 0])), [[0, 100], [1, 150]], 'or the one before it lasts longer');
  const longer = acts.added(of(500), flame(400, 300), [0, 0]);
  assert.deepEqual([longer.note, steps(longer), roundOf(longer.scene)], ['longer', [[0, 400], [1, 300]], 700]);
  const first = acts.added(of(20000), flame(100, 100), [0, 0]);
  assert.deepEqual([first.note, steps(first), first.scene.rows[1].pictures.length], ['first', [[0, 20000]], 1]);
  assert.equal(acts.added({ ...of(8000), times: 2 }, flame(5000, 5000, 80), [0, 0]).note, 'first', 'all rounds together would be too long');
  const once = acts.onlyFirst(acts.added(of(500), flame(100, 100), [3, 0]).scene, 1);
  assert.deepEqual(did(once).rows[1].steps, [{ ms: 500, pic: 0, at: [3, 0] }]);
  assert.equal(once.scene.rows[1].pictures.length, 1);
  assert.equal(acts.onlyFirst(once.scene, 1).no, 'nothing');
});

test('24 things with the companion, and no more', () => {
  let scene = sceneWith(own({}));
  for (let n = 1; n < MOST.rows; n++) scene = did(acts.added(scene, { id: 'b', name: 'B', colors: COLORS, pictures: [{ art: block(3, 3) }] }, [n, 0]));
  const more = acts.added(scene, { id: 'b', name: 'B', colors: COLORS, pictures: [{ art: block(3, 3) }] }, [0, 0]);
  assert.deepEqual([more.no, more.scene === scene], ['rows', true]);
});

test('the bench goes from under somebody who sits: it stands on the ground, and its hop is as high as before', () => {
  const scene = freeze(sceneWith(thing([{ ms: 1200 }], BENCH), own({ at: [-14, 0] }, { at: [-8, 3] }, { at: [-5, 5], sit: true }, { at: [-5, 9] }, { at: [-5, 5], sit: true }, { at: [-14, 0] })));
  const got = acts.takenAway(scene, [0]), next = did(got);
  assert.deepEqual(ups(next, 0), [0, 3, 0, 4, 0, 0]);
  assert.ok(next.rows[0].steps.every(step => !step.sit));
  assert.deepEqual(got.down, [0]);
  assert.deepEqual(next.rows[0].steps.map(({ ms, at }) => [ms, at[0]]), scene.rows[1].steps.map(({ ms, at }) => [ms, at[0]]));
});

test('a block out of a tower: what was over it comes down by its height, and who stands on top as well', () => {
  const tower = [0, 7, 14, 21].map(up => thing([{ at: [0, up] }])), scene = freeze(sceneWith(...tower, own({ at: [1, 28] }, { at: [1, 32] }, { at: [1, 28] })));
  const next = did(acts.takenAway(scene, [1]));
  assert.deepEqual(next.rows.map((_, n) => ups(next, n)), [[0], [7], [14], [21, 25, 21]]);
  assert.equal(next.rows[0], scene.rows[0]);
  const two = did(acts.takenAway(scene, [0, 2]));
  assert.deepEqual(two.rows.map((_, n) => ups(two, n)), [[0], [7], [14, 18, 14]]);
});

test('nobody falls through what is still under them, and nobody else moves', () => {
  // On two blocks beside each other one is enough. One that lies half a square off stays so, too.
  const both = freeze(sceneWith(thing([{ at: [-5, 0] }]), thing([{ at: [5, 0] }]), thing([{ at: [0, 7] }]), own({ at: [0, 14.4] })));
  assert.deepEqual(did(acts.takenAway(both, [0])).rows.map((_, n) => ups(acts.takenAway(both, [0]).scene, n)), [[0], [7], [14.4]]);
  // From a high one onto a low one that was under it all the while, where it stands, as there is no seat; what is beside it, higher, doesn't count.
  const high = freeze(sceneWith(thing([{}], { w: 12, h: 3 }), thing([{ at: [0, 3] }], { w: 4, h: 6 }), thing([{ at: [2, 0] }], { w: 2, h: 20 }), own({ at: [0, 9], sit: true })));
  const [, , mine] = did(acts.takenAway(high, [1])).rows;
  assert.deepEqual(mine.steps, [{ ms: 200, at: [0, 3] }]);
  // In the air from the start on it stays there.
  const air = freeze(sceneWith(thing([{}]), own({ at: [0, 12] })));
  assert.equal(acts.takenAway(air, [0]).scene.rows[0], air.rows[1]);
});

test('what stood on a thing that comes by later or only for a while comes down in just those pictures', () => {
  const scene = freeze(sceneWith(thing([{ gone: true, ms: 400 }, { ms: 200 }]), own({}, { at: [0, 5] }, { at: [0, 7] })));
  assert.deepEqual(ups(did(acts.takenAway(scene, [0])), 0), [0, 5, 0]);
});

test('the companion is never taken away, and says so; the others chosen with it go', () => {
  const scene = freeze(sceneWith(thing([{}]), own({ at: [0, 7] })));
  assert.deepEqual([acts.takenAway(scene, [1]).no, acts.takenAway(scene, [1]).scene === scene], ['self', true]);
  assert.deepEqual(did(acts.takenAway(scene, [0, 1])).rows.map(row => row.is), ['self']);
});

test('a thing that is hidden and shown again is as in the picture before, else after, else with its first drawing where it all began', () => {
  const scene = freeze(sceneWith(thing([{ at: [1, 1] }, { at: [2, 2], turn: 1, glide: 'even' }, { at: [3, 3] }]), own({ ms: 600 })));
  const hidden = did(acts.gone(scene, 0, only(0, 1), false));
  assert.deepEqual(hidden.rows[0].steps[1], { ms: 200, gone: true });
  assert.deepEqual(did(acts.gone(hidden, 0, only(0, 1), true)).rows[0].steps[1], { ms: 200, pic: 0, at: [1, 1] });
  const start = did(acts.gone(scene, 0, only(0, 0), false));
  assert.deepEqual(did(acts.gone(start, 0, only(0, 0), true)).rows[0].steps[0], { ms: 200, pic: 0, at: [2, 2], turn: 1 });
  const all = did(acts.gone(scene, 0, 'all', false));
  assert.deepEqual([did(acts.gone(all, 0, 'all', true)).rows[0].steps[2], all.rows[0].pictures.length], [{ ms: 200, pic: 0, at: [0, 0] }, 1]);
  assert.equal(acts.gone(scene, 1, 'all', false).no, 'self');
  // From the picture of the companion on that is chosen, which begins in the middle of the thing's only one.
  const none = did(acts.gone(sceneWith(thing([{ ms: 600 }]), own({}, {}, {})), 0, only(1, 0), false)), later = acts.gone(none, 0, only(1, 1), true);
  assert.deepEqual([did(later).rows[0].steps, later.i], [[{ ms: 200, gone: true }, { ms: 400, pic: 0, at: [0, 0] }], 1]);
});

// ---------- where they are ----------

test('several go as far as the first that can go no further, and one that is hidden stays out of it', () => {
  const scene = freeze(sceneWith(thing([{ at: [70, 0] }, { gone: true, ms: 200 }]), thing([{ at: [0, 3] }, {}]), own({}, { at: [5, 0] })));
  const got = acts.moved(scene, [0, 1, 2], only(2, 0), [20, 5]);
  assert.deepEqual([got.by, did(got).rows.map(row => row.steps[0].at)], [[10, 5], [[80, 5], [10, 8], [10, 5]]]);
  assert.deepEqual(got.scene.rows.map(row => row.steps[1]), scene.rows.map(row => row.steps[1]), 'only in this picture');
  const second = acts.moved(scene, [0, 1], only(2, 1), [1, 0]);
  assert.deepEqual([second.scene.rows[0] === scene.rows[0], second.scene.rows[1].steps[1].at], [true, [1, 0]]);
  assert.equal(acts.moved(scene, [0], only(2, 1), [1, 0]).no, 'gone');
  assert.deepEqual(did(acts.moved(scene, [0, 1], 'all', [-5, 0])).rows.slice(0, 2).map(row => row.steps.map(step => step.at?.[0])), [[65, undefined], [-5, -5]]);
  const edge = did(acts.moved(scene, [0], 'all', [50, 0]));
  assert.deepEqual([acts.moved(edge, [0, 1], 'all', [1, 0]).no, acts.moved(edge, [0], 'all', [0, 0]).scene === edge], ['far', true]);
});

test('an action takes the picture another row shows when the chosen one begins', () => {
  const scene = sceneWith(thing([{ ms: 300 }, { ms: 300 }]), own({}, {}, {}));
  assert.deepEqual([0, 1, 2].map(i => acts.stepsIn(scene, 0, only(1, i))), [[0], [0], [1]]);
  assert.deepEqual(acts.stepsIn(scene, 0, only(1, 0, 1, 2)), [0, 1]);
});

test('the companion is caught by a seat, by what one can stand on and by an edge, from three squares away', () => {
  const scene = sceneWith(thing([{ ms: 400 }], BENCH), thing([{ gone: true, ms: 200 }, { at: [30, 0] }]), own({}, {}));
  // (20 wide at 0: from -10 to 10. The seat is at column 5 and 5 up.)
  assert.deepEqual(acts.snapped(scene, 2, 0, [-7, 4]), { at: [-5, 5], on: 0, place: 'sit' });
  assert.deepEqual(acts.snapped(scene, 2, 0, [3, 6]), { at: [4, 5], on: 0, place: 'sit2' });
  assert.deepEqual(acts.snapped(scene, 2, 0, [9, 8]), { at: [9, 9], on: 0, place: 'top' });
  assert.equal(acts.snapped(scene, 2, 0, [30, 8]), null, 'one that isn’t there catches nobody');
  assert.deepEqual(acts.snapped(scene, 2, 1, [30, 8]), { at: [30, 7], on: 1, place: 'top' });
  assert.equal(acts.snapped(scene, 2, 0, [0, 15]), null);
  assert.equal(acts.snapped(scene, 2, 0, [-7, 4], [0]), null, 'nor one that is moved along');
});

test('a block is caught on top of another one and beside it, edge at edge', () => {
  const scene = sceneWith(thing([{}]), thing([{ at: [30, 0] }]), thing([{ at: [40, 0] }], { w: 5, h: 3 }), own({}));
  assert.deepEqual(acts.snapped(scene, 1, 0, [2, 9]), { at: [0, 7], on: 0, place: 'top' });
  assert.deepEqual(acts.snapped(scene, 1, 0, [8, 1]), { at: [10, 0], on: 0, place: 'beside' });
  // (Odd on even: its left edge is at `at` - 2.)
  assert.deepEqual(acts.snapped(scene, 2, 0, [-2, 8]), { at: [-3, 7], on: 0, place: 'top' });
});

test('who is pulled off a seat stands; who sat on the ground stays so', () => {
  const scene = sceneWith(thing([{}], BENCH), own({ at: [-5, 5], sit: true })), ground = sceneWith(own({ sit: true }));
  assert.equal(did(acts.moved(scene, [1], 'all', [0, 9])).rows[1].steps[0].sit, undefined);
  assert.equal(did(acts.moved(scene, [1], 'all', [3, 0])).rows[1].steps[0].sit, true, 'along the bench it stays seated');
  assert.equal(did(acts.moved(scene, [0, 1], 'all', [9, 0])).rows[1].steps[0].sit, true, 'and with it');
  assert.equal(did(acts.moved(ground, [0], 'all', [3, 0])).rows[0].steps[0].sit, true);
  assert.deepEqual(acts.seated(acts.seated(ground, 0, false).scene, 0, true).scene.rows[0].steps, ground.rows[0].steps);
});

// ---------- the steps of a row ----------

test('the next picture shows the same drawing, a duplicated one a drawing of its own, and the other rows keep their times', () => {
  const scene = freeze(sceneWith(thing([{ ms: 300, turn: 1, size: 2, glide: 'soft', plane: 'front' }, { ms: 100 }]), own({ ms: 400 })));
  const next = acts.nextPicture(scene, 0, 0);
  assert.deepEqual([next.i, did(next).rows[0].steps], [1, [scene.rows[0].steps[0], scene.rows[0].steps[0], scene.rows[0].steps[1]]]);
  assert.equal(next.scene.rows[1], scene.rows[1]);
  const own2 = acts.duplicated(scene, 0, 0);
  assert.deepEqual([did(own2).rows[0].steps.map(({ pic }) => pic), own2.scene.rows[0].pictures.length], [[0, 1, 0], 2]);
});

test('deleting takes the picture before, tidies up its drawing, and a thing without any goes', () => {
  const scene = freeze(did(acts.duplicated(sceneWith(thing([{ at: [0, 0] }, { at: [1, 0] }], { places: { stand: [2, 0] } }), own({ ms: 600, at: [0, 7] })), 0, 0)));
  assert.deepEqual(scene.rows[0].steps.map(({ pic }) => pic), [0, 1, 0]);
  const middle = acts.removed(scene, 0, [1]);
  assert.deepEqual([middle.i, did(middle).rows[0].pictures.length, middle.scene.rows[0].places], [0, 1, { stand: [2, 0] }]);
  const ends = acts.removed(scene, 0, [0, 2]);
  assert.deepEqual([ends.i, did(ends).rows[0].steps.map(({ pic }) => pic), ends.scene.rows[0].pictures.length, ends.scene.rows[0].places], [0, [0], 1, undefined], 'its places went with the first drawing');
  const all = acts.removed(scene, 0, [0, 1, 2]);
  assert.deepEqual([all.went, did(all).rows.length, ups(all.scene, 0)], [true, 1, [0]]);
  assert.equal(acts.removed(scene, 1, [0]).no, 'last');
});

test('to another place, how long, and how often', () => {
  const scene = freeze(sceneWith(own({ ms: 100 }, { ms: 200 }, { ms: 300 })));
  assert.deepEqual(did(acts.shifted(scene, 0, 2, 0)).rows[0].steps.map(({ ms }) => ms), [300, 100, 200]);
  assert.equal(acts.shifted(scene, 0, 1, 1).scene, scene);
  assert.deepEqual(did(acts.lasts(scene, 0, [0, 2], 500)).rows[0].steps.map(({ ms }) => ms), [500, 200, 500]);
  const said = ms => { const { ms: set, limit, no } = acts.lasts(scene, 0, [0], ms); return [set, limit, no]; };
  assert.deepEqual([said(0), said(NaN), said(150)], [[80, 'least', undefined], [undefined, undefined, 'number'], [150, undefined, undefined]]);
  assert.deepEqual([acts.lasts(sceneWith(own({})), 0, [0], 25000)].map(({ ms, limit }) => [ms, limit]), [[20000, 'most']]);
  assert.equal(said(25000)[2], 'time');
  assert.deepEqual([acts.rounds(scene, 5).scene.times, acts.rounds(scene, 99).scene.times, acts.rounds(sceneWith(own({ ms: 6000 })), 5).no, acts.rounds(scene, NaN).no], [5, 20, 'time', 'number']);
});

test('48 pictures in a row, and all rounds together no longer than 20 seconds', () => {
  let scene = sceneWith(own(...Array.from({ length: 47 }, () => ({ ms: 80 }))));
  scene = did(acts.nextPicture(scene, 0, 3));
  assert.equal(acts.nextPicture(scene, 0, 3).no, 'steps');
  assert.equal(acts.pasted(scene, 0, 0, acts.copied(scene, only(0, 1), 'ares'), 'ares').no, 'steps');
  assert.equal(acts.nextPicture({ ...sceneWith(own({ ms: 5000 }, { ms: 5000 })), times: 2 }, 0, 0).no, 'time');
});

test('further back and further in front, one or several, and behind all in one picture', () => {
  const scene = freeze(sceneWith(...['A', 'B', 'C'].map(name => thing([{}, {}], { name })), own({}, {}))), names = ({ rows }) => rows.map(row => row.name ?? '-').join('');
  assert.deepEqual([names(did(acts.ordered(scene, [0], 'front'))), acts.ordered(scene, [0], 'front').rows], ['BAC-', [1]]);
  assert.deepEqual([names(acts.ordered(scene, [1, 2], 'back').scene), names(acts.ordered(scene, [1, 3], 'front').scene)], ['BCA-', 'ACB-']);
  assert.equal(acts.ordered(scene, [0, 1], 'back').no, 'nothing');
  const behind = did(acts.plane(scene, [2], only(3, 1), 'behind'));
  assert.deepEqual(behind.rows[2].steps.map(({ plane }) => plane), [undefined, 'behind']);
  assert.deepEqual(did(acts.plane(behind, [2], 'all', null)).rows[2].steps, scene.rows[2].steps);
});

test('it looks left, right and to the front; a drawn picture only turns over', () => {
  const view = { on: { palette: { B: '#c47a3f' }, art: ['BB', 'BB'] }, colors: COLORS, follows: { a: 'B' }, pictures: [{ art: ['aa', 'ab'] }] }, scene = freeze(sceneWith({ ...own({ sit: true }, { pic: 0 }, { pic: 0, side: true }), front: view, side: view }));
  const all = did(acts.turned(scene, 'all', 'left')).rows[0].steps.map(({ side, left, sit }) => [side, left, sit]);
  assert.deepEqual(all, [[true, true, true], [undefined, undefined, undefined], [true, true, undefined]]);
  assert.deepEqual([acts.turned(scene, only(0, 1), 'left').no, acts.turned(scene, only(0, 2), 'front').no, acts.turned(scene, only(0, 1), 'front').no], ['drawn', 'drawn', undefined]);
  // Its joints stay from the same side, and else those that are known there.
  const uses = { front: { armL: [0, 0, 0], armR: [0, 0, 0] }, side: { armR: [0, 0, 0] } }, moving = freeze(sceneWith({ ...own({ joints: { armL: 1, armR: 1 } }), uses }));
  assert.deepEqual(did(acts.turned(moving, 'all', 'right')).rows[0].steps[0].joints, { armR: 1 });
});

test('a name is mended, and an empty one is none', () => {
  const scene = freeze(sceneWith(thing([{}]), own({})));
  assert.deepEqual([acts.called(scene, 0, '  My   bench ').scene.rows[0].name, acts.called(scene, null, 'Hop').scene.name, acts.called(scene, 0, ' ').scene === scene], ['My bench', 'Hop', true]);
});

// ---------- drawings ----------

test('more paper on any side: what is drawn stays where it is, turned and sized, a thing’s and the companion’s', () => {
  const art = ['ab.', 'a..'], view = { on: { palette: { B: '#c47a3f' }, art: ['BB', 'BB'] }, colors: COLORS, follows: {}, pictures: [{ art, head: { cols: [0, 1], top: 0 } }] };
  const looks = [{}, { at: [3, 4], turn: 1, size: 2 }, { at: [-3, 9], turn: 2, size: [0.5, 3], by: 'feet' }], how = { under: { front: 2, side: 1 }, faces: 'right' };
  const scene = freeze(sceneWith({ ...thing([{ ms: 100 }, ...looks], { places: { stand: [1, 0] } }), pictures: [{ art }] }, { ...own(...looks.flatMap(look => [{ ...look, pic: 0 }, { ...look, pic: 0, left: true }, { ...look, pic: 0, side: true, left: true }])), front: view, side: view }));
  // Where each colored square's corner is, by step.
  const spots = ({ rows }, n) => rows[n].steps.map(step => { const { art } = pictureOf(rows[n], step), w = art[0].length, h = art.length, self = n === 1, of = { w, h, self, under: self ? how.under[step.side ? 'side' : 'front'] : 0, mirrored: self && !!step.left, turn: step.turn, size: step.size, by: step.by, at: step.at };
    return art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[ch, ...pointAt(c, h - r, of).map(v => Math.round(v * 1e6) / 1e6 + 0)].join()]))); });
  for (const edges of [{ left: 1 }, { right: 1 }, { top: 2 }, { bottom: 1 }, { left: 3, right: 2, top: 1, bottom: 2 }]) for (const [n, i] of [[0, 1], [1, 0], [1, 2]]) {
    const next = did(acts.grown(scene, n, i, edges, how), JSON.stringify(edges));
    assert.deepEqual([0, 1].map(one => spots(next, one)), [0, 1].map(one => spots(scene, one)), `${JSON.stringify(edges)} of row ${n}`);
    if (n === 0) assert.deepEqual(next.rows[0].places.stand, [1 + (edges.left ?? 0), edges.top ?? 0]);
    if (n === 1) assert.deepEqual(next.rows[1][i ? 'side' : 'front'].pictures[0].head, { cols: [0, 1].map(c => c + (edges.left ?? 0)), top: edges.top ?? 0 });
  }
  assert.deepEqual([acts.grown(scene, 0, 1, { left: 46 }).no, acts.grown(scene, 1, 0, { left: 45 }, { most: [47, 48] }).no], ['paper', 'paper']);
});

test('the companion’s step gets a drawing of its own only when another one shows it, too', () => {
  const view = { on: { palette: { B: '#c47a3f' }, art: ['BB', 'BB'] }, colors: COLORS, follows: {}, pictures: [{ art: ['ab'] }] }, scene = freeze(sceneWith({ ...own({ pic: 0 }, { pic: 0 }, { pic: 0, side: true }), front: view, side: view }));
  const next = did(acts.apart(scene, 1));
  assert.deepEqual([next.rows[0].steps.map(({ pic }) => pic), next.rows[0].front.pictures.length, acts.apart(next, 1).scene === next, acts.apart(scene, 2).scene === scene], [[0, 1, 0], 2, true, true]);
});

test('a thing looks like another object from now on: a drawing that has no counterpart is the last one there is', () => {
  const scene = freeze(did(acts.duplicated(sceneWith(thing([{ at: [4, 0] }], { places: { stand: [2, 0] } }), own({})), 0, 0))), object = { id: ID, name: 'New', colors: { z: '#ffffff' }, pictures: [{ art: ['zz'] }] };
  const [row] = did(acts.renewed(scene, 0, object)).rows;
  assert.deepEqual([row.name, row.places, row.steps.map(({ pic, at }) => [pic, at]), row.from.mark], ['Block', undefined, [[0, [4, 0]], [0, [4, 0]]], markOf({ colors: object.colors, pictures: object.pictures })]);
});

// ---------- copying ----------

test('pictures pasted within a row go on from where it is, with all they have', () => {
  const scene = freeze(did(acts.duplicated(sceneWith(thing([{ at: [1, 0], turn: 1, plane: 'front' }, { at: [4, 2] }, { at: [30, 0] }]), own({ ms: 600 })), 0, 0))), piece = acts.copied(scene, only(0, 1, 2));
  const got = acts.pasted(scene, 0, 3, piece), row = did(got).rows[0];
  assert.deepEqual([got.steps, got.note, row.steps.slice(4)], [[4, 5], undefined, [{ ms: 200, pic: 2, at: [30, 0], turn: 1, plane: 'front' }, { ms: 200, pic: 3, at: [33, 2] }]]);
  assert.deepEqual(row.pictures.slice(2).map(({ art }) => art), [scene.rows[0].pictures[1].art, scene.rows[0].pictures[0].art], 'with drawings of their own that look the same');
  const far = acts.pasted(sceneWith(thing([{ at: [80, 0] }]), own({})), 0, 0, piece);
  assert.equal(far.no, 'far');
});

test('from one thing to another: the drawings come along, in letters that are free', () => {
  const other = { ...thing([{ at: [9, 0] }]), colors: { a: '#ff0000', c: '#5b7fc7' }, pictures: [{ art: ['ac'] }] }, scene = freeze(sceneWith({ ...thing([{ at: [1, 1] }]), pictures: [{ art: ['ab'] }] }, other, own({})));
  const row = did(acts.pasted(scene, 1, 0, acts.copied(scene, only(0, 0)))).rows[1];
  const [letter] = row.pictures[1].art[0];
  assert.deepEqual([row.steps[1], row.colors[letter], row.pictures[1].art[0][1], row.pictures[0].art], [{ ms: 200, pic: 1, at: [9, 0] }, '#3e5a96', 'c', ['ac']]);
  const full = freeze(sceneWith(scene.rows[0], { ...other, colors: Object.fromEntries([...'abcdefghijklmnopqrstuvwxyzABCDEF'].map((ch, i) => [ch, `#0000${(i + 16).toString(16)}`])), pictures: [{ art: ['abcdefghijklmnopqrstuvwxyzABCDEF'] }] }, own({})));
  assert.equal(acts.pasted(full, 1, 0, acts.copied(full, only(0, 0))).no, 'colors');
});

test('between a thing and the companion only where it is and how long comes along, and the companion is never there twice', () => {
  const scene = freeze(sceneWith(thing([{ at: [9, 0], turn: 2 }]), own({ at: [1, 1], side: true, ms: 100 }, { at: [2, 3], ms: 300 })));
  const got = acts.pasted(scene, 0, 0, acts.copied(scene, only(1, 0, 1), 'ares'), 'ares');
  assert.deepEqual([got.note, did(got).rows[0].steps.slice(1)], ['place', [{ ms: 100, pic: 0, at: [9, 0], turn: 2 }, { ms: 300, pic: 0, at: [10, 2], turn: 2 }]]);
  const back = acts.pasted(scene, 1, 0, acts.copied(scene, only(0, 0)), 'ares');
  assert.deepEqual(did(back).rows[1].steps[1], { ms: 200, side: true, at: [1, 1] });
  assert.equal(acts.pasted(scene, 1, 1, acts.copied(scene, only(1, 0), 'bit'), 'ares').note, 'place', 'nor does another companion’s');
  assert.equal(acts.pasted(scene, 1, 1, acts.copied(scene, only(1, 0), 'ares'), 'ares').scene.rows[1].steps[2].side, true);
  assert.equal(acts.copied(scene, { rows: [1] }), null);
});

test('a whole row lands one square to the right, in front of all', () => {
  const scene = freeze(sceneWith(thing([{ at: [4, 2] }, { gone: true, ms: 100 }], { from: { id: 'b', mark: 'x' } }), own({}))), got = acts.pasted(scene, 1, 0, acts.copied(scene, { rows: [0, 1] }));
  assert.deepEqual([got.rows, did(got).rows[2].steps[0].at, got.scene.rows[2].from, got.scene.rows.length], [[2], [5, 2], { id: 'b', mark: 'x' }, 3]);
});

test('a ready movement goes in after the chosen picture, from where it stands there, the way it looks', () => {
  const made = { view: 'side', on: { palette: { B: '#c47a3f' }, art: ['BB', 'BB'] }, colors: { q: '#C47A3F', a: '#ffffff' }, follows: { q: 'B' }, back: true, pictures: [['qa', 100], ['aq', 150], ['qq', 100]].map(([row, ms]) => ({ art: [row], ms, head: { cols: [0, 1], top: 0 } })) };
  const scene = freeze(sceneWith(own({ at: [3, 7], side: true, left: true, sit: true }, { at: [9, 0] }))), got = acts.movement(scene, 0, made), [row] = did(got).rows;
  assert.deepEqual([got.steps, row.steps.slice(1, 5).map(({ pic, ms }) => [pic, ms])], [[1, 2, 3, 4], [[0, 100], [1, 150], [2, 100], [1, 150]]]);
  assert.deepEqual(row.steps[1], { at: [3, 7], left: true, ms: 100, pic: 0, side: true });
  assert.deepEqual(row.steps[5], scene.rows[0].steps[1]);
  assert.equal(did(acts.movement(got.scene, 0, made)).rows[0].side.pictures.length, 3, 'a second time it’s the same drawings');
});

test('a picture that follows one color more of the companion than the others still belongs with them', () => {
  const made = (palette, follows, row = 'QQ') => ({ view: 'front', on: { palette, art: ['BB', 'BB'] }, colors: { Q: '#c47a3f', a: '#ffffff' }, follows, pictures: [{ art: [row], ms: 100 }] }), scene = freeze(sceneWith(own({})));
  const first = did(acts.movement(scene, 0, made({ B: '#c47a3f' }, { Q: 'B' }))), both = did(acts.movement(first, 0, made({ B: '#c47a3f', W: '#ffffff' }, { Q: 'B', a: 'W' }, 'Qa'))), { front } = both.rows[0];
  assert.deepEqual([front.on.palette, front.follows, front.pictures.length], [{ B: '#c47a3f', W: '#ffffff' }, { Q: 'B', a: 'W' }, 2]);
  assert.equal(acts.movement(first, 0, made({ B: '#000000' }, { Q: 'B' })).no, 'drawn', 'one made on another drawing doesn’t');
});

test('somebody who stands on a block that goes up and down stands on it all the time, and comes down in each picture', () => {
  const scene = freeze(sceneWith(thing([{ at: [0, 0] }, { at: [0, 9] }, { at: [0, 0] }]), own({ at: [0, 7] }, { at: [0, 16] }, { at: [0, 7] })));
  assert.deepEqual(ups(did(acts.takenAway(scene, [0])), 0), [0, 0, 0]);
  // On another one that goes up with him he stays as he is, and comes down with that when what is under it goes.
  const lift = freeze(sceneWith(thing([{ at: [0, 0] }], { w: 30, h: 4 }), thing([{ at: [0, 4] }, { at: [0, 12] }, { at: [0, 4] }]), own({ at: [0, 11] }, { at: [0, 19] }, { at: [0, 11] })));
  const next = did(acts.takenAway(lift, [0]));
  assert.deepEqual([ups(next, 0), ups(next, 1)], [[0, 8, 0], [7, 15, 7]]);
});

test('a thing that is shown late isn’t there before', () => {
  const lamp = (...steps) => thing(steps, { w: 1, h: 1 }), there = (scene, at) => [0, 500, 999, 1000, 1300].filter(ms => !placeAt(scene.rows[at], ms).gone), shown = (lamp, ...ms) => did(acts.gone(freeze(sceneWith(own(...ms.map(one => ({ ms: one }))), lamp)), 1, only(0, 1), true));
  // Its row is over long before, just before, or ends so soon after that there's no room for a picture.
  for (const ms of [200, 960, 1000, 1040, 1400]) {
    const next = shown(lamp({ gone: true, ms }), 1000, 400);
    assert.deepEqual([there(next, 1), roundOf(next)], [[1000, 1300], 1400], `hidden for ${ms} ms`);
  }
  // The next one begins that much earlier then, and the rest of the row keeps its times.
  const next = shown(lamp({ gone: true, ms: 1040 }, { gone: true, ms: 200 }, { at: [3, 0], ms: 160 }), 1000, 400);
  assert.deepEqual(next.rows[1].steps.map(({ ms, gone }) => [ms, !!gone]), [[1000, true], [240, false], [160, false]]);
});

test('who loses its seat sits only where there is another one: on a plain block it stands', () => {
  const block = (more = {}) => thing([{ at: [0, 0] }], { w: 5, h: 2, ...more }), bench = thing([{ at: [0, 3] }], { w: 5, h: 2, places: { sit: [2, 0] } }), sits = own({ at: [0, 5], sit: true }), last = scene => did(acts.takenAway(freeze(scene), [1])).rows.at(-1).steps[0];
  assert.deepEqual(last(sceneWith(block(), bench, sits)), { ms: 200, at: [0, 2] });
  assert.deepEqual(last(sceneWith(block({ places: { sit: [2, 0] } }), bench, sits)), { ms: 200, at: [0, 2], sit: true }, 'on another bench it sits');
  assert.deepEqual(last(sceneWith(block({ places: { sit: [0, 0] } }), bench, sits)), { ms: 200, at: [0, 2] }, 'not beside its seat');
  // What it sits on comes down with it: it goes on sitting there, on a plain one, too.
  assert.deepEqual(last(sceneWith(block({ w: 9 }), thing([{ at: [0, 2] }], { w: 5, h: 2 }), thing([{ at: [0, 4] }], { w: 5, h: 2 }), own({ at: [0, 6], sit: true }))), { ms: 200, at: [0, 4], sit: true });
});

test('what stands and what is caught goes by what is painted, not by the empty paper around it', () => {
  const ball = thing([{ at: [0, 20] }], { w: 3, h: 3 }), wide = { ...ball, pictures: [{ art: ['.......', '..aaa..', '..aaa..', '..aaa..', '.......', '.......'] }] }, block = thing([{ at: [0, 0] }]);
  const scene = freeze(sceneWith(own({ at: [40, 0] }), block, wide)), got = acts.snapped(scene, 2, 0, [0, 6]);
  assert.deepEqual([got.at, got.place, got.on], [[0, 5], 'top', 1], 'two empty rows under it reach into the block');
  const stands = freeze(did(acts.moved(scene, [2], only(2, 0), [0, -15])));
  assert.deepEqual(did(acts.takenAway(stands, [1])).rows[1].steps[0].at, [0, -2], 'and it comes down to the ground with what is painted');
  // Only the top row of a high paper: that goes as far below the ground as it can.
  const high = { ...ball, pictures: [{ art: ['aaa', ...Array(15).fill('...')] }], steps: [{ ms: 200, pic: 0, at: [0, -1] }] };
  assert.deepEqual(did(acts.takenAway(freeze(sceneWith(own({ at: [40, 0] }), thing([{ at: [0, 0] }], { h: 14 }), high)), [1])).rows[1].steps[0].at, [0, -8]);
});

// ---------- by chance ----------

const RUNS = Number(process.env.RUNS ?? 60), ACTS = 200;
const OBJECTS = [{ id: 'bench', name: 'Bench', colors: COLORS, pictures: [{ art: block(20, 9) }], places: BENCH.places }, { id: 'ball', name: 'Ball', colors: { z: '#ffffff' }, pictures: [{ art: ['.z.', 'zzz', '.z.'] }] }, { id: 'kite', name: 'Kite', colors: { a: '#ffffff' }, pictures: [{ art: ['.aa', 'aa.', ...Array(18).fill('...')] }] },
  { id: 'candle', name: 'Candle', colors: { a: '#f4e3b2', b: '#ff9b3d' }, pictures: [{ art: ['.b.', '.a.'], ms: 200 }, { art: ['..b', '.a.'], ms: 130 }] }];
test('the objects of these tests are right', () => { for (const object of OBJECTS) assert.ok(objectParts({ format: 'companion-object', version: 1, for: 'everyone', object: { ...object, id: ID } })); });

test(`${RUNS} runs of ${ACTS} actions by chance: the file is right after each, nothing throws, and what isn’t done changes nothing`, () => {
  for (let run = 0; run < RUNS; run++) {
    const random = randomFrom(seedOf(`acts ${run}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[whole(0, list.length - 1)];
    let scene = freeze(run % 2 ? madeUpScene(run).scene : sceneWith(own({}))), piece = null;
    if (!isRight(scene)) continue;
    const names = {};
    for (let k = 0; k < ACTS; k++) {
      const { rows } = scene, n = whole(0, rows.length - 1), i = whole(0, rows[n].steps.length - 1), some = rows.map((_, at) => at).filter(() => random() < 0.4), its = rows[n].steps.map((_, at) => at).filter(at => at === i || random() < 0.2), when = random() < 0.2 ? 'all' : { row: n, steps: its }, by = () => whole(-9, 9), edge = () => whole(0, 2), other = whole(0, rows.length - 1), self = acts.selfIn(scene), its0 = whole(0, rows[self].steps.length - 1);
      const all = {
        added: () => acts.added(scene, one(OBJECTS), random() < 0.2 ? [whole(-99, 99), whole(-20, 180)] : [by(), 0]), moved: () => acts.moved(scene, some, when, random() < 0.1 ? [whole(-199, 199), whole(-199, 199)] : [by(), by()]), nextPicture: () => acts.nextPicture(scene, n, i), duplicated: () => acts.duplicated(scene, n, i),
        removed: () => acts.removed(scene, n, its), shifted: () => acts.shifted(scene, n, i, whole(-1, 9)), lasts: () => acts.lasts(scene, n, its, whole(0, 900)), rounds: () => acts.rounds(scene, whole(0, 6)), ordered: () => acts.ordered(scene, some, one(['front', 'back'])),
        plane: () => acts.plane(scene, some, when, one(['front', 'behind', null])), takenAway: () => (random() < 0.3 ? acts.takenAway(scene, some) : { scene }), turned: () => acts.turned(scene, when, one(['left', 'right', 'front'])), gone: () => acts.gone(scene, other, when, random() < 0.6),
        onlyFirst: () => acts.onlyFirst(scene, n), seated: () => acts.seated(scene, its0, random() < 0.5), apart: () => acts.apart(scene, its0), grown: () => acts.grown(scene, n, i, { left: edge(), top: edge(), right: edge(), bottom: edge() }, { under: { front: 1 } }),
        copied: () => { piece = acts.copied(scene, random() < 0.3 ? { rows: some } : { row: n, steps: its }, 'ares') ?? piece; return { scene }; }, pasted: () => (piece ? acts.pasted(scene, n, i, piece, 'ares') : { scene }),
        snapped: () => { const at = [by(), by()], got = acts.snapped(scene, n, i, at, some); if (got) assert.ok(Math.hypot(got.at[0] - at[0], got.at[1] - at[1]) <= 3.001 && got.on !== n && !some.includes(got.on)); return { scene }; },
      }, name = one(Object.keys(all)), got = all[name](), what = `run ${run}, action ${k}: ${name}`;
      if (got.no) assert.equal(got.scene, scene, what); else if (got.scene !== scene) { names[name] = true; assert.ok(isRight(got.scene), what); }
      // What is pasted never shares its drawing with one from before.
      if (name === 'pasted' && got.steps) { const { steps } = got.scene.rows[n], drawn = i => (steps[i].pic === undefined ? null : `${!!steps[i].side} ${steps[i].pic}`), before = new Set(steps.map((_, i) => i).filter(i => !got.steps.includes(i)).map(drawn)); if (got.note !== 'place') for (const i of got.steps) assert.ok(drawn(i) === null || !before.has(drawn(i)), what); }
      if (name === 'grown' && !got.no) for (const [at, row] of got.scene.rows.entries()) assert.equal(row.steps.length, rows[at].steps.length);
      scene = freeze(got.scene);
    }
  }
});

test('each action is quick on the largest scene there can be', { skip: process.env.CI ? 'only where nothing else runs' : false }, () => {
  const { scene } = fullScene(), self = acts.selfIn(scene);
  acts.bytesOf(scene);
  const quick = { moved: () => acts.moved(scene, scene.rows.map((_, n) => n), 'all', [1, 0]), takenAway: () => acts.takenAway(scene, [3, 7]), lasts: () => acts.lasts(scene, 4, [2], 900), removed: () => acts.removed(scene, 5, [3]), ordered: () => acts.ordered(scene, [2], 'front'), snapped: () => acts.snapped(scene, self, 3, [1, 60]), grown: () => acts.grown(scene, 6, 2, { left: 1 }) };
  for (const [name, does] of Object.entries(quick)) {
    does();
    const times = Array.from({ length: 10 }, () => { const from = performance.now(); does(); return performance.now() - from; });
    console.log(`# ${name}: ${Math.min(...times).toFixed(2)} ms ${does()?.no ?? ''}`);
    assert.ok(Math.min(...times) < 8, `${name} takes ${Math.min(...times)} ms`);
  }
});
