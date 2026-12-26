// The edge of a dragged window can be cut into pieces around a camera notch and ends at the side of the screen (engine/world.js). Whoever is on it
// goes along with the window all the same: from piece to piece, as if it were whole.   node --test tools/cut-edge.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { edgesOf } from './lib/cut-edges.mjs';
import { discoverLedges, FLOOR } from '../engine/world.js';
import { spotPoint } from '../engine/companion.js';
import { props } from '../engine/stage.js';
import { travelTo } from '../engine/travel.js';
import { placeOn } from '../engine/abilities/footing.js';

const W = 1200, NOTCH = [660, 33, 850];                      // (the page of live-runtime.mjs is 1200 by 800)
const START = { id: 'win', l: 250, t: 300, r: 1050 };        // its edge has all three pieces
const TINY = 1e-6;
const world = window => ({ surfaces: edgesOf(window, { W, notch: NOTCH }),
  occluders: [{ id: 'win', z: 1, l: Math.max(0, window.l), t: window.t, r: Math.min(W, window.r), b: 780 }] });

// Somebody on the window at `x` of the screen; to(window) is the next frame with the window there.
async function onIt(id, x, run, { rest = 'stand', window = START } = {}) {
  const live = await startLive({ designs: { [id]: design(id) }, options: { gatherings: 'never', alive: false, companions: [id] }, ...world(window) });
  const me = live.all[id], { runtime, step, until, screen } = live;
  try {
    await step(3);
    runtime.commands.run(me, g => travelTo({ ...at(x), rest }, g));
    await step(2);
    assert.ok(await until(() => me.anchor && !me.moving && me.idle && Math.abs(me.x - x) < 1), 'it gets there');
    await step(3);
    await run({ ...live, me, to: async window => { Object.assign(screen, world(window)); await step(); } });
    assert.deepEqual(live.errors, []);
  } finally { await live.stop(); }
}
const at = x => { const ledge = discoverLedges().find(l => l !== FLOOR && l.x1 <= x && l.x2 >= x); return { ledge, dx: x - ledge.x1 }; };
const moved = (window, x, y = 0) => ({ ...window, l: window.l + x, r: window.r + x, t: window.t + y });
// Stays at the same place of the window, at rest, and in the same run (nothing began for it).
function along(me, window, off, run, what) {
  assert.ok(Math.abs(me.x - window.l - off) < TINY && Math.abs(me.y - window.t) < TINY, `${what}: ${me.x - window.l},${me.y} instead of ${off},${window.t}`);
  assert.ok(me.anchor && !me.moving && me.gen === run, `${what}: still at rest`);
}

for (const id of ['bit', 'clawd', 'dino']) for (const pace of [2, 8, 25]) {
  test(`${id} goes along under the notch, sideways at ${pace} a frame and back`, () => onIt(id, 560, async ({ me, to }) => {
    const off = 560 - START.l, run = me.gen, pieces = new Set();
    let window = START;
    for (const way of [1, -1]) for (let k = 0; k < Math.ceil(400 / pace); k++) {
      window = moved(window, way * pace);
      if (window.l < 5 || me.x > 1100) continue;
      await to(window);
      along(me, window, off, run, `${way * pace} in frame ${k}`);
      pieces.add(me.anchor.ledge.id);
    }
    assert.equal(pieces.size, 3, 'it was on every piece');
  }));

  for (const x of [400, 750, 960]) test(`${id} at ${x} stays on it, down out of the notch's reach and up again at ${pace} a frame`, () => onIt(id, x, async ({ me, to }) => {
    const run = me.gen, off = x - START.l, whole = [];
    let window = START;
    for (const way of [1, -1]) for (let k = 0; k < Math.ceil(300 / pace); k++) {
      window = moved(window, 0, way * pace);
      await to(window);
      along(me, window, off, run, `${way * pace} in frame ${k}`);
      whole.push(discoverLedges().filter(l => l.ownerId === 'win').length === 1);
    }
    assert.ok(whole.includes(true) && whole.includes(false), 'its edge was whole and cut');
  }, { rest: x === 750 ? 'sit' : 'stand' }));

  test(`${id} goes along out over the left side of the screen, until its place isn't on the screen`, () => onIt(id, 400, async ({ me, to, until }) => {
    const off = 400 - START.l, run = me.gen;
    let window = START;
    while (window.l + off - pace > 60) {
      window = moved(window, -pace);
      await to(window);
      along(me, window, off, run, `at ${window.l}`);
    }
    for (; window.l + off > -40; await to(window)) window = moved(window, -pace);
    assert.ok(await until(() => me.anchor && !me.moving && me.idle), 'it comes to rest again');
    assert.ok(me.x >= 0 && me.x <= W);
  }));
}

test('one that walks along the edge gets to its place on the window, from piece to piece while that is dragged', () => {
  const ways = [];
  return onIt('bit', 420, async ({ me, runtime, step, to, until }) => {
    let window = START;
    runtime.commands.run(me, g => travelTo({ ...at(960), rest: 'stand' }, g, 'walk'));
    await step();
    for (let k = 0; k < 40; k++) { window = moved(window, k < 20 ? -9 : 7); await to(window); ways.push(me.y); }
    assert.ok(me.moving, 'it is on its way still');
    assert.ok(await until(() => me.anchor && !me.moving && me.idle));
    assert.ok(Math.abs(me.x - window.l - (960 - START.l)) < 1, `${me.x - window.l}`);
    assert.ok(ways.every(y => y === START.t), 'never off the edge');
  });
});

// (Clawd shuffles off at once, Dino turns to its side first and back again at the end, and stands still for that.)
for (const id of ['clawd', 'dino']) test(`${id}, who walks along a window while it is dragged, is on its edge in every picture`, () => onIt(id, 420, async ({ me, runtime, to }) => {
  const on = [];                                           // how far along the window, and how far off its edge
  let window = START, turned = 0;
  runtime.on('drawn', () => on.push([me.x - window.l, me.y - window.t]));
  await to(window);
  runtime.commands.run(me, g => travelTo({ ...at(560), rest: 'stand' }, g, 'walk'));
  for (let k = 0; k < 400 && (k < 5 || me.moving); k++) {
    window = moved(START, 12 * Math.round(9 * Math.sin(k / 9)), 10 * Math.round(9 * Math.sin(k / 7)));
    await to(window);
    turned += on.length > 1 && Math.abs(on.at(-1)[0] - on.at(-2)[0]) < TINY;
  }
  assert.ok(id === 'clawd' || turned > 4, 'it stood there while it turned');
  assert.ok(on.length > 30 && on.every(([, off]) => Math.abs(off) < TINY), `off the edge by ${Math.max(...on.map(([, off]) => Math.abs(off)))}`);
  assert.ok(on.every(([x], k) => !k || (x - on[k - 1][0] > -TINY && x - on[k - 1][0] < 12)), 'and goes on along it, step by step');
  assert.ok(Math.abs(me.x - window.l - (560 - START.l)) < 1);
}));

// (Its way leads from the piece on the right of the notch to the one on the left, and for a moment before that it stands and spreads its wings.)
for (const id of ['clawd', 'bat']) test(`${id}, who sets out from a later piece of the edge to the first, goes along with that from the first frame on`, () => onIt(id, 960, async ({ me, runtime, to }) => {
  const off = [];
  let window = START;
  runtime.on('drawn', () => off.push(me.y - (id === 'bat' ? Math.min(me.y, window.t) : window.t)));
  runtime.commands.run(me, g => travelTo({ ...at(420), rest: 'stand' }, g, 'walk'));
  const x = me.x - window.l;
  for (let k = 0; k < 6; k++) { window = moved(window, -14, 0); await to(window); assert.ok(me.x - window.l <= x + TINY, `${me.x - window.l - x} px behind the window in frame ${k}`); }
  assert.ok(off.every(y => Math.abs(y) < TINY));
}));

test('one on its way there from the floor, too', () => onIt('clawd', 420, async ({ me, runtime, step, to, until }) => {
  let window = START;
  runtime.commands.run(me, g => travelTo({ ledge: FLOOR, dx: 90, rest: 'stand' }, g));
  assert.ok(await until(() => me.anchor?.ledge === FLOOR && !me.moving));
  runtime.commands.run(me, g => travelTo({ ...at(930), rest: 'stand' }, g));
  await step();
  for (let k = 0; k < 30; k++) { window = moved(window, -8); await to(window); }
  assert.ok(await until(() => me.anchor && !me.moving && me.idle));
  assert.ok(me.anchor.ledge.ownerId === 'win' && Math.abs(me.x - window.l - (930 - START.l)) < 1, `${me.x - window.l}`);
}));

test('what stands on the edge goes along, and so does a place a move has kept', () => onIt('bit', 420, async ({ me, to }) => {
  const thing = { owner: me, ...at(900), draw() {} }, kept = placeOn(at(900).ledge, 900, START.t);
  props.add(thing);
  let window = START;
  for (let k = 0; k < 60; k++) {
    window = moved(window, k < 45 ? -7 : 11, k % 3);
    await to(window);
    assert.ok(Math.abs(thing.x - window.l - (900 - START.l)) < TINY, `${thing.x - window.l}`);
    assert.ok(Math.abs(kept().x - thing.x) < TINY && kept().y === window.t);
  }
}));

// Steps to and fro that a move does by itself, from its place on the window: once the window stands still, and then while it is dragged.
for (const [id, key, wide] of [['ferris', 'crabrave', 2], ['bit', 'dance.step', 3]]) test(`${id}'s steps (${key}) stay around its place on the window while that is dragged, and end there`, () => onIt(id, 560, async ({ me, runtime, to, until }) => {
  const off = 560 - START.l, pieces = new Set(), steps = [];
  let window = START;
  runtime.showMe.run(id, key);
  for (let k = 0; k < 400 && (k < 10 || Math.max(...steps.slice(-8).map(Math.abs)) > TINY); k++) {
    if (k >= 10) window = moved(START, k < 50 ? 10 * (k - 10) : 400);
    await to(window);
    steps.push(me.x - window.l - off); pieces.add(me.anchor.ledge.id);
    assert.ok(Math.abs(steps.at(-1)) <= wide * me.s + TINY, `frame ${k}: ${steps.at(-1)} beside its place`);
  }
  assert.ok(steps.length < 400 && Math.min(...steps) < -me.s && Math.max(...steps) > me.s, `it goes to both sides: ${Math.min(...steps)} to ${Math.max(...steps)}`);
  assert.ok(pieces.size > 1 && await until(() => me.idle && !me.moving), 'from one piece to the next');
}));

// Close under the notch there is no room for a body.
const HIGH = { ...START, t: 60 };
for (const [where, left] of [['under the notch', 760], ['halfway beside it', 636]]) {
  test(`it moves on from a place without room: ${where}`, () => onIt('clawd', 420, async ({ me, to, until }) => {
    let window = HIGH;
    while (me.x < left) { window = moved(window, Math.min(20, left - me.x)); await to(window); }
    assert.equal(me.x, left, 'it goes along so far');
    const free = () => me.x + 40 < NOTCH[0] || me.x - 40 > NOTCH[2] || me.y > 200;
    assert.ok(await until(() => me.anchor && !me.moving && me.idle && free(), 200), `it is still at ${me.x},${me.y}`);
  }, { window: HIGH }));
}

test('an edge that ends takes nobody on: it falls', () => onIt('bit', 420, async ({ me, to, until }) => {
  await to({ ...START, l: 200, r: 330 });
  assert.ok(await until(() => me.anchor?.ledge === FLOOR && !me.moving));
  assert.equal(spotPoint(me, me.anchor).y, me.y);
}));
