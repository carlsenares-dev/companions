// From an ordinary animation of a companion to one that can have things in it and back (maker/editor/scene-from.js): the same pictures at every moment,
// and an ordinary one again only when nothing would be lost.
//   node --test tools/scene-from.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beginnings } from '../engine/beginnings.js';
import { asDrawing } from '../engine/block.js';
import { mainOf } from '../engine/at-rest.js';
import { layPlays } from '../engine/lay-plays.js';
import { PAINT_LETTERS } from '../engine/made-source.js';
import { cleanAnimation, cleanPlay } from '../engine/own-file.js';
import { pictureAt, roundMs } from '../engine/play-pictures.js';
import { sceneParts, writeScene } from '../engine/scene-file.js';
import { roundOf, stepAt } from '../engine/scene-times.js';
import { standingFigure } from '../engine/standing.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import * as acts from '../maker/editor/scene-acts.js';
import { animationOf, copyOf, sceneOf } from '../maker/editor/scene-from.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const ID = 'my-000000000001', OTHER = 'my-000000000002', load = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const CAST = ['clawd', 'chrome', 'terminal', 'mail', 'bit', 'ares', 'fox', 'cat', 'ghost', 'jellyfish', 'goldfish', 'snail', 'medusa', 'ferris', 'gingerbread', 'panda', 'unicorn', 'cthulhu', 'glyph', 'baby-dragon'];
const freeze = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
const isRight = (scene, id) => !!sceneParts(JSON.parse(writeScene({ for: id, scene })));
// Every animation the companion can begin with for that moment, as it's kept.
function readyFor(id, as = 'idle') {
  const design = load(id), drawing = asDrawing(design), out = [];
  for (const view of ['front', 'side']) for (const { id: way } of beginnings(standingFigure(drawing, view), { design: drawing, view }).filter(one => one.as.includes(as))) {
    const work = createPlayWork({ design, id: ID, name: 'Mine', as });
    work.begin(way, view);
    const { out: made } = work.result();
    if (made?.play.as === as) out.push({ way: `${way} (${view})`, animation: freeze(made) });
  }
  return { design, all: out };
}
// Whether both show the same at every millisecond of a round: the same drawing with the same colors, and its hat in the same place.
function isSame({ play, colors, follows }, scene, what) {
  const { rows: [row], times } = scene, sheet = row[play.view], round = play.steps ? play : { ...play, steps: play.pictures.map(({ ms }, i) => [i, ms]) };
  assert.deepEqual([roundOf(scene), times], [roundMs(round), play.times ?? 1], what);
  for (let ms = 0; ms < roundMs(round); ms++) {
    const { art, head } = play.pictures[pictureAt(round, ms)], step = row.steps[stepAt(row, ms)], shown = sheet.pictures[step.pic];
    if (shown.art !== art) assert.deepEqual(shown.art, art, `${what} at ${ms} ms`);
    assert.deepEqual(shown.head, head, `${what} at ${ms} ms`);
  }
  assert.deepEqual([sheet.colors, sheet.follows], [colors, follows ?? {}], what);
}

for (const id of CAST) test(`${id}: every ready movement shows the same at every millisecond, and comes back as it was`, () => {
  const { design, all } = readyFor(id);
  assert.ok(all.length, 'there is one');
  for (const { way, animation } of all) {
    const scene = freeze(sceneOf(animation, design)), { play } = animation, last = scene.rows[0].steps.at(-1);
    assert.ok(isRight(scene, id), way);
    isSame(animation, scene, way);
    // At the very end it stays on its last picture.
    assert.deepEqual([stepAt(scene.rows[0], roundOf(scene)), scene.rows[0][play.view].pictures[last.pic].art], [scene.rows[0].steps.length - 1, play.pictures[play.back && play.pictures.length > 2 ? 1 : play.pictures.length - 1].art], way);
    const again = animationOf(scene, design);
    assert.ok(again, `${way}: an ordinary one again`);
    assert.ok(cleanAnimation({ for: id, ...again }), way);
    isSame(again, scene, `${way}, back again`);
    assert.deepEqual(sceneOf(again, design), scene, way);
    if (animation.on) assert.deepEqual(again.on, animation.on, way);
  }
});

test('there and back, more rounds and no name', () => {
  const { design, all: [{ animation }] } = readyFor('bit'), pictures = [100, 150, 200, 250].map((ms, i) => ({ ...animation.play.pictures[i % 2], ms })), play = { ...animation.play, pictures, back: true, times: 3, name: '' };
  const scene = sceneOf({ ...animation, play }, design);
  assert.deepEqual([scene.times, scene.rows[0].steps.map(({ ms }) => ms), scene.name], [3, [100, 150, 200, 250, 200, 150], '']);
  const again = animationOf(scene, design);
  assert.deepEqual([again.play.back, again.play.pictures.map(({ ms }) => ms), again.play.times, again.play.name], [true, [100, 150, 200, 250], 3, 'My animation']);
});

test('what an ordinary one can’t have stays a scene', () => {
  const { design, all: [{ animation }] } = readyFor('ares'), scene = freeze(sceneOf(animation, design)), first = more => ({ ...scene, rows: [{ ...scene.rows[0], steps: scene.rows[0].steps.map((step, i) => (i ? step : { ...step, ...more })) }] });
  assert.ok(animationOf(scene, design));
  assert.ok(animationOf(first({ at: [0, 0] }), design), 'where it stands anyway is nothing');
  for (const more of [{ at: [1, 0] }, { turn: 0.5 }, { size: 1.5 }, { left: true }, { plane: 'front' }, { pic: undefined }, { side: true }]) assert.equal(animationOf(first(more), design), null, JSON.stringify(more));
  assert.equal(animationOf({ ...scene, off: true }, design), null);
  assert.equal(animationOf(acts.added(scene, { id: 'ball', name: 'Ball', colors: { a: '#ffffff' }, pictures: [{ art: ['a'] }] }, [9, 0]).scene, design), null);
  // And with the thing gone again it's an ordinary one.
  const { scene: more } = acts.added(scene, { id: 'ball', name: 'Ball', colors: { a: '#ffffff' }, pictures: [{ art: ['a'] }] }, [9, 0]);
  assert.ok(animationOf(acts.takenAway(more, [1]).scene, design));
});

test('one that walks, flies or hits is copied, and the old one stays as it is', () => {
  for (const [id, as] of [['ares', 'walk'], ['cat', 'walk'], ['ghost', 'fly'], ['jellyfish', 'fly'], ['bit', 'attack'], ['ares', 'attack']]) {
    const { design, all } = readyFor(id, as);
    for (const { way, animation } of all) {
      const before = JSON.stringify(animation), what = `${id}, ${as}, ${way}`;
      assert.equal(sceneOf(animation, design), null, what);
      const { scene, isNew } = copyOf(animation, design, OTHER), [row] = scene.rows, { pictures, view } = animation.play;
      assert.deepEqual([isNew, scene.id, scene.as, scene.name], [true, OTHER, 'idle', 'Mine'], what);
      assert.ok(isRight(scene, id), what);
      // Each picture as it is drawn. (One that flies can have empty rows more below it.)
      pictures.forEach(({ art }, i) => assert.deepEqual(row[view].pictures[row.steps[i].pic].art.slice(0, art.length), art, what));
      assert.equal(JSON.stringify(animation), before, what);
    }
    if (id !== 'ghost' && id !== 'jellyfish') assert.ok(all.length, `${id} has one for ${as}`);
  }
  const { design, all: [{ animation }] } = readyFor('bit');
  assert.deepEqual(copyOf(animation, design, OTHER), { scene: { ...sceneOf(animation, design), id: OTHER }, isNew: true });
});

// One that somebody made: the same drawing, with an id of its own.
const made = id => ({ ...asDrawing(load(id)), id: 'my-0000000000aa' });
const colored = n => Object.fromEntries([...PAINT_LETTERS.slice(0, n)].map((ch, i) => [ch, `#${(0x700000 + i * 3721).toString(16)}`]));
const inRows = (letters, w) => letters.padEnd(Math.ceil(letters.length / w) * w, '.').match(new RegExp(`.{${w}}`, 'g'));

test('more colors than one with things in it can have: it stays an ordinary one', () => {
  const design = made('ares'), w = design.body.art[0].length, of = n => ({ play: { id: ID, name: 'Mine', as: 'idle', view: 'front', times: 1, pictures: [{ art: inRows(Object.keys(colored(n)).join(''), w), ms: 100 }] }, colors: colored(n) });
  assert.deepEqual(layPlays(design, [of(34).play], of(34)).left, [], 'today it can be loaded');
  assert.equal(sceneOf(of(34), design), null); assert.equal(copyOf(of(34), design, OTHER), null);
  assert.ok(isRight(sceneOf(of(32), design), design.id));
});

test('a drawing that is odd where the companion is even, or the other way round, stays in a scene', () => {
  for (const design of [made('ares'), load('ares'), made('bit')]) {
    const w = mainOf(asDrawing(design), 'front')[0].length, of = wide => sceneOf({ play: { id: ID, name: 'Mine', as: 'idle', view: 'front', times: 1, pictures: [{ art: ['a'.repeat(wide), 'a'.repeat(wide)], ms: 100 }] }, colors: { a: '#0000ff' } }, design);
    assert.ok(isRight(of(w + 1), design.id)); assert.equal(animationOf(of(w + 1), design), null, 'nobody could load it');
    assert.ok(animationOf(of(w), design));
  }
});

const RUNS = Number(process.env.RUNS ?? 300);
test(`${RUNS} animations by chance: whatever becomes a scene can be read, and whatever becomes an ordinary one can be loaded`, () => {
  const designs = ['ares', 'bit', 'clawd', 'cat', 'goldfish'].flatMap(id => [made(id), load(id)]), count = { scene: 0, none: 0, back: 0, stays: 0 };
  for (let run = 0; run < RUNS; run++) {
    const random = randomFrom(seedOf(`from ${run}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[whole(0, list.length - 1)], design = one(designs), what = `run ${run}, ${design.id}`;
    const view = one(['front', 'side']), main = mainOf(asDrawing(design), view), w = Math.max(1, (main?.[0].length ?? 12) + one([0, 0, 2, -2, 1, -3])), h = whole(1, 40), colors = colored(whole(1, 40)), letters = Object.keys(colors);
    const all = random() < 0.5, pictures = Array.from({ length: whole(1, 30) }, () => ({ ms: whole(80, 900), art: Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => (all ? letters[(r * w + c) % letters.length] : random() < 0.5 ? '.' : one(letters.slice(0, 9)))).join('')) }));
    const animation = { play: { id: ID, name: one(['Mine', '']), as: 'idle', view, times: whole(1, 5), ...(random() < 0.4 && { back: true }), pictures }, colors }, scene = sceneOf(animation, design);
    count[scene ? 'scene' : 'none']++;
    if (!scene) continue;
    assert.ok(isRight(scene, design.id), what);
    const again = animationOf(scene, design);
    count[again ? 'back' : 'stays']++;
    if (again) { assert.deepEqual(layPlays(asDrawing(design), [again.play], again).left, [], what); assert.ok(cleanPlay(again.play, again.colors), what); assert.deepEqual(sceneOf(again, design).rows[0].steps.length, scene.rows[0].steps.length, what); }
  }
  assert.ok(Object.values(count).every(n => n > RUNS / 100), `each of it was there: ${JSON.stringify(count)}`);
});
