// What an animation with things in it shows at a time (engine/scene-times.js): the glides against numbers worked out by hand, places against
// what the engine draws, and how much there is at most against every moment of made-up ones.
//   node --test tools/scene-times.test.mjs
//   SCENES=1000 node --test tools/scene-times.test.mjs     so many by every ms, and ten times as many by every 5 ms
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boxOf, mostAtOnce, placeAt, pointAt, roundOf, stepAt } from '../engine/scene-times.js';
import { BoundsCanvas } from './lib/bounds-canvas.mjs';
import { madeUpScene, rowsAt } from './lib/made-up-scenes.mjs';

const near = (got, wanted, about = 1e-9, what = '') => {
  const all = [got].flat(), those = [wanted].flat();
  assert.ok(all.length === those.length && all.every((v, i) => Math.abs(v - those[i]) <= about), `${what} [${all}] instead of [${those}]`);
};
const thing = (...steps) => ({ is: 'thing', pictures: [{ art: ['aaaa', 'aaaa'] }], steps: steps.map(step => ({ ms: 100, ...(step.gone ? {} : { pic: 0 }), ...step })) });
const own = (...steps) => ({ is: 'self', steps: steps.map(step => ({ ms: 100, ...step })) });
const right = (row, ms) => placeAt(row, ms).at[0], up = (row, ms) => placeAt(row, ms).at[1], turn = (row, ms) => placeAt(row, ms).turn;

// ---------- when ----------

test('a round is as long as its longest row, and at a border the later step counts', () => {
  const short = thing({}, { ms: 80 }), long = own({}, {}, { ms: 250 });
  assert.equal(roundOf({ rows: [short, long] }), 450);
  assert.deepEqual([0, 99, 99.999, 100, 179, 180, 450].map(ms => stepAt(short, ms)), [0, 0, 0, 1, 1, 1, 1]);
  assert.deepEqual([0, 100, 199, 200, 449, 450].map(ms => stepAt(long, ms)), [0, 1, 1, 2, 2, 2]);
});

test('what a step leaves out: on the ground where it began, upright, as large as it is', () => {
  assert.deepEqual(placeAt(own({}), 50), { step: 0, gone: false, at: [0, 0], turn: 0, size: [1, 1], joints: {} });
  assert.deepEqual(placeAt(thing({ at: [3, 4], turn: 0.5, size: 2 }), 100), { step: 0, gone: false, at: [3, 4], turn: 0.5, size: [2, 2], joints: {} });
  assert.deepEqual(placeAt(thing({ size: [0.5, 3] }), 0).size, [0.5, 3]);
  assert.equal(placeAt(thing({ gone: true }, {}), 99).gone, true);
});

test('without a glide it stays, then jumps', () => {
  const row = thing({ at: [1, 1], turn: 1 }, { at: [9, 9], turn: 2 });
  assert.deepEqual([0, 99, 100, 200].map(ms => [...placeAt(row, ms).at, placeAt(row, ms).turn]), [[1, 1, 1], [1, 1, 1], [9, 9, 2], [9, 9, 2]]);
});

// ---------- the glides ----------

test('even', () => {
  const row = thing({ at: [0, 10], turn: 0, size: 1, glide: 'even' }, { at: [10, 0], turn: 6.28, size: [2, 0.5] }), half = placeAt(row, 50);
  near([...half.at, half.turn, ...half.size], [5, 5, 3.14, 1.5, 0.75]);
  near(right(row, 25), 2.5);
  assert.deepEqual(placeAt(row, 0).at, [0, 10]);
  assert.deepEqual(placeAt(row, 100).at, [10, 0]);
});

test('falls: slower at the top, down and up, and only the height', () => {
  const row = thing({ at: [0, 8], turn: 0, size: 1, glide: 'falls' }, { at: [4, 0], turn: 1, size: 2, glide: 'falls' }), down = placeAt(row, 50), back = placeAt(row, 150);
  near([...down.at, down.turn, ...down.size], [2, 6, 0.5, 1.5, 1.5]);
  near([...back.at, back.turn, ...back.size], [2, 6, 0.5, 1.5, 1.5]);
  near([up(row, 25), up(row, 75), up(row, 125), up(row, 175)], [7.5, 3.5, 3.5, 7.5]);
});

test('soft: alone, two in one line, one that stands still between, and back and forth', () => {
  const soft = (...at) => thing(...at.map((x, i) => ({ at: [x, 0], ...(i < at.length - 1 && { glide: 'soft' }) })));
  const alone = soft(0, 10), line = soft(0, 10, 20), still = soft(0, 10, 10, 20), back = soft(0, 10, 0), faster = soft(0, 10, 40);
  near([10, 25, 50, 75].map(ms => right(alone, ms)), [0.28, 1.5625, 5, 8.4375]);
  near([50, 100, 150].map(ms => right(line, ms)), [3.75, 10, 16.25]);
  near([50, 100, 130, 199, 250].map(ms => right(still, ms)), [5, 10, 10, 10, 15]);
  near([50, 100, 150].map(ms => right(back, ms)), [5, 10, 5]);
  near([50, 150].map(ms => right(faster, ms)), [3.125, 26.875]);
});

test('soft looks no further than its own round, and only at soft ones', () => {
  // (Its last step goes to the first one. Nothing comes after that, and nothing was before the first.)
  const round = thing({ turn: 0, glide: 'soft' }, { turn: 1, glide: 'soft' }, { turn: -2, glide: 'soft' }), first = thing({ turn: 0, glide: 'soft' }, { turn: 1 });
  near(turn(round, 50), turn(first, 50));
  near(turn(round, 250), -1);
  const beside = thing({ at: [0, 0], glide: 'even' }, { at: [10, 0], glide: 'soft' }, { at: [20, 0], glide: 'even' }, { at: [30, 0] });
  near([right(beside, 125), right(beside, 150), right(beside, 175)], [11.5625, 15, 18.4375]);
});

test('soft for each value by itself, as it is written down', () => {
  const both = (p, q) => (p * q <= 0 ? 0 : (2 * p * q) / (p + q));
  function soft(k, a, b, ms, before, after) {
    if (k <= 0 || a === b) return a;
    if (k >= 1) return b;
    const v = (b - a) / ms, m0 = both(before, v), m1 = both(v, after);
    return a + (3 - 2 * k) * k * k * (b - a) + (k - 1) * k * ((k - 1) * m0 + k * m1) * ms;
  }
  for (let n = 0; n < 400; n++) {
    const value = i => Math.sin(n * 7.3 + i * 2.1) * 20, ms = i => 80 + ((n * 37 + i * 91) % 700), all = [0, 1, 2, 3];
    const row = thing(...all.map(i => ({ ms: ms(i), turn: value(i), at: [value(i + 5), 0], glide: 'soft' }))), slope = (of, i) => (of((i + 1) % 4) - of(i)) / ms(i);
    let from = 0;
    for (const i of all) {
      for (const k of [0, 0.1, 0.35, 0.5, 0.8, 0.999]) for (const [of, got] of [[value, turn], [j => value(j + 5), right]]) {
        const before = i > 0 ? slope(of, i - 1) : 0, after = i < 3 ? slope(of, i + 1) : 0, it = got(row, from + k * ms(i));
        near(it, soft(k, of(i), of((i + 1) % 4), ms(i), before, after), 1e-7);
        assert.ok(it >= Math.min(of(i), of((i + 1) % 4)) - 1e-9 && it <= Math.max(of(i), of((i + 1) % 4)) + 1e-9, 'never past an end');
      }
      from += ms(i);
    }
  }
});

test('the last step glides to the first, and a shorter row stays there; at the very end nothing begins anew', () => {
  for (const glide of ['even', 'soft', 'falls']) {
    const row = thing({ at: [0.1, 0.3], size: 0.7 }, { at: [7.7, 9.9], size: 3.3, glide });
    for (const ms of [200, 201, 5000]) { const { step, at, size } = placeAt(row, ms); assert.deepEqual([step, at, size], [1, [0.1, 0.3], [0.7, 0.7]]); }
  }
  assert.deepEqual(placeAt(thing({ at: [0, 0] }, { at: [5, 5] }), 200).at, [5, 5]);
});

test('nothing glides to where it is gone', () => {
  const row = thing({ at: [1, 0], glide: 'even' }, { gone: true }, { at: [5, 0], glide: 'soft' }), first = thing({ gone: true }, { at: [3, 0], glide: 'even' });
  assert.deepEqual([50, 99].map(ms => right(row, ms)), [1, 1]);
  near(right(row, 250), 3);
  assert.deepEqual([150, 200].map(ms => right(first, ms)), [3, 3]);
  // (And what comes before a gone one goes into it as into an end.)
  near(right(thing({ at: [0, 0], glide: 'soft' }, { at: [10, 0], glide: 'soft' }, { gone: true }), 50), 5);
});

test('joints: 0 where a step doesn’t name one, and only between two of its own figure seen from the same side', () => {
  const joints = (row, ms) => placeAt(row, ms).joints;
  const row = own({ joints: { armL: 1.4, armR: 1 }, glide: 'even' }, { joints: { armR: 2, leg0: -1 }, glide: 'even' }, { side: true, joints: { armR: 5 }, glide: 'even' }, { side: true, pic: 0, glide: 'even' }, { side: true, glide: 'even' });
  near(Object.values(joints(row, 50)), [0.7, 1.5, -0.5]);
  assert.deepEqual(Object.keys(joints(row, 50)), ['armL', 'armR', 'leg0']);
  assert.deepEqual(joints(row, 150), { armR: 2, leg0: -1 });
  assert.deepEqual(joints(row, 250), { armR: 5 });
  assert.deepEqual(joints(row, 350), {});
  assert.deepEqual(joints(row, 450), {});
  // (Soft ones: a glide to the other side is one that leaves the joint where it is.)
  const soft = own({ joints: { armR: 0 }, glide: 'soft' }, { joints: { armR: 1 }, glide: 'soft' }, { side: true, joints: { armR: 2 } });
  near(joints(soft, 25).armR, 0.15625);
  near(joints(own({ glide: 'soft' }, { joints: { armR: 1 }, glide: 'soft' }, { joints: { armR: 2 } }), 50).armR, 0.375);
});

// ---------- where ----------

test('a place counts the edges of squares', () => {
  const corners = (w, more = {}) => [[0, 0], [w, 2]].map(([x, y]) => pointAt(x, y, { w, h: 2, ...more }));
  assert.deepEqual(corners(10), [[-5, 0], [5, 2]]);
  assert.deepEqual(corners(5), [[-2, 0], [3, 2]]);
  assert.deepEqual(corners(5, { self: true, under: 3 }), [[-2, 3], [3, 5]]);
  assert.deepEqual(corners(5, { self: true, mirrored: true }), [[2, 0], [-3, 2]]);
  // It grows from its lower edge. An odd thing about its true middle, the companion about its place.
  assert.deepEqual(corners(5, { size: 2, at: [10, 20] }), [[5.5, 20], [15.5, 24]]);
  assert.deepEqual(corners(5, { size: [2, 3], at: [10, 20], self: true }), [[6, 20], [16, 26]]);
});

test('turned about its middle, or its lower edge: mirrored, sized, turned and then put there', () => {
  const quarter = { turn: Math.PI / 2, at: [10, 20] };
  near(pointAt(0, 0, { w: 4, h: 2, ...quarter }), [9, 23]);
  near(pointAt(0, 0, { w: 4, h: 2, by: 'feet', ...quarter }), [10, 22]);
  near(pointAt(0, 0, { w: 4, h: 2, self: true, under: 1, mirrored: true, by: 'feet', size: [2, 3], ...quarter }), [13, 16]);
  near(pointAt(0, 0, { w: 10, h: 2, self: true, under: 1, mirrored: true, by: 'feet', size: [2, 3], ...quarter }), [13, 10]);
  // A ball that is odd in width doesn't wobble: its middle stays where it is.
  for (let turned = 0; turned < 7; turned += 0.5) near(pointAt(2.5, 2.5, { w: 5, h: 5, turn: turned, at: [3, 4] }), [3.5, 6.5]);
});

test('the companion’s pictures are where the engine draws them', async () => {
  globalThis.document ??= { createElement: () => new BoundsCanvas() };
  globalThis.window ??= { devicePixelRatio: 1 };
  const { env } = await import('../engine/core.js'), { drawCompanion, hoverBob, makeCompanion } = await import('../engine/companion.js');
  const { lookFor } = await import('../engine/skins.js'), { heightUnder, mirrors, shapeIn } = await import('../engine/play-pictures.js');
  await import('../engine/plays.js');                          // (the engine asks for it: plays-here.js)
  const { layPlays } = await import('../engine/lay-plays.js'), { madeOf } = await import('./lib/our-plays.mjs');
  const SCALE = 4, X = 700, Y = 700, widths = new Set(), unders = new Set();
  let compared = 0;
  // (Even and odd from the front and the side, one that floats, and one whose front drawing looks to the right.)
  for (const id of ['gingerbread', 'bit', 'ares', 'duck', 'snail', 'cow']) for (const view of ['front', 'side']) {
    const design = JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
    const { colors, follows, play } = madeOf(design, 'still', 'idle', { view }), { design: laid, left } = layPlays(design, [play], { colors, follows });
    assert.deepEqual(left, [], `${id}, ${view}`);
    const [{ art }] = play.pictures, w = art[0].length, h = art.length, under = heightUnder(laid, view), drawn = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, h - 1 - r]])));
    const cols = drawn.map(([c]) => c), rows = drawn.map(([, r]) => r), edges = [[Math.min(...cols), Math.min(...rows)], [Math.max(...cols) + 1, Math.max(...rows) + 1]];
    widths.add(w % 2); unders.add(under);
    for (const size of [1, 2]) for (const left of [false, true]) for (const by of [undefined, 'feet']) for (const turned of [0, 0.7, Math.PI / 2, -2.4]) {
      const me = Object.assign(makeCompanion(laid, SCALE * size), { look: lookFor(laid), x: X, view, face: left ? -1 : 1, shape: shapeIn(laid, laid.plays[0], 0), rot: turned, rotAround: by ?? 'center' });
      me.pose.variant = laid.plays[0].steps[0][0];
      me.y = Y - hoverBob(me, 0);
      env.ctx = new BoundsCanvas().getContext('2d');
      drawCompanion(me, 0);
      const how = { w, h, self: true, under, size, by, turn: turned, mirrored: left && mirrors({ view }, laid) };
      const at = edges.flatMap(([x]) => edges.map(([, y]) => pointAt(x, y, how))), xs = at.map(([x]) => X + x * SCALE), ys = at.map(([, y]) => Y - y * SCALE);
      near(env.ctx.bounds, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], 0.15 * SCALE, `${id}, ${view}, ${JSON.stringify(how)}:`);
      compared++;
    }
  }
  assert.deepEqual([[...widths].sort(), unders.size > 1, compared], [[0, 1], true, 384]);
});

// ---------- how much ----------

const pair = size => (Array.isArray(size) ? size : [size, size]);
const painted = ({ picture, place }) => { const [wide, high] = pair(place.size).map(v => Math.max(1, v)); return (picture ? picture.art.length * picture.art[0].length : 400) * wide * high * (place.turn ? 2 : 1); };
// Every moment to look at: so many ms apart, and right before and at each border.
const momentsOf = ({ rows }, every) => {
  const round = roundOf({ rows }), all = Array.from({ length: Math.floor(round / every) + 1 }, (_, i) => i * every);
  for (const { steps } of rows) { let at = 0; for (const { ms } of steps) { at += ms; all.push(at, at - 1e-7); } }
  return all;
};
const UNDER = { front: 1, side: 3 };
function seen(scene, ms, box) {
  for (const { row, step, place, picture } of rowsAt(scene, ms)) {
    if (!picture) continue;
    const self = row.is === 'self', w = picture.art[0].length, h = picture.art.length, under = self ? UNDER[step.side ? 'side' : 'front'] : 0;
    for (const mirrored of self && step.left ? (step.side ? [true] : [false, true]) : [false]) for (const x of [0, w]) for (const y of [0, h]) {
      const [c, r] = pointAt(x, y, { w, h, self, under, mirrored, by: step.by, ...place });
      box.left = Math.max(box.left, -c); box.right = Math.max(box.right, c); box.up = Math.max(box.up, r); box.down = Math.max(box.down, -r);
    }
  }
}
function check(seed, every, options) {
  const { scene } = madeUpScene(seed, options), most = mostAtOnce(scene), box = boxOf(scene, UNDER), there = { left: -Infinity, right: -Infinity, up: -Infinity, down: -Infinity };
  for (const ms of momentsOf(scene, every)) {
    const now = rowsAt(scene, ms).reduce((all, one) => all + painted(one), 0);
    assert.ok(now <= most + 1e-6, `${seed}: ${now} squares at ${ms} ms, and not ${most} at most`);
    seen(scene, ms, there);
  }
  if (there.left === -Infinity) return void assert.deepEqual(box, { left: 0, right: 0, up: 0, down: 0 });
  for (const side of Object.keys(box)) {
    assert.ok(box[side] >= there[side] - 1e-6, `${seed}: ${there[side]} ${side}, and not ${box[side]} at most`);
    if (every === 1 && options.turns === false) assert.ok(box[side] <= there[side] + 0.5, `${seed}: ${box[side]} ${side}, and there is only ${there[side]}`);
  }
}
const SCENES = Number(process.env.SCENES) || 100;

test('never less than what is there at any ms', () => { for (let seed = 0; seed < SCENES; seed++) check(seed, 1, { turns: seed % 2 === 0 }); });
test('nor at every fifth of many more', () => { for (let seed = 0; seed < 10 * SCENES; seed++) check(`more ${seed}`, 5, { turns: seed % 3 > 0 }); });

test('a quick turn doesn’t slip through', () => {
  const row = { is: 'thing', pictures: [{ art: Array(48).fill('a'.repeat(48)) }], steps: [{ ms: 80, pic: 0, turn: 0, glide: 'even' }, { ms: 80, pic: 0, turn: 5 * Math.PI / 2 }] };
  const { left, right: most, up: high, down } = boxOf({ rows: [row] });
  near([left, most, high, down], [24 * Math.SQRT2, 24 * Math.SQRT2, 24 + 24 * Math.SQRT2, 24 * Math.SQRT2 - 24]);
  assert.ok(most > 33.94);
  // (About its feet the circle is about them.)
  near(Object.values(boxOf({ rows: [{ ...row, steps: row.steps.map(step => ({ ...step, by: 'feet' })) }] })), Array(4).fill(Math.hypot(24, 48)));
  assert.equal(mostAtOnce({ rows: [row] }), 48 * 48 * 2);
});

test('what a box is of: things and drawn pictures, also where something is gone afterwards', () => {
  assert.deepEqual(boxOf({ rows: [own({ at: [50, 50] })] }), { left: 0, right: 0, up: 0, down: 0 });
  assert.deepEqual(boxOf({ rows: [thing({ at: [20, 5] })] }), { left: -18, right: 22, up: 7, down: -5 });
  assert.deepEqual(boxOf({ rows: [thing({ at: [0, 0], glide: 'even' }, { at: [10, 0] }, { gone: true })] }), { left: 2, right: 12, up: 2, down: 0 });
  // One that grows and falls at once can be highest on the way: 10 - 10k² + 8(1 + k).
  near(boxOf({ rows: [{ is: 'thing', pictures: [{ art: Array(8).fill('a') }], steps: [{ ms: 100, pic: 0, at: [0, 10], glide: 'falls' }, { ms: 100, pic: 0, at: [0, 0], size: 2 }] }] }).up, 19.6);
  const drawn = { is: 'self', front: { pictures: [{ art: ['aaa'] }] }, side: { pictures: [{ art: ['aaaaa'] }] }, steps: [{ ms: 100, pic: 0 }, { ms: 100, pic: 0, side: true, left: true }] };
  assert.deepEqual(boxOf({ rows: [drawn] }, { front: 1, side: 2 }), { left: 3, right: 2, up: 3, down: -1 });
});

test('how much is painted at once', () => {
  const big = { is: 'thing', pictures: [{ art: Array(10).fill('a'.repeat(10)) }] }, of = (...rows) => mostAtOnce({ rows });
  const steps = (...all) => ({ ...big, steps: all.map(step => ({ ms: 100, ...(step.gone ? {} : { pic: 0 }), ...step })) });
  assert.equal(of(own({})), 400);
  assert.equal(of(own({}), steps({})), 500);
  assert.equal(of(steps({ size: 0.5 })), 100);
  assert.equal(of(steps({ size: [2, 0.5] })), 200);
  assert.equal(of(steps({ size: [2, 1], glide: 'even' }, { size: [1, 3] })), 600);
  assert.equal(of(steps({ size: 2 }, {})), 400, 'without a glide each end is by itself');
  assert.equal(of(steps({ turn: 0.1 })), 200);
  assert.equal(of(steps({ glide: 'soft' }, { turn: 0.1, gone: undefined })), 200);
  assert.equal(of(steps({ turn: 0 })), 100);
  assert.equal(of(steps({ glide: 'even' }, { gone: true }, { size: 2 })), 400, 'nothing glides to where it is gone');
  // Never two at once that take turns; a shorter row stays.
  assert.equal(of(steps({}, { gone: true }), steps({ gone: true }, {})), 100);
  assert.equal(of(steps({}, {}), steps({ gone: true }, { gone: true }, {})), 200);
  assert.equal(of(steps({}, { gone: true }), steps({ gone: true }, { gone: true }, {})), 100);
});

test('how much is painted at once is the same in whatever order the rows are', () => {
  for (let seed = 0; seed < 500; seed++) {
    const { rows } = madeUpScene(`order ${seed}`).scene, most = mostAtOnce({ rows });
    for (let n = 1; n < rows.length; n++) assert.equal(mostAtOnce({ rows: [...rows.slice(n), ...rows.slice(0, n)] }), most, `${seed}, from row ${n} on`);
    assert.equal(mostAtOnce({ rows: rows.toReversed() }), most, `${seed}, the other way round`);
  }
});
