// Things that turn and get larger or smaller in an animation with things in it: how large a square is on the screen, where everything is drawn, that there is
// room for all of it, and that nothing is painted larger than it is counted, or again and again.
//   node --test tools/scenes-turned.test.mjs
import { design, fileOf, onWindow } from './lib/live-scenes.mjs';      // (first: it brings what the engine needs of a page while it loads)
import { turningFigures } from './lib/drawn-scenes.mjs';
import { fullScene } from './lib/made-up-scenes.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { boxIn } from '../engine/plays.js';
import { atScale, boxOf, mostAtOnce, placeAt, pointAt, roundOf, squareAt } from '../engine/scene-times.js';

const BALL = fileOf('ball'), selfIn = ({ rows }) => rows.find(({ is }) => is === 'self');
const entryIn = (me, scene) => me.design.plays.find(({ id }) => id === `scene-${scene.id}`);

test('a square is a whole number of the canvas\'s pixels, at least one, and at size 1 as the companion has it', () => {
  assert.deepEqual([[3, 1, 1], [2.5, 1, 1], [3, 0.5, 1], [3, 0.25, 1], [3, 0.5, 2], [1, 0.25, 1], [2.5, 2, 2]].map(one => squareAt(...one)), [3, 2.5, 2, 1, 1.5, 1, 5]);
  // So 48 squares at half size and scale 3 take 96 pixels, in the room that is asked for, too.
  const wide = { rows: [{ is: 'thing', colors: { a: '#000000' }, pictures: [{ art: ['a'.repeat(48)] }], steps: [{ ms: 100, pic: 0, size: 0.5 }] }, { is: 'self', steps: [{ ms: 100 }] }] }, at3 = atScale(wide, 3, 1), { left, right } = boxOf(at3);
  assert.ok(Math.abs((left + right) * 3 - 96) < 1e-9);
  assert.ok(atScale(wide, 3, 1) === at3 && at3.rows[0].pictures === wide.rows[0].pictures && atScale(wide, 3, 2) !== at3, 'the same one each time');
  assert.equal(atScale(selfOnly, 3, 1), selfOnly, 'nothing has a size: the scene itself');
});
const selfOnly = { rows: [{ is: 'self', steps: [{ ms: 100 }] }] };

test('mirrored, sized, turned, put: in this order, in numbers', () => {
  const [right, up] = pointAt(0, 0, { w: 10, h: 6, at: [10, 20], size: [2, 3], turn: Math.PI / 2, by: 'feet', self: true, under: 1, mirrored: true });
  assert.ok(Math.abs(right - 13) < 1e-9 && Math.abs(up - 10) < 1e-9);
});

// Plays it and calls each(ms of the round, what was put down: [{ row, corners }], where it began) for every frame. Where a thing's canvas was put is told by its corners on the screen, from the
// upper left one clockwise.
async function follow(live, scene, { ms = 41, dpr = 1, each }) {
  const { me } = live, { ctx } = live.canvas, { drawImage } = ctx, colors = scene.rows.flatMap(({ colors = {} }) => Object.values(colors)), sizes = [];
  let put = [];
  assert.ok(await live.begins(scene, 1500), 'it begins');
  const x = me.x - placeAt(selfIn(scene), 0).at[0] * me.s, ground = me.y;
  ctx.drawImage = (canvas, ...to) => {
    if (colors.some(color => canvas.getContext('2d').colors.has(color))) {
      const [a, b, c, d, e, f] = ctx.at, [l, t, w, h] = to;
      put.push([[l, t], [l + w, t], [l + w, t + h], [l, t + h]].map(([u, v]) => [(a * u + c * v + e) / dpr, (b * u + d * v + f) / dpr]));
      sizes.push([canvas, canvas.width, canvas.height]);
    }
    drawImage.call(ctx, canvas, ...to);
  };
  let frames = 0;
  try {
    while (me.around && frames++ < 3000) {
      put = [];
      await live.step(1, ms);
      const t = live.t();
      if (me.around && t > 0 && t < roundOf(scene) * scene.times) each(t % roundOf(scene), put, { x, ground });
    }
  } finally { delete ctx.drawImage; ctx.drawImage = drawImage; }
  assert.equal(me.around, null);
  return { frames, sizes };
}
// Where all things belong then, their corners in the same order as the frame puts them down.
function cornersOf(scene, ms, { x, ground, s, dpr }) {
  const plane = { behind: 0, front: 2 }, { rows } = atScale(scene, s, dpr);
  return rows.map(row => ({ row, place: placeAt(row, ms) })).filter(({ row, place }) => row.is === 'thing' && !place.gone).map(({ row, place }) => {
    const step = row.steps[place.step], { art } = row.pictures[step.pic], w = art[0].length, h = art.length;
    return { at: plane[step.plane] ?? 1, corners: [[0, h], [w, h], [w, 0], [0, 0]].map(([c, r]) => { const [right, up] = pointAt(c, r, { ...place, w, h, by: step.by }); return [x + right * s, ground - up * s]; }) };
  }).sort((a, b) => a.at - b.at).map(({ corners }) => corners);
}
const OFF = 1.01;                                              // (pixels of the screen: each is put on a whole one, and the ground, too)
function same(got, want, says) {
  assert.equal(got.length, want.length, says);
  got.forEach((corners, i) => corners.forEach(([x, y], n) => { const [a, b] = want[i][n]; assert.ok(Math.abs(x - a) <= OFF && Math.abs(y - b) <= OFF, `${says}, thing ${i}, corner ${n}: ${x}, ${y}, not ${a}, ${b}`); }));
}

test('the ball rolls and grows where the file says, at every size and on every screen', async () => {
  for (const [size, dpr] of [[1, 1], [2.5, 2], [3, 1], [8, 2]]) await onWindow(async live => {
    const seen = new Set();
    await follow(live, BALL, { ms: 37, dpr, each(ms, put, from) { same(put, cornersOf(BALL, ms, { ...from, s: live.me.s, dpr }), `${size} on ${dpr}, ${ms} ms`); seen.add(Math.round(put[0][0][0])); } });
    assert.ok(seen.size > 5, 'it moves');
  }, { size, dpr, scenes: [BALL], x: 503 });
});

test('all 24 rows of a full scene play to the last picture and release their canvases', async () => {
  const { scene } = fullScene();
  await onWindow(async live => {
    const { s } = live.me, dpr = 2;
    const { sizes } = await follow(live, scene, { ms: 73, dpr, each(ms, put, from) {
      same(put, cornersOf(scene, ms, { ...from, s, dpr }), `${ms} ms`);
    } });
    const canvases = new Set(sizes.map(([canvas]) => canvas));
    assert.equal(canvases.size, 23 * 20);
    for (const canvas of canvases) assert.equal(canvas.width, 0);
  }, { scenes: [scene], size: 4, dpr: 2 });
});

test('made up by chance: everything is where it belongs and in the room that was asked for, and no canvas is larger than what it is counted as', async () => {
  let played = 0;
  for (const { seed, scene } of turningFigures(design('ares'), 100)) {
    const dpr = 1 + played % 2, size = [1, 2, 2.5, 3, 4, 5, 6, 7, 8][played % 9];
    await onWindow(async live => {
      const { me } = live;
      const { sizes } = await follow(live, scene, { dpr, each(ms, put, { x, ground }) {
        // (Where the window has no room for it, it has gone to the floor, where it has another size.)
        const { s } = me, box = boxIn(me, entryIn(me, scene));
        same(put, cornersOf(scene, ms, { x, ground, s, dpr }), `${seed} at ${ms} ms`);
        const { l, r, t, b } = me.bbox;
        assert.ok(x - l <= box.left * s + OFF && r - x <= box.right * s + OFF && ground - t <= box.up * s + OFF && b - ground <= box.legs * s + OFF, `${seed} at ${ms} ms: companion outside its room`);
        for (const corners of put) for (const [a, b] of corners) assert.ok(a - x <= box.right * s + OFF && x - a <= box.left * s + OFF && ground - b <= box.up * s + OFF && b - ground <= box.down * s + OFF, `${seed} at ${ms} ms: ${a - x}, ${ground - b} in ${JSON.stringify(box)}`);
      } });
      const { s } = me, most = mostAtOnce(atScale(scene, s, dpr)) * (s * dpr) ** 2;
      for (const [, w, h] of sizes) assert.ok(w * h <= most + 1, `${seed}: ${w} x ${h}, counted ${most}`);
      // One for each picture and size of a step, and never another one in the middle.
      const kinds = scene.rows.reduce((n, { is, steps }) => n + (is === 'thing' ? steps.length : 0), 0);
      assert.ok(new Set(sizes.map(([canvas]) => canvas)).size <= kinds, `${seed}: ${new Set(sizes.map(([canvas]) => canvas)).size} canvases for ${kinds} steps`);
      played++;
    }, { size, dpr, scenes: [scene], x: 600, windows: [{ id: 'own', z: 1, l: 0, t: 500, r: 1200, b: 700, s: size }] });
  }
  assert.equal(played, 100);
});
