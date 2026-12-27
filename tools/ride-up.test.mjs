// A window whose top edge goes up past the top of the screen (dragged there, zoomed, gone full screen): whoever is on it goes up with it as far as
// its whole body shows, and falls from there in front of that window. On any other way up it stays on.   node --test tools/ride-up.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { discoverLedges } from '../engine/world.js';
import { highest } from '../engine/companion.js';
import { travelTo } from '../engine/travel.js';

const W = 1200, H = 800, CEILING = 30, FAR = 130, HOP = 65;   // FAR: px in a frame; HOP: how high it leaps to begin a fall
const at = (id, l, t, r, b, z = 1) => ({ id, z, l, t, r, b });
const world = (...windows) => ({ ceiling: CEILING, floor: { x1: 0, x2: W, y: H - 2, z: 10, weight: 0.4 }, occluders: windows,
  surfaces: windows.map(({ id, l, t, r }) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: Math.max(0, l + 4), x2: Math.min(W, r - 4), y: t, weight: 2 })) });
const HOME = at('a', 300, 500, 900, 760);

// One on the window HOME, `share` of the way along it.
async function on(id, share, run) {
  const live = await startLive({ designs: { [id]: design(id) }, options: { gatherings: 'never', alive: false, companions: [id] }, ...world(HOME) });
  const me = live.all[id], { runtime, screen, step, until } = live, put = (...windows) => Object.assign(screen, world(...windows));
  let drawn = null;                                        // where it was in the last picture
  runtime.on('drawn', () => { drawn = { x: me.x, y: me.y - (me.jump || 0) }; });
  // Frame by frame, until it is so: the places it was at, none far from the one before.
  const frames = async (n, each = () => {}, done = () => false) => {
    const was = [];
    for (let k = 0; k < n && !done(); k++) {
      const { x, y } = drawn;
      each(k); await step();
      was.push(drawn);
      assert.ok(Math.abs(drawn.y - y) < FAR && Math.abs(drawn.x - x) < FAR, `${id}: from ${x}, ${y} to ${drawn.x}, ${drawn.y} in a frame`);
    }
    return was;
  };
  try {
    put(HOME);
    await step(3);
    runtime.commands.run(me, g => travelTo({ ledge: discoverLedges().find(l => l.id === 'a:top'), dx: share * 600 - 4, rest: 'stand' }, g));
    await step(2);
    assert.ok(await until(() => me.anchor?.ledge.id === 'a:top' && !me.moving && me.idle), 'it gets there');
    await step(3);
    assert.deepEqual([me.x, me.y], [300 + share * 600, 500]);
    await run({ ...live, me, put, frames, rests: () => !!me.anchor && !me.moving, floor: () => me.anchor?.ledge.id === 'floor' });
    assert.deepEqual(live.errors, []);
  } finally { await live.stop(); }
}
// It went up as high as all of it shows, and no higher (but for the little leap from under a parachute).
const topped = (me, was) => assert.ok(Math.abs(Math.min(...was.map(p => p.y)) - highest(me)) < 3, `it was as high as ${Math.min(...was.map(p => p.y))}, not ${highest(me)}`);

for (const fullscreen of [true, false]) {
  test(`a replacement below the menu bar carries its rider only in full screen (${fullscreen})`, () => on('bit', 0.5, async ({ me, put, frames }) => {
    put({ ...at('b', 0, 33, W, H, 2), fullscreen });
    const was = await frames(16);
    if (fullscreen) topped(me, was);
    else assert.ok(was.every(p => p.y > 300));
  }));
}

for (const id of ['bit', 'clawd', 'dino', 'bat']) {
  test(`${id}: a window dragged to the top takes it along, then it falls in front of it`, () => on(id, 0.5, async ({ me, put, frames, rests, floor }) => {
    const y = k => Math.max(CEILING, 500 - 20 * (k + 1));
    const was = await frames(700, k => {
      put(at('a', 300, y(k), 900, y(k) + 260));
      if (k > 0 && y(k - 1) >= highest(me)) assert.equal(me.y, y(k - 1), 'on the edge');
    }, () => rests() && me.y > 500);
    topped(me, was);
    assert.ok(floor());
  }));

  test(`${id}: one that is zoomed takes it up within a quarter of a second, as far along as it was`, () => on(id, 0.25, async ({ me, put, frames, rests, floor }) => {
    put(at('a', 0, CEILING, W, H));
    const was = await frames(700, () => {}, () => rests() && me.y > 500);
    topped(me, was);
    const top = was.findIndex(p => p.y < highest(me) + 1);
    assert.ok(top <= 10 && Math.abs(was[top].x - 0.25 * W) < 1, `it is at ${was[top].x} after ${top} frames`);
    assert.ok(floor());
  }));

  test(`${id}: so does one that goes full screen as another window for a while`, () => on(id, 0.75, async ({ me, put, frames, rests, floor }) => {
    put(at('b', 0, 0, W, H, 2));
    const was = await frames(16);
    topped(me, was);
    assert.ok(Math.abs(was[10].x - 0.75 * W) < 1, `it is at ${was[10].x}`);
    put(at('a', 0, CEILING, W, H));
    await frames(700, () => {}, rests);
    assert.ok(floor());
  }));

  test(`${id}: not when the windows are gone because somebody went to the Space of an app that is full screen, once that one is known`, () => on(id, 0.5, async ({ me, runtime, put, frames, step, until, rests, floor }) => {
    const back = async () => {
      put(HOME); await step(3);
      runtime.commands.run(me, g => travelTo({ ledge: discoverLedges().find(l => l.id === 'a:top'), dx: 296, rest: 'stand' }, g));
      assert.ok(await until(() => rests() && me.anchor.ledge.id === 'a:top' && me.idle), 'it gets there again');
      await step(3);
    };
    const full = at('b', 0, 0, W, H, 2);
    // (No picture is drawn while it is there but for the first ones, as when everybody rests.)
    put(full); await step(20);
    put(HOME); await step(1, 3000);
    await back();
    put(full);
    const was = await frames(700, () => {}, () => rests() && floor());
    assert.ok(floor() && was.every(p => p.y >= 500 - HOP), `it went up to ${Math.min(...was.map(p => p.y))}`);
    // The window itself, full screen for a while, and again: another one comes for it each time.
    for (const other of ['c', 'd']) {
      await back();
      put(at(other, 0, 0, W, H, 2)); topped(me, await frames(16));
      put(at('a', 0, 0, W, H)); await step(60);
    }
  }));

  test(`${id}: one that is closed doesn't, nor when another one fills the screen already`, async () => {
    for (const others of [[], [at('b', 0, 0, W, H, 0)]]) await on(id, 0.5, async ({ me, put, frames, rests, floor }) => {
      put(HOME, ...others); await frames(3);
      put(...others);
      const was = [...await frames(1), ...await frames(700, () => {}, rests)];
      assert.ok(was.every(p => p.y >= 500 - HOP), `it went up to ${Math.min(...was.map(p => p.y))}`);
      assert.ok(floor());
    });
  });

  test(`${id}: on any other way up it stays on: 2000 points a second, and a jump`, () => on(id, 0.5, async ({ me, put, step }) => {
    const { gen, anchor } = me;
    for (const y of [434, 368, 302, 236, 170, 500, 170]) {
      put(at('a', 300, y, 900, y + 260)); await step();
      assert.deepEqual([me.y, me.x, me.gen, me.anchor === anchor], [y, 600, gen, true]);
    }
  }));
}

test('a window that has been full screen is forgotten once fifty others have been since', () => on('bit', 0.5, async ({ me, put, step, frames }) => {
  for (const id of ['b', ...Array.from({ length: 50 }, (_, k) => `w${k}`)]) {
    put(HOME, at(id, 0, 0, W, H, 0)); await step(2);
    put(HOME); await step(1, 3000);
  }
  put(at('b', 0, 0, W, H, 2));                             // its number, but another window by now, for all anybody knows
  topped(me, await frames(16));
}));

// A host can tell a window that moves where it will be in a moment, with `told` for where it is now.
for (const id of ['bit', 'clawd', 'dino']) test(`${id}: where only the look ahead is past the top it stays on, no higher than all of it shows`, () => on(id, 0.5, async ({ me, put, screen, step, frames, rests, floor }) => {
  const { gen } = me, limit = highest(me), show = (y, told) => { put(at('a', 300, y, 900, y + 260)); if (told !== undefined) screen.surfaces[0].told = told; };
  for (const [y, told, stands] of [[limit + 80, limit + 160, limit + 80], [limit - 40, limit + 40, limit], [limit - 30, limit + 10, limit], [limit + 10, undefined, limit + 10], [limit + 20, limit + 12, limit + 20]]) {
    show(y, told); await step();
    assert.deepEqual([me.y, me.gen], [stands, gen]);
  }
  show(limit - 40, limit - 10);
  await frames(1);
  assert.notEqual(me.gen, gen);
  await frames(700, () => {}, rests);
  assert.ok(floor());
}));

for (const [id, spring] of [['clawd', false], ['clawd', true], ['bit', true]]) for (const close of [false, true]) {
  test(`${id} follows a takeoff window that can ${close ? 'close' : 'move'} during the ${spring ? 'squash' : 'pause'}`, () => on(id, 0.5, async ({ me, put, runtime, step, until }) => {
    const next = at('b', 300, 450, 900, 480, 2);
    put(HOME, next);
    await step(2);
    const from = me.anchor.ledge, to = discoverLedges().find(l => l.ownerId === 'b');
    runtime.commands.run(me, g => travelTo({ ledge: to, dx: 296, rest: 'stand' }, g,
      { route: [{ from, to, takeoff: 600, land: 600 }] }));
    assert.ok(await until(() => me.moving && (!spring || me.shape.bh < me.shapes.normal.bh), 15));
    const gen = me.gen;
    if (close) put(next);
    else put({ ...HOME, l: 320, r: 920, t: 510 }, next);
    await step();
    if (close) assert.notEqual(me.gen, gen);
    else assert.deepEqual([me.x, me.y, me.jump], [620, 510, 0]);
  }));
}

test('one that walks along it goes up with it, too', () => on('clawd', 0.2, async ({ me, runtime, put, frames, rests, floor }) => {
  runtime.commands.run(me, g => travelTo({ ledge: me.anchor.ledge, dx: 500, rest: 'stand' }, g, 'walk'));
  await frames(20);
  assert.ok(me.moving && me.along);
  put(at('a', 0, CEILING, W, H));
  topped(me, await frames(700, () => {}, () => rests() && me.y > 500));
  assert.ok(floor());
}));
