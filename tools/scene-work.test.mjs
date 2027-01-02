// The work of the editor for an animation with several things in it (maker/editor/scene-work.js), without a page: what somebody does who puts two on a
// bench, lets one hop or throws a ball, drawing in any picture of it, what is chosen and said, and long runs by chance with Undo and Redo.
//   node --test tools/scene-work.test.mjs
//   RUNS=2000 node --test tools/scene-work.test.mjs      so many runs by chance, of 200 actions each
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { atRest, laidFlat, standsAtRest } from '../engine/at-rest.js';
import { asDrawing } from '../engine/block.js';
import { buildCompanion } from '../engine/rig.js';
import { sceneParts, writeScene } from '../engine/scene-file.js';
import { placeAt, pointAt, roundOf } from '../engine/scene-times.js';
import { lookFor } from '../engine/skins.js';
import { createFigurePictures } from '../maker/editor/figure-pictures.js';
import * as acts from '../maker/editor/scene-acts.js';
import { createPoses } from '../maker/editor/scene-figure.js';
import { SCENE_WORDS } from '../maker/editor/scene-words.js';
import { createSceneWork } from '../maker/editor/scene-work.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { madeUpScene } from './lib/made-up-scenes.mjs';

const ID = 'my-000000000001', RED = '#ff0000', LIME = '#00ff01';
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')), load = id => read(`../companions/${id}/design.json`);
const freeze = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
const block = (w, h) => Array.from({ length: h }, () => 'a'.repeat(w));
const BENCH = freeze({ id: 'bench', name: 'Bench', colors: { a: '#8b5a2b' }, pictures: [{ art: block(20, 9) }], places: { sit: [5, 4], sit2: [14, 4] } });       // (its seat is 5 up)
const BALL = freeze({ id: 'ball', name: 'Ball', colors: { z: '#ffffff' }, pictures: [{ art: ['.z.', 'zzz', '.z.'] }] }), BLOCK = freeze({ id: 'block', name: 'Block', colors: { a: '#3e5a96' }, pictures: [{ art: block(10, 7) }] });
const CANDLE = freeze({ id: 'candle', name: 'Candle', colors: { a: '#f4e3b2', b: '#ff9b3d' }, pictures: [{ art: ['.b.', '.a.'], ms: 200 }, { art: ['..b', '.a.'], ms: 130 }] });
// The work, and what a page would do with it. kept: every state there was.
function open(id = 'ares', given = {}, how = {}) {
  const design = load(id), kept = [], work = createSceneWork({ design, id: ID, name: 'Up', ...given }, { kept: about => kept.push(freeze(about)), ...how });
  return { work, kept, design, self: () => work.now().rows[acts.selfIn(work.now())], said: () => work.state().message?.key, pull(by, options, from = [0, 0]) { work.down(from, options); work.move([[from[0] + by[0], from[1] + by[1]]]); work.up(); } };
}
const isRight = about => !!sceneParts(JSON.parse(writeScene({ for: 'ares', scene: acts.plain(about) })));
const rounded = v => Math.round(v * 1000 + 0.01) / 1000 + 0;
// The colors of everything at a moment, by where it is: a square of a drawing by its middle.
function squaresOf(design, about, ms, rows = about.rows) {
  const drawing = asDrawing(design), figures = createFigurePictures(drawing), poses = createPoses(drawing, figures), seen = new Map();
  for (const row of rows) {
    const { step: i, gone, at, turn, size } = placeAt(row, ms), step = row.steps[i], self = acts.isSelf(row), view = acts.viewIn(step);
    if (gone) continue;
    const own = self && step.pic === undefined ? poses.drawn(step) : null, sheet = own ? own.made : self ? row[view] : row, { art } = own ? own.made.drawing : sheet.pictures[step.pic];
    const how = { w: art[0].length, h: art.length, at: own ? own.at : at, turn, size, by: step.by, self, under: self ? poses.how.under[view] : 0, mirrored: self && !!step.left && (view === 'side' || poses.how.faces === 'right') };
    art.forEach((line, r) => [...line].forEach((ch, c) => { if (ch !== '.') seen.set(pointAt(c + 0.5, art.length - r - 0.5, how).map(rounded).join(), sheet.colors[ch].slice(0, 7).toLowerCase()); }));
  }
  return seen;
}

// ---------- opened, and what comes out ----------

for (const name of ['bench', 'up-on-a-block', 'tower', 'ball']) test(`${name}: opened and not changed it’s kept just as it was`, () => {
  const file = freeze(read(`./scenes/${name}.scene.json`)), { work, kept } = open(file.for, { scene: file.scene }), { out, problem } = work.result();
  assert.equal(problem, null);
  assert.equal(writeScene(out), writeScene(file));
  // Choosing, looking and trying out the tools isn't a change.
  file.scene.rows.forEach((row, n) => { work.take(n); row.steps.forEach((_, i) => { work.show(n, i); work.picture(); work.cans(); work.rows(); work.tool('pencil'); work.tool('move'); }); });
  work.everything();
  assert.deepEqual([work.now() === file.scene, kept.length, work.can('undo')], [true, 0, 'nothing.undo']);
});

test('a new one: the companion stands there in one picture, which isn’t an animation yet', () => {
  const { work, said, self } = open();
  assert.deepEqual([work.state().tool, work.state().rows, work.result().problem, self().steps], ['move', [0], 'still', [{ ms: 400 }]]);
  assert.equal(work.can('play'), 'one'); assert.equal(work.can('delete'), 'no.self');
  work.delete(); assert.equal(said(), 'no.self');
  work.next(); assert.deepEqual([self().steps.length, work.state().step, work.result().problem], [2, 1, null]);
  work.delete(); assert.deepEqual([self().steps.length, said()], [1, 'deleted.picture']);
});

// ---------- put on something, held and kept ----------

test('one on a bench: put there and pulled onto it, it sits, and can be kept at once', () => {
  const { work, said, self, pull } = open();
  work.add(BENCH); assert.deepEqual([work.state().rows, work.now().rows[1].steps], [[1], [{ ms: 400, pic: 0, at: [16, 0] }]]);
  work.take(0); pull([12, 6]);
  assert.deepEqual(self().steps, [{ ms: 400, at: [11, 5], sit: true }]);
  const { problem, advice, out } = work.result();
  assert.deepEqual([problem, advice, out.scene.rows.length], [null, { key: 'one' }, 2], 'one picture of two that stand still can be kept: it says what else there is');
  // Pulled off it, it stands; pulled freely nothing catches it.
  pull([-30, 0]); assert.deepEqual(self().steps, [{ ms: 400, at: [-19, 5] }]);
  work.undo(); work.undo(); pull([12, 9], { free: true }); assert.deepEqual(self().steps, [{ ms: 400, at: [12, 9] }]);
  assert.equal(said(), undefined);
});

test('the bench goes, and who sat on it comes down in every picture; a hop then goes in where one is, and is moved alone', () => {
  const { work, said, self, pull } = open();
  work.add(BENCH); work.take(0); pull([12, 6]); work.next(); work.next();
  work.take(1); work.delete();
  assert.deepEqual([said(), work.now().rows.length, work.state().rows, self().steps.map(({ at, sit }) => [at, sit])], ['deleted.down', 1, [0], Array(3).fill([[11, 0], undefined])]);
  work.show(0, 0);
  const before = self().steps, hop = work.movements().find(({ id }) => id === 'hop');
  assert.deepEqual(hop, { id: 'hop', view: 'front', can: true });
  work.movement('hop');
  const { steps } = work.state(), all = self().steps;
  assert.ok(steps.length > 2 && steps[0] === 1 && all.length === before.length + steps.length, 'after the chosen picture, not at the end');
  assert.deepEqual(all.at(-1), before.at(-1));
  assert.ok(all.every(({ at }) => at[0] === 11 && at[1] === 0), 'from where it stands');
  work.show(0, 2); pull([0, 4]); assert.deepEqual(self().steps.map(({ at }) => at[1]), all.map((_, i) => (i === 2 ? 4 : 0)), 'only the chosen picture');
  assert.equal(work.now().name, 'Up', 'and it keeps its name');
});

test('every ready movement can be put in, from the front and from the side, and more than one', () => {
  for (const id of ['ares', 'bit', 'cat', 'clawd', 'ghost', 'snail', 'goldfish']) for (const way of ['front', 'right']) {
    const { work, self, said } = open(id);
    work.face(way); const all = work.movements(), { length } = all;
    assert.ok(length > 1 && all.every(({ can, view }) => can === true && view === (way === 'front' ? 'front' : 'side')) && work.can('movement') === true, `${id}, ${way}`);
    for (const { id: which } of all) {
      const before = self().steps.length; work.movement(which); const what = `${id}, ${way}: ${which}`;
      if (said()?.startsWith('no.')) { assert.ok(['no.pictures', 'no.steps'].includes(said()), what); assert.equal(self().steps.length, before, what); continue; }
      assert.ok(self().steps.length > before + 1 && isRight(work.now()), what);
      assert.equal(work.result().problem, null, what);
    }
    work.movement('nonsense'); assert.equal(said(), 'no.movement');
  }
});

test('Delete with a picture chosen deletes that one, with a thing chosen the thing', () => {
  const { work, said, self } = open();
  work.add(BALL); work.next(); work.next();
  assert.deepEqual([work.now().rows[1].steps.length, self().steps.length], [3, 1]);
  work.show(1, 1); work.delete(); assert.deepEqual([work.now().rows[1].steps.length, said()], [2, 'deleted.picture']);
  work.take(1); work.delete(); assert.deepEqual([work.now().rows.length, said()], [1, 'deleted.thing']);
  work.undo(); assert.deepEqual([work.now().rows.length, work.state().rows], [2, [1]]);
  work.show(1, 0); work.show(1, 1, true); assert.deepEqual(work.state().steps, [0, 1]);
  work.delete(); assert.deepEqual([work.now().rows.length, said()], [1, 'deleted.thing'], 'all its pictures are the thing');
});

test('a ball that is thrown: its places and times over to the other one, and both moved at once', () => {
  const { work, said, self, pull } = open();
  work.add(BALL, [10, 8]); work.last(100); work.next(); pull([6, 4]); work.next(); pull([6, -9]);
  assert.deepEqual(work.now().rows[1].steps.map(({ at, ms }) => [at, ms]), [[[10, 8], 100], [[16, 12], 100], [[22, 3], 100]]);
  work.show(1, 0); work.show(1, 2, true); work.copy(); assert.equal(said(), 'copied.pictures');
  work.take(0); work.paste();
  assert.deepEqual([said(), self().steps.slice(1).map(({ at, ms, pic }) => [at, ms, pic])], ['pasted.place', [[[0, 0], 100, undefined], [[6, 4], 100, undefined], [[12, -5], 100, undefined]]]);
  work.take(1); work.take(0, true); assert.deepEqual([work.state().rows, work.state().row], [[1, 0], 0]);
  const before = work.now(); pull([1, 2], { all: true, free: true });
  for (const [n, row] of work.now().rows.entries()) assert.deepEqual(row.steps.map(({ at }) => at), before.rows[n].steps.map(({ at = [0, 0] }) => [at[0] + 1, at[1] + 2]));
  assert.equal(work.can('hide'), 'no.several'); work.there(false); assert.equal(said(), 'no.several');
});

test('blocks on top of each other: a pulled one is caught by the one below, and a copy never lies exactly on it', () => {
  const { work, pull } = open(), tops = () => work.now().rows.slice(1).map(({ steps }) => steps[0].at);
  work.add(BLOCK, [20, 0]); work.duplicate(); assert.deepEqual(tops(), [[20, 0], [21, 0]]);
  pull([1, 8]); assert.equal(tops()[1][1], 7);
  work.duplicate(); work.duplicate(); assert.equal(new Set(tops().map(String)).size, 4);
  work.take(0); pull([20, 15]); assert.deepEqual([work.now().rows[0].steps[0].at[1], work.now().rows[0].steps[0].sit], [14, undefined], 'it stands on top');
  work.take(1); work.delete(); assert.equal(work.now().rows[0].steps[0].at[1], 7, 'the tower comes down with who stands on it');
});

test('one that has several pictures runs through them, or shows only the first', () => {
  const { work, said } = open();
  work.last(600); work.add(CANDLE); assert.deepEqual([said(), work.now().rows[1].steps.map(({ pic, ms }) => [pic, ms])], [undefined, [[0, 200], [1, 130], [0, 270]]]);
  work.first(); assert.deepEqual(work.now().rows[1].steps.map(({ pic, ms }) => [pic, ms]), [[0, 600]]);
  assert.equal(work.can('first'), 'no.nothing');
  const other = open(); other.work.last(200); other.work.add(CANDLE); assert.deepEqual([other.said(), roundOf(other.work.now())], ['added.longer', 330]);
});

// ---------- what is chosen, and what is said ----------

test('a step for Undo brings back what was chosen, also when the row is gone', () => {
  const { work } = open();
  work.add(BENCH); work.add(BALL); work.order('back'); assert.deepEqual([work.state().rows, work.now().rows.map(({ name }) => name)], [[1], [undefined, 'Ball', 'Bench']]);
  work.undo(); assert.deepEqual(work.state().rows, [2]); work.undo(); assert.deepEqual(work.state().rows, [1]); work.undo(); assert.deepEqual(work.state().rows, [0]);
  assert.equal(work.now(), work.opening);
  work.redo(); work.redo(); work.redo(); assert.deepEqual([work.state().rows, work.can('redo')], [[1], 'nothing.redo']);
});

test('a thing somebody takes shows what it shows at that time, and from then on it’s there or not', () => {
  const { work } = open(), steps = () => work.now().rows[1].steps.map(({ ms, gone, at }) => [ms, gone ? 'gone' : at[0]]);
  work.last(300); work.next(); work.next(); work.add(BALL, [9, 0]);
  work.there(false, { all: true }); assert.deepEqual(steps(), [[900, 'gone']]);
  assert.equal(work.picture(), null); assert.equal(work.can('draw'), 'no.gone'); work.tool('pencil'); assert.deepEqual([work.state().tool, work.state().message.key], ['move', 'no.gone']);
  work.show(0, 1); work.take(1); work.there(true); assert.deepEqual([steps(), work.state().step], [[[300, 'gone'], [600, 0]], 1], 'where nobody has said it, on the ground in the middle');
  work.show(0, 2); work.take(1); assert.equal(work.state().step, 1);
  assert.deepEqual(work.rows()[0].steps.map(({ now }) => now), [false, true, false]);
});

test('taking hold of one of several moves them all, and without a pull it’s chosen alone', () => {
  const { work } = open();
  work.add(BENCH, [20, 0]); work.add(BALL, [40, 0]); work.everything(); assert.deepEqual([work.state().rows, work.state().row], [[1, 2], 2]);
  work.hold(1); work.down([20, 3]); work.move([[21, 3]]); work.up(); assert.deepEqual([work.now().rows.map(({ steps }) => steps[0].at?.[0]), work.state().rows], [[undefined, 21, 41], [1, 2]]);
  work.hold(1); work.down([20, 3]); work.up(); assert.deepEqual(work.state().rows, [1]);
  assert.deepEqual(work.at([21, 2]), [1]); assert.deepEqual(work.at([70, 40]), []);
});

test('the arrow keys: a square at a time, several presses are one step for Undo, and at the edge it says so', () => {
  const { work, said, self } = open();
  work.nudge([1, 0]); work.nudge([1, 0]); work.nudge([0, -1]); work.end(); assert.deepEqual(self().steps[0].at, [2, 1]);
  work.undo(); assert.equal(work.now(), work.opening);
  for (let i = 0; i < 90; i++) work.nudge([-1, 0]);
  assert.equal(said(), 'no.far'); work.nudge([1, 0]); work.end(); assert.equal(self().steps[0].at[0], -79, 'and the next press the other way counts');
});

test('times: too short and too long is put right and said, and how often it can run', () => {
  const { work, said, self } = open();
  work.last(20); assert.deepEqual([self().steps[0].ms, said()], [80, 'time.least']);
  work.last(99999); assert.deepEqual([self().steps[0].ms, said()], [20000, 'time.most']);
  assert.deepEqual(work.round(), { ms: 20000, times: 1, most: 1 });
  work.last(5000); work.often(4); assert.deepEqual(work.round(), { ms: 5000, times: 4, most: 4 });
  work.last(6000); assert.deepEqual([said(), self().steps[0].ms], ['no.time', 5000]);
});

test('its name, and that of a thing: typing is one step for each, and an empty one stays as it was', () => {
  const { work, kept } = open();
  work.add(BENCH); work.typing('S'); work.typing('Seat', 1); work.end(); assert.deepEqual([work.now().name, work.now().rows[1].name], ['S', 'Seat']);
  const { length } = kept; work.typing(' ', 1); work.end(); assert.deepEqual([work.now().rows[1].name, kept.length], ['Seat', length]);
});

// ---------- drawing ----------

test('what somebody draws on is what the rig shows: standing and seated, from both sides, square by square', () => {
  for (const id of ['ares', 'bit', 'fox', 'cat', 'clawd', 'ghost', 'goldfish', 'cactus', 'spider']) for (const side of [false, true]) for (const sit of [false, true]) {
    const design = asDrawing(load(id)), poses = createPoses(design, createFigurePictures(design)), view = side ? 'side' : 'front', what = `${id}, ${view}, ${sit ? 'seated' : 'standing'}`, step = { ms: 200, at: [0, 0], ...(side && { side }), ...(sit && { sit }) }, got = poses.has(view) ? poses.drawn(step) : null;
    if (!got) { assert.equal(poses.has(view), false, what); continue; }
    const rest = standsAtRest(design, view), rig = sit ? buildCompanion(rest.design, { ...rest.pose, sit: true }, 0) : atRest(design, view).rig, seen = [...laidFlat(rig, lookFor(design)).values()].map(({ c, r, color }) => [[c + 0.5, -r - 0.5].join(), color.toLowerCase()]);
    assert.deepEqual([...squaresOf(design, { rows: [{ is: 'self', steps: [step] }] }, 0)].sort(), seen.sort(), what);
  }
});

test('drawing on the companion: only this picture becomes a drawing, and every square stays where it was', () => {
  for (const id of ['ares', 'bit', 'fox', 'clawd']) for (const sit of [false, true]) for (const more of [{}, { left: true, turn: 1.5, size: 1.25 }]) {
    const scene = freeze({ id: ID, name: 'A', as: 'idle', times: 1, rows: [{ is: 'self', steps: [{ ms: 200, at: [3, 4], ...(sit && { sit }), ...more }, { ms: 200, at: [3, 4], ...(sit && { sit }) }] }] });
    const { work, design, self } = open(id, { scene }), before = squaresOf(design, scene, 0), what = `${id}, ${sit ? 'seated' : 'standing'}, ${JSON.stringify(more)}`;
    work.tool('pencil'); const grid = work.picture();
    assert.equal(grid.own, true, what);
    work.choose(RED); work.down([-2, 3]); work.up();
    const after = squaresOf(design, work.now(), 0), others = [...after].filter(([at, color]) => before.get(at) !== color), missing = [...before.keys()].filter(at => !after.has(at));
    assert.deepEqual([others.map(([, color]) => color), missing], [[RED], []], what);
    assert.deepEqual([self().steps[0].pic, self().steps[1]], [0, scene.rows[0].steps[1]], what);
    assert.ok(isRight(work.now()), what);
    work.undo(); assert.equal(work.now(), scene, what);
  }
});

test('a thing’s drawing changes in every picture that shows it, and grows on all sides without anything moving', () => {
  const { work, design } = open(), drawn = () => work.now().rows[1].pictures[0].art;
  work.add(BLOCK, [20, 5]); work.next(); work.tool('pencil'); work.choose(LIME);
  for (const square of [[-3, 2], [0, -4], [18, 0], [6, 14]]) {
    const before = squaresOf(design, work.now(), 0, [work.now().rows[1]]), [c, r] = square, first = work.now().rows[1].steps[0], size = [drawn()[0].length, drawn().length];
    const where = pointAt(c + 0.5, size[1] - r - 0.5, { w: size[0], h: size[1], at: first.at }).map(rounded).join();
    work.down(square); work.up();
    for (const ms of [0, 500]) assert.deepEqual([...squaresOf(design, work.now(), ms, [work.now().rows[1]])].sort(), [...before, [where, LIME]].sort(), String(square));
  }
  assert.deepEqual([drawn()[0].length, drawn().length, work.now().rows[1].pictures.length], [19, 15, 1]);
  // Beside what a drawing can be nothing comes, and it says so.
  work.press([90, 2]); assert.equal(work.state().message ?? null, null, 'outside of the grid there is nothing');
  work.down([-20, 0]); work.move([[35, 0]]); work.up();
  assert.deepEqual([work.state().message.key, drawn()[0].length <= 48, drawn().length], ['no.paper', true, 15]);
});

test('something new to draw: an empty paper, which has to have a square before it can be kept', () => {
  const { work } = open();
  work.draw(); assert.deepEqual([work.state().tool, work.state().row, work.result().problem, work.result().empty], ['pencil', 1, 'empty', [{ row: 1, pic: 0 }]]);
  work.choose(RED); work.press([3, 3]); assert.deepEqual([work.result().problem, Object.values(work.now().rows[1].colors)], [null, [RED]]);
  work.chooser(RED); work.mix(LIME); work.end(); assert.deepEqual(Object.values(work.now().rows[1].colors), [LIME]);
  work.tool('fill'); work.choose(RED); work.press([3, 3]); assert.equal(work.colorAt([3, 3]), RED);
});

test('selected squares are moved within the drawing, copied and pasted into another one', () => {
  const clipboard = { piece: null, steps: null }, { work, design } = open('ares', {}, { clipboard });
  work.add(BLOCK, [20, 0]); work.tool('select'); work.down([0, 0]); work.move([[9, 6]]); work.up(); assert.deepEqual(work.selected(), [0, 0, 9, 6]);
  work.copySquares(); assert.deepEqual([clipboard.piece.at, clipboard.piece.size], [[0, 0], [10, 7]]);
  work.take(0); work.next(); work.tool('select'); const before = squaresOf(design, work.now(), 500, [work.now().rows[0]]);
  work.paste(); assert.deepEqual(work.selected(), [0, 0, 9, 6], 'where it was, counted from the upper left corner of the drawing'); work.confirm(); work.end();
  const after = squaresOf(design, work.now(), 500, [work.now().rows[0]]), others = [...after].filter(([at, color]) => before.get(at) !== color);
  assert.ok(others.length > 20 && others.every(([, color]) => color === '#3e5a96'), `${others.length}`);
  assert.ok(isRight(work.now()));
});

test('what is selected stays selected where the drawing has grown for it, on whichever side', () => {
  for (const [by, box, size] of [[[4, 0], [12, 2, 13, 3], [14, 7]], [[0, 9], [8, 11, 9, 12], [10, 13]], [[-12, 0], [0, 2, 1, 3], [14, 7]], [[0, -6], [8, 0, 9, 1], [10, 11]]]) {
    const { work, design } = open('ares', {}, { clipboard: { piece: null, steps: null } }), art = () => work.now().rows[1].pictures[0].art, grid = () => { const { w, h } = work.picture(); return [w, h]; };
    work.add(BLOCK, [20, 0]); work.tool('select'); work.down([8, 2]); work.move([[9.5, 3.5]]); work.up(); assert.deepEqual(work.selected(), [8, 2, 9, 3]);
    const first = grid(), before = squaresOf(design, work.now(), 0);
    work.down([8, 2]); work.move([[8 + by[0], 2 + by[1]]]); work.up(); work.end();
    assert.deepEqual([work.selected(), [art()[0].length, art().length], grid()], [box, size, first], `${by}: the grid is as it was`);
    // And back again: everything is where it was, on more paper.
    work.down([box[0], box[1]]); work.move([[box[0] - by[0], box[1] - by[1]]]); work.up(); work.end();
    assert.deepEqual([...squaresOf(design, work.now(), 0)].sort(), [...before].sort(), String(by));
    // What still floats out there is cut: only that is gone.
    const [c, r] = work.selected(); work.down([c, r]); work.move([[c + by[0], r + by[1]]]); work.up(); work.copySquares(true);
    assert.equal(squaresOf(design, work.now(), 0).size, before.size - 4, `${by}: cut`);
  }
});

test('both halves at once stay the same halves, also when one side of the drawing has grown', () => {
  const { work } = open(), red = () => work.now().rows[1].pictures[0].art.flatMap((row, r) => [...row].flatMap((ch, c) => (work.now().rows[1].colors[ch] === RED ? [[c, r]] : [])));
  work.add(BLOCK, [20, 0]); work.tool('pencil'); work.choose(LIME); work.press([12, 0]); work.mirror(); work.choose(RED); work.press([1, 1]);
  assert.deepEqual(red(), [[1, 1], [8, 1]]);
});

test('turned, sized, gliding, with joints: what is done elsewhere leaves that as it is', () => {
  const how = { turn: 0.5, size: 1.5, glide: 'soft' }, scene = freeze({ id: ID, name: 'A', as: 'idle', times: 1, rows: [{ is: 'self', uses: { front: { armR: [3, 5, 1] } }, steps: [{ ms: 200, at: [0, 0], ...how, joints: { armR: 1 } }, { ms: 200, at: [4, 4], turn: 0.25 }] }, { is: 'thing', name: 'Ball', colors: BALL.colors, pictures: BALL.pictures, steps: [{ ms: 200, pic: 0, at: [9, 0], ...how }, { ms: 200, pic: 0, at: [12, 0] }] }] });
  if (!isRight(scene)) assert.fail('the test’s own scene');
  const { work, pull } = open('ares', { scene });
  for (const n of [0, 1]) { work.show(n, 0); pull([1, 1], { free: true }); work.plane('front'); work.last(150); work.next(); work.show(n, 0); }
  for (const row of work.now().rows) assert.deepEqual([row.steps[0].turn, row.steps[0].size, row.steps[0].glide], [0.5, 1.5, 'soft']);
  assert.deepEqual([work.now().rows[0].steps[0].joints, work.now().rows[0].uses], [{ armR: 1 }, scene.rows[0].uses]);
  // Drawing takes its joints, and that is said before.
  work.show(0, 0); assert.deepEqual([work.picture().loses, work.result().problem], ['joints', null]);
  work.tool('pencil'); work.choose(RED); work.press([3, 3]); assert.deepEqual([work.now().rows[0].steps[0].joints, work.picture().loses, work.picture().own], [undefined, null, false]);
});

// ---------- small things on small drawings ----------

const own = (...steps) => ({ is: 'self', steps: steps.length ? steps : [{ ms: 400 }] }), shown = (pic = 0, at = [0, 0], more = {}) => ({ ms: 400, pic, at, ...more });
const thing = (name, art, steps = [shown()], more = {}) => ({ is: 'thing', name, colors: { a: '#ff0000', b: '#00ff00' }, pictures: art.map(one => ({ art: one })), steps, ...more });
const sceneOfRows = (...rows) => ({ id: ID, name: 'Test', as: 'idle', times: 1, rows }), openRows = (rows, clipboard) => open('ares', { scene: freeze(sceneOfRows(...rows)) }, clipboard && { clipboard });

test('a pasted piece that still floats is taken hold of again: what lies under it stays, and it’s one step for Undo', () => {
  const clipboard = { piece: { at: [0, 0], size: [1, 1], cells: [[0, 0, '#0000ff', 'c']] }, steps: null }, { work, kept } = openRows([own(), thing('Block', [['aaa']])], clipboard), row = () => [0, 1, 2].map(c => work.colorAt([c, 0]));
  work.show(1, 0); work.tool('select'); work.paste();
  work.down([0, 0]); work.move([[2, 0]]); work.up(); work.end();
  assert.deepEqual([row(), kept.length], [[RED, RED, '#0000ff'], 1]);
  work.undo(); assert.deepEqual([row(), work.now() === work.opening], [[RED, RED, RED], true]);
});

test('a pasted picture is painted by itself: none from before changes, whatever they look like', () => {
  const { work } = openRows([own(), thing('Source', [['aa']]), thing('Target', [['aa']])], { piece: null, steps: null });
  const seen = () => { const row = work.now().rows[2]; return row.steps.map(({ pic }) => [...row.pictures[pic].art[0]].map(ch => row.colors[ch])); };
  work.show(1, 0); work.copy(); work.show(2, 0); work.paste(); work.choose('#00ff00'); work.press([0, 0]);
  assert.deepEqual([work.now().rows[2].steps.map(({ pic }) => pic), seen()], [[0, 1], [[RED, RED], ['#00ff00', RED]]]);
  // One of its own, too.
  work.show(2, 0); work.copy(); work.paste(); work.choose('#0000ff'); work.press([1, 0]);
  assert.deepEqual(seen(), [[RED, RED], [RED, '#0000ff'], ['#00ff00', RED]]);
});

test('a color in the row of colors is changed wherever it’s to be seen, also where two letters have it', () => {
  for (const to of ['#0000ff', '#00ff00']) {
    const { work } = openRows([own(), thing('Two', [['abc']], undefined, { colors: { a: RED, b: RED, c: '#00ff00' } })]);
    work.show(1, 0); work.chooser(RED); work.mix(to); work.end(); work.tool('pencil');
    assert.deepEqual([0, 1, 2].map(c => work.colorAt([c, 0])), [to, to, '#00ff00']);
  }
});

test('squares of a thing are pasted onto the companion, whatever letters they have', () => {
  const [letter, color] = Object.entries(createFigurePictures(load('ares')).standing('front').colors)[0], { work, said } = openRows([own(), thing('Swatch', [[letter]], undefined, { colors: { [letter]: color } })], { piece: null, steps: null });
  work.show(1, 0); work.tool('select'); work.down([0, 0]); work.up(); work.copySquares(); work.show(0, 0); work.paste(); work.end();
  assert.deepEqual([said(), work.colorAt([0, 0]), isRight(work.now())], [undefined, color.slice(0, 7).toLowerCase(), true]);
});

test('a thing can’t be put outside of the stage: it says so, and nothing is changed', () => {
  const { work, said } = openRows([own(), thing('A', [['a']])]);
  for (const at of [[81, 0], [-81, 0], [0, 161], [0, -9]]) { work.add(BALL, at); assert.deepEqual([said(), work.now() === work.opening, work.result().problem], ['no.far', true, null], String(at)); }
});

test('several that are pulled together say they are caught only where the one in the hand gets there', () => {
  const { work } = openRows([own(), thing('Bench', [['aaaaa']], [shown(0, [-1, 2])], { places: { sit: [2, 0] } }), thing('At the rim', [['a']], [shown(0, [-80, 0])])]);
  work.take(2); work.take(0, true); work.down([0, 0]); work.move([[-1, 3]]); assert.equal(work.caught(), null); work.up();
  assert.deepEqual(work.now().rows[0].steps[0], { ms: 400, at: [0, 3] });
  work.undo(); work.take(0); work.down([0, 0]); work.move([[-1, 3]]); assert.equal(work.caught()?.place, 'sit', 'alone it gets there'); work.up();
  assert.deepEqual(work.now().rows[0].steps[0], { ms: 400, at: [-1, 3], sit: true });
});

test('a seat whose square is erased is no seat any more, and the others stay', () => {
  const { work } = openRows([own(), thing('Bench', [['aa.']], undefined, { places: { sit: [0, 0], sit2: [1, 0], stand: [2, 0] } })]), places = () => work.now().rows[1].places;
  work.show(1, 0); work.tool('eraser'); work.press([0, 0]);
  assert.deepEqual([work.now().rows[1].pictures[0].art, places()], [['.a.'], { sit2: [1, 0], stand: [2, 0] }], 'one that never lay on a square stays, too');
  work.press([1, 0]); assert.deepEqual(places(), { stand: [2, 0] });
  work.undo(); work.undo(); assert.deepEqual(places(), { sit: [0, 0], sit2: [1, 0], stand: [2, 0] });
});

// ---------- every sentence ----------

test('whatever can be said has its sentence in both languages, with the same to fill in', () => {
  const source = ['scene-work.js', 'scene-acts.js'].map(name => readFileSync(new URL(`../maker/editor/${name}`, import.meta.url), 'utf8')), { en, de } = SCENE_WORDS;
  const reasons = [...source.join('\n').matchAll(/refused\([^;]*?, '([a-zA-Z]+)'|\bno: '([a-zA-Z]+)'|refuse\('([a-zA-Z]+)'\)/g)].map(got => `no.${got[1] ?? got[2] ?? got[3]}`), said = [...source[0].matchAll(/say\((?:[^'()]*\? )?'([a-zA-Z.]+)'/g)].map(([, one]) => one);
  assert.ok(reasons.length > 20 && said.length > 6);
  for (const one of new Set([...reasons, ...said])) assert.ok(en[one] && de[one], one);
  const fills = text => [...new Set(Object.values(typeof text === 'string' ? { text } : text).flatMap(line => line.match(/\{\w+\}/g) ?? []))].sort();
  assert.deepEqual(Object.keys(en), Object.keys(de));
  for (const one of Object.keys(en)) assert.deepEqual(fills(en[one]), fills(de[one]), one);
});

// ---------- by chance ----------

const RUNS = Number(process.env.RUNS ?? 60), ACTS = 200;
// (An empty drawing is right as long as somebody works on it. A file has to have a square in each.)
const filled = about => ({ ...about, rows: about.rows.map(row => { const full = sheet => sheet && { ...sheet, colors: Object.keys(sheet.colors).length ? sheet.colors : { a: RED }, pictures: sheet.pictures.map(one => (one.art.some(line => /[^.]/.test(line)) ? one : { ...one, art: [(Object.keys(sheet.colors)[0] ?? 'a') + one.art[0].slice(1), ...one.art.slice(1)] })) }; return acts.isSelf(row) ? { ...row, ...(row.front && { front: full(row.front) }), ...(row.side && { side: full(row.side) }) } : full(row); }) });
test('what can be done is done, and what can’t says the very reason: in any state a button can be in', () => {
  const does = { next: work => work.next(), duplicate: work => work.duplicate(), delete: work => work.delete(), deletePictures: work => work.deletePictures(), deleteThings: work => work.deleteThings(), first: work => work.first(), hide: work => work.there(false), there: work => work.there(true), left: work => work.face('left'), right: work => work.face('right'), front: work => work.face('front'),
    sit: work => work.sit(true), forward: work => work.order('front'), backward: work => work.order('back'), everything: work => work.everything(), draw: work => work.tool('pencil'), undo: work => work.undo(), redo: work => work.redo() };
  const seen = new Set();
  for (let run = 0; run < RUNS; run++) {
    const random = randomFrom(seedOf(`can ${run}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[whole(0, list.length - 1)], { work } = open(one(['ares', 'bit', 'clawd'])), others = [() => work.add(one([BENCH, BALL, CANDLE]), [whole(-9, 9), 0]), () => work.take(whole(0, work.now().rows.length - 1), random() < 0.3), () => { const n = whole(0, work.now().rows.length - 1); work.show(n, whole(0, work.now().rows[n].steps.length - 1), random() < 0.3); }, () => work.press([whole(0, 9), whole(0, 9)])];
    for (let k = 0; k < ACTS; k++) {
      if (random() < 0.4) { one(others)(); work.end(); continue; }
      const name = one(Object.keys(does)), can = work.can(name), before = work.now(), what = `run ${run}, action ${k}: ${name}`;
      does[name](work);
      const key = work.state().message?.key;
      if (can === true) assert.ok(!(work.now() === before && key?.startsWith('no.')), `${what} can be done, but says ${key}`);
      else { assert.equal(work.now(), before, `${what} can’t be done (${can}), but was`); assert.ok(SCENE_WORDS.en[can], `${what}: ${can}`); if (name !== 'undo' && name !== 'redo') assert.equal(key, can, what); }
      seen.add(`${name} ${can === true}`);
    }
  }
  for (const name of Object.keys(does)) assert.ok(seen.has(`${name} true`) && seen.has(`${name} false`), `${name} was asked for both ways`);
});

test(`${RUNS} runs of ${ACTS} actions by chance: nothing throws, the file is right, every sentence is there, and Undo and Redo lead back and forth`, () => {
  const ids = ['ares', 'bit', 'fox', 'clawd', 'goldfish'], clipboard = { piece: null, steps: null };
  for (let run = 0; run < RUNS; run++) {
    const random = randomFrom(seedOf(`work ${run}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[whole(0, list.length - 1)], given = run % 3 === 2 ? freeze(madeUpScene(run).scene) : null;
    if (given && !isRight(given)) continue;
    const { work, kept } = open(ids[run % ids.length], given ? { scene: given } : {}, { clipboard });
    let what = '';
    const place = () => (work.state().tool === 'move' ? [whole(-20, 40), whole(-2, 30)] : [whole(-3, 22), whole(-3, 22)]), all = () => ({ all: random() < 0.3, free: random() < 0.3 });
    const does = {
      add: () => work.add(one([BENCH, BALL, BLOCK, CANDLE]), random() < 0.5 ? undefined : random() < 0.2 ? [whole(-99, 99), whole(-20, 180)] : [whole(-20, 20), whole(0, 9)]), draw: () => work.draw(), take: () => work.take(whole(0, work.now().rows.length - 1), random() < 0.3), show() { const n = whole(0, work.now().rows.length - 1); work.show(n, whole(0, work.now().rows[n].steps.length - 1), random() < 0.3); },
      everything: () => work.everything(), hold: () => work.hold(whole(0, work.now().rows.length - 1)), pull() { work.down(place(), all()); for (let k = whole(1, 3); k; k--) work.move([place()]); if (random() < 0.9) work.up(); }, press: () => work.press(place()), nudge: () => work.nudge([whole(-1, 1), whole(-1, 1)], all()),
      next: () => work.next(), duplicate: () => work.duplicate(), delete: () => (random() < 0.4 ? work.delete() : null), shift: () => work.shift(whole(0, 5)), last: () => work.last(whole(10, 900)), often: () => work.often(whole(0, 5)), order: () => work.order(one(['front', 'back'])), plane: () => work.plane(one(['front', 'behind', null]), all()),
      face: () => work.face(one(['left', 'right', 'front']), all()), sit: () => work.sit(random() < 0.5), there: () => work.there(random() < 0.6, all()), first: () => work.first(), copy: () => work.copy(), paste: () => work.paste(), squares: () => work.copySquares(random() < 0.3), end: () => work.end(), renew: () => work.renew(one([BENCH, CANDLE])),
      tool: () => work.tool(one(['move', 'pencil', 'fill', 'select', 'pick', 'eraser'])), choose: () => work.choose(one([RED, LIME, '#3e5a96', '#112233'])), typing: () => work.typing(one(['', 'A name', 'x'.repeat(40)]), random() < 0.5 ? null : work.now().rows.findIndex(row => row.is === 'thing') >= 0 ? work.now().rows.findIndex(row => row.is === 'thing') : null), mirror: () => work.mirror(),
      recolor() { const { colors, art } = work.picture() ?? { colors: {} }, its = [...new Set((art ?? []).join('').replaceAll('.', ''))]; if (its.length) { work.chooser(colors[one(its)]); work.mix(one([RED, LIME, '#445566'])); if (random() < 0.8) work.end(); } }, undo: () => work.undo(), redo: () => work.redo(), look() { work.rows(); work.cans(); work.at(place()); work.caught(); work.round(); work.picture(); work.trial(); },
    };
    try {
      for (let k = 0; k < ACTS; k++) {
        const name = one(Object.keys(does)), before = kept.length; what = `run ${run}, action ${k}: ${name}`;
        does[name]();
        const { message, rows, row, steps, step } = work.state(), about = work.now();
        assert.ok(rows.includes(row) && steps.includes(step) && rows.every(n => about.rows[n]) && steps.every(i => about.rows[row].steps[i]), `${what}: something chosen is gone`);
        if (message?.at === 'scene') assert.ok(SCENE_WORDS.en[message.key], `${what}: ${message.key}`);
        if (kept.length > before) assert.ok(isRight(filled(about)), what);
      }
      what = `run ${run}: Undo`; work.end();
      const last = work.now(), states = [];
      while (work.can('undo') === true && states.length < 5000) { states.push(work.now()); work.undo(); }
      if (states.length < 100) assert.equal(work.now(), work.opening);
      for (const state of states.reverse()) { if (work.can('redo') !== true) break; work.redo(); assert.equal(work.now(), state); }
      assert.equal(work.now(), last);
    } catch (error) { error.message = `${what}: ${error.message}`; throw error; }
  }
});
