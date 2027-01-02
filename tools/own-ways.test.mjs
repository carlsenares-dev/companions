// Three ways of their own to get somewhere far: Mocha's balloon of steam, Ferris always sideways and the Nutcracker's toy
// cannon (engine/abilities/steamballoon.js, alwayssideways.js and toycannon.js). Up, down and across, near and far, from
// narrow windows and lines of text, in every size and hat, and cut short at any moment.
// Runs on the real runtime (tools/lib/live.mjs): node --test tools/own-ways.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { spotPoint, spotScale, standsAt } from '../engine/companion.js';
import { env } from '../engine/core.js';
import { OUTFITS } from '../engine/outfits.js';
import { props } from '../engine/stage.js';
import { travelTo } from '../engine/travel.js';
import { ownTravel } from '../engine/catalog.js';
import { ability } from '../engine/abilities.js';
import { discoverLedges } from '../engine/world.js';

// (How long each takes at the most, and for a short way, in ms: a balloon is in no hurry.)
const WAYS = [['coffee', 'steamballoon', 13500, 9500], ['ferris', 'alwayssideways', 5200, 3600], ['nutcracker', 'toycannon', 5200, 3600]];
const SCREEN = { width: 1600, height: 900, surfaces: [
  { id: 'low', kind: 'edge', x1: 100, x2: 900, y: 700 }, { id: 'high', kind: 'edge', x1: 900, x2: 1500, y: 260 }, { id: 'over', kind: 'edge', x1: 150, x2: 500, y: 540 },
  { id: 'narrow', kind: 'edge', x1: 0, x2: 74, y: 300 }, { id: 'top', kind: 'edge', x1: 600, x2: 800, y: 80 }, { id: 'text', kind: 'text', x1: 1100, x2: 1400, y: 600, sit: false, scale: 3 }] };
const mine = me => [...props].filter(p => p.owner === me).map(p => p.kind);

// It goes from x on one surface to dx on another: how long it took. each() sees every frame.
async function goes(world, id, way, from, x, to, dx, each = () => {}) {
  const me = world.me(id);
  world.place(id, from, x);
  await world.play(100);
  const spot = { ledge: discoverLedges().find(l => l.id === to), dx, rest: 'stand' }, what = `${way} from ${from} to ${to}`;
  world.runtime.commands.run(me, g => travelTo(spot, g, way));
  await world.play(100);
  assert.ok(!me.idle, `${what}: it sets off`);
  const ms = await world.until(() => { each(me); return me.idle; }, 16000);
  // (At the side of the screen it ends where all of it is on it.)
  const g = spot.ledge.geom(), end = Math.round(standsAt(me, me.s, g, g.x1 + dx));
  assert.ok(Math.abs(end - dx) <= 60, `${what}: ends ${end - dx} px beside it`);
  assert.deepEqual([me.anchor?.ledge.id, Math.round(me.anchor?.dx)], [to, end], what);
  const half = me.shape.bw / 2 * me.s;
  assert.ok(me.x - half > -0.5 && me.x + half < env.W + 0.5, `${what}: stands at ${me.x}, ${half} px to either side, on a screen ${env.W} px wide`);
  asEver(me, what);
  return ms + 100;
}
// Upright on its place, in the size it has there, and nothing of it is left.
function asEver(me, what) {
  const { eyes, legs, armL, armR, variant, patch } = me.pose, at = me.anchor && spotPoint(me, me.anchor);
  assert.ok(at && Math.hypot(me.x - at.x, me.y - at.y) < 0.5, `${what}: it isn't on its place`);
  assert.deepEqual({ eyes, legs, armL, armR, variant: variant ?? null, patch: patch ?? null, rot: me.rot, jump: me.jump, around: me.rotAround, moving: me.moving, s: me.s },
    { eyes: 'center', legs: 'stand', armL: 'side', armR: 'side', variant: null, patch: null, rot: 0, jump: 0, around: 'feet', moving: false, s: spotScale(me, me.anchor) }, what);
  assert.deepEqual(mine(me), [], `${what}: still there`);
}
async function on(id, seed, act, more = {}) {
  const world = await live([id], { ...SCREEN, ...more, seed });
  try { await world.play(300); await act(world); assert.deepEqual(world.errors, []); } finally { await world.close(); }
}

for (const [id, way, longest, short] of WAYS) {
  test(`${id}: ${way} gets there, up, down, across and round to right above, from and to narrow places`, () => on(id, way, async world => {
    assert.deepEqual(ownTravel(designs[id]).filter(own => !ability(own).down), [way]);   // (and one for coming down: tools/letdown.test.mjs)
    for (const [from, x, to, dx] of [['low', 300, 'high', 400], ['high', 1300, 'floor', 60], ['low', 860, 'high', 40], ['floor', 40, 'floor', 1560], ['low', 325, 'over', 175], ['over', 325, 'low', 225],
      ['narrow', 37, 'text', 40], ['text', 1390, 'narrow', 37], ['floor', 1500, 'top', 100], ['top', 780, 'floor', 1590]]) {
      let away = 0, last = world.now;
      const ms = await goes(world, id, way, from, x, to, dx, me => {
        const { t, b } = me.bbox;
        assert.ok(me.x >= 0 && me.x <= env.W, `${way} from ${from} to ${to}: beside the screen at ${me.x}`);
        if ((t + b) / 2 < 0) away += world.now - last;
        last = world.now;
      });
      assert.ok(ms > 1500 && ms < longest, `${way} from ${from} to ${to}: ${ms} ms`);
      assert.ok(away < 400, `${way} from ${from} to ${to}: over the top of the screen for ${away} ms`);
    }
  }));

  test(`${id}: ${way} over a very large screen takes hardly longer, and a very short way less`, () => on(id, way, async world => {
    const near = await goes(world, id, way, 'low', 400, 'near', 300), far = await goes(world, id, way, 'floor', 60, 'far', 700);
    assert.ok(near > 1500 && near < short && far > near && far < longest, `${near} and ${far} ms`);
  }, { width: 3840, height: 2160, surfaces: [{ id: 'low', kind: 'edge', x1: 100, x2: 900, y: 1700 }, { id: 'near', kind: 'edge', x1: 100, x2: 900, y: 1530 }, { id: 'far', kind: 'edge', x1: 3000, x2: 3800, y: 160 }] }));

  test(`${id}: ${way} in every size and with every hat`, () => on(id, way, async world => {
    const looks = [...[-2, -1, 1, 2].map(size => ({ size })), ...Object.keys(OUTFITS.head).map(head => ({ size: 0, outfit: { head } }))];
    for (const look of looks) {
      world.runtime.setCompanion(id, look);
      await world.play(100);
      const ms = await goes(world, id, way, 'low', 300, 'high', 300);
      assert.ok(ms < longest, `${JSON.stringify(look)}: ${ms} ms`);
    }
  }));

  // Taken up by the person, off the screen, or the window it was on, or goes to, closes: whatever it had with it is gone, and
  // once it rests again it stands as ever.
  test(`${id}: ${way} can end at any moment`, async () => {
    for (const cut of ['picked up', 'its window closes', 'the other window closes', 'taken off']) for (let at = 40; at < longest; at += 310) await on(id, `${cut} ${at}`, async world => {
      const me = world.me(id), what = `${way}, ${cut} after ${at} ms`, shut = id => { world.screen.surfaces = world.screen.surfaces.filter(q => q.id !== id); };
      world.place(id, 'low', 300);
      await world.play(100);
      const spot = { ledge: discoverLedges().find(l => l.id === 'high'), dx: 300, rest: 'stand' };
      world.runtime.commands.run(me, g => travelTo(spot, g, way));
      await world.play(at);
      if (cut === 'picked up') { const drop = world.pickUp(id); await world.play(200); assert.deepEqual(mine(me), [], what); drop(); }
      if (cut === 'its window closes') shut('low');
      if (cut === 'the other window closes') shut('high');
      if (cut === 'taken off') { world.runtime.setOnScreen(id, false); await world.play(300); assert.deepEqual(mine(me), [], what); return; }
      await world.play(200);
      await world.until(() => me.idle && me.anchor, 12000);
      await world.play(500);
      asEver(me, what);
    });
  });
}

test('Mocha goes the way a balloon does: slowly straight up, across above both places, and down onto its own', () => on('coffee', 'balloon', async world => {
  for (const [from, x, to, dx, x1, y0, y1] of [['low', 300, 'high', 400, 1300, 700, 260], ['high', 1300, 'low', 200, 300, 260, 700], ['floor', 200, 'floor', 1300, 1300, 900, 900]]) {
    const top = Math.min(y0, y1), what = `from ${from} to ${to}`, s = world.me('coffee').s;
    let crossed = 0, fastest = 0, last = null;
    await goes(world, 'coffee', 'steamballoon', from, x, to, dx, me => {
      const k = (me.x - x) / (x1 - x);
      if (k > 0.12 && k < 0.85) { crossed++; assert.ok(me.y <= top, `${what}: ${Math.round(100 * k)} % across and only at ${me.y}`); }
      if (last && world.now > last.now) fastest = Math.max(fastest, (last.y - me.y) / s / (world.now - last.now) * 1000);
      last = { y: me.y, now: world.now };
    });
    assert.ok(crossed > 40, `${what}: ${crossed} frames on its way across`);
    assert.ok(fastest < 60, `${what}: up at ${Math.round(fastest)} of its pixels a second`);
  }
}));

test('Mocha\'s balloon can be seen while it goes across, also close under the top of the screen', () => on('coffee', 'under the top', async world => {
  for (const size of [0, -1]) {
    world.runtime.setCompanion('coffee', { size });
    let least = Infinity, frames = 0;
    await goes(world, 'coffee', 'steamballoon', 'floor', 1500, 'top', 100, me => {
      const air = [...props].find(p => p.kind === 'steamballoon'), { ctx } = env;
      if (!air || me.x > 1450 || me.x < 800) return;
      let all = 0, seen = 0;
      env.ctx = new Proxy({}, { get: (_, key) => (key === 'globalAlpha' ? 1 : (x, y) => { if (key === 'fillRect') { all++; if (y >= 0) seen++; } }), set: () => true });
      try { air.drawFront(world.now); } finally { env.ctx = ctx; }
      frames++; least = Math.min(least, seen / all);
    });
    assert.ok(frames > 100, `${frames} frames under it`);
    assert.ok(least > 0.8, `size ${size}: ${Math.round(100 * least)} % of it on the screen`);
  }
}));

test('Ferris goes in a dead straight line, turned so that it is sideways', () => on('ferris', 'line', async world => {
  const a = { x: 300, y: 700 }, b = { x: 1300, y: 260 }, tilt = Math.atan2(b.y - a.y, b.x - a.x), long = Math.hypot(b.x - a.x, b.y - a.y);
  let seen = 0;
  await goes(world, 'ferris', 'alwayssideways', 'low', a.x, 'high', 400, me => {
    const k = ((me.x - a.x) * (b.x - a.x) + (me.y - a.y) * (b.y - a.y)) / long ** 2;
    assert.ok(Math.abs((me.x - a.x) * (b.y - a.y) - (me.y - a.y) * (b.x - a.x)) / long < 0.5, `beside its line at ${me.x}, ${me.y}`);
    if (k > 0.01 && k < 0.99) { seen++; assert.ok(Math.abs(me.rot - tilt) < 0.001, `turned by ${me.rot}, not ${tilt}`); }
  });
  assert.ok(seen > 60, `${seen} frames on its way`);
}));

test('the Nutcracker\'s moustache comes back to him all the way, also as quickly as in a duel', () => on('nutcracker', 'in a hurry', async world => {
  for (const tempo of [1, 0.5]) {
    const me = world.me('nutcracker');
    world.place('nutcracker', 'low', 300);
    await world.play(100);
    let last = null, widest = 0, done = false;
    world.runtime.commands.run(me, async g => { g.tempo = tempo; try { await travelTo({ ledge: discoverLedges().find(l => l.id === 'high'), dx: 400, rest: 'stand' }, g, 'toycannon'); } finally { done = true; } });
    await world.until(() => {
      const now = [...props].find(p => p.kind === 'moustache');
      if (now && last) widest = Math.max(widest, Math.hypot(now.x - last.x, now.y - last.y));
      if (now) last = { x: now.x, y: now.y };
      return done;
    }, 16000);
    assert.ok(Math.abs(last.x - me.x) < 4 * me.s, `at ${tempo}: it was last seen ${Math.round(Math.abs(last.x - me.x))} points beside him`);
    assert.ok(widest < 60 / tempo, `at ${tempo}: it jumped by ${Math.round(widest)}`);
  }
}));

test('the Nutcracker\'s moustache is on him or by itself, never both and never neither', () => on('nutcracker', 'moustache', async world => {
  let without = 0;
  await goes(world, 'nutcracker', 'toycannon', 'low', 300, 'high', 400, me => {
    const alone = mine(me).filter(kind => kind === 'moustache').length;
    assert.equal(alone, me.pose.patch ? 1 : 0);
    without += alone;
  });
  assert.ok(without > 40, `${without} frames without it`);
}));
