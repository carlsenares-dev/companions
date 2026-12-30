// A page can have somebody fall more slowly for a while (web/slow-fall.js, engine/travel.js: drop). Without that a fall is the same as ever, picture by picture.
//   node --test tools/slow-fall.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { discoverLedges } from '../engine/world.js';
import { travelTo } from '../engine/travel.js';
import { fallSlowly } from '../web/slow-fall.js';

const HIGH = { id: 'high', z: 3, l: 200, t: 160, r: 800, b: 460 }, SIZE = 3, FRAME = 33, WAYS = ['jetpack', 'hook', 'wormhole', 'skywindows', 'parachute'];
const world = windows => ({ occluders: windows, surfaces: windows.map(({ id, l, r, t }) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l + 4, x2: r - 4, y: t, weight: 2 })) });

// It stands on a window that goes away, and falls to the floor. each(me, k): before the k-th picture of that. Returns those pictures, until it stands on the floor, and `ends`: in which one its feet are there.
async function fall(id, each = () => {}) {
  const one = structuredClone(design(id));
  one.moves = { ...one.moves, travel: [], no: WAYS };
  const live = await startLive({ designs: { [id]: one }, options: { gatherings: 'never', alive: false, companions: [id], size: SIZE }, ...world([HIGH]) }), me = live.all[id], pictures = [];
  try {
    await live.step(3);
    live.runtime.commands.run(me, g => travelTo({ ledge: discoverLedges().find(l => l.id === 'high:top'), dx: 300, rest: 'stand' }, g));
    await live.step(2);
    assert.ok(await live.until(() => me.anchor?.ledge.ownerId === 'high' && !me.moving && me.idle), 'it gets there');
    await live.step(3);
    Object.assign(live.screen, world([]));
    for (let k = 0; k < 200 && !(k > 5 && me.anchor); k++) {
      each(me, k);
      await live.step();
      const { armL, armR, legs } = me.pose;
      pictures.push({ x: me.x, y: me.y - (me.jump || 0), rot: me.rot, armL, armR, legs });
    }
    assert.ok(me.anchor && !me.moving, 'it stands there');
    assert.deepEqual([live.errors, me.rot, me.rotAround], [[], 0, 'feet']);
    return { pictures, floor: me.y, ends: pictures.findIndex(({ y }) => y === me.y) };
  } finally { await live.stop(); }
}
// Where a fall from there is after so many pictures: 300 of its pixels per second faster every second.
const yAt = (k, slow = 1) => HIGH.t + 150 * SIZE * (k * FRAME / 1000 / slow) ** 2;

for (const id of ['frog', 'bit', 'dino']) test(`${id} falls as ever when nobody says how fast`, async () => {
  const { pictures, floor, ends } = await fall(id);
  pictures.forEach(({ x, y, rot, armL, armR, legs }, k) => {
    assert.equal(x, 504, `picture ${k}: straight down`);
    assert.ok(Math.abs(y - Math.min(floor, yAt(k))) < 1e-6, `picture ${k}: at ${y}, not ${yAt(k)}`);
    if (k <= ends) assert.deepEqual([rot, armL, armR, legs], [0, 'up', 'up', 'spread'], `picture ${k}: with its arms up`);
  });
  assert.equal(ends, 36);
  assert.equal(pictures.length, 42, 'and the squash takes as long as ever');
  for (const none of [undefined, null, 1]) assert.deepEqual((await fall(id, me => fallSlowly(me, none))).pictures, pictures, `${none}: the same`);
});

for (const id of ['frog', 'bit']) test(`${id} falls more slowly, paddles, and lands upright`, async () => {
  const SLOW = 2.2, { pictures, floor, ends } = await fall(id, me => fallSlowly(me, SLOW)), falls = pictures.slice(1, ends);
  falls.forEach(({ y }, i) => assert.ok(Math.abs(y - yAt(i + 1, SLOW)) < 1e-6, `picture ${i + 1}: at ${y}`));
  assert.ok(Math.abs(ends - 36 * SLOW) < 2, `${ends} pictures`);
  assert.equal(pictures.length - ends, 6, 'the squash is no slower');
  assert.ok(new Set(falls.map(({ armL }) => armL)).size > 1 && falls.some(({ rot }) => rot > 0.05) && falls.some(({ rot }) => rot < -0.05), 'its arms and its body move');
  falls.forEach(({ rot }, i) => assert.ok(Math.abs(rot) < 0.13 && (!i || Math.abs(rot - falls[i - 1].rot) < 0.04), `picture ${i + 1}: only a little, and smoothly: ${rot}`));
  assert.ok(Math.abs(falls.at(-1).rot) < 0.03, `it's upright when it lands: ${falls.at(-1).rot}`);
  assert.equal(pictures.at(-1).y, floor);
});

test('in the air it goes on from where it is, at the new pace', async () => {
  for (const [first, then] of [[2.2, null], [null, 2.2]]) {
    const { pictures, ends } = await fall('bit', (me, k) => fallSlowly(me, k < 20 ? first : then)), steps = pictures.slice(1, ends).map(({ y }, i) => y - pictures[i].y);
    const before = steps[18], after = steps[20], times = (first ?? 1) / (then ?? 1);
    steps.forEach((step, i) => assert.ok(step > 0 && step < 40, `picture ${i + 1}: ${step} px`));
    assert.ok(Math.abs(after / before - times) < 0.35, `it's ${after / before} times as fast at once, not ${times}`);
    assert.ok(ends > 38 && ends < 78, `it ends between the two: ${ends}`);
  }
});
